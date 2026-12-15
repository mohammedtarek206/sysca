const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', index: true },
  trainer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  date: { type: Date, required: true, index: true },
  startTime: { type: String, required: true }, // HH:mm
  endTime: { type: String, required: true },   // HH:mm
  attendanceCloseTime: { type: Date },
  mode: { type: String, enum: ['online', 'offline', 'hybrid'], default: 'offline' },
  location: { type: String },
  hall: { type: mongoose.Schema.Types.ObjectId, ref: 'Hall' },
  meetingLink: { type: String },
  durationHours: { type: Number, default: 2 },
  qrToken: { type: String },
  qrExpiresAt: { type: Date },
  status: { type: String, enum: ['scheduled', 'in_progress', 'completed', 'cancelled'], default: 'scheduled' },
  notes: { type: String }
}, { timestamps: true });

module.exports = mongoose.models.Session || mongoose.model('Session', sessionSchema);
