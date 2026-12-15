const express = require('express');
const router = express.Router();
const Attendance = require('../models/Attendance');
const Session = require('../models/Session');
const Course = require('../models/Course');
const User = require('../models/User');
const Enrollment = require('../models/Enrollment');
const { auth, authorize } = require('../middleware/auth');
const { verifySignedPayload } = require('../utils/security');
const { createNotification } = require('../utils/notifications');
const { awardPoints, getGamificationRules } = require('../utils/gamification');

async function handleConsecutiveAbsenceAlert(studentId, courseId) {
  const recent = await Attendance.find({ student: studentId, course: courseId })
    .sort({ date: -1 })
    .limit(3);
  let streak = 0;
  for (const r of recent) {
    if (r.status === 'absent') streak++;
    else break;
  }
  if (streak >= 2) {
    const course = await Course.findById(courseId).select('name');
    await createNotification({
      recipient: studentId,
      title: 'تنبيه غياب متتالي / Consecutive Absence Alert',
      message: `تم تسجيل ${streak} غيابات متتالية لك في كورس ${course?.name || ''}. يرجى التواصل مع الإدارة.`,
      type: 'warning'
    });
  }
  return streak;
}

// Get attendance records with filtering by course/student/session/date
router.get('/', auth, async (req, res) => {
  try {
    const filter = {};
    const { course, student, date, session, batch } = req.query;
    if (course) filter.course = course;
    if (student) filter.student = student;
    if (session) filter.session = session;
    if (batch) filter.batch = batch;
    if (date) {
      const start = new Date(date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(date);
      end.setHours(23, 59, 59, 999);
      filter.date = { $gte: start, $lte: end };
    }

    if (req.user.role === 'student') {
      filter.student = req.user.id;
    } else if (req.user.role === 'instructor') {
      const myCourses = await Course.find({ instructors: req.user.id }).select('_id');
      const myIds = myCourses.map(c => String(c._id));
      if (filter.course && !myIds.includes(String(filter.course))) {
        return res.status(403).json({ message: 'Access denied: not assigned to this course' });
      }
      if (!filter.course) filter.course = { $in: myIds };
    }

    const records = await Attendance.find(filter)
      .populate('student', 'name email phone studentCode')
      .populate('course', 'name')
      .populate('session', 'title date startTime endTime mode')
      .sort({ date: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Attendance summary & consecutive absence alerts report
router.get('/report', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { course } = req.query;
    const filter = {};
    if (course) filter.course = course;

    if (req.user.role === 'instructor') {
      const myCourses = await Course.find({ instructors: req.user.id }).select('_id');
      const myIds = myCourses.map(c => String(c._id));
      if (course && !myIds.includes(String(course))) {
        return res.status(403).json({ message: 'Access denied' });
      }
      if (!course) filter.course = { $in: myIds };
    }

    const records = await Attendance.find(filter)
      .populate('student', 'name studentCode')
      .populate('course', 'name')
      .sort({ date: -1 });

    const byStudentCourse = {};
    for (const r of records) {
      if (!r.student || !r.course) continue;
      const key = `${r.student._id}:${r.course._id}`;
      if (!byStudentCourse[key]) {
        byStudentCourse[key] = {
          student: r.student,
          course: r.course,
          total: 0,
          present: 0,
          late: 0,
          absent: 0,
          excused: 0,
          consecutiveAbsences: 0,
          _streakBroken: false
        };
      }
      const entry = byStudentCourse[key];
      entry.total++;
      entry[r.status] = (entry[r.status] || 0) + 1;
      if (!entry._streakBroken) {
        if (r.status === 'absent') entry.consecutiveAbsences++;
        else entry._streakBroken = true;
      }
    }

    const report = Object.values(byStudentCourse).map(({ _streakBroken, ...rest }) => ({
      ...rest,
      percentage: rest.total > 0 ? Math.round(((rest.present + rest.late) / rest.total) * 100) : 0,
      alert: rest.consecutiveAbsences >= 2
    }));

    res.json(report);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Record manual attendance (Admin and assigned Instructor only)
router.post('/', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { student, course, batch, session, date, status, note } = req.body;

    if (req.user.role === 'instructor') {
      const assigned = await Course.findOne({ _id: course, instructors: req.user.id });
      if (!assigned) return res.status(403).json({ message: 'Access denied: not assigned to this course' });
    }

    let attendance;
    if (session) {
      attendance = await Attendance.findOne({ student, session });
    } else {
      const start = new Date(date || Date.now());
      start.setHours(0, 0, 0, 0);
      const end = new Date(date || Date.now());
      end.setHours(23, 59, 59, 999);
      attendance = await Attendance.findOne({ student, course, date: { $gte: start, $lte: end } });
    }

    const isNew = !attendance;
    if (attendance) {
      attendance.status = status;
      attendance.note = note;
      attendance.recordedBy = req.user.id;
      await attendance.save();
    } else {
      attendance = await Attendance.create({
        student,
        course,
        batch: batch || undefined,
        session: session || undefined,
        date: date || new Date(),
        status,
        method: 'manual',
        checkInTime: new Date(),
        recordedBy: req.user.id,
        note
      });
    }

    if (status === 'absent') {
      await createNotification({
        recipient: student,
        title: 'إشعار غياب / Absence Notice',
        message: 'تم تسجيل غيابك في الحصة اليوم.',
        type: 'warning'
      });
      await handleConsecutiveAbsenceAlert(student, course);
    } else if (isNew && (status === 'present' || status === 'late')) {
      const rules = await getGamificationRules();
      const pts = status === 'present' ? rules.attendancePresent : rules.attendanceLate;
      await awardPoints({
        studentId: student,
        points: pts,
        reason: `Attendance (${status})`,
        category: 'attendance',
        referenceId: attendance._id,
        awardedBy: req.user.id
      });
    }

    res.json(attendance);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Student QR Code Check-in (backend-validated)
router.post('/qr-checkin', auth, authorize(['student']), async (req, res) => {
  try {
    const { qrToken } = req.body;
    const payload = verifySignedPayload(qrToken);
    if (!payload || !payload.sid || !payload.exp) {
      return res.status(400).json({ message: 'رمز الحضور غير صالح / Invalid QR token' });
    }

    if (Date.now() > payload.exp) {
      return res.status(400).json({ message: 'انتهت صلاحية رمز الحضور / QR token has expired' });
    }

    const session = await Session.findById(payload.sid);
    if (!session || session.status === 'cancelled') {
      return res.status(404).json({ message: 'الجلسة غير موجودة أو ملغاة / Session not found or cancelled' });
    }

    if (session.attendanceCloseTime && new Date() > new Date(session.attendanceCloseTime)) {
      return res.status(400).json({ message: 'تم إغلاق باب الحضور لهذه الجلسة / Attendance is closed for this session' });
    }

    // Validate enrollment on backend
    const student = await User.findById(req.user.id).select('enrolledCourses');
    const isEnrolledInUser = (student?.enrolledCourses || []).some(c => String(c) === String(session.course));
    const isEnrolledInModel = await Enrollment.findOne({
      student: req.user.id,
      course: session.course,
      status: 'active'
    });

    if (!isEnrolledInUser && !isEnrolledInModel) {
      return res.status(403).json({ message: 'غير مسجل في هذا الكورس / Not enrolled in this course' });
    }

    // Prevent duplicate attendance
    const duplicate = await Attendance.findOne({ student: req.user.id, session: session._id });
    if (duplicate) {
      return res.status(400).json({ message: 'تم تسجيل حضورك مسبقاً لهذه الجلسة / Attendance already recorded for this session' });
    }

    // Determine present vs late (15 min grace after session startTime)
    let status = 'present';
    if (session.startTime && session.date) {
      const [hh, mm] = session.startTime.split(':').map(Number);
      const sessionStart = new Date(session.date);
      sessionStart.setHours(hh || 0, mm || 0, 0, 0);
      if (Date.now() - sessionStart.getTime() > 15 * 60 * 1000) {
        status = 'late';
      }
    }

    const attendance = await Attendance.create({
      student: req.user.id,
      course: session.course,
      batch: session.batch || undefined,
      session: session._id,
      date: session.date || new Date(),
      status,
      method: 'qr',
      checkInTime: new Date(),
      recordedBy: req.user.id
    });

    const rules = await getGamificationRules();
    const pts = status === 'present' ? rules.attendancePresent : rules.attendanceLate;
    await awardPoints({
      studentId: req.user.id,
      points: pts,
      reason: `QR Attendance (${status})`,
      category: 'attendance',
      referenceId: attendance._id
    });

    res.status(201).json({ message: 'تم تسجيل الحضور بنجاح / Attendance recorded', attendance });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
