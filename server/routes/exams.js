const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const Exam = require('../models/Exam');
const Result = require('../models/Result');
const Course = require('../models/Course');
const User = require('../models/User');
const { createNotification } = require('../utils/notifications');
const { awardPoints, getGamificationRules } = require('../utils/gamification');

// Create an exam (Admin/Instructor)
router.post('/', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const {
      title, description, course, batch, date, durationMinutes,
      maxScore, passingScore, maxAttempts, questions, isPublished
    } = req.body;

    if (req.user.role === 'instructor') {
      const assigned = await Course.findOne({ _id: course, instructors: req.user.id });
      if (!assigned) return res.status(403).json({ message: 'Access denied: not assigned to this course' });
    }

    const computedMax = Array.isArray(questions) && questions.length > 0
      ? questions.reduce((s, q) => s + (Number(q.points) || 1), 0)
      : (maxScore || 100);

    const newExam = new Exam({
      title,
      description,
      course,
      batch: batch || undefined,
      instructor: req.user.id,
      date,
      durationMinutes: durationMinutes || 60,
      maxScore: maxScore || computedMax,
      passingScore: passingScore || Math.round((maxScore || computedMax) * 0.5),
      maxAttempts: maxAttempts || 1,
      questions: questions || [],
      isPublished: isPublished !== undefined ? isPublished : true
    });
    const exam = await newExam.save();
    res.status(201).json(exam);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get all exams (role-scoped)
router.get('/', auth, async (req, res) => {
  try {
    const { course } = req.query;
    const filter = course ? { course } : {};

    if (req.user.role === 'student') {
      const student = await User.findById(req.user.id).select('enrolledCourses');
      filter.course = course ? course : { $in: student?.enrolledCourses || [] };
      filter.isPublished = true;
    } else if (req.user.role === 'instructor') {
      const myCourses = await Course.find({ instructors: req.user.id }).select('_id');
      if (!course) filter.course = { $in: myCourses.map(c => c._id) };
    }

    const exams = await Exam.find(filter)
      .populate('course', 'name')
      .populate('instructor', 'name')
      .sort({ date: -1 });

    // Hide correct answers from students
    if (req.user.role === 'student') {
      const sanitized = exams.map(ex => {
        const obj = ex.toObject();
        if (Array.isArray(obj.questions)) {
          obj.questions = obj.questions.map(({ correctAnswer, ...rest }) => rest);
        }
        return obj;
      });
      return res.json(sanitized);
    }

    res.json(exams);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Student submits an exam attempt (auto-grades objective questions, flags essays for manual grading)
router.post('/:id/attempt', auth, authorize(['student']), async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);
    if (!exam) return res.status(404).json({ message: 'Exam not found' });

    const student = await User.findById(req.user.id).select('enrolledCourses');
    const enrolled = (student?.enrolledCourses || []).some(c => String(c) === String(exam.course));
    if (!enrolled) {
      return res.status(403).json({ message: 'Not enrolled in this course' });
    }

    const previousAttempts = await Result.countDocuments({ exam: exam._id, student: req.user.id });
    if (previousAttempts >= (exam.maxAttempts || 1)) {
      return res.status(400).json({ message: 'Maximum exam attempts reached' });
    }

    const { answers = [] } = req.body; // [{ questionId, answer }]
    const answerMap = new Map(answers.map(a => [String(a.questionId), a.answer]));

    let totalScore = 0;
    let hasManual = false;
    const gradedAnswers = (exam.questions || []).map(q => {
      const given = String(answerMap.get(String(q._id)) || '').trim();
      const pts = Number(q.points) || 1;
      if (q.type === 'essay') {
        hasManual = true;
        return { questionId: q._id, answer: given, isCorrect: null, pointsAwarded: 0, needsManualGrading: true };
      }
      if (q.type === 'short_answer' && !q.correctAnswer) {
        hasManual = true;
        return { questionId: q._id, answer: given, isCorrect: null, pointsAwarded: 0, needsManualGrading: true };
      }
      const isCorrect = given.toLowerCase() === String(q.correctAnswer || '').trim().toLowerCase();
      const awarded = isCorrect ? pts : 0;
      totalScore += awarded;
      return { questionId: q._id, answer: given, isCorrect, pointsAwarded: awarded, needsManualGrading: false };
    });

    const passed = totalScore >= (exam.passingScore || 50);
    const result = await Result.create({
      exam: exam._id,
      student: req.user.id,
      attemptNumber: previousAttempts + 1,
      answers: gradedAnswers,
      score: totalScore,
      maxScore: exam.maxScore,
      passed,
      gradingStatus: hasManual ? 'pending_manual' : 'auto_graded',
      submittedAt: new Date()
    });

    if (!hasManual) {
      await createNotification({
        recipient: req.user.id,
        title: 'نتيجة امتحان / Exam Result',
        message: `حصلت على ${totalScore}/${exam.maxScore} في امتحان "${exam.title}"`,
        type: passed ? 'success' : 'info'
      });
      if (passed) {
        const rules = await getGamificationRules();
        await awardPoints({
          studentId: req.user.id,
          points: rules.examPassed,
          reason: `Passed exam: ${exam.title}`,
          category: 'exam',
          referenceId: result._id
        });
      }
    }

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Get results for a specific exam (Students only see their own)
router.get('/:id/results', auth, async (req, res) => {
  try {
    const filter = { exam: req.params.id };
    if (req.user.role === 'student') {
      filter.student = req.user.id;
    }
    const results = await Result.find(filter)
      .populate('student', 'name email studentCode')
      .sort({ createdAt: -1 });
    res.json(results);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Manual grading of a student attempt (Admin/Instructor)
router.put('/:id/results/:resultId/grade', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { score, note, manualAwards } = req.body;
    const exam = await Exam.findById(req.params.id);
    const result = await Result.findById(req.params.resultId);
    if (!exam || !result) return res.status(404).json({ message: 'Exam or result not found' });

    if (Array.isArray(manualAwards)) {
      const awardMap = new Map(manualAwards.map(a => [String(a.questionId), Number(a.pointsAwarded) || 0]));
      result.answers = result.answers.map(a => {
        if (awardMap.has(String(a.questionId))) {
          a.pointsAwarded = awardMap.get(String(a.questionId));
          a.needsManualGrading = false;
        }
        return a;
      });
      result.score = result.answers.reduce((s, a) => s + (a.pointsAwarded || 0), 0);
    } else if (score !== undefined) {
      result.score = Number(score);
    }

    result.passed = result.score >= (exam.passingScore || 50);
    result.gradingStatus = 'graded';
    if (note !== undefined) result.note = note;
    await result.save();

    await createNotification({
      recipient: result.student,
      title: 'تم تصحيح الامتحان / Exam Graded',
      message: `درجتك النهائية في "${exam.title}": ${result.score}/${exam.maxScore}`,
      type: result.passed ? 'success' : 'info'
    });

    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Submit/Update bulk results for an exam (Admin/Instructor - backward compatible)
router.post('/:id/results', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { formData } = req.body; // Array of { studentId, score, note }
    const exam = await Exam.findById(req.params.id);

    const results = await Promise.all(formData.map(async (item) => {
      const score = Number(item.score || 0);
      const passed = score >= (exam?.passingScore || 50);
      const resDoc = await Result.findOneAndUpdate(
        { exam: req.params.id, student: item.studentId },
        { score, maxScore: exam?.maxScore || 100, passed, gradingStatus: 'graded', note: item.note },
        { upsert: true, new: true }
      );
      await createNotification({
        recipient: item.studentId,
        title: 'نتيجة امتحان / Exam Result',
        message: `تم رصد درجتك في "${exam?.title || 'Exam'}": ${score}/${exam?.maxScore || 100}`,
        type: passed ? 'success' : 'info'
      });
      return resDoc;
    }));

    res.json(results);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Exam performance analytics (Admin/Instructor)
router.get('/:id/analytics', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);
    if (!exam) return res.status(404).json({ message: 'Exam not found' });
    const results = await Result.find({ exam: req.params.id });
    const count = results.length;
    const avgScore = count > 0 ? Math.round((results.reduce((s, r) => s + r.score, 0) / count) * 10) / 10 : 0;
    const passCount = results.filter(r => r.passed || r.score >= (exam.passingScore || 50)).length;
    const highest = count > 0 ? Math.max(...results.map(r => r.score)) : 0;
    const lowest = count > 0 ? Math.min(...results.map(r => r.score)) : 0;

    res.json({
      attempts: count,
      averageScore: avgScore,
      passRate: count > 0 ? Math.round((passCount / count) * 100) : 0,
      highestScore: highest,
      lowestScore: lowest
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Delete exam and its results (Admin only)
router.delete('/:id', auth, authorize(['admin']), async (req, res) => {
  try {
    await Exam.findByIdAndDelete(req.params.id);
    await Result.deleteMany({ exam: req.params.id });
    res.json({ message: 'Exam and results deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
