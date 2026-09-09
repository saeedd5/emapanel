// import { prisma } from '../utils/prisma';
// import { normalizePhoneNumber } from '../utils/phone';

// // 🛡️ اعتبارسنجی نام واقعی فارسی و رد سوالات/کلمات توهمی
// function isValidRealName(name: string): boolean {
//   if (!name || name.trim().length < 2 || name.trim().length > 30) return false;
  
//   const invalidKeywords = [
//     '؟', '?', 'چیه', 'کیه', 'کجا', 'چرا', 'چطور', 'اسم من', 'نام من', 
//     'کاربر', 'هستم', 'نیستم', 'نمیدونم', 'نمیدانم', 'بگو', 'چیست', 'وارد کنید'
//   ];
  
//   for (const word of invalidKeywords) {
//     if (name.includes(word)) return false;
//   }
//   return true;
// }

// export class ContactsService {
//   async lookupContact(assistantId: string, rawPhone: string) {
//     if (!rawPhone || rawPhone.trim() === '' || rawPhone === 'web' || rawPhone === 'anonymous' || rawPhone === 'undefined') {
//       return { caller_name: null, is_known: false, phone_number: null };
//     }

//     const normalizedPhone = normalizePhoneNumber(rawPhone);

//     const assistant = await prisma.assistant.findFirst({
//       where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
//       select: { userId: true },
//     });

//     let targetUserId = assistant?.userId;
//     if (!targetUserId) {
//       const defaultAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
//       targetUserId = defaultAdmin?.id;
//     }

//     if (!targetUserId) return { caller_name: null, is_known: false, phone_number: normalizedPhone };

//     const contact = await prisma.contact.findFirst({
//       where: { userId: targetUserId, phoneNumber: normalizedPhone },
//     });

//     if (contact && contact.name && contact.name.trim() !== '') {
//       console.log(`✅ [PRE-CALL HIT] شناسایی تماس گیرنده: ${contact.name}`);
//       return { caller_name: contact.name, is_known: true, phone_number: normalizedPhone };
//     }

//     return { caller_name: null, is_known: false, phone_number: normalizedPhone };
//   }

//   async saveContact(assistantId: string, rawPhone: string, name: string) {
//     if (!rawPhone || rawPhone.trim() === '') throw new Error('شماره تلفن یافت نشد.');
    
//     // 🛡️ فیلتر هوشمند ضد توهم: اگر کاربر سوال پرسید یا اسم واقعی نبود، دیتابیس را دست نزن!
//     if (!isValidRealName(name)) {
//       console.log(`⚠️ [HALLUCINATION BLOCKED] مقدار نامعتبر تشخیص داده شد و ثبت نشد: "${name}"`);
//       throw new Error('سیستم متوجه نام شما نشد. لطفاً فقط نام خود را بگویید.');
//     }

//     const normalizedPhone = normalizePhoneNumber(rawPhone);

//     const assistant = await prisma.assistant.findFirst({
//       where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
//       select: { userId: true },
//     });

//     let targetUserId = assistant?.userId;
//     if (!targetUserId) {
//       const defaultAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
//       targetUserId = defaultAdmin?.id;
//     }

//     const saved = await prisma.contact.upsert({
//       where: { userId_phoneNumber: { userId: targetUserId!, phoneNumber: normalizedPhone } },
//       update: { 
//         name: name.trim(), 
//         lastCallAt: new Date(),
//         totalCalls: { increment: 1 } 
//       },
//       create: { 
//         userId: targetUserId!, 
//         phoneNumber: normalizedPhone, 
//         name: name.trim(), 
//         totalCalls: 1 
//       },
//     });

//     console.log(`💾 [CONTACT SAVED SAFE] نام واقعی ثبت شد: ${saved.name} (تعداد کل تماس‌ها: ${saved.totalCalls})`);
//     return saved;
//   }
// }



import { prisma } from '../utils/prisma';
import { normalizePhoneNumber } from '../utils/phone';

// 🛡️ اعتبارسنجی نام واقعی فارسی و جلوگیری از ثبت توهمات صوتی
function isValidRealName(name: string): boolean {
  if (!name || name.trim().length < 2 || name.trim().length > 30) return false;
  
  const invalidKeywords = [
    '؟', '?', 'چیه', 'کیه', 'کجا', 'چرا', 'چطور', 'اسم من', 'نام من', 
    'کاربر', 'هستم', 'نیستم', 'نمیدونم', 'نمیدانم', 'بگو', 'چیست', 'وارد کنید'
  ];
  
  for (const word of invalidKeywords) {
    if (name.includes(word)) return false;
  }
  return true;
}

export class ContactsService {
  // ۱. استعلام مخاطب قبل از زنگ خوردن (تزریق شناسنامه دائمی و آخرین تعامل به حافظه ربات)
  async lookupContact(assistantId: string, rawPhone: string) {
    if (!rawPhone || rawPhone.trim() === '' || rawPhone === 'web' || rawPhone === 'anonymous' || rawPhone === 'undefined') {
      return { 
        caller_name: null, 
        is_known: false, 
        phone_number: null,
        permanent_profile: 'تماس وب‌چت بدون شماره است؛ سابقه ثابتی وجود ندارد.',
        last_interaction: '',
        total_calls: 0
      };
    }

    const normalizedPhone = normalizePhoneNumber(rawPhone);

    const assistant = await prisma.assistant.findFirst({
      where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
      select: { userId: true },
    });

    let targetUserId = assistant?.userId;
    if (!targetUserId) {
      const defaultAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
      targetUserId = defaultAdmin?.id;
    }

    if (!targetUserId) {
      return { 
        caller_name: null, 
        is_known: false, 
        phone_number: normalizedPhone,
        permanent_profile: 'مشخصات ثابتی یافت نشد.',
        last_interaction: '',
        total_calls: 0
      };
    }

    const contact = await prisma.contact.findFirst({
      where: { userId: targetUserId, phoneNumber: normalizedPhone },
    });

    if (contact) {
      // 🧠 استخراج حافظه دولایه از دیتابیس لوکال
      let metadata: any = {};
      try {
        metadata = typeof contact.metadata === 'string' ? JSON.parse(contact.metadata) : (contact.metadata || {});
      } catch {
        metadata = {};
      }

      const permanentProfile = metadata.permanent_profile || 'هنوز فکت یا ویژگی ثابتی از سوابق این مشتری ثبت نشده است.';
      const lastInteraction = metadata.last_interaction || 'سابقه تعاملی اخیر ثبت نشده است.';

      console.log(`✅ [PRE-CALL MEMORY LOADED] مشتری: ${contact.name || 'ناشناس'} | تماس شماره: ${contact.totalCalls}`);
      
      return { 
        caller_name: contact.name || null, 
        is_known: Boolean(contact.name && contact.name.trim() !== ''), 
        phone_number: normalizedPhone,
        permanent_profile: permanentProfile,
        last_interaction: lastInteraction,
        total_calls: contact.totalCalls || 1
      };
    }

    // مشتری کاملاً جدید
    return { 
      caller_name: null, 
      is_known: false, 
      phone_number: normalizedPhone,
      permanent_profile: 'اولین تماس مشتری است؛ هنوز هیچ فکت ثابتی ثبت نشده است.',
      last_interaction: 'اولین تماس برقرار شده است.',
      total_calls: 0
    };
  }

  // ۲. ذخیره نام مشتری (در صورتی که ناشناس بوده است)
  async saveContact(assistantId: string, rawPhone: string, name: string) {
    if (!rawPhone || rawPhone.trim() === '') throw new Error('شماره تلفن یافت نشد.');
    
    if (!isValidRealName(name)) {
      console.log(`⚠️ [HALLUCINATION BLOCKED] نام نامعتبر تشخیص داده شد و ثبت نشد: "${name}"`);
      throw new Error('سیستم متوجه نام شما نشد. لطفاً فقط نام خود را بفرمایید.');
    }

    const normalizedPhone = normalizePhoneNumber(rawPhone);

    const assistant = await prisma.assistant.findFirst({
      where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
      select: { userId: true },
    });

    let targetUserId = assistant?.userId;
    if (!targetUserId) {
      const defaultAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
      targetUserId = defaultAdmin?.id;
    }

    const saved = await prisma.contact.upsert({
      where: { userId_phoneNumber: { userId: targetUserId!, phoneNumber: normalizedPhone } },
      update: { 
        name: name.trim(), 
        lastCallAt: new Date(),
        totalCalls: { increment: 1 } 
      },
      create: { 
        userId: targetUserId!, 
        phoneNumber: normalizedPhone, 
        name: name.trim(), 
        totalCalls: 1 
      },
    });

    console.log(`💾 [CONTACT SAVED SAFE] نام واقعی مشتری ثبت شد: ${saved.name}`);
    return saved;
  }

  // ۳. 🌟 متد اختصاصی معماری دولایه: بروزرسانی شناسنامه دائمی + خلاصه آخرین تماس
  async updateContactMemory(
    assistantId: string, 
    rawPhone: string, 
    memoryData: { permanentProfile: string; lastInteraction: string; nextStep?: string }
  ) {
    if (!rawPhone || rawPhone.trim() === '' || rawPhone === 'web' || rawPhone === 'anonymous' || rawPhone === 'undefined') {
      return { success: false, message: 'شماره تلفن معتبر نیست.' };
    }

    const normalizedPhone = normalizePhoneNumber(rawPhone);

    const assistant = await prisma.assistant.findFirst({
      where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
      select: { userId: true },
    });

    let targetUserId = assistant?.userId;
    if (!targetUserId) {
      const defaultAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
      targetUserId = defaultAdmin?.id;
    }

    if (!targetUserId) return { success: false, message: 'کاربر سیستم یافت نشد.' };

    const contact = await prisma.contact.findFirst({
      where: { userId: targetUserId, phoneNumber: normalizedPhone },
    });

    const newMetadata = {
      permanent_profile: memoryData.permanentProfile?.trim() || '',
      last_interaction: memoryData.lastInteraction?.trim() || '',
      next_step: memoryData.nextStep?.trim() || '',
      updated_at: new Date().toISOString()
    };

    if (!contact) {
      // ایجاد پرونده جدید با شناسنامه اولیه
      await prisma.contact.create({
        data: {
          userId: targetUserId,
          phoneNumber: normalizedPhone,
          name: null,
          totalCalls: 1,
          metadata: newMetadata,
          lastCallAt: new Date()
        }
      });
    } else {
      // بروزرسانی پرونده مشتری بدون دستکاری نام
      await prisma.contact.update({
        where: { id: contact.id },
        data: {
          metadata: newMetadata,
          lastCallAt: new Date(),
          totalCalls: { increment: 1 }
        }
      });
    }

    console.log(`💾 [TWO-TIER MEMORY SAVED] شناسنامه دائمی و تعامل اخیر برای ${normalizedPhone} در دیتابیس ثبت شد.`);
    return { success: true };
  }
}