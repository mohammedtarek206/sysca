const User = require('../models/User');
const PointTransaction = require('../models/PointTransaction');
const SystemConfig = require('../models/SystemConfig');

const DEFAULT_RULES = {
  enabled: true,
  attendancePresent: 10,
  attendanceLate: 5,
  assignmentSubmitted: 15,
  examPassed: 25,
  courseCompleted: 50,
  pointsPerLevel: 100
};

async function getGamificationRules() {
  try {
    const cfg = await SystemConfig.findOne({ key: 'gamification_rules' });
    return { ...DEFAULT_RULES, ...(cfg?.value || {}) };
  } catch {
    return DEFAULT_RULES;
  }
}

async function awardPoints({ studentId, points, reason, category = 'manual', referenceId, awardedBy }) {
  if (!studentId || !points) return null;
  try {
    const rules = await getGamificationRules();
    if (!rules.enabled && category !== 'manual') return null;

    const tx = await PointTransaction.create({
      student: studentId,
      points,
      reason,
      category,
      referenceId: referenceId ? String(referenceId) : undefined,
      awardedBy
    });

    const user = await User.findById(studentId);
    if (user) {
      user.points = Math.max(0, (user.points || 0) + points);
      const perLevel = rules.pointsPerLevel || 100;
      user.level = Math.floor(user.points / perLevel) + 1;

      const badges = new Set(user.badges || []);
      if (user.points >= 50) badges.add('Rising Star');
      if (user.points >= 200) badges.add('Dedicated Learner');
      if (user.points >= 500) badges.add('Academy Champion');
      if (category === 'course_completion') badges.add('Course Finisher');
      user.badges = Array.from(badges);
      await user.save();
    }
    return tx;
  } catch (err) {
    console.error('Gamification error (non-fatal):', err.message);
    return null;
  }
}

module.exports = { DEFAULT_RULES, getGamificationRules, awardPoints };
