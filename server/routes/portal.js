const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const User = require('../models/User');
const Course = require('../models/Course');
const Batch = require('../models/Batch');
const Enrollment = require('../models/Enrollment');
const Session = require('../models/Session');
const Attendance = require('../models/Attendance');
const Exam = require('../models/Exam');
const Result = require('../models/Result');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const Payment = require('../models/Payment');
const Certificate = require('../models/Certificate');

// Student Portal Overview & Data (Student only - strict own records)
router.get('/student', auth, authorize(['student']), async (req, res) => {
  try {
    const studentId = req.user.id;
    const student = await User.findById(studentId)
      .select('-password -nationalIdEncrypted -nationalIdHmac')
      .populate('enrolledCourses', 'name price duration trainingHours mode level');

    if (!student) return res.status(404).json({ message: 'Student not found' });

    const [enrollments, attendance, examResults, submissions, payments, certificates] = await Promise.all([
      Enrollment.find({ student: studentId }).populate('course', 'name price trainingHours mode').populate('batch', 'name code mode startDate endDate'),
      Attendance.find({ student: studentId }).populate('course', 'name').populate('session', 'title date durationHours').sort({ date: -1 }),
      Result.find({ student: studentId }).populate({ path: 'exam', select: 'title course maxScore date', populate: { path: 'course', select: 'name' } }).sort({ createdAt: -1 }),
      Submission.find({ student: studentId }).populate('assignment', 'title course maxScore deadline').sort({ submittedAt: -1 }),
      Payment.find({ student: studentId }).populate('course', 'name').sort({ date: -1 }),
      Certificate.find({ student: studentId }).populate('course', 'name').sort({ issueDate: -1 })
    ]);

    const courseIds = (student.enrolledCourses || []).map(c => c._id);
    const batchIds = enrollments.filter(e => e.batch).map(e => e.batch._id);

    const now = new Date();
    const [upcomingSessions, assignments, exams] = await Promise.all([
      Session.find({
        $or: [{ course: { $in: courseIds } }, { batch: { $in: batchIds } }],
        date: { $gte: new Date(now.setHours(0, 0, 0, 0)) },
        status: { $ne: 'cancelled' }
      }).populate('course', 'name').populate('batch', 'name').populate('trainer', 'name').sort({ date: 1 }).limit(10),
      Assignment.find({ course: { $in: courseIds } }).populate('course', 'name').sort({ deadline: 1 }),
      Exam.find({ course: { $in: courseIds }, isPublished: true }).populate('course', 'name').sort({ date: -1 })
    ]);

    const activeCourses = enrollments.length > 0
      ? enrollments.filter(e => e.status === 'active').length
      : (student.enrolledCourses || []).length;
    const completedCourses = enrollments.filter(e => e.status === 'completed').length;

    const totalAtt = attendance.length;
    const presentOrLate = attendance.filter(a => a.status === 'present' || a.status === 'late').length;
    const attendancePercentage = totalAtt > 0 ? Math.round((presentOrLate / totalAtt) * 100) : 0;

    const totalTrainingHours = attendance
      .filter(a => a.status === 'present' || a.status === 'late')
      .reduce((sum, a) => sum + (a.session?.durationHours || 2), 0);

    // Academic performance average (%)
    const scoredExams = examResults.filter(r => (r.maxScore || r.exam?.maxScore) > 0)
      .map(r => (r.score / (r.maxScore || r.exam?.maxScore || 100)) * 100);
    const scoredAssignments = submissions.filter(s => s.score !== undefined && s.assignment?.maxScore > 0)
      .map(s => (s.score / s.assignment.maxScore) * 100);
    const allPercents = [...scoredExams, ...scoredAssignments];
    const academicPerformance = allPercents.length > 0
      ? Math.round(allPercents.reduce((a, b) => a + b, 0) / allPercents.length)
      : 0;

    const totalRequired = enrollments.length > 0
      ? enrollments.filter(e => e.status !== 'dropped').reduce((s, e) => s + (e.finalFee ?? e.coursePrice ?? e.course?.price ?? 0), 0)
      : (student.enrolledCourses || []).reduce((s, c) => s + (c.price || 0), 0);
    const totalPaid = payments.filter(p => p.status === 'paid' && p.type === 'payment').reduce((s, p) => s + (p.amount || 0), 0)
      - payments.filter(p => (p.type === 'refund' || p.type === 'reversal') && p.status === 'paid').reduce((s, p) => s + Math.abs(p.amount || 0), 0);
    const outstandingBalance = Math.max(0, totalRequired - totalPaid);

    const recentActivities = [
      ...attendance.slice(0, 5).map(a => ({ type: 'attendance', title: `${a.course?.name || 'Course'} - ${a.status}`, date: a.checkInTime || a.date })),
      ...examResults.slice(0, 5).map(r => ({ type: 'exam', title: `${r.exam?.title || 'Exam'}: ${r.score}/${r.maxScore || r.exam?.maxScore || 100}`, date: r.submittedAt || r.createdAt })),
      ...payments.slice(0, 5).map(p => ({ type: 'payment', title: `${p.amount} EGP (${p.status})`, date: p.date }))
    ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 10);

    res.json({
      student,
      stats: {
        activeCourses,
        completedCourses,
        attendancePercentage,
        totalTrainingHours,
        academicPerformance,
        outstandingBalance,
        totalPaid,
        totalRequired,
        certificatesCount: certificates.length
      },
      enrollments,
      upcomingSessions,
      attendance: attendance.slice(0, 20),
      assignments,
      submissions,
      exams,
      examResults,
      payments,
      certificates,
      recentActivities
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Trainer Portal Dashboard & Data (Instructor only - strict assigned scope, no sensitive student financials/NIDs)
router.get('/trainer', auth, authorize(['instructor']), async (req, res) => {
  try {
    const trainerId = req.user.id;
    const trainer = await User.findById(trainerId).select('name email phone role salary commissionRate assignedCourses');

    const assignedCourses = await Course.find({ instructors: trainerId }).populate('hall', 'name capacity');
    const courseIds = assignedCourses.map(c => c._id);

    const [assignedBatches, students, sessions, assignments, exams] = await Promise.all([
      Batch.find({ $or: [{ trainers: trainerId }, { course: { $in: courseIds } }] }).populate('course', 'name').populate('hall', 'name'),
      User.find({ role: 'student', enrolledCourses: { $in: courseIds } })
        .select('name email phone studentCode studentStatus enrolledCourses academicNotes points level')
        .populate('enrolledCourses', 'name'),
      Session.find({ $or: [{ trainer: trainerId }, { course: { $in: courseIds } }] })
        .populate('course', 'name')
        .populate('batch', 'name')
        .sort({ date: -1 }),
      Assignment.find({ course: { $in: courseIds } }).populate('course', 'name').sort({ deadline: -1 }),
      Exam.find({ course: { $in: courseIds } }).populate('course', 'name').sort({ date: -1 })
    ]);

    const now = new Date();
    const upcomingSessions = sessions.filter(s => new Date(s.date) >= new Date(now.setHours(0, 0, 0, 0)) && s.status !== 'cancelled');
    const sessionHistory = sessions.filter(s => new Date(s.date) < new Date() || s.status === 'completed');

    const assignmentIds = assignments.map(a => a._id);
    const pendingGradingCount = await Submission.countDocuments({
      assignment: { $in: assignmentIds },
      status: { $in: ['submitted', 'late'] }
    });

    res.json({
      trainer,
      stats: {
        coursesCount: assignedCourses.length,
        batchesCount: assignedBatches.length,
        studentsCount: students.length,
        upcomingSessionsCount: upcomingSessions.length,
        pendingGradingCount
      },
      assignedCourses,
      assignedBatches,
      students,
      upcomingSessions: upcomingSessions.slice(0, 15),
      sessionHistory: sessionHistory.slice(0, 20),
      assignments,
      exams
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
