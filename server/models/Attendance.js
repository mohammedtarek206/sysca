const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' },
  session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', index: true },
  date: { type: Date, default: Date.now, index: true },
  status: { type: String, enum: ['present', 'absent', 'late', 'excused'], required: true },
  method: { type: String, enum: ['manual', 'qr'], default: 'manual' },
  checkInTime: { type: Date, default: Date.now },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  note: { type: String }
}, { timestamps: true });

module.exports = mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema);
