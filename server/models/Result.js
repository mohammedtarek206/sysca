const mongoose = require('mongoose');

const ResultSchema = new mongoose.Schema({
  exam: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  attemptNumber: { type: Number, default: 1 },
  answers: [{
    questionId: { type: mongoose.Schema.Types.ObjectId },
    answer: { type: String },
    isCorrect: { type: Boolean },
    pointsAwarded: { type: Number, default: 0 },
    needsManualGrading: { type: Boolean, default: false }
  }],
  score: { type: Number, required: true, default: 0 },
  maxScore: { type: Number, default: 100 },
  passed: { type: Boolean, default: false },
  gradingStatus: { type: String, enum: ['auto_graded', 'pending_manual', 'graded'], default: 'graded' },
  submittedAt: { type: Date, default: Date.now },
  note: { type: String },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.models.Result || mongoose.model('Result', ResultSchema);
