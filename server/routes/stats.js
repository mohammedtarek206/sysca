const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Course = require('../models/Course');
const Batch = require('../models/Batch');
const Enrollment = require('../models/Enrollment');
const Attendance = require('../models/Attendance');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Result = require('../models/Result');
const { auth, authorize } = require('../middleware/auth');

// Real database analytics with optional filters (Admin only)
router.get('/', auth, authorize(['admin']), async (req, res) => {
  try {
    const { startDate, endDate, course, batch, trainer, studentStatus } = req.query;

    const dateFilter = {};
    if (startDate) dateFilter.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.$lte = end;
    }
    const hasDate = Object.keys(dateFilter).length > 0;

    const studentFilter = { role: 'student' };
    if (studentStatus) studentFilter.studentStatus = studentStatus;
    if (course) studentFilter.enrolledCourses = course;

    const newRegFilter = { role: 'student' };
    if (hasDate) newRegFilter.registrationDate = dateFilter;

    const paymentFilter = { status: 'paid' };
    if (hasDate) paymentFilter.date = dateFilter;
    if (course) paymentFilter.course = course;
    if (batch) paymentFilter.batch = batch;

    const expenseFilter = {};
    if (hasDate) expenseFilter.date = dateFilter;

    const attFilter = {};
    if (hasDate) attFilter.date = dateFilter;
    if (course) attFilter.course = course;
    if (batch) attFilter.batch = batch;

    const enrollmentFilter = {};
    if (course) enrollmentFilter.course = course;
    if (batch) enrollmentFilter.batch = batch;

    const courseFilter = {};
    if (trainer) courseFilter.instructors = trainer;

    const [
      totalStudents,
      activeStudents,
      newRegistrations,
      completedStudents,
      teacherCount,
      activeCourses,
      activeBatches,
      payments,
      expenses,
      attendanceRecords,
      enrollments,
      examResults
    ] = await Promise.all([
      User.countDocuments(studentFilter),
      User.countDocuments({ ...studentFilter, studentStatus: 'active' }),
      User.countDocuments(newRegFilter),
      User.countDocuments({ role: 'student', studentStatus: 'graduated' }),
      User.countDocuments({ role: 'instructor' }),
      Course.countDocuments({ ...courseFilter, status: { $ne: 'archived' } }),
      Batch.countDocuments({ status: 'active', ...(course ? { course } : {}) }),
      Payment.find(paymentFilter),
      Expense.find(expenseFilter),
      Attendance.find(attFilter),
      Enrollment.find(enrollmentFilter).populate('course', 'price'),
      Result.find()
    ]);

    const collectedRevenue = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const academyExpenses = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);

    const totalExpected = enrollments.filter(e => e.status !== 'dropped')
      .reduce((s, e) => s + (e.finalFee ?? e.coursePrice ?? e.course?.price ?? 0), 0);
    const outstandingBalances = Math.max(0, totalExpected - collectedRevenue);

    const attTotal = attendanceRecords.length;
    const attPresent = attendanceRecords.filter(a => a.status === 'present').length;
    const attLate = attendanceRecords.filter(a => a.status === 'late').length;
    const attAbsent = attendanceRecords.filter(a => a.status === 'absent').length;
    const attExcused = attendanceRecords.filter(a => a.status === 'excused').length;
    const attendanceRate = attTotal > 0 ? Math.round(((attPresent + attLate) / attTotal) * 100) : 0;

    const totalEnr = enrollments.length;
    const completedEnr = enrollments.filter(e => e.status === 'completed').length;
    const courseCompletionRate = totalEnr > 0 ? Math.round((completedEnr / totalEnr) * 100) : 0;

    const avgPerformance = examResults.length > 0
      ? Math.round(examResults.reduce((s, r) => s + ((r.score / (r.maxScore || 100)) * 100), 0) / examResults.length)
      : 0;

    // Real monthly revenue aggregation (last 6 months)
    const monthlyMap = {};
    for (const p of payments) {
      const m = new Date(p.date).toISOString().slice(0, 7);
      monthlyMap[m] = (monthlyMap[m] || 0) + (p.amount || 0);
    }
    const monthlyTrend = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, revenue]) => ({ month, revenue }));

    res.json({
      // Backward-compatible keys
      students: totalStudents,
      teachers: teacherCount,
      courses: activeCourses,
      revenue: collectedRevenue,
      // Expanded analytics
      totalStudents,
      activeStudents,
      newRegistrations,
      completedStudents,
      activeCourses,
      activeBatches,
      totalTrainers: teacherCount,
      attendanceStats: {
        total: attTotal,
        present: attPresent,
        late: attLate,
        absent: attAbsent,
        excused: attExcused,
        rate: attendanceRate
      },
      courseCompletionRate,
      collectedRevenue,
      outstandingBalances,
      academyExpenses,
      studentPerformance: avgPerformance,
      monthlyTrend
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
