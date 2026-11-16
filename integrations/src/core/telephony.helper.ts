// emapanel/integrations/src/core/telephony.helper.ts
import { Request } from 'express';
import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../backend/.env') });

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: true,
});

redis.on('error', (err: any) => {
  console.warn('⚠️ [TELEPHONY REDIS WARN]:', err?.message || err);
});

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

// ۱. تبدیل اعداد فارسی/عربی به انگلیسی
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

// ۲. نرمال‌سازی جامع شماره تلفن (SIP URI، فارسی، +98، 0098، موبایل، تلفن ثابت)
export function normalizePhoneNumber(phone?: string | null): string {
  if (!phone || typeof phone !== 'string') return '';

  let raw = convertPersianToEnglishNumbers(phone).trim();
  if (!raw) return '';

  const lower = raw.toLowerCase();
  if (NON_PHONE_VALUES.has(lower) || (raw.includes('{{') && raw.includes('}}'))) {
    return '';
  }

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

  if (digits.startsWith('0098') && digits.length >= 12) {
    return '0' + digits.substring(4);
  }
  if (digits.startsWith('98') && digits.length >= 11) {
    return '0' + digits.substring(2);
  }
  if (hasPlus) {
    return '+' + digits;
  }
  if (digits.startsWith('00') && !digits.startsWith('0098')) {
    return '+' + digits.substring(2);
  }
  if (digits.length === 10 && /^[1-9]/.test(digits)) {
    return '0' + digits;
  }

  return digits;
}

// ۳. تشخیص معتبر بودن شماره برای ثبت در مخاطبین
export function isValidContactPhone(rawOrNormalized?: string | null): boolean {
  const normalized = normalizePhoneNumber(rawOrNormalized);
  if (!normalized) return false;

  const digitsOnly = normalized.replace(/\D/g, '');
  return digitsOnly.length >= 8 && digitsOnly.length <= 15;
}

// ۴. استخراج ایمن شماره تلفن از ساختارهای تو در توی داگراه (بدون اشتباه گرفتن timestamp)
export function extractPhoneFromPayload(obj: any): string {
  if (!obj) return '';

  if (typeof obj === 'string') {
    const normalized = normalizePhoneNumber(obj);
    if (/^0[1-9]\d{9}$/.test(normalized)) {
      return normalized;
    }
    const iranMatch = convertPersianToEnglishNumbers(obj).match(/(?:\+98|0098|0)?9\d{9}/);
    if (iranMatch) {
      return normalizePhoneNumber(iranMatch[0]);
    }
    return '';
  }

  if (typeof obj === 'object') {
    const priorityKeys = [
      'from_number',
      'caller_number',
      'caller_id',
      'from',
      'phone_number',
      'phone',
      'phoneNumber',
      'caller_phone',
      'customer_phone',
    ];

    for (const k of priorityKeys) {
      const val = obj[k];
      if (typeof val === 'string' && isValidContactPhone(val)) {
        return normalizePhoneNumber(val);
      }
      if (val && typeof val === 'object') {
        const nested = extractPhoneFromPayload(val);
        if (nested) return nested;
      }
    }

    for (const val of Object.values(obj)) {
      if (val && (typeof val === 'string' || typeof val === 'object')) {
        const found = extractPhoneFromPayload(val);
        if (found) return found;
      }
    }
  }

  return '';
}

// ۵. تبدیل میلادی به شمسی دقیق
export function gregorianToJalali(gy: number, gm: number, gd: number): string {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979;
  gy -= gy <= 1600 ? 621 : 1600;
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) -
    80 +
    gd +
    g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  jy += Math.floor((days - 1) / 365);
  if (days > 0) days = (days - 1) % 365;
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);

  const mm = jm < 10 ? `0${jm}` : `${jm}`;
  const dd = jd < 10 ? `0${jd}` : `${jd}`;
  return `${jy}/${mm}/${dd}`;
}

export function ensureShamsiDate(rawDate: any): string {
  if (!rawDate) return '';
  let text = String(rawDate).trim();
  text = text.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString());

  const getShamsiByOffset = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  };

  if (text.includes('امروز')) return getShamsiByOffset(0);
  if (text.includes('فردا') && !text.includes('پس')) return getShamsiByOffset(1);
  if (text.includes('پس فردا') || text.includes('پس‌فردا')) return getShamsiByOffset(2);

  if (text.includes('/')) {
    const parts = text.split('/');
    if (parts.length === 3) {
      if (parts[0].length <= 2 && parts[2].length === 4) {
        return `${parts[2]}/${parts[1].padStart(2, '0')}/${parts[0].padStart(2, '0')}`;
      }
      if (parts[0].length === 4) {
        return `${parts[0]}/${parts[1].padStart(2, '0')}/${parts[2].padStart(2, '0')}`;
      }
    }
  }

  if (text.includes('-')) {
    try {
      const d = new Date(text);
      if (!isNaN(d.getTime())) {
        return new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(d);
      }
    } catch {}
  }

  return text.replace(/-/g, '/');
}

export function formatConversationalTime(hours24: number, minutes: number): string {
  let period = 'صبح';
  if (hours24 >= 0 && hours24 < 5) period = 'بامداد';
  else if (hours24 >= 5 && hours24 < 12) period = 'صبح';
  else if (hours24 === 12) period = 'ظهر';
  else if (hours24 >= 13 && hours24 < 17) period = 'بعد از ظهر';
  else if (hours24 >= 17 && hours24 < 20) period = 'عصر';
  else period = 'شب';

  let hours12 = hours24 % 12;
  if (hours12 === 0) hours12 = 12;

  let minStr = '';
  if (minutes === 0) minStr = '';
  else if (minutes === 15) minStr = ' و ربع';
  else if (minutes === 30) minStr = ' و نیم';
  else if (minutes === 45) minStr = ' و چهل و پنج دقیقه';
  else minStr = ` و ${minutes} دقیقه`;

  return `${hours12}${minStr} ${period}`;
}

export function getTehranDateTime() {
  let hours = 0, minutes = 0, gy = 0, gm = 0, gd = 0, dayIndex = 0;

  try {
    const d = new Date();
    const tehranFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    });

    const parts = tehranFormatter.formatToParts(d);
    const getPart = (type: string) => parts.find(p => p.type === type)?.value;

    gy = parseInt(getPart('year') || '2026', 10);
    gm = parseInt(getPart('month') || '1', 10);
    gd = parseInt(getPart('day') || '1', 10);
    hours = parseInt(getPart('hour') || '0', 10);
    minutes = parseInt(getPart('minute') || '0', 10);

    const tehranDateObj = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Tehran' }));
    dayIndex = tehranDateObj.getDay();
  } catch {
    const TEHRAN_OFFSET_MS = (3 * 60 + 30) * 60 * 1000;
    const tehranNow = new Date(Date.now() + TEHRAN_OFFSET_MS);
    gy = tehranNow.getUTCFullYear();
    gm = tehranNow.getUTCMonth() + 1;
    gd = tehranNow.getUTCDate();
    hours = tehranNow.getUTCHours();
    minutes = tehranNow.getUTCMinutes();
    dayIndex = tehranNow.getUTCDay();
  }

  if (hours === 24) hours = 0;

  const shamsiDate = gregorianToJalali(gy, gm, gd);
  const timeStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const conversationalTime = formatConversationalTime(hours, minutes);

  const weekdays = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];
  const persianWeekday = weekdays[dayIndex];

  const [jyStr, jmStr, jdStr] = shamsiDate.split('/');
  const monthNames = ['', 'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const persianMonthName = monthNames[parseInt(jmStr, 10)] || '';
  const persianDayNum = String(parseInt(jdStr, 10));

return {
    today_date: shamsiDate,
    today_weekday: persianWeekday,
    today_month_name: persianMonthName,
    today_day_num: persianDayNum,
    today_year: jyStr,
    today_date_text: `${persianWeekday} ${persianDayNum} ${persianMonthName} ${jyStr}`,
    current_time: timeStr,
    current_time_text: conversationalTime,
  };
}

export function optimizePersianSearchQuery(query: string): string {
  if (!query) return '';
  let clean = convertPersianToEnglishNumbers(query).trim().toLowerCase();
  clean = clean.replace(/ي/g, 'ی').replace(/ك/g, 'ک');

  const stopWords = [
    'قیمت', 'قیمتش', 'چنده', 'چند هست', 'چند هس', 'مبلغ', 'هزینه',
    'موجود داری', 'موجود دارید', 'موجود دارین', 'موجوده', 'موجود هست',
    'داری', 'دارید', 'دارین', 'می‌خواستم بدونم', 'میخواستم بدونم',
    'آیا', 'لطفا', 'بی زحمت', 'استعلام', 'سایت',
  ];
  for (const word of stopWords) {
    clean = clean.replace(new RegExp(`\\b${word}\\b|${word}`, 'gi'), ' ');
  }
  return clean.replace(/\s+/g, ' ').trim();
}

export function isCatalogOrGeneralRequest(query: string): boolean {
  if (!query) return false;
  const q = query.trim().toLowerCase();
  const catalogKeywords = [
    'لیست', 'منو', 'محصولات', 'محصولات سایت', 'اجناس', 'کالاها',
    'جدیدترین', 'آخرین محصولات', 'چی دارید', 'چی دارین', 'کاتالوگ', 'همه محصولات',
  ];
  return catalogKeywords.some(keyword => q.includes(keyword)) || q === 'لیست_محصولات';
}

// ==========================================
// 🚀 بخش REDIS و موتور کشف قطعی شناسه
// ==========================================

export async function setActiveCallInRedis(phoneNumber: string, assistantId: string, callId?: string) {
  try {
    const cleanPhone = normalizePhoneNumber(phoneNumber);
    if (cleanPhone && isValidContactPhone(cleanPhone)) {
      await redis.setex(`active_call:phone:${cleanPhone}`, 3600, String(assistantId));
    }
    if (callId) {
      await redis.setex(`active_call:id:${callId}`, 3600, String(assistantId));
    }
    console.log(`📡 [REDIS STORED] اتصال تماس (${cleanPhone || callId || 'web'}) به دستیار ${assistantId} ثبت شد.`);
  } catch (err: any) {
    console.error('❌ [REDIS SET ERROR]:', err.message);
  }
}

export async function getAssistantIdFromRedis(phoneNumber?: string, callId?: string): Promise<string | null> {
  try {
    if (callId) {
      const idByCall = await redis.get(`active_call:id:${callId}`);
      if (idByCall) return idByCall;
    }
    const cleanPhone = phoneNumber ? normalizePhoneNumber(phoneNumber) : '';
    if (cleanPhone) {
      const idByPhone = await redis.get(`active_call:phone:${cleanPhone}`);
      if (idByPhone) return idByPhone;
    }
  } catch (err: any) {
    console.error('❌ [REDIS GET ERROR]:', err.message);
  }
  return null;
}

export async function resolveAssistantIdStrictly(req: Request, cleanPhone?: string): Promise<string | null> {
  const body: any = req.body || {};
  const query: any = req.query || {};
  const params: any = req.params || {};

  const candidateId =
    params.assistantId ||
    query.assistantId ||
    query.assistant_id ||
    query.agent_id ||
    body?.assistant_id ||
    body?.agent_id ||
    body?.call_inbound?.agent_id ||
    body?.call?.agent_id;

  if (candidateId && String(candidateId).trim() !== '' && String(candidateId).trim() !== 'undefined') {
    return String(candidateId).trim();
  }

  const callId = body?.call_id || (query.call_id as string);
  const phone = cleanPhone || (query.phone as string) || extractPhoneFromPayload(body);

  const redisAssistantId = await getAssistantIdFromRedis(phone, callId);
  if (redisAssistantId) {
    return redisAssistantId;
  }

  return null;
}