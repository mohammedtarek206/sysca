const mongoose = require('mongoose');

const batchSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, unique: true, sparse: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  trainers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  capacity: { type: Number, default: 30, min: 1 },
  mode: { type: String, enum: ['online', 'offline', 'hybrid'], default: 'offline' },
  hall: { type: mongoose.Schema.Types.ObjectId, ref: 'Hall' },
  meetingLink: { type: String },
  startDate: { type: Date },
  endDate: { type: Date },
  schedule: [{
    day: { type: String, enum: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
    startTime: String,
    endTime: String
  }],
  status: { type: String, enum: ['upcoming', 'active', 'completed', 'cancelled'], default: 'active' }
}, { timestamps: true });

module.exports = mongoose.models.Batch || mongoose.model('Batch', batchSchema);
