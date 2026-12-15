/**
 * Egyptian National ID (14-digit) Parser & Validator
 *
 * Structure: C YY MM DD GG SSS G C_D
 *  - [0]     Century: 2 = 1900s, 3 = 2000s
 *  - [1..2]  Birth year (two digits)
 *  - [3..4]  Birth month (01-12)
 *  - [5..6]  Birth day (01-31)
 *  - [7..8]  Governorate code
 *  - [9..12] Sequence / serial (4 digits); [12] odd = male, even = female
 *  - [13]    Check digit (1 digit)
 *
 * Note: Parsing an ID validates structural integrity only; it does not verify
 * government authenticity or prove ownership.
 */

const GOVERNORATES = {
  '01': { ar: 'القاهرة', en: 'Cairo' },
  '02': { ar: 'الإسكندرية', en: 'Alexandria' },
  '03': { ar: 'بورسعيد', en: 'Port Said' },
  '04': { ar: 'السويس', en: 'Suez' },
  '11': { ar: 'دمياط', en: 'Damietta' },
  '12': { ar: 'الدقهلية', en: 'Dakahlia' },
  '13': { ar: 'الشرقية', en: 'Sharqia' },
  '14': { ar: 'القليوبية', en: 'Qalyubia' },
  '15': { ar: 'كفر الشيخ', en: 'Kafr El Sheikh' },
  '16': { ar: 'الغربية', en: 'Gharbia' },
  '17': { ar: 'المنوفية', en: 'Monufia' },
  '18': { ar: 'البحيرة', en: 'Beheira' },
  '19': { ar: 'الإسماعيلية', en: 'Ismailia' },
  '21': { ar: 'الجيزة', en: 'Giza' },
  '22': { ar: 'بني سويف', en: 'Beni Suef' },
  '23': { ar: 'الفيوم', en: 'Fayoum' },
  '24': { ar: 'المنيا', en: 'Minya' },
  '25': { ar: 'أسيوط', en: 'Asyut' },
  '26': { ar: 'سوهاج', en: 'Sohag' },
  '27': { ar: 'قنا', en: 'Qena' },
  '28': { ar: 'أسوان', en: 'Aswan' },
  '29': { ar: 'الأقصر', en: 'Luxor' },
  '31': { ar: 'البحر الأحمر', en: 'Red Sea' },
  '32': { ar: 'الوادي الجديد', en: 'New Valley' },
  '33': { ar: 'مطروح', en: 'Matrouh' },
  '34': { ar: 'شمال سيناء', en: 'North Sinai' },
  '35': { ar: 'جنوب سيناء', en: 'South Sinai' },
  '88': { ar: 'خارج الجمهورية', en: 'Outside Egypt' }
};

const CENTURIES = {
  '2': 1900,
  '3': 2000
};

function calculateAge(birthDate, referenceDate = new Date()) {
  let age = referenceDate.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - birthDate.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getUTCDate() < birthDate.getUTCDate())) {
    age--;
  }
  return age;
}

/**
 * Parse and validate an Egyptian 14-digit National ID.
 * @param {string} rawId
 * @param {Date} [referenceDate]
 * @returns {{ valid: boolean, error?: string, errorCode?: string, data?: object }}
 */
function parseEgyptianNationalId(rawId, referenceDate = new Date()) {
  if (rawId === undefined || rawId === null) {
    return { valid: false, errorCode: 'REQUIRED', error: 'الرقم القومي مطلوب / National ID is required' };
  }

  const normalized = String(rawId).trim();
  if (!/^\d{14}$/.test(normalized)) {
    return {
      valid: false,
      errorCode: 'INVALID_FORMAT',
      error: 'يجب أن يتكون الرقم القومي من 14 رقماً بالضبط / National ID must be exactly 14 digits'
    };
  }

  const centuryDigit = normalized[0];
  const centuryBase = CENTURIES[centuryDigit];
  if (!centuryBase) {
    return {
      valid: false,
      errorCode: 'UNSUPPORTED_CENTURY',
      error: 'كود القرن غير مدعوم (يجب أن يبدأ بـ 2 أو 3) / Unsupported century code (must start with 2 or 3)'
    };
  }

  const yearTwoDigits = parseInt(normalized.slice(1, 3), 10);
  const birthYear = centuryBase + yearTwoDigits;
  const birthMonth = parseInt(normalized.slice(3, 5), 10);
  const birthDay = parseInt(normalized.slice(5, 7), 10);

  if (birthMonth < 1 || birthMonth > 12) {
    return {
      valid: false,
      errorCode: 'INVALID_MONTH',
      error: 'شهر الميلاد في الرقم القومي غير صحيح / Invalid birth month in National ID'
    };
  }

  // Validate real calendar date using UTC to avoid timezone shifts
  const birthDate = new Date(Date.UTC(birthYear, birthMonth - 1, birthDay));
  if (
    birthDate.getUTCFullYear() !== birthYear ||
    birthDate.getUTCMonth() !== birthMonth - 1 ||
    birthDate.getUTCDate() !== birthDay
  ) {
    return {
      valid: false,
      errorCode: 'INVALID_DATE',
      error: 'تاريخ الميلاد المشفر في الرقم القومي غير صحيح / Invalid calendar birth date in National ID'
    };
  }

  if (birthDate.getTime() > referenceDate.getTime()) {
    return {
      valid: false,
      errorCode: 'FUTURE_DATE',
      error: 'تاريخ الميلاد لا يمكن أن يكون في المستقبل / Birth date cannot be in the future'
    };
  }

  const governorateCode = normalized.slice(7, 9);
  const governorate = GOVERNORATES[governorateCode];
  if (!governorate) {
    return {
      valid: false,
      errorCode: 'INVALID_GOVERNORATE',
      error: `كود المحافظة (${governorateCode}) غير صحيح / Invalid governorate code (${governorateCode})`
    };
  }

  const serialNumber = normalized.slice(9, 13);
  const genderDigit = parseInt(normalized[12], 10);
  const gender = genderDigit % 2 === 1 ? 'male' : 'female';
  const checkDigit = normalized[13];
  const age = calculateAge(birthDate, referenceDate);

  const isoDate = `${birthYear}-${String(birthMonth).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`;

  return {
    valid: true,
    data: {
      nationalId: normalized,
      centuryCode: centuryDigit,
      century: centuryDigit === '2' ? 20 : 21,
      birthYear,
      birthMonth,
      birthDay,
      dateOfBirth: isoDate,
      age,
      gender,
      governorateCode,
      birthGovernorate: governorate.ar,
      birthGovernorateEn: governorate.en,
      serialNumber,
      genderDigit,
      checkDigit
    }
  };
}

module.exports = {
  GOVERNORATES,
  CENTURIES,
  parseEgyptianNationalId,
  calculateAge
};
