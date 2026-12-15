const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const Certificate = require('../models/Certificate');
const Attendance = require('../models/Attendance');
const Enrollment = require('../models/Enrollment');
const SystemConfig = require('../models/SystemConfig');
const { logAudit } = require('../utils/auditLogger');
const { createNotification } = require('../utils/notifications');
const { awardPoints, getGamificationRules } = require('../utils/gamification');

const DEFAULT_CERT_RULES = {
  minAttendancePercentage: 70,
  requireCompletedEnrollment: false
};

// Public Certificate Verification Endpoint
router.get('/verify/:certificateId', async (req, res) => {
  try {
    const cert = await Certificate.findOne({ certificateId: req.params.certificateId })
      .populate('student', 'name studentCode')
      .populate('course', 'name duration');
    if (!cert) {
      return res.status(404).json({ valid: false, message: 'Certificate not found' });
    }
    res.json({
      valid: cert.status !== 'revoked',
      certificate: {
        certificateId: cert.certificateId,
        studentName: cert.student?.name,
        studentCode: cert.student?.studentCode,
        courseName: cert.course?.name,
        grade: cert.grade,
        issueDate: cert.issueDate,
        completionDate: cert.completionDate,
        status: cert.status,
        revocationReason: cert.revocationReason
      }
    });
  } catch (err) {
    res.status(500).json({ valid: false, message: err.message });
  }
});

// Get/Update eligibility rules (Admin)
router.get('/rules', auth, authorize(['admin']), async (req, res) => {
  try {
    const cfg = await SystemConfig.findOne({ key: 'certificate_rules' });
    res.json({ ...DEFAULT_CERT_RULES, ...(cfg?.value || {}) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/rules', auth, authorize(['admin']), async (req, res) => {
  try {
    const cfg = await SystemConfig.findOneAndUpdate(
      { key: 'certificate_rules' },
      { value: { ...DEFAULT_CERT_RULES, ...req.body } },
      { upsert: true, new: true }
    );
    res.json(cfg.value);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Issue a certificate (Admin only)
router.post('/', auth, authorize(['admin']), async (req, res) => {
  try {
    const { studentId, courseId, grade, completionDate, force } = req.body;

    const existing = await Certificate.findOne({ student: studentId, course: courseId, status: { $ne: 'revoked' } });
    if (existing) return res.status(400).json({ message: 'Certificate already issued for this course' });

    if (!force) {
      const cfg = await SystemConfig.findOne({ key: 'certificate_rules' });
      const rules = { ...DEFAULT_CERT_RULES, ...(cfg?.value || {}) };
      const att = await Attendance.find({ student: studentId, course: courseId });
      if (att.length > 0) {
        const present = att.filter(a => a.status === 'present' || a.status === 'late').length;
        const pct = Math.round((present / att.length) * 100);
        if (pct < rules.minAttendancePercentage) {
          return res.status(400).json({
            message: `Student attendance (${pct}%) is below minimum required (${rules.minAttendancePercentage}%). Use force override if intended.`
          });
        }
      }
    }

    const certificateId = 'CERT-' + new Date().getFullYear() + '-' + Math.random().toString(36).substring(2, 8).toUpperCase();

    const newCert = new Certificate({
      student: studentId,
      course: courseId,
      certificateId,
      grade,
      completionDate: completionDate || new Date(),
      issuedBy: req.user.id,
      status: 'active'
    });

    await newCert.save();

    // Mark enrollment as completed if active
    await Enrollment.updateMany(
      { student: studentId, course: courseId, status: 'active' },
      { status: 'completed', completionDate: completionDate || new Date() }
    );

    await createNotification({
      recipient: studentId,
      title: 'تهانينا! صدرت شهادتك / Certificate Issued',
      message: `تم إصدار شهادة إتمام الكورس برقم ${certificateId}`,
      type: 'success'
    });

    const rules = await getGamificationRules();
    await awardPoints({
      studentId,
      points: rules.courseCompleted,
      reason: `Course completed (${certificateId})`,
      category: 'course_completion',
      referenceId: newCert._id,
      awardedBy: req.user.id
    });

    await logAudit({
      action: 'CERTIFICATE_ISSUED',
      targetType: 'Certificate',
      targetId: newCert._id,
      studentId,
      changes: { certificateId, courseId, grade },
      req
    });

    res.status(201).json(newCert);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Revoke a certificate (Admin only)
router.put('/:id/revoke', auth, authorize(['admin']), async (req, res) => {
  try {
    const { reason } = req.body;
    const cert = await Certificate.findByIdAndUpdate(
      req.params.id,
      { status: 'revoked', revokedAt: new Date(), revocationReason: reason || 'Revoked by administrator' },
      { new: true }
    );
    if (!cert) return res.status(404).json({ message: 'Certificate not found' });

    await logAudit({
      action: 'CERTIFICATE_REVOKED',
      targetType: 'Certificate',
      targetId: cert._id,
      studentId: cert.student,
      reason,
      req
    });

    res.json(cert);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Get certificates for current user (or all if admin)
router.get('/', auth, async (req, res) => {
  try {
    let query = {};
    if (req.user.role !== 'admin') {
      query = { student: req.user.id };
    }

    const certificates = await Certificate.find(query)
      .populate('student', 'name studentCode')
      .populate('course', 'name duration')
      .sort({ issueDate: -1 });
    res.json(certificates);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
