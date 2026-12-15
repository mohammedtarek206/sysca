const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String },
  price: { type: Number, required: true },
  duration: { type: String, required: true }, // e.g., "3 Months"
  trainingHours: { type: Number, default: 0 },
  level: { type: String, enum: ['beginner', 'intermediate', 'advanced', 'all'], default: 'all' },
  mode: { type: String, enum: ['online', 'offline', 'hybrid'], default: 'offline' },
  startDate: { type: Date },
  endDate: { type: Date },
  meetingLink: { type: String },
  schedule: [{
    day: { type: String, enum: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
    startTime: String, // e.g., "14:00"
    endTime: String    // e.g., "16:00"
  }],
  instructors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  hall: { type: mongoose.Schema.Types.ObjectId, ref: 'Hall' },
  status: { type: String, enum: ['active', 'archived', 'draft'], default: 'active' }
}, { timestamps: true });

module.exports = mongoose.models.Course || mongoose.model('Course', courseSchema);
