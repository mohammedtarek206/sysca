const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  actorName: { type: String },
  actorRole: { type: String },
  action: { type: String, required: true, index: true },
  targetType: { type: String, required: true },
  targetId: { type: String },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  changes: { type: mongoose.Schema.Types.Mixed },
  reason: { type: String },
  ipAddress: { type: String },
  userAgent: { type: String },
  timestamp: { type: Date, default: Date.now, index: true }
});

module.exports = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
