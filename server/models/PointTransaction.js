const mongoose = require('mongoose');

const pointTransactionSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  points: { type: Number, required: true },
  reason: { type: String, required: true },
  category: {
    type: String,
    enum: ['attendance', 'assignment', 'exam', 'course_completion', 'manual', 'badge'],
    default: 'manual'
  },
  referenceId: { type: String },
  awardedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.models.PointTransaction || mongoose.model('PointTransaction', pointTransactionSchema);
