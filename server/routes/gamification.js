const express = require('express');
const router = express.Router();
const User = require('../models/User');
const PointTransaction = require('../models/PointTransaction');
const SystemConfig = require('../models/SystemConfig');
const { auth, authorize } = require('../middleware/auth');
const { DEFAULT_RULES, getGamificationRules, awardPoints } = require('../utils/gamification');

// Get leaderboard (top students by points)
router.get('/leaderboard', auth, async (req, res) => {
  try {
    const leaders = await User.find({ role: 'student', studentStatus: 'active' })
      .select('name studentCode points level badges profileImage')
      .sort({ points: -1 })
      .limit(20);
    res.json(leaders);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get points history (self or admin)
router.get('/history/:studentId', auth, async (req, res) => {
  try {
    if (req.user.role === 'student' && req.user.id !== req.params.studentId) {
      return res.status(403).json({ message: 'Access denied' });
    }
    const txs = await PointTransaction.find({ student: req.params.studentId })
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(txs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get/Update configurable gamification rules
router.get('/rules', auth, async (req, res) => {
  const rules = await getGamificationRules();
  res.json(rules);
});

router.put('/rules', auth, authorize(['admin']), async (req, res) => {
  try {
    const cfg = await SystemConfig.findOneAndUpdate(
      { key: 'gamification_rules' },
      { value: { ...DEFAULT_RULES, ...req.body } },
      { upsert: true, new: true }
    );
    res.json(cfg.value);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Manual point award (Admin only)
router.post('/award', auth, authorize(['admin']), async (req, res) => {
  try {
    const { studentId, points, reason } = req.body;
    const tx = await awardPoints({
      studentId,
      points: Number(points),
      reason: reason || 'Admin award',
      category: 'manual',
      awardedBy: req.user.id
    });
    res.status(201).json(tx);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
