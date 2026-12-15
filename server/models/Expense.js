const mongoose = require('mongoose');

const ExpenseSchema = new mongoose.Schema({
  title: { type: String, required: true },
  amount: { type: Number, required: true },
  category: {
    type: String,
    enum: ['rent', 'electricity', 'water', 'internet', 'salary', 'trainer_compensation', 'marketing', 'equipment', 'operational', 'maintenance', 'other'],
    default: 'other'
  },
  date: { type: Date, default: Date.now, index: true },
  note: { type: String },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.models.Expense || mongoose.model('Expense', ExpenseSchema);
