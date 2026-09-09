// import { Router, Request, Response } from 'express';
// import { WooCommerceService } from '../woocommerce/woocommerce.service';
// import { ContactsService } from '../contacts/contacts.service';
// import { BookingService } from '../booking/booking.service';

// const router = Router();
// const wooService = new WooCommerceService();
// const contactsService = new ContactsService();
// const bookingService = new BookingService();

// // 🧠 کش فوق‌سریع درون‌برنامه‌ای برای نگه‌داری موقت حالت فعال تماس‌ها
// const activeCallsCache = new Map<string, string>();

// // تبدیل خودکار ارقام فارسی و عربی به ارقام انگلیسی
// function convertPersianToEnglishNumbers(str: string): string {
//   if (!str) return '';
//   const persianNumbers = [/۰/g, /۱/g, /۲/g, /۳/g, /۴/g, /۵/g, /۶/g, /۷/g, /۸/g, /۹/g];
//   const arabicNumbers  = [/٠/g, /١/g, /٢/g, /٣/g, /٤/g, /٥/g, /٦/g, /٧/g, /٨/g, /٩/g];
//   let clean = String(str);
//   for (let i = 0; i < 10; i++) {
//     clean = clean.replace(persianNumbers[i], String(i)).replace(arabicNumbers[i], String(i));
//   }
//   return clean;
// }

// // 🗓️ الگوریتم ریاضی دقیق تبدیل تاریخ میلادی به هجری شمسی (بدون نیاز به پکیج خارجی)
// function gregorianToJalali(gy: number, gm: number, gd: number): string {
//   const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
//   let jy = (gy <= 1600) ? 0 : 979;
//   gy -= (gy <= 1600) ? 621 : 1600;
//   const gy2 = (gm > 2) ? (gy + 1) : gy;
//   let days = (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
//   jy += 33 * Math.floor(days / 12053);
//   days %= 12053;
//   jy += 4 * Math.floor(days / 1461);
//   days %= 1461;
//   jy += Math.floor((days - 1) / 365);
//   if (days > 0) days = (days - 1) % 365;
//   let jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
//   let jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
  
//   const mm = jm < 10 ? `0${jm}` : `${jm}`;
//   const dd = jd < 10 ? `0${jd}` : `${jd}`;
//   return `${jy}/${mm}/${dd}`;
// }

// // 🛡️ سپر دفاعی: اگر تاریخ ورودی میلادی بود تبدیل می‌کند، اگر شمسی بود نرمال‌سازی می‌کند
// function ensureShamsiDate(dateInput: string): string {
//   if (!dateInput) return '';
//   let clean = convertPersianToEnglishNumbers(dateInput).trim().replace(/-/g, '/');
  
//   const miladiMatch = clean.match(/^(202\d)[\/\.](0?[1-9]|1[0-2])[\/\.](0?[1-9]|[12]\d|3[01])$/);
//   if (miladiMatch) {
//     const gy = parseInt(miladiMatch[1], 10);
//     const gm = parseInt(miladiMatch[2], 10);
//     const gd = parseInt(miladiMatch[3], 10);
//     return gregorianToJalali(gy, gm, gd);
//   }

//   const shamsiMatch = clean.match(/^(13\d\d|14\d\d)[\/\.](0?[1-9]|1[0-2])[\/\.](0?[1-9]|[12]\d|3[01])$/);
//   if (shamsiMatch) {
//     const jy = shamsiMatch[1];
//     const jm = shamsiMatch[2].padStart(2, '0');
//     const jd = shamsiMatch[3].padStart(2, '0');
//     return `${jy}/${jm}/${jd}`;
//   }

//   return clean;
// }

// // ⏰ استخراج تاریخ و روز هفته جاری تهران
// function getTehranDateTime() {
//   const now = new Date();
//   const gy = now.getFullYear();
//   const gm = now.getMonth() + 1;
//   const gd = now.getDate();
//   const shamsiDate = gregorianToJalali(gy, gm, gd);

//   const persianWeekday = now.toLocaleDateString('fa-IR', { weekday: 'long', timeZone: 'Asia/Tehran' }); 
//   const persianMonthName = now.toLocaleDateString('fa-IR', { month: 'long', timeZone: 'Asia/Tehran' }); 
//   const persianDayNum = now.toLocaleDateString('fa-IR-u-nu-latn', { day: 'numeric', timeZone: 'Asia/Tehran' }); 
//   const persianYear = now.toLocaleDateString('fa-IR-u-nu-latn', { year: 'numeric', timeZone: 'Asia/Tehran' }); 
//   const timeStr = now.toLocaleTimeString('fa-IR-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tehran' });

//   return {
//     today_date: shamsiDate,
//     today_weekday: persianWeekday,
//     today_month_name: persianMonthName,
//     today_day_num: persianDayNum,
//     today_year: persianYear,
//     current_time: timeStr
//   };
// }

// function normalizePhoneNumber(phone: string): string {
//   if (!phone) return '';
//   let cleaned = phone.replace(/\D/g, '');
//   if (cleaned.startsWith('98')) {
//     cleaned = '0' + cleaned.substring(2);
//   }
//   if (cleaned.length === 10 && cleaned.startsWith('9')) {
//     cleaned = '0' + cleaned;
//   }
//   return cleaned;
// }

// // 🧠 پردازشگر زبان فارسی (NLP) برای ووکامرس
// function optimizePersianSearchQuery(query: string): string {
//   if (!query) return '';
//   let clean = convertPersianToEnglishNumbers(query);
//   clean = clean.trim().toLowerCase();
  
//   const stopWords = [
//     'کاغذ دیواری', 'کاغذدیواری', 'کاغذ', 'دیواری', 
//     'آلبوم', 'طرح', 'کد', 'برند', 'رنگ', 'جنس', 'مدل'
//   ];
  
//   for (const word of stopWords) {
//     clean = clean.replace(new RegExp(word, 'g'), '');
//   }
  
//   clean = clean.trim();
  
//   if (clean.length > 3 && (clean.endsWith('m') || clean.endsWith('م'))) {
//     clean = clean.substring(0, clean.length - 1);
//   }
  
//   return clean.trim();
// }

// function extractPhoneFromPayload(obj: any): string {
//   if (!obj) return '';
//   if (typeof obj === 'string') {
//     const match = obj.match(/(\+?98|0)?9\d{9}/);
//     if (match) return match[0];
//     return obj.length >= 10 && !isNaN(Number(obj)) ? obj : '';
//   }
//   if (typeof obj === 'object') {
//     const priorityKeys = ['from_number', 'caller_id', 'caller_number', 'from', 'phone', 'phoneNumber'];
//     for (const k of priorityKeys) {
//       if (obj[k]) {
//         const found = extractPhoneFromPayload(obj[k]);
//         if (found) return found;
//       }
//     }
//     for (const val of Object.values(obj)) {
//       const found = extractPhoneFromPayload(val);
//       if (found && found.match(/(\+?98|0)?9\d{9}/)) return found;
//     }
//   }
//   return '';
// }

// // ۱. استعلام شروع تماس (Pre-call)
// const lookupHandler = async (req: Request, res: Response) => {
//   try {
//     let body = req.body;
//     if (typeof body === 'string') { try { body = JSON.parse(body); } catch {} }

//     const assistantId = String(body?.call_inbound?.agent_id || req.params.assistantId || req.query.assistantId || '13');
//     const rawPhone = body?.call_inbound?.from_number || req.query.phone || extractPhoneFromPayload(body) || '';

//     // 🧠 ثبت هوشمند شماره تلفن در دو جهت کش (هم شماره به آیدی، و هم آیدی به شماره برای ابزارهای استاتیک)
//     if (rawPhone && assistantId && assistantId !== '13') {
//       const cleanPhone = normalizePhoneNumber(rawPhone);
//       activeCallsCache.set(cleanPhone, assistantId);
//       activeCallsCache.set(`active_phone:${assistantId}`, cleanPhone); // 👈 ثبت شماره روی کلید دستیار صوتی
      
//       setTimeout(() => {
//         activeCallsCache.delete(cleanPhone);
//         activeCallsCache.delete(`active_phone:${assistantId}`);
//       }, 10 * 60 * 1000);
//     }

//     const result = await contactsService.lookupContact(assistantId, rawPhone);
//     const tehranTime = getTehranDateTime();

//     const contextData = {
//       caller_name: result.caller_name || '',
//       is_known: result.is_known ? 'true' : 'false',
//       phone_number: result.phone_number || '',
//       assistant_id: assistantId,
//       caller_phone: rawPhone,
//       today_date: tehranTime.today_date,
//       today_weekday: tehranTime.today_weekday,
//       today_month_name: tehranTime.today_month_name,
//       today_day_num: tehranTime.today_day_num,
//       today_year: tehranTime.today_year,
//       current_time: tehranTime.current_time,
//     };

//     const responsePayload = {
//       initial_context: contextData,
//       dynamic_variables: contextData,
//       ...contextData,
//     };

//     console.log('📤 [PRE-CALL HOOK HIT & CACHED] Context:', JSON.stringify(responsePayload));
//     return res.status(200).json(responsePayload);
//   } catch (error: any) {
//     return res.status(200).json({ initial_context: {}, dynamic_variables: {} });
//   }
// };

// router.get('/contacts/lookup/:assistantId', lookupHandler);
// router.get('/contacts/lookup', lookupHandler);
// router.post('/contacts/lookup/:assistantId', lookupHandler);
// router.post('/contacts/lookup', lookupHandler);

// // ۲. اجرای ابزارهای داخل مکالمه (In-call Tools)
// const executeHandler = async (req: Request, res: Response) => {
//   try {
//     let body = req.body;
//     if (typeof body === 'string') { try { body = JSON.parse(body); } catch {} }

//     const phoneFromUrl = (req.query.phone as string) || '';
//     const cleanPhone = normalizePhoneNumber(phoneFromUrl || extractPhoneFromPayload(body));

//     let assistantId = req.params.assistantId || body?.assistantId || req.query.assistantId || '';
//     if (!assistantId && cleanPhone) {
//       assistantId = activeCallsCache.get(cleanPhone) || '13';
//     }
//     if (!assistantId) assistantId = '13';

//     let plugin = body?.plugin || '';
//     let action = body?.action || '';
//     let params: any = body?.params || {};
//     const args = body?.arguments || body || {};

//     if (!plugin) {
//       if (args.product_name || args.query || args.product) {
//         plugin = 'woocommerce';
//         action = 'search';
//         const optimizedQuery = optimizePersianSearchQuery(args.product_name || args.query || args.product);
//         params = { query: optimizedQuery };
//       } 
//       else if (args.date && !args.time && !args.name) {
//         plugin = 'booking';
//         action = 'check_slots';
//         params = { date: ensureShamsiDate(args.date) };
//       } 
//       // 🧠 ثبت نوبت (پشتیبانی از تفکیک وب‌چت و شماره فیزیکی کش‌شده)
//       else if (args.date && args.time) {
//         plugin = 'booking';
//         action = 'book';
//         const callerPhone = args.phone || activeCallsCache.get(`active_phone:${assistantId}`) || cleanPhone || 'وب چت';
//         params = { 
//           customerName: args.name || 'کاربر مهمان', 
//           customerPhone: callerPhone, 
//           date: ensureShamsiDate(args.date), 
//           time: convertPersianToEnglishNumbers(args.time) 
//         };

//         // اگر در وب‌چت شماره و نام داده بود، همزمان در دفترچه تلفن هم ثبتش می‌کنیم
//         if (callerPhone && callerPhone !== 'وب چت' && args.name) {
//           contactsService.saveContact(assistantId, callerPhone, args.name).catch(() => {});
//         }
//       }
//       else if (args.name || args.customer_name) {
//         plugin = 'phonebook';
//         action = 'save_contact';
//         const callerPhone = args.phone || activeCallsCache.get(`active_phone:${assistantId}`) || cleanPhone || 'وب چت';
//         params = {
//           phoneNumber: callerPhone,
//           name: args.name || args.customer_name,
//         };
//       }
//     }

//     // ۱. ووکامرس
// // ۱. ووکامرس
// if (plugin === 'woocommerce') {
//   const wooResult: any = await wooService.execute(assistantId, action, params);
  
//   let textSummary = 'محصولی یافت نشد.';
//   let filteredProducts: any[] = [];

//   if (Array.isArray(wooResult) && wooResult.length > 0) {
//     // تبدیل کوئری جستجو به کلمات کلیدی مجزا برای فیلترینگ ثانویه
//     const searchKeywords = params.query
//       ? params.query
//           .split(' ')
//           .map((k: string) => k.trim())
//           .filter((k: string) => k.length >= 2)
//       : [];

//     filteredProducts = wooResult.filter((p: any) => {
//       // ⚠️ اصلاح باگ: بررسی وضعیت p.status حذف شد، زیرا کلاینت قبلاً فقط محصولات 'publish' را دریافت کرده است.
//       const productNameLower = p.name.toLowerCase();
      
//       // اگر کلمه کلیدی بعد از فیلتر کلمات زائد خالی بود، کلاً فیلتر ثانویه را نادیده بگیرد
//       if (searchKeywords.length === 0) return true;
      
//       return searchKeywords.some((keyword: string) => productNameLower.includes(keyword));
//     });

//     if (filteredProducts.length > 0) {
//       textSummary = filteredProducts
//         .map((p: any) => `«${p.name}» قیمت ${p.price || 'تماس بگیرید'} تومان، وضعیت: ${p.stock_status}`)
//         .join(' | ');
//     }
//   }
  
//   return res.status(200).json({ status: 'success', result: textSummary, products: filteredProducts });
// }

//     // ۲. نوبت‌دهی
//     if (plugin === 'booking') {
//       if (action === 'check_slots') {
//         const slotsResult = await bookingService.checkAvailableSlots(assistantId, params.date);
//         return res.status(200).json({ status: 'success', result: slotsResult.message });
//       } else if (action === 'book') {
//         const bookResult = await bookingService.bookAppointment({
//           assistantId, 
//           customerName: params.customerName, 
//           customerPhone: params.customerPhone, 
//           date: params.date, 
//           time: params.time,
//         });
//         return res.status(200).json({ status: 'success', result: bookResult.message });
//       }
//     }

//     // ۳. دفترچه تلفن
//     if (plugin === 'phonebook' && action === 'save_contact') {
//       const saved = await contactsService.saveContact(assistantId, params.phoneNumber, params.name);
//       return res.status(200).json({ status: 'success', result: `نام مخاطب «${saved.name}» ثبت شد.` });
//     }

//     return res.status(200).json({ status: 'success' });
//   } catch (error: any) {
//     return res.status(400).json({ status: 'error', message: error.message });
//   }
// };

// router.post('/execute-tool/:assistantId', executeHandler);
// router.post('/execute-tool', executeHandler);

// export default router;








import { Router, Request, Response } from 'express';
import { WooCommerceService } from '../woocommerce/woocommerce.service';
import { ContactsService } from '../contacts/contacts.service';
import { BookingService } from '../booking/booking.service';

const router = Router();
const wooService = new WooCommerceService();
const contactsService = new ContactsService();
const bookingService = new BookingService();

// 🧠 کش فوق‌سریع درون‌برنامه‌ای برای نگه‌داری موقت وضعیت تماس‌های فعال
const activeCallsCache = new Map<string, string>();

function convertPersianToEnglishNumbers(str: string): string {
  if (!str) return '';
  const persianNumbers = [/۰/g, /۱/g, /۲/g, /۳/g, /۴/g, /۵/g, /۶/g, /۷/g, /۸/g, /۹/g];
  const arabicNumbers  = [/٠/g, /١/g, /٢/g, /٣/g, /٤/g, /٥/g, /٦/g, /٧/g, /٨/g, /٩/g];
  let clean = String(str);
  for (let i = 0; i < 10; i++) {
    clean = clean.replace(persianNumbers[i], String(i)).replace(arabicNumbers[i], String(i));
  }
  return clean;
}

function gregorianToJalali(gy: number, gm: number, gd: number): string {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = (gy <= 1600) ? 0 : 979;
  gy -= (gy <= 1600) ? 621 : 1600;
  const gy2 = (gm > 2) ? (gy + 1) : gy;
  let days = (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  jy += Math.floor((days - 1) / 365);
  if (days > 0) days = (days - 1) % 365;
  let jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  let jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
  
  const mm = jm < 10 ? `0${jm}` : `${jm}`;
  const dd = jd < 10 ? `0${jd}` : `${jd}`;
  return `${jy}/${mm}/${dd}`;
}

function ensureShamsiDate(dateInput: string): string {
  if (!dateInput) return '';
  let clean = convertPersianToEnglishNumbers(dateInput).trim().replace(/-/g, '/');
  
  const miladiMatch = clean.match(/^(202\d)[\/\.](0?[1-9]|1[0-2])[\/\.](0?[1-9]|[12]\d|3[01])$/);
  if (miladiMatch) {
    const gy = parseInt(miladiMatch[1], 10);
    const gm = parseInt(miladiMatch[2], 10);
    const gd = parseInt(miladiMatch[3], 10);
    return gregorianToJalali(gy, gm, gd);
  }

  const shamsiMatch = clean.match(/^(13\d\d|14\d\d)[\/\.](0?[1-9]|1[0-2])[\/\.](0?[1-9]|[12]\d|3[01])$/);
  if (shamsiMatch) {
    const jy = shamsiMatch[1];
    const jm = shamsiMatch[2].padStart(2, '0');
    const jd = shamsiMatch[3].padStart(2, '0');
    return `${jy}/${jm}/${jd}`;
  }

  return clean;
}

function getTehranDateTime() {
  const now = new Date();
  const gy = now.getFullYear();
  const gm = now.getMonth() + 1;
  const gd = now.getDate();
  const shamsiDate = gregorianToJalali(gy, gm, gd);

  const persianWeekday = now.toLocaleDateString('fa-IR', { weekday: 'long', timeZone: 'Asia/Tehran' }); 
  const persianMonthName = now.toLocaleDateString('fa-IR', { month: 'long', timeZone: 'Asia/Tehran' }); 
  const persianDayNum = now.toLocaleDateString('fa-IR-u-nu-latn', { day: 'numeric', timeZone: 'Asia/Tehran' }); 
  const persianYear = now.toLocaleDateString('fa-IR-u-nu-latn', { year: 'numeric', timeZone: 'Asia/Tehran' }); 
  const timeStr = now.toLocaleTimeString('fa-IR-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tehran' });

  return {
    today_date: shamsiDate,
    today_weekday: persianWeekday,
    today_month_name: persianMonthName,
    today_day_num: persianDayNum,
    today_year: persianYear,
    current_time: timeStr
  };
}

function normalizePhoneNumber(phone: string): string {
  if (!phone) return '';
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('98')) {
    cleaned = '0' + cleaned.substring(2);
  }
  if (cleaned.length === 10 && cleaned.startsWith('9')) {
    cleaned = '0' + cleaned;
  }
  return cleaned;
}

function optimizePersianSearchQuery(query: string): string {
  if (!query) return '';
  let clean = convertPersianToEnglishNumbers(query);
  clean = clean.trim().toLowerCase();
  
  const stopWords = [
    'کاغذ دیواری', 'کاغذدیواری', 'کاغذ', 'دیواری', 
    'آلبوم', 'طرح', 'کد', 'برند', 'رنگ', 'جنس', 'مدل'
  ];
  
  for (const word of stopWords) {
    clean = clean.replace(new RegExp(word, 'g'), '');
  }
  
  clean = clean.trim();
  
  if (clean.length > 3 && (clean.endsWith('m') || clean.endsWith('م'))) {
    clean = clean.substring(0, clean.length - 1);
  }
  
  return clean.trim();
}

function extractPhoneFromPayload(obj: any): string {
  if (!obj) return '';
  if (typeof obj === 'string') {
    const match = obj.match(/(\+?98|0)?9\d{9}/);
    if (match) return match[0];
    return obj.length >= 10 && !isNaN(Number(obj)) ? obj : '';
  }
  if (typeof obj === 'object') {
    const priorityKeys = ['from_number', 'caller_id', 'caller_number', 'from', 'phone', 'phoneNumber'];
    for (const k of priorityKeys) {
      if (obj[k]) {
        const found = extractPhoneFromPayload(obj[k]);
        if (found) return found;
      }
    }
    for (const val of Object.values(obj)) {
      const found = extractPhoneFromPayload(val);
      if (found && found.match(/(\+?98|0)?9\d{9}/)) return found;
    }
  }
  return '';
}

// ۱. استعلام شروع تماس (Pre-call) - مجهز به تزریق حافظه دولایه
const lookupHandler = async (req: Request, res: Response) => {
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch {} }

    const assistantId = String(body?.call_inbound?.agent_id || req.params.assistantId || req.query.assistantId || '13');
    const rawPhone = body?.call_inbound?.from_number || req.query.phone || extractPhoneFromPayload(body) || '';

    if (rawPhone && assistantId && assistantId !== '13') {
      const cleanPhone = normalizePhoneNumber(rawPhone);
      activeCallsCache.set(cleanPhone, assistantId);
      activeCallsCache.set(`active_phone:${assistantId}`, cleanPhone);
      
      setTimeout(() => {
        activeCallsCache.delete(cleanPhone);
        activeCallsCache.delete(`active_phone:${assistantId}`);
      }, 10 * 60 * 1000);
    }

    const result = await contactsService.lookupContact(assistantId, rawPhone);
    const tehranTime = getTehranDateTime();

    // 🌟 تزریق متغیرهای حافظه دولایه به بدنه کانتکست دگراه
    const contextData = {
      caller_name: result.caller_name || '',
      is_known: result.is_known ? 'true' : 'false',
      phone_number: result.phone_number || '',
      assistant_id: assistantId,
      caller_phone: rawPhone,
      today_date: tehranTime.today_date,
      today_weekday: tehranTime.today_weekday,
      today_month_name: tehranTime.today_month_name,
      today_day_num: tehranTime.today_day_num,
      today_year: tehranTime.today_year,
      current_time: tehranTime.current_time,
      total_calls: String(result.total_calls || 1),
      permanent_profile: result.permanent_profile, // 👈 فکت‌ها و ویژگی‌های ماندگار مشتری
      last_interaction: result.last_interaction     // 👈 خلاصه تماس قبلی
    };

    const responsePayload = {
      initial_context: contextData,
      dynamic_variables: contextData,
      ...contextData,
    };

    console.log('📤 [PRE-CALL TWO-TIER CONTEXT INJECTED]:', JSON.stringify(responsePayload));
    return res.status(200).json(responsePayload);
  } catch (error: any) {
    return res.status(200).json({ initial_context: {}, dynamic_variables: {} });
  }
};

router.get('/contacts/lookup/:assistantId', lookupHandler);
router.get('/contacts/lookup', lookupHandler);
router.post('/contacts/lookup/:assistantId', lookupHandler);
router.post('/contacts/lookup', lookupHandler);

// ۲. اجرای ابزارهای داخل مکالمه (In-call Tools)
const executeHandler = async (req: Request, res: Response) => {
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch {} }

    const phoneFromUrl = (req.query.phone as string) || '';
    const cleanPhone = normalizePhoneNumber(phoneFromUrl || extractPhoneFromPayload(body));

    let assistantId = req.params.assistantId || body?.assistantId || req.query.assistantId || '';
    if (!assistantId && cleanPhone) {
      assistantId = activeCallsCache.get(cleanPhone) || '13';
    }
    if (!assistantId) assistantId = '13';

    let plugin = body?.plugin || '';
    let action = body?.action || '';
    let params: any = body?.params || {};
    const args = body?.arguments || body || {};

    if (!plugin) {
      if (args.product_name || args.query || args.product) {
        plugin = 'woocommerce';
        action = 'search';
        const optimizedQuery = optimizePersianSearchQuery(args.product_name || args.query || args.product);
        params = { query: optimizedQuery };
      } 
      else if (args.date && !args.time && !args.name) {
        plugin = 'booking';
        action = 'check_slots';
        params = { date: ensureShamsiDate(args.date) };
      } 
      else if (args.date && args.time) {
        plugin = 'booking';
        action = 'book';
        const callerPhone = args.phone || activeCallsCache.get(`active_phone:${assistantId}`) || cleanPhone || 'وب چت';
        params = { 
          customerName: args.name || 'کاربر مهمان', 
          customerPhone: callerPhone, 
          date: ensureShamsiDate(args.date), 
          time: convertPersianToEnglishNumbers(args.time) 
        };

        if (callerPhone && callerPhone !== 'وب چت' && args.name) {
          contactsService.saveContact(assistantId, callerPhone, args.name).catch(() => {});
        }
      }
      // 🌟 شنود ابزار ثبت حافظه دولایه (فکت‌های دائمی + تعامل جاری)
      else if (args.permanent_profile || args.last_interaction || args.permanentProfile || args.lastInteraction) {
        plugin = 'phonebook';
        action = 'update_contact_memory';
        const callerPhone = args.phone || activeCallsCache.get(`active_phone:${assistantId}`) || cleanPhone || 'وب چت';
        params = {
          phoneNumber: callerPhone,
          permanentProfile: args.permanent_profile || args.permanentProfile || '',
          lastInteraction: args.last_interaction || args.lastInteraction || '',
          nextStep: args.next_step || args.nextStep || ''
        };
      }
      else if (args.name || args.customer_name) {
        plugin = 'phonebook';
        action = 'save_contact';
        const callerPhone = args.phone || activeCallsCache.get(`active_phone:${assistantId}`) || cleanPhone || 'وب چت';
        params = {
          phoneNumber: callerPhone,
          name: args.name || args.customer_name,
        };
      }
    }

    // ۱. ووکامرس
    if (plugin === 'woocommerce') {
      const wooResult: any = await wooService.execute(assistantId, action, params);
      
      let textSummary = 'محصولی یافت نشد.';
      let filteredProducts: any[] = [];

      if (Array.isArray(wooResult) && wooResult.length > 0) {
        const searchKeywords = params.query
          ? params.query
              .split(' ')
              .map((k: string) => k.trim())
              .filter((k: string) => k.length >= 2)
          : [];

        filteredProducts = wooResult.filter((p: any) => {
          const productNameLower = p.name.toLowerCase();
          if (searchKeywords.length === 0) return true;
          return searchKeywords.some((keyword: string) => productNameLower.includes(keyword));
        });

        if (filteredProducts.length > 0) {
          textSummary = filteredProducts.map((p: any) => `«${p.name}» قیمت ${p.price || 'تماس بگیرید'} تومان، وضعیت: ${p.stock_status}`).join(' | ');
        }
      }
      
      return res.status(200).json({ status: 'success', result: textSummary, products: filteredProducts });
    }

    // ۲. نوبت‌دهی
    if (plugin === 'booking') {
      if (action === 'check_slots') {
        const slotsResult = await bookingService.checkAvailableSlots(assistantId, params.date);
        return res.status(200).json({ status: 'success', result: slotsResult.message });
      } else if (action === 'book') {
        const bookResult = await bookingService.bookAppointment({
          assistantId, 
          customerName: params.customerName, 
          customerPhone: params.customerPhone, 
          date: params.date, 
          time: params.time,
        });
        return res.status(200).json({ status: 'success', result: bookResult.message });
      }
    }

    // ۳. دفترچه تلفن و CRM
    if (plugin === 'phonebook') {
      if (action === 'save_contact') {
        const saved = await contactsService.saveContact(assistantId, params.phoneNumber, params.name);
        return res.status(200).json({ status: 'success', result: `نام مخاطب «${saved.name}» ثبت شد.` });
      } 
      // 🌟 اجرای اکشن بروزرسانی پرونده و فکت‌های ماندگار
      else if (action === 'update_contact_memory') {
        await contactsService.updateContactMemory(assistantId, params.phoneNumber, {
          permanentProfile: params.permanentProfile,
          lastInteraction: params.lastInteraction,
          nextStep: params.nextStep
        });
        return res.status(200).json({ status: 'success', result: 'شناسنامه و فکت‌های ماندگار مشتری با موفقیت ذخیره شد.' });
      }
    }

    return res.status(200).json({ status: 'success' });
  } catch (error: any) {
    return res.status(400).json({ status: 'error', message: error.message });
  }
};

router.post('/execute-tool/:assistantId', executeHandler);
router.post('/execute-tool', executeHandler);

export default router;