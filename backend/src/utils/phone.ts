// backend/src/utils/phone.ts

const NON_PHONE_VALUES = new Set([
  'web',
  'webchat',
  'web_chat',
  'وب چت',
  'وبچت',
  'وب',
  'anonymous',
  'unknown',
  'undefined',
  'null',
  'test',
  'none',
  'ناشناس',
]);

export function convertPersianToEnglishNumbers(str: string): string {
  if (!str) return '';
  const persianNumbers = [/۰/g, /۱/g, /۲/g, /۳/g, /۴/g, /۵/g, /۶/g, /۷/g, /۸/g, /۹/g];
  const arabicNumbers = [/٠/g, /١/g, /٢/g, /٣/g, /٤/g, /٥/g, /٦/g, /٧/g, /٨/g, /٩/g];
  let clean = String(str);
  for (let i = 0; i < 10; i++) {
    clean = clean.replace(persianNumbers[i], String(i)).replace(arabicNumbers[i], String(i));
  }
  return clean;
}

/**
 * نرمال‌سازی جامع شماره تلفن:
 * پشتیبانی از فارسی/عربی، SIP URI (بدون چسباندن IP/Port)، +98، 0098، 98، موبایل و تلفن ثابت
 */
export function normalizePhoneNumber(phone?: string | null): string {
  if (!phone || typeof phone !== 'string') return '';

  let raw = convertPersianToEnglishNumbers(phone).trim();
  if (!raw) return '';

  const lower = raw.toLowerCase();
  if (NON_PHONE_VALUES.has(lower) || (raw.includes('{{') && raw.includes('}}'))) {
    return '';
  }

  // استخراج شماره از SIP URI (مثال: <sip:09123456789@185.10.20.30:5060;user=phone>)
  raw = raw.replace(/[<>]/g, '').split(';')[0].trim();
  if (raw.includes('@')) {
    raw = raw.split('@')[0];
  }
  if (/^(pjsip|sip|sips|tel)/i.test(raw) || raw.includes(':')) {
    const parts = raw.split(/[:/]/).filter(Boolean);
    raw = parts[parts.length - 1] || '';
  }

  const hasPlus = raw.trim().startsWith('+');
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';

  // شماره‌های ایران
  if (digits.startsWith('0098') && digits.length >= 12) {
    return '0' + digits.substring(4);
  }
  if (digits.startsWith('98') && digits.length >= 11) {
    return '0' + digits.substring(2);
  }
  // شماره بین‌المللی غیرایرانی
  if (hasPlus) {
    return '+' + digits;
  }
  if (digits.startsWith('00') && !digits.startsWith('0098')) {
    return '+' + digits.substring(2);
  }

  // شماره ۱۰ رقمی ایران بدون صفر ابتدایی (موبایل 9xx یا ثابت استانی 21xx، 31xx و...)
  if (digits.length === 10 && /^[1-9]/.test(digits)) {
    return '0' + digits;
  }

  return digits;
}

/**
 * تشخیص معتبر بودن شماره برای ذخیره در دفترچه تلفن (حذف داخلی‌های کوتاه مثل 200 یا مقادیر نامعتبر)
 */
export function isValidContactPhone(rawOrNormalized?: string | null): boolean {
  const normalized = normalizePhoneNumber(rawOrNormalized);
  if (!normalized) return false;

  const digitsOnly = normalized.replace(/\D/g, '');
  return digitsOnly.length >= 8 && digitsOnly.length <= 15;
}