const mongoose = require('mongoose');

const CertificateSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' },
  issueDate: { type: Date, default: Date.now },
  completionDate: { type: Date },
  certificateId: { type: String, unique: true, required: true },
  grade: { type: String },
  status: { type: String, enum: ['active', 'revoked'], default: 'active' },
  revokedAt: { type: Date },
  revocationReason: { type: String },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.models.Certificate || mongoose.model('Certificate', CertificateSchema);
