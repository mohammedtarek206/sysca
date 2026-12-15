const test = require('node:test');
const assert = require('node:assert/strict');
const { parseEgyptianNationalId } = require('../utils/egyptianNationalId');
const {
  encryptSensitive,
  decryptSensitive,
  hmacFingerprint,
  maskNationalId,
  signPayload,
  verifySignedPayload
} = require('../utils/security');

const REF_DATE = new Date(Date.UTC(2026, 11, 15)); // 2026-12-15

test('parses valid 1990s male Egyptian National ID (Cairo)', () => {
  // 2 99 05 14 01 123 5 -> 1999-05-14, Cairo (01), serial 1235, genderDigit 3 (odd -> male)
  const res = parseEgyptianNationalId('29905140112358', REF_DATE);
  assert.equal(res.valid, true);
  assert.equal(res.data.century, 20);
  assert.equal(res.data.centuryCode, '2');
  assert.equal(res.data.birthYear, 1999);
  assert.equal(res.data.birthMonth, 5);
  assert.equal(res.data.birthDay, 14);
  assert.equal(res.data.dateOfBirth, '1999-05-14');
  assert.equal(res.data.age, 27);
  assert.equal(res.data.gender, 'male');
  assert.equal(res.data.governorateCode, '01');
  assert.equal(res.data.birthGovernorate, 'القاهرة');
  assert.equal(res.data.birthGovernorateEn, 'Cairo');
  assert.equal(res.data.serialNumber, '1235');
  assert.equal(res.data.checkDigit, '8');
});

test('parses valid 2000s female Egyptian National ID (Alexandria)', () => {
  // 3 04 12 20 02 002 4 -> 2004-12-20, Alexandria (02), genderDigit 2 (even -> female)
  const res = parseEgyptianNationalId('30412200200241', REF_DATE);
  assert.equal(res.valid, true);
  assert.equal(res.data.century, 21);
  assert.equal(res.data.birthYear, 2004);
  assert.equal(res.data.birthMonth, 12);
  assert.equal(res.data.birthDay, 20);
  assert.equal(res.data.dateOfBirth, '2004-12-20');
  assert.equal(res.data.age, 21); // Dec 20 > Dec 15
  assert.equal(res.data.gender, 'female');
  assert.equal(res.data.governorateCode, '02');
  assert.equal(res.data.birthGovernorateEn, 'Alexandria');
});

test('handles leap year Feb 29 correctly', () => {
  // 2000 was a leap year
  const leapValid = parseEgyptianNationalId('30002292100119', REF_DATE);
  assert.equal(leapValid.valid, true);
  assert.equal(leapValid.data.dateOfBirth, '2000-02-29');

  // 2001 was NOT a leap year
  const leapInvalid = parseEgyptianNationalId('30102292100119', REF_DATE);
  assert.equal(leapInvalid.valid, false);
  assert.equal(leapInvalid.errorCode, 'INVALID_DATE');
});

test('rejects invalid length, non-digits, unsupported century, invalid governorate, and future dates', () => {
  assert.equal(parseEgyptianNationalId('12345').errorCode, 'INVALID_FORMAT');
  assert.equal(parseEgyptianNationalId('2990514011235a').errorCode, 'INVALID_FORMAT');
  assert.equal(parseEgyptianNationalId('19905140112358').errorCode, 'UNSUPPORTED_CENTURY');
  assert.equal(parseEgyptianNationalId('29913140112358').errorCode, 'INVALID_MONTH');
  assert.equal(parseEgyptianNationalId('29904310112358').errorCode, 'INVALID_DATE');
  assert.equal(parseEgyptianNationalId('29905149912358').errorCode, 'INVALID_GOVERNORATE');
  assert.equal(parseEgyptianNationalId('39901010112358', REF_DATE).errorCode, 'FUTURE_DATE');
});

test('supports born abroad governorate code 88', () => {
  const res = parseEgyptianNationalId('30201018800123', REF_DATE);
  assert.equal(res.valid, true);
  assert.equal(res.data.governorateCode, '88');
  assert.equal(res.data.birthGovernorateEn, 'Outside Egypt');
});

test('encrypts, decrypts, fingerprints, masks, and signs payloads securely', () => {
  const nid = '29905140112358';
  const enc = encryptSensitive(nid);
  assert.notEqual(enc, nid);
  assert.equal(decryptSensitive(enc), nid);

  const fp1 = hmacFingerprint(nid);
  const fp2 = hmacFingerprint('29905140112358');
  const fp3 = hmacFingerprint('30412200200241');
  assert.equal(fp1, fp2);
  assert.notEqual(fp1, fp3);

  assert.equal(maskNationalId(nid), '**********2358');

  const token = signPayload({ sid: 'STU-0001', exp: 9999999999 });
  const decoded = verifySignedPayload(token);
  assert.equal(decoded.sid, 'STU-0001');
  assert.equal(verifySignedPayload(token + 'tampered'), null);
});
