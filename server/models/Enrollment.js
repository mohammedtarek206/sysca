const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', index: true },
  enrollmentDate: { type: Date, default: Date.now },
  actualStartDate: { type: Date },
  completionDate: { type: Date },
  status: {
    type: String,
    enum: ['active', 'completed', 'dropped', 'transferred', 'suspended'],
    default: 'active'
  },
  coursePrice: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  scholarship: { type: Number, default: 0 },
  finalFee: { type: Number, default: 0 },
  notes: { type: String },
  transferredFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' }
}, { timestamps: true });

enrollmentSchema.index({ student: 1, course: 1, batch: 1 });

module.exports = mongoose.models.Enrollment || mongoose.model('Enrollment', enrollmentSchema);
