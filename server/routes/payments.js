const express = require('express');
const router = express.Router();
const Payment = require('../models/Payment');
const Installment = require('../models/Installment');
const Enrollment = require('../models/Enrollment');
const Expense = require('../models/Expense');
const Course = require('../models/Course');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');
const { logAudit } = require('../utils/auditLogger');
const { createNotification } = require('../utils/notifications');

function generateReceiptNumber() {
  const year = new Date().getFullYear();
  return `REC-${year}-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
}

// Get all payments (Admin only) or personal payments (Student). Trainers explicitly blocked.
router.get('/', auth, authorize(['admin', 'student']), async (req, res) => {
  try {
    const filter = req.user.role === 'student' ? { student: req.user.id } : {};
    if (req.query.student && req.user.role === 'admin') filter.student = req.query.student;
    if (req.query.course) filter.course = req.query.course;
    if (req.query.status) filter.status = req.query.status;

    const payments = await Payment.find(filter)
      .populate('student', 'name email studentCode phone')
      .populate('course', 'name price')
      .populate('batch', 'name')
      .sort({ date: -1 });
    res.json(payments);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create payment record (Admin only) with duplicate prevention & receipt number
router.post('/', auth, authorize(['admin']), async (req, res) => {
  try {
    const {
      student, course, batch, enrollment, amount, discount = 0, scholarship = 0,
      date, status = 'paid', paymentMethod = 'cash', transactionRef, proofUrl, note, installmentId
    } = req.body;

    if (transactionRef) {
      const dup = await Payment.findOne({ transactionRef: String(transactionRef).trim() });
      if (dup) {
        return res.status(409).json({ message: 'Duplicate transaction reference detected' });
      }
    }

    const payment = new Payment({
      student,
      course: course || undefined,
      batch: batch || undefined,
      enrollment: enrollment || undefined,
      receiptNumber: generateReceiptNumber(),
      amount: Number(amount),
      discount: Number(discount),
      scholarship: Number(scholarship),
      date: date || new Date(),
      status,
      paymentMethod,
      transactionRef: transactionRef ? String(transactionRef).trim() : undefined,
      proofUrl,
      type: 'payment',
      recordedBy: req.user.id,
      note
    });
    await payment.save();

    if (installmentId && status === 'paid') {
      await Installment.findByIdAndUpdate(installmentId, {
        status: 'paid',
        paidAt: new Date(),
        payment: payment._id
      });
    }

    await createNotification({
      recipient: student,
      title: 'إيصال دفع مالي / Payment Receipt',
      message: `تم تسجيل دفعة بقيمة ${payment.amount} ج.م (${payment.receiptNumber})`,
      type: 'success'
    });

    await logAudit({
      action: 'PAYMENT_CREATED',
      targetType: 'Payment',
      targetId: payment._id,
      studentId: student,
      changes: { amount: payment.amount, paymentMethod, status, receiptNumber: payment.receiptNumber },
      req
    });

    const populated = await Payment.findById(payment._id)
      .populate('student', 'name email studentCode phone')
      .populate('course', 'name price');
    res.status(201).json(populated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Reverse or refund a payment (Admin only) — NEVER deletes completed financial history
router.post('/:id/reverse', auth, authorize(['admin']), async (req, res) => {
  try {
    const { reason, type = 'reversal' } = req.body;
    if (!reason) return res.status(400).json({ message: 'Reason is required for reversal/refund' });

    const original = await Payment.findById(req.params.id);
    if (!original) return res.status(404).json({ message: 'Payment not found' });
    if (original.status === 'reversed' || original.type !== 'payment') {
      return res.status(400).json({ message: 'Payment cannot be reversed again' });
    }

    original.status = type === 'refund' ? 'refunded' : 'reversed';
    await original.save();

    const reversal = await Payment.create({
      student: original.student,
      course: original.course,
      batch: original.batch,
      enrollment: original.enrollment,
      receiptNumber: generateReceiptNumber(),
      amount: -Math.abs(original.amount),
      date: new Date(),
      status: 'paid',
      paymentMethod: original.paymentMethod,
      type,
      relatedPayment: original._id,
      reversalReason: reason,
      recordedBy: req.user.id,
      note: `${type.toUpperCase()} for ${original.receiptNumber || original._id}: ${reason}`
    });

    await logAudit({
      action: type === 'refund' ? 'PAYMENT_REFUNDED' : 'PAYMENT_REVERSED',
      targetType: 'Payment',
      targetId: original._id,
      studentId: original.student,
      changes: { originalAmount: original.amount, reversalId: reversal._id },
      reason,
      req
    });

    res.status(201).json({ original, reversal });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update payment status (Admin only, blocks modifying already reversed transactions)
router.put('/:id', auth, authorize(['admin']), async (req, res) => {
  try {
    const existing = await Payment.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Payment not found' });
    if (existing.status === 'reversed' || existing.status === 'refunded') {
      return res.status(400).json({ message: 'Reversed or refunded transactions are immutable' });
    }
    const payment = await Payment.findByIdAndUpdate(req.params.id, req.body, { new: true });
    await logAudit({
      action: 'PAYMENT_UPDATED',
      targetType: 'Payment',
      targetId: payment._id,
      studentId: payment.student,
      changes: req.body,
      req
    });
    res.json(payment);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Installments: List & Create
router.get('/installments', auth, authorize(['admin', 'student']), async (req, res) => {
  try {
    const filter = req.user.role === 'student' ? { student: req.user.id } : {};
    if (req.query.student && req.user.role === 'admin') filter.student = req.query.student;
    const list = await Installment.find(filter)
      .populate('student', 'name studentCode')
      .populate('course', 'name')
      .sort({ dueDate: 1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/installments', auth, authorize(['admin']), async (req, res) => {
  try {
    const { student, course, enrollment, title, amount, dueDate } = req.body;
    const inst = await Installment.create({ student, course, enrollment, title, amount, dueDate });
    await createNotification({
      recipient: student,
      title: 'جدولة قسط جديد / New Installment Scheduled',
      message: `تم جدولة قسط بقيمة ${amount} ج.م يستحق بتاريخ ${new Date(dueDate).toLocaleDateString()}`,
      type: 'info'
    });
    res.status(201).json(inst);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Basic financial stats (backward compatible)
router.get('/stats', auth, authorize(['admin']), async (req, res) => {
  try {
    const payments = await Payment.find({ status: 'paid' });
    const totalRevenue = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
    res.json({ totalRevenue });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Comprehensive Financial Dashboard (Admin only)
router.get('/dashboard', auth, authorize(['admin']), async (req, res) => {
  try {
    const [payments, expenses, enrollments, students, courses, teachers] = await Promise.all([
      Payment.find().populate('course', 'name').populate('batch', 'name'),
      Expense.find(),
      Enrollment.find({ status: { $ne: 'dropped' } }).populate('course', 'price name'),
      User.find({ role: 'student' }).populate('enrolledCourses', 'price'),
      Course.find(),
      User.find({ role: 'instructor' })
    ]);

    const paidPayments = payments.filter(p => p.status === 'paid');
    const collectedRevenue = paidPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);

    // Trainer payouts
    let trainerPayouts = 0;
    for (const t of teachers) {
      trainerPayouts += t.salary || 0;
      const tCourses = courses.filter(c => (c.instructors || []).some(id => String(id) === String(t._id)));
      for (const c of tCourses) {
        const count = students.filter(s => (s.enrolledCourses || []).some(ec => String(ec._id) === String(c._id))).length;
        trainerPayouts += ((c.price || 0) * ((t.commissionRate || 0) / 100)) * count;
      }
    }

    // Total expected receivables
    const totalExpected = enrollments.length > 0
      ? enrollments.reduce((sum, e) => sum + (e.finalFee ?? e.coursePrice ?? e.course?.price ?? 0), 0)
      : students.reduce((sum, s) => sum + (s.enrolledCourses || []).reduce((cs, c) => cs + (c.price || 0), 0), 0);
    const outstandingReceivables = Math.max(0, totalExpected - collectedRevenue);

    // Daily & Monthly revenue
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthStr = now.toISOString().slice(0, 7);
    const dailyRevenue = paidPayments
      .filter(p => new Date(p.date).toISOString().slice(0, 10) === todayStr)
      .reduce((s, p) => s + (p.amount || 0), 0);
    const monthlyRevenue = paidPayments
      .filter(p => new Date(p.date).toISOString().slice(0, 7) === monthStr)
      .reduce((s, p) => s + (p.amount || 0), 0);

    // Revenue by course
    const courseRevMap = {};
    for (const p of paidPayments) {
      const cName = p.course?.name || 'General';
      courseRevMap[cName] = (courseRevMap[cName] || 0) + (p.amount || 0);
    }

    res.json({
      collectedRevenue,
      outstandingReceivables,
      totalExpenses,
      trainerPayouts,
      netCashFlow: collectedRevenue - totalExpenses - trainerPayouts,
      dailyRevenue,
      monthlyRevenue,
      courseRevenue: Object.entries(courseRevMap).map(([name, total]) => ({ name, total }))
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
