const express = require('express');
const router = express.Router();
const Batch = require('../models/Batch');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { auth, authorize } = require('../middleware/auth');
const { logAudit } = require('../utils/auditLogger');
const { createBulkNotifications } = require('../utils/notifications');

// Get all batches (filtered by course, trainer, or student's enrolled batches)
router.get('/', auth, async (req, res) => {
  try {
    const { course, status } = req.query;
    const filter = {};
    if (course) filter.course = course;
    if (status) filter.status = status;

    if (req.user.role === 'instructor') {
      const myCourses = await Course.find({ instructors: req.user.id }).select('_id');
      filter.$or = [{ trainers: req.user.id }, { course: { $in: myCourses.map(c => c._id) } }];
    } else if (req.user.role === 'student') {
      const enrollments = await Enrollment.find({ student: req.user.id, batch: { $ne: null } }).select('batch');
      filter._id = { $in: enrollments.map(e => e.batch) };
    }

    const batches = await Batch.find(filter)
      .populate('course', 'name price duration mode')
      .populate('trainers', 'name email phone')
      .populate('hall', 'name capacity')
      .sort({ createdAt: -1 });

    // Attach active enrollment count for capacity tracking
    const counts = await Enrollment.aggregate([
      { $match: { batch: { $in: batches.map(b => b._id) }, status: 'active' } },
      { $group: { _id: '$batch', count: { $sum: 1 } } }
    ]);
    const countMap = Object.fromEntries(counts.map(c => [String(c._id), c.count]));

    const enriched = batches.map(b => ({
      ...b.toObject(),
      enrolledCount: countMap[String(b._id)] || 0
    }));

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create batch (Admin only)
router.post('/', auth, authorize(['admin']), async (req, res) => {
  try {
    const { name, course, trainers, capacity, mode, hall, meetingLink, startDate, endDate, schedule, status } = req.body;
    const code = `BTH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const batch = await Batch.create({
      name, code, course, trainers, capacity, mode, hall: hall || undefined,
      meetingLink, startDate, endDate, schedule, status: status || 'active'
    });

    if (trainers && trainers.length > 0) {
      await createBulkNotifications(trainers, {
        title: 'تم إسناد دفعة جديدة / New Batch Assigned',
        message: `تم إسنادك لتدريس الدفعة: ${name}`,
        type: 'info'
      });
    }

    await logAudit({
      action: 'BATCH_CREATED',
      targetType: 'Batch',
      targetId: batch._id,
      changes: { name, course, mode, capacity },
      req
    });

    res.status(201).json(batch);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update batch (Admin only)
router.put('/:id', auth, authorize(['admin']), async (req, res) => {
  try {
    const updated = await Batch.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ message: 'Batch not found' });
    await logAudit({
      action: 'BATCH_UPDATED',
      targetType: 'Batch',
      targetId: updated._id,
      changes: req.body,
      req
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Enroll student into a specific batch (with capacity check & historical preservation)
router.post('/:id/enroll', auth, authorize(['admin']), async (req, res) => {
  try {
    const { studentId, discount = 0, scholarship = 0 } = req.body;
    const batch = await Batch.findById(req.params.id).populate('course');
    if (!batch) return res.status(404).json({ message: 'Batch not found' });

    const activeCount = await Enrollment.countDocuments({ batch: batch._id, status: 'active' });
    if (activeCount >= batch.capacity) {
      return res.status(400).json({ message: 'Batch capacity reached' });
    }

    const existing = await Enrollment.findOne({ student: studentId, batch: batch._id, status: 'active' });
    if (existing) {
      return res.status(400).json({ message: 'Student is already enrolled in this batch' });
    }

    const coursePrice = batch.course?.price || 0;
    const finalFee = Math.max(0, coursePrice - Number(discount) - Number(scholarship));

    const enrollment = await Enrollment.create({
      student: studentId,
      course: batch.course._id,
      batch: batch._id,
      enrollmentDate: new Date(),
      actualStartDate: batch.startDate || new Date(),
      status: 'active',
      coursePrice,
      discount: Number(discount),
      scholarship: Number(scholarship),
      finalFee
    });

    const User = require('../models/User');
    await User.findByIdAndUpdate(studentId, { $addToSet: { enrolledCourses: batch.course._id } });

    await createBulkNotifications([studentId, ...(batch.trainers || [])], {
      title: 'تسجيل جديد في دفعة / New Batch Enrollment',
      message: `تم تسجيل الطالب في دفعة ${batch.name} (${batch.course.name})`,
      type: 'info'
    });

    res.status(201).json(enrollment);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Delete batch (Admin only)
router.delete('/:id', auth, authorize(['admin']), async (req, res) => {
  try {
    await Batch.findByIdAndDelete(req.params.id);
    res.json({ message: 'Batch deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
