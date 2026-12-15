const express = require('express');
const router = express.Router();
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const Course = require('../models/Course');
const Batch = require('../models/Batch');
const Enrollment = require('../models/Enrollment');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Certificate = require('../models/Certificate');
const { auth, authorize } = require('../middleware/auth');
const { logAudit } = require('../utils/auditLogger');

// Get audit logs (Admin only)
router.get('/audit-logs', auth, authorize(['admin']), async (req, res) => {
  try {
    const { action, targetType, limit = 100 } = req.query;
    const filter = {};
    if (action) filter.action = action;
    if (targetType) filter.targetType = targetType;

    const logs = await AuditLog.find(filter)
      .populate('actor', 'name role email')
      .sort({ timestamp: -1 })
      .limit(Math.min(500, Number(limit) || 100));
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Safe data backup export (Admin only - excludes passwords & raw encrypted national IDs)
router.get('/backup', auth, authorize(['admin']), async (req, res) => {
  try {
    const [users, courses, batches, enrollments, payments, expenses, certificates] = await Promise.all([
      User.find().select('-password -nationalIdEncrypted -nationalIdHmac'),
      Course.find(),
      Batch.find(),
      Enrollment.find(),
      Payment.find(),
      Expense.find(),
      Certificate.find()
    ]);

    await logAudit({
      action: 'DATA_BACKUP_EXPORTED',
      targetType: 'System',
      changes: { usersCount: users.length, coursesCount: courses.length },
      req
    });

    res.json({
      exportedAt: new Date().toISOString(),
      collections: { users, courses, batches, enrollments, payments, expenses, certificates }
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
