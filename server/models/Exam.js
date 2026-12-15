const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  type: { type: String, enum: ['mcq', 'true_false', 'short_answer', 'essay'], required: true },
  prompt: { type: String, required: true },
  options: [{ type: String }], // For MCQ
  correctAnswer: { type: String }, // For MCQ, true_false, short_answer
  points: { type: Number, default: 1 }
}, { _id: true });

const ExamSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' },
  instructor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: Date, required: true },
  durationMinutes: { type: Number, default: 60 },
  maxScore: { type: Number, default: 100 },
  passingScore: { type: Number, default: 50 },
  maxAttempts: { type: Number, default: 1 },
  questions: [questionSchema],
  isPublished: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.models.Exam || mongoose.model('Exam', ExamSchema);
