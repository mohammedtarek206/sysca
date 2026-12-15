const AuditLog = require('../models/AuditLog');

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'nationalId',
  'nationalIdEncrypted',
  'nationalIdHmac',
  'secret'
]);

function sanitizeChanges(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeChanges);
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(k)) {
      clean[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !(v instanceof Date)) {
      clean[k] = sanitizeChanges(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

async function logAudit({ actor, actorName, actorRole, action, targetType, targetId, studentId, changes, reason, req }) {
  try {
    await AuditLog.create({
      actor: actor || req?.user?.id || undefined,
      actorName: actorName || undefined,
      actorRole: actorRole || req?.user?.role || undefined,
      action,
      targetType,
      targetId: targetId ? String(targetId) : undefined,
      studentId: studentId || undefined,
      changes: sanitizeChanges(changes),
      reason,
      ipAddress: req ? (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '') : undefined,
      userAgent: req ? (req.headers['user-agent'] || '') : undefined,
      timestamp: new Date()
    });
  } catch (err) {
    console.error('Audit log error (non-fatal):', err.message);
  }
}

module.exports = { logAudit, sanitizeChanges };
