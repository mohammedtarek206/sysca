const crypto = require('crypto');

const ALGO = 'aes-256-gcm';

function getEncryptionKey() {
  const raw = process.env.NATIONAL_ID_ENC_KEY || process.env.JWT_SECRET || 'sysca-default-dev-encryption-key-32b';
  return crypto.createHash('sha256').update(String(raw)).digest();
}

function getHmacSecret() {
  return process.env.NATIONAL_ID_HMAC_KEY || process.env.JWT_SECRET || 'sysca-default-dev-hmac-key';
}

/**
 * Encrypt sensitive text (e.g. National ID) using AES-256-GCM.
 */
function encryptSensitive(plainText) {
  if (!plainText) return null;
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypt AES-256-GCM payload.
 */
function decryptSensitive(cipherText) {
  if (!cipherText || !String(cipherText).includes(':')) return null;
  const parts = String(cipherText).split(':');
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, encHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encHex, 'hex')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

/**
 * Deterministic HMAC-SHA256 fingerprint for duplicate detection without storing plaintext.
 */
function hmacFingerprint(value) {
  if (!value) return null;
  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(String(value).trim())
    .digest('hex');
}

/**
 * Mask a 14-digit National ID for safe display/logging (e.g. **********1234).
 */
function maskNationalId(nationalId) {
  if (!nationalId) return null;
  const s = String(nationalId).trim();
  if (s.length <= 4) return '****';
  return '*'.repeat(s.length - 4) + s.slice(-4);
}

/**
 * Sign an opaque verification token (used for Digital Student ID & Attendance QR).
 */
function signPayload(payloadObj) {
  const json = JSON.stringify(payloadObj);
  const b64 = Buffer.from(json, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getHmacSecret()).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifySignedPayload(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [b64, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', getHmacSecret()).update(b64).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

module.exports = {
  encryptSensitive,
  decryptSensitive,
  hmacFingerprint,
  maskNationalId,
  signPayload,
  verifySignedPayload
};
