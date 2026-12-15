const express = require('express');
const router = express.Router();
const Session = require('../models/Session');
const Course = require('../models/Course');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');
const { signPayload } = require('../utils/security');
const { createBulkNotifications } = require('../utils/notifications');
const { logAudit } = require('../utils/auditLogger');

// Get sessions (filtered by role, course, batch)
router.get('/', auth, async (req, res) => {
  try {
    const { course, batch, status } = req.query;
    const filter = {};
    if (course) filter.course = course;
    if (batch) filter.batch = batch;
    if (status) filter.status = status;

    if (req.user.role === 'student') {
      const student = await User.findById(req.user.id).select('enrolledCourses');
      filter.course = { $in: student?.enrolledCourses || [] };
    } else if (req.user.role === 'instructor') {
      const myCourses = await Course.find({ instructors: req.user.id }).select('_id');
      filter.$or = [{ trainer: req.user.id }, { course: { $in: myCourses.map(c => c._id) } }];
    }

    const sessions = await Session.find(filter)
      .populate('course', 'name mode')
      .populate('batch', 'name code')
      .populate('trainer', 'name')
      .populate('hall', 'name')
      .sort({ date: -1 });
    res.json(sessions);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create session (Admin or assigned Trainer)
router.post('/', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const {
      title, course, batch, trainer, date, startTime, endTime,
      attendanceCloseTime, mode, location, hall, meetingLink, durationHours, notes
    } = req.body;

    if (req.user.role === 'instructor') {
      const assigned = await Course.findOne({ _id: course, instructors: req.user.id });
      if (!assigned) return res.status(403).json({ message: 'Access denied: not assigned to this course' });
    }

    const session = await Session.create({
      title,
      course,
      batch: batch || undefined,
      trainer: trainer || req.user.id,
      date,
      startTime,
      endTime,
      attendanceCloseTime: attendanceCloseTime || undefined,
      mode: mode || 'offline',
      location,
      hall: hall || undefined,
      meetingLink,
      durationHours: durationHours || 2,
      notes
    });

    // Notify enrolled students
    const enrolledStudents = await User.find({ role: 'student', enrolledCourses: course }).select('_id');
    await createBulkNotifications(enrolledStudents.map(s => s._id), {
      title: 'جلسة تدريبية جديدة / New Training Session',
      message: `تم جدولة جلسة "${title}" بتاريخ ${new Date(date).toLocaleDateString()} (${startTime} - ${endTime})`,
      type: 'info'
    });

    await logAudit({
      action: 'SESSION_CREATED',
      targetType: 'Session',
      targetId: session._id,
      changes: { title, course, mode, date },
      req
    });

    res.status(201).json(session);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Generate time-limited QR token for a session (Admin or Trainer)
router.post('/:id/qr', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { ttlMinutes = 15 } = req.body;
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ message: 'Session not found' });

    if (req.user.role === 'instructor') {
      const assigned = await Course.findOne({ _id: session.course, instructors: req.user.id });
      if (!assigned && String(session.trainer) !== req.user.id) {
        return res.status(403).json({ message: 'Access denied' });
      }
    }

    const expiresAt = new Date(Date.now() + Number(ttlMinutes) * 60 * 1000);
    const token = signPayload({
      sid: String(session._id),
      cid: String(session.course),
      exp: expiresAt.getTime()
    });

    session.qrToken = token;
    session.qrExpiresAt = expiresAt;
    await session.save();

    res.json({ qrToken: token, expiresAt, sessionId: session._id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update session status (including cancellation with notifications)
router.put('/:id', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const session = await Session.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!session) return res.status(404).json({ message: 'Session not found' });

    if (req.body.status === 'cancelled') {
      const enrolledStudents = await User.find({ role: 'student', enrolledCourses: session.course }).select('_id');
      await createBulkNotifications(enrolledStudents.map(s => s._id), {
        title: 'إلغاء جلسة / Session Cancelled',
        message: `تم إلغاء الجلسة "${session.title}" المقررة بتاريخ ${new Date(session.date).toLocaleDateString()}`,
        type: 'warning'
      });
    }

    res.json(session);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
