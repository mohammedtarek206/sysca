const express = require('express');
const router = express.Router();
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const Course = require('../models/Course');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');
const { createNotification, createBulkNotifications } = require('../utils/notifications');
const { awardPoints, getGamificationRules } = require('../utils/gamification');

// List assignments (role-scoped)
router.get('/', auth, async (req, res) => {
  try {
    const { course } = req.query;
    const filter = {};
    if (course) filter.course = course;

    if (req.user.role === 'student') {
      const student = await User.findById(req.user.id).select('enrolledCourses');
      filter.course = course ? course : { $in: student?.enrolledCourses || [] };
    } else if (req.user.role === 'instructor') {
      const myCourses = await Course.find({ instructors: req.user.id }).select('_id');
      if (!course) filter.course = { $in: myCourses.map(c => c._id) };
    }

    const assignments = await Assignment.find(filter)
      .populate('course', 'name')
      .populate('instructor', 'name')
      .sort({ deadline: -1 });

    // If student, attach their submission status
    if (req.user.role === 'student') {
      const subs = await Submission.find({
        student: req.user.id,
        assignment: { $in: assignments.map(a => a._id) }
      });
      const subMap = new Map(subs.map(s => [String(s.assignment), s]));
      return res.json(assignments.map(a => ({
        ...a.toObject(),
        mySubmission: subMap.get(String(a._id)) || null
      })));
    }

    res.json(assignments);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create assignment (Admin/Instructor)
router.post('/', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { title, description, course, batch, deadline, maxScore, attachmentUrl } = req.body;
    if (req.user.role === 'instructor') {
      const assigned = await Course.findOne({ _id: course, instructors: req.user.id });
      if (!assigned) return res.status(403).json({ message: 'Access denied: not assigned to this course' });
    }

    const assignment = await Assignment.create({
      title,
      description,
      course,
      batch: batch || undefined,
      instructor: req.user.id,
      deadline,
      maxScore: maxScore || 100,
      attachmentUrl
    });

    const students = await User.find({ role: 'student', enrolledCourses: course }).select('_id');
    await createBulkNotifications(students.map(s => s._id), {
      title: 'واجب جديد / New Assignment',
      message: `تم إضافة واجب "${title}" - آخر موعد للتسليم: ${new Date(deadline).toLocaleDateString()}`,
      type: 'info'
    });

    res.status(201).json(assignment);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Student submits an assignment
router.post('/:id/submit', auth, authorize(['student']), async (req, res) => {
  try {
    const { fileUrl, projectLink, notes } = req.body;
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) return res.status(404).json({ message: 'Assignment not found' });

    const student = await User.findById(req.user.id).select('enrolledCourses name');
    const isEnrolled = (student?.enrolledCourses || []).some(c => String(c) === String(assignment.course));
    if (!isEnrolled) return res.status(403).json({ message: 'Not enrolled in this course' });

    const isLate = new Date() > new Date(assignment.deadline);
    const submission = await Submission.findOneAndUpdate(
      { assignment: assignment._id, student: req.user.id },
      {
        fileUrl,
        projectLink,
        notes,
        submittedAt: new Date(),
        status: isLate ? 'late' : 'submitted'
      },
      { upsert: true, new: true }
    );

    await createNotification({
      recipient: assignment.instructor,
      title: 'تسليم واجب جديد / Assignment Submitted',
      message: `قام الطالب ${student.name} بتسليم واجب "${assignment.title}"`,
      type: 'info'
    });

    const rules = await getGamificationRules();
    await awardPoints({
      studentId: req.user.id,
      points: rules.assignmentSubmitted,
      reason: `Submitted assignment: ${assignment.title}`,
      category: 'assignment',
      referenceId: submission._id
    });

    res.status(201).json(submission);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// List submissions for an assignment (Admin/Instructor)
router.get('/:id/submissions', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const subs = await Submission.find({ assignment: req.params.id })
      .populate('student', 'name studentCode email')
      .sort({ submittedAt: -1 });
    res.json(subs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Grade a submission (Admin/Instructor)
router.put('/submissions/:subId/grade', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { score, feedback } = req.body;
    const sub = await Submission.findByIdAndUpdate(
      req.params.subId,
      {
        score: Number(score),
        feedback,
        gradedBy: req.user.id,
        gradedAt: new Date(),
        status: 'graded'
      },
      { new: true }
    ).populate('assignment', 'title maxScore');

    if (!sub) return res.status(404).json({ message: 'Submission not found' });

    await createNotification({
      recipient: sub.student,
      title: 'تم تقييم الواجب / Assignment Graded',
      message: `حصلت على ${sub.score}/${sub.assignment?.maxScore || 100} في "${sub.assignment?.title}"`,
      type: 'success'
    });

    res.json(sub);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
