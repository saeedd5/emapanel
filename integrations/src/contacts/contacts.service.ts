// integrations/src/contacts/contacts.service.ts
import { prisma } from '../utils/prisma';
import { normalizePhoneNumber, isValidContactPhone } from '../core/telephony.helper';

const LEGACY_PLACEHOLDER_NAME = 'اسم کاربر موجود نیست. اسم کاربر رو بپرس';

function isValidRealName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return false;
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 40) return false;
  if (clean === LEGACY_PLACEHOLDER_NAME || clean.includes('اسم کاربر موجود نیست')) return false;
  if (/^\d+$/.test(clean)) return false;
  const invalidKeywords = [
    '؟', '?', 'چیه', 'کیه', 'کجا', 'چرا', 'چطور',
    'اسم من', 'کاربر', 'هستم', 'سلام', 'خداحافظ', 'الو',
    'ناشناس', 'مهمان', 'مشتری', 'ندارم', 'نمیگم', 'نمی‌گم', 'بی نام', 'بینام'
  ];
  return !invalidKeywords.some(word => clean.includes(word));
}

function parseMetadata(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? { ...raw } : {};
}

export interface LiveContactUpdateInput {
  name?: string | null;
  address?: string | null;
  permanentProfile?: string | null;
  lastInteraction?: string | null;
  nextStep?: string | null;
  callId?: string | null;
  addOwnerPhone?: string | null;
}

export class ContactsService {
  /**
   * پیدا کردن رکورد واقعی دستیار همراه با اطلاعات مالک (نام و لیست شماره‌های رئیس)
   */
  private async getTargetAssistant(assistantId: string) {
    if (!assistantId) return null;
    return prisma.assistant.findFirst({
      where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
      select: {
        id: true,
        name: true,
        userId: true,
        user: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            ownerPhones: true,
          },
        },
      },
    });
  }

  private isOwnerPhone(target: any, normalizedPhone: string): boolean {
    if (!target?.user || !normalizedPhone) return false;
    const ownerNumbers = [
      target.user.phoneNumber,
      ...(Array.isArray(target.user.ownerPhones) ? target.user.ownerPhones : []),
    ]
      .map(p => normalizePhoneNumber(p))
      .filter(Boolean);

    return ownerNumbers.includes(normalizedPhone);
  }

  private getUnknownPayload(phone: string, ownerName?: string | null) {
    return {
      caller_name: null,
      business_name: null,
      customer_address: null,
      is_known: false,
      is_owner: false,
      owner_name: ownerName || '',
      phone_number: phone,
      total_calls: 0,
      permanent_profile: 'اولین تماس مشتری است؛ هنوز هیچ فکت ثابتی ثبت نشده است.',
      last_interaction: 'اولین تماس برقرار شده است.',
    };
  }

  /**
   * 📞 ۱. استعلام قبل از تماس (تشخیص خودکار رئیس حتی در تماس اول + مشتریان عادی)
   */
  async lookupContact(assistantId: string, rawPhone: string, callId?: string) {
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    const target = await this.getTargetAssistant(assistantId);

    if (!isValidContactPhone(normalizedPhone)) {
      return this.getUnknownPayload('', target?.user?.name);
    }

    if (!target) return this.getUnknownPayload(normalizedPhone);

    const isOwner = this.isOwnerPhone(target, normalizedPhone);
    const panelOwnerName = isValidRealName(target.user?.name) ? target.user!.name!.trim() : null;

    const existing = await prisma.contact.findUnique({
      where: {
        assistantId_phoneNumber: {
          assistantId: target.id,
          phoneNumber: normalizedPhone,
        },
      },
    });

    let contact = existing;
    let isFirstContact = false;

    if (!contact) {
      isFirstContact = true;
      const initialMetadata: Record<string, any> = {
        memories: {
          [target.id]: {
            ...(callId ? { last_call_id: String(callId) } : {}),
            updated_at: new Date().toISOString(),
          },
        },
      };

      contact = await prisma.contact.create({
        data: {
          userId: target.userId,
          assistantId: target.id,
          phoneNumber: normalizedPhone,
          name: isOwner ? panelOwnerName : null,
          totalCalls: 1,
          lastCallAt: new Date(),
          metadata: initialMetadata,
        },
      });
    } else {
      const metadata = parseMetadata(contact.metadata);
      if (!metadata.memories || typeof metadata.memories !== 'object') {
        metadata.memories = {};
      }
      const memory =
        metadata.memories[target.id] && typeof metadata.memories[target.id] === 'object'
          ? { ...metadata.memories[target.id] }
          : {};

      const isDuplicateCallId = Boolean(callId && memory.last_call_id === String(callId));
      const cleanExistingName = isValidRealName(contact.name) ? contact.name!.trim() : null;
      const resolvedName = isOwner ? (panelOwnerName || cleanExistingName) : cleanExistingName;

      if (callId) {
        memory.last_call_id = String(callId);
      }
      memory.updated_at = new Date().toISOString();
      metadata.memories[target.id] = memory;

      contact = await prisma.contact.update({
        where: { id: contact.id },
        data: {
          ...(contact.name !== resolvedName ? { name: resolvedName } : {}),
          ...(!isDuplicateCallId ? { totalCalls: { increment: 1 } } : {}),
          lastCallAt: new Date(),
          metadata,
        },
      });
    }

    const metadata = parseMetadata(contact.metadata);
    const assistantMemory = (metadata.memories && metadata.memories[target.id]) || {};

    if (isOwner) {
      const effectiveOwnerName = panelOwnerName || (isValidRealName(contact.name) ? contact.name!.trim() : null);
      return {
        caller_name: effectiveOwnerName || 'رئیس',
        business_name: contact.businessName || null,
        customer_address: contact.address || null,
        is_known: true,
        is_owner: true,
        owner_name: effectiveOwnerName || '',
        phone_number: normalizedPhone,
        permanent_profile:
          assistantMemory.permanent_profile ||
          (effectiveOwnerName
            ? `تماس‌گیرنده صاحب اصلی و رئیس این دستیار (${effectiveOwnerName}) است.`
            : 'تماس‌گیرنده صاحب اصلی و رئیس این دستیار است.'),
        last_interaction:
          assistantMemory.last_interaction ||
          (isFirstContact
            ? 'این اولین تماس رئیس/صاحب دستیار است؛ او را با اسمش غافلگیر کن و گرم و محترمانه خوشامد بگو.'
            : 'تماس قبلی با رئیس دستیار انجام شده است.'),
        total_calls: contact.totalCalls,
      };
    }

    const isKnown = isValidRealName(contact.name);
    return {
      caller_name: isKnown ? contact.name!.trim() : null,
      business_name: contact.businessName || null,
      customer_address: contact.address || null,
      is_known: isKnown,
      is_owner: false,
      owner_name: panelOwnerName || '',
      phone_number: normalizedPhone,
      permanent_profile:
        assistantMemory.permanent_profile || 'اولین تماس مشتری است؛ هنوز هیچ فکت ثابتی ثبت نشده است.',
      last_interaction:
        assistantMemory.last_interaction || 'اولین تماس برقرار شده است.',
      total_calls: contact.totalCalls,
    };
  }

  /**
   * 💾 ۲. بروزرسانی زنده پرونده + آپدیت خودکار نام پروفایل یا شماره‌های رئیس در پنل
   */
  async updateContactLive(
    assistantId: string,
    rawPhone: string,
    data: LiveContactUpdateInput
  ) {
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    if (!isValidContactPhone(normalizedPhone)) {
      throw new Error('شماره تلفن معتبر برای ثبت مخاطب ارسال نشده است.');
    }

    const target = await this.getTargetAssistant(assistantId);
    if (!target) throw new Error('دستیار صوتی یافت نشد.');

    const isOwner = this.isOwnerPhone(target, normalizedPhone);
    const cleanIncomingName = isValidRealName(data.name) ? data.name!.trim() : null;

    let updatedOwnerName: string | null = null;
    let addedOwnerPhone: string | null = null;

    // 👑 اگر تماس‌گیرنده رئیس است و نام جدیدی گفت (مثلاً «منو کامبیز صدا کن») -> در User.name پنل ذخیره شود
    if (isOwner && cleanIncomingName) {
      await prisma.user.update({
        where: { id: target.userId },
        data: { name: cleanIncomingName },
      });
      updatedOwnerName = cleanIncomingName;
    }

    // 👑 اگر رئیس پشت تلفن خواست شماره موبایل جدیدی را به لیست شماره‌های رئیس اضافه کند
    if (isOwner && data.addOwnerPhone) {
      const candidateOwnerPhone = normalizePhoneNumber(data.addOwnerPhone);
      if (isValidContactPhone(candidateOwnerPhone)) {
        const currentExtras = Array.isArray(target.user?.ownerPhones) ? target.user.ownerPhones : [];
        const normalizedExtras = currentExtras.map(p => normalizePhoneNumber(p)).filter(Boolean);
        const primary = normalizePhoneNumber(target.user?.phoneNumber);
        if (candidateOwnerPhone !== primary && !normalizedExtras.includes(candidateOwnerPhone)) {
          await prisma.user.update({
            where: { id: target.userId },
            data: { ownerPhones: [...normalizedExtras, candidateOwnerPhone] },
          });
          addedOwnerPhone = candidateOwnerPhone;
        }
      }
    }

    const existing = await prisma.contact.findUnique({
      where: {
        assistantId_phoneNumber: {
          assistantId: target.id,
          phoneNumber: normalizedPhone,
        },
      },
    });

    const metadata = parseMetadata(existing?.metadata);
    if (!metadata.memories || typeof metadata.memories !== 'object') {
      metadata.memories = {};
    }
    const prevMemory =
      metadata.memories[target.id] && typeof metadata.memories[target.id] === 'object'
        ? { ...metadata.memories[target.id] }
        : {};

    if (data.permanentProfile && data.permanentProfile.trim()) {
      prevMemory.permanent_profile = data.permanentProfile.trim();
    }
    if (data.lastInteraction && data.lastInteraction.trim()) {
      prevMemory.last_interaction = data.lastInteraction.trim();
    }
    if (data.nextStep && data.nextStep.trim()) {
      prevMemory.next_step = data.nextStep.trim();
    }
    if (data.callId) {
      prevMemory.last_call_id = String(data.callId);
    }
    prevMemory.updated_at = new Date().toISOString();
    metadata.memories[target.id] = prevMemory;

    const cleanExistingName = isValidRealName(existing?.name) ? existing!.name!.trim() : null;
    const finalName = cleanIncomingName || cleanExistingName || (isOwner ? target.user?.name || null : null);

    const cleanAddress =
      data.address && data.address.trim() ? data.address.trim() : existing?.address || null;

    let savedContact;
    if (!existing) {
      savedContact = await prisma.contact.create({
        data: {
          userId: target.userId,
          assistantId: target.id,
          phoneNumber: normalizedPhone,
          name: finalName,
          address: cleanAddress,
          totalCalls: 1,
          lastCallAt: new Date(),
          metadata,
        },
      });
    } else {
      savedContact = await prisma.contact.update({
        where: { id: existing.id },
        data: {
          name: finalName,
          address: cleanAddress,
          metadata,
          lastCallAt: new Date(),
        },
      });
    }

    return {
      ...savedContact,
      isOwnerCall: isOwner,
      updatedOwnerName,
      addedOwnerPhone,
    };
  }

  async saveContact(assistantId: string, rawPhone: string, name: string) {
    if (!isValidRealName(name)) throw new Error('نام وارد شده معتبر نیست.');
    return this.updateContactLive(assistantId, rawPhone, { name });
  }

  async updateContactMemory(
    assistantId: string,
    rawPhone: string,
    memoryData: { permanentProfile: string; lastInteraction: string; nextStep?: string }
  ) {
    return this.updateContactLive(assistantId, rawPhone, memoryData);
  }
}






// // import { prisma } from '../utils/prisma';
// // import { normalizePhoneNumber } from '../utils/phone';

// // // 🛡️ اعتبارسنجی نام واقعی فارسی و رد سوالات/کلمات توهمی
// // function isValidRealName(name: string): boolean {
// //   if (!name || name.trim().length < 2 || name.trim().length > 30) return false;
  
// //   const invalidKeywords = [
// //     '؟', '?', 'چیه', 'کیه', 'کجا', 'چرا', 'چطور', 'اسم من', 'نام من', 
// //     'کاربر', 'هستم', 'نیستم', 'نمیدونم', 'نمیدانم', 'بگو', 'چیست', 'وارد کنید'
// //   ];
  
// //   for (const word of invalidKeywords) {
// //     if (name.includes(word)) return false;
// //   }
// //   return true;
// // }

// // export class ContactsService {
// //   async lookupContact(assistantId: string, rawPhone: string) {
// //     if (!rawPhone || rawPhone.trim() === '' || rawPhone === 'web' || rawPhone === 'anonymous' || rawPhone === 'undefined') {
// //       return { caller_name: null, is_known: false, phone_number: null };
// //     }

// //     const normalizedPhone = normalizePhoneNumber(rawPhone);

// //     const assistant = await prisma.assistant.findFirst({
// //       where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
// //       select: { userId: true },
// //     });

// //     let targetUserId = assistant?.userId;
// //     if (!targetUserId) {
// //       const defaultAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
// //       targetUserId = defaultAdmin?.id;
// //     }

// //     if (!targetUserId) return { caller_name: null, is_known: false, phone_number: normalizedPhone };

// //     const contact = await prisma.contact.findFirst({
// //       where: { userId: targetUserId, phoneNumber: normalizedPhone },
// //     });

// //     if (contact && contact.name && contact.name.trim() !== '') {
// //       console.log(`✅ [PRE-CALL HIT] شناسایی تماس گیرنده: ${contact.name}`);
// //       return { caller_name: contact.name, is_known: true, phone_number: normalizedPhone };
// //     }

// //     return { caller_name: null, is_known: false, phone_number: normalizedPhone };
// //   }

// //   async saveContact(assistantId: string, rawPhone: string, name: string) {
// //     if (!rawPhone || rawPhone.trim() === '') throw new Error('شماره تلفن یافت نشد.');
    
// //     // 🛡️ فیلتر هوشمند ضد توهم: اگر کاربر سوال پرسید یا اسم واقعی نبود، دیتابیس را دست نزن!
// //     if (!isValidRealName(name)) {
// //       console.log(`⚠️ [HALLUCINATION BLOCKED] مقدار نامعتبر تشخیص داده شد و ثبت نشد: "${name}"`);
// //       throw new Error('سیستم متوجه نام شما نشد. لطفاً فقط نام خود را بگویید.');
// //     }

// //     const normalizedPhone = normalizePhoneNumber(rawPhone);

// //     const assistant = await prisma.assistant.findFirst({
// //       where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
// //       select: { userId: true },
// //     });

// //     let targetUserId = assistant?.userId;
// //     if (!targetUserId) {
// //       const defaultAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
// //       targetUserId = defaultAdmin?.id;
// //     }

// //     const saved = await prisma.contact.upsert({
// //       where: { userId_phoneNumber: { userId: targetUserId!, phoneNumber: normalizedPhone } },
// //       update: { 
// //         name: name.trim(), 
// //         lastCallAt: new Date(),
// //         totalCalls: { increment: 1 } 
// //       },
// //       create: { 
// //         userId: targetUserId!, 
// //         phoneNumber: normalizedPhone, 
// //         name: name.trim(), 
// //         totalCalls: 1 
// //       },
// //     });

// //     console.log(`💾 [CONTACT SAVED SAFE] نام واقعی ثبت شد: ${saved.name} (تعداد کل تماس‌ها: ${saved.totalCalls})`);
// //     return saved;
// //   }
// // }










// //integrations/src/contacts/contacts.service.ts
// import { prisma } from '../utils/prisma';
// import { normalizePhoneNumber } from '../utils/phone';

// // 🛡️ اعتبارسنجی نام واقعی فارسی و جلوگیری از ثبت توهمات صوتی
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
//   // ۱. استعلام مخاطب قبل از زنگ خوردن (تزریق شناسنامه دائمی و آخرین تعامل به حافظه ربات)
//   async lookupContact(assistantId: string, rawPhone: string) {
//     if (!rawPhone || rawPhone.trim() === '' || rawPhone === 'web' || rawPhone === 'anonymous' || rawPhone === 'undefined') {
//       return { 
//         caller_name: null, 
//         is_known: false, 
//         phone_number: null,
//         permanent_profile: 'تماس وب‌چت بدون شماره است؛ سابقه ثابتی وجود ندارد.',
//         last_interaction: '',
//         total_calls: 0
//       };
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

//     if (!targetUserId) {
//       return { 
//         caller_name: null, 
//         is_known: false, 
//         phone_number: normalizedPhone,
//         permanent_profile: 'مشخصات ثابتی یافت نشد.',
//         last_interaction: '',
//         total_calls: 0
//       };
//     }

//     const contact = await prisma.contact.findFirst({
//       where: { userId: targetUserId, phoneNumber: normalizedPhone },
//     });

//     if (contact) {
//       // 🧠 استخراج حافظه دولایه از دیتابیس لوکال
//       let metadata: any = {};
//       try {
//         metadata = typeof contact.metadata === 'string' ? JSON.parse(contact.metadata) : (contact.metadata || {});
//       } catch {
//         metadata = {};
//       }

//       const permanentProfile = metadata.permanent_profile || 'هنوز فکت یا ویژگی ثابتی از سوابق این مشتری ثبت نشده است.';
//       const lastInteraction = metadata.last_interaction || 'سابقه تعاملی اخیر ثبت نشده است.';

//       console.log(`✅ [PRE-CALL MEMORY LOADED] مشتری: ${contact.name || 'ناشناس'} | تماس شماره: ${contact.totalCalls}`);
      
//       return { 
//         caller_name: contact.name || null, 
//         is_known: Boolean(contact.name && contact.name.trim() !== ''), 
//         phone_number: normalizedPhone,
//         permanent_profile: permanentProfile,
//         last_interaction: lastInteraction,
//         total_calls: contact.totalCalls || 1
//       };
//     }

//     // مشتری کاملاً جدید
//     return { 
//       caller_name: null, 
//       is_known: false, 
//       phone_number: normalizedPhone,
//       permanent_profile: 'اولین تماس مشتری است؛ هنوز هیچ فکت ثابتی ثبت نشده است.',
//       last_interaction: 'اولین تماس برقرار شده است.',
//       total_calls: 0
//     };
//   }

//   // ۲. ذخیره نام مشتری (در صورتی که ناشناس بوده است)
//   async saveContact(assistantId: string, rawPhone: string, name: string) {
//     if (!rawPhone || rawPhone.trim() === '') throw new Error('شماره تلفن یافت نشد.');
    
//     if (!isValidRealName(name)) {
//       console.log(`⚠️ [HALLUCINATION BLOCKED] نام نامعتبر تشخیص داده شد و ثبت نشد: "${name}"`);
//       throw new Error('سیستم متوجه نام شما نشد. لطفاً فقط نام خود را بفرمایید.');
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

//     console.log(`💾 [CONTACT SAVED SAFE] نام واقعی مشتری ثبت شد: ${saved.name}`);
//     return saved;
//   }

//   // ۳. 🌟 متد اختصاصی معماری دولایه: بروزرسانی شناسنامه دائمی + خلاصه آخرین تماس
//   async updateContactMemory(
//     assistantId: string, 
//     rawPhone: string, 
//     memoryData: { permanentProfile: string; lastInteraction: string; nextStep?: string }
//   ) {
//     if (!rawPhone || rawPhone.trim() === '' || rawPhone === 'web' || rawPhone === 'anonymous' || rawPhone === 'undefined') {
//       return { success: false, message: 'شماره تلفن معتبر نیست.' };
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

//     if (!targetUserId) return { success: false, message: 'کاربر سیستم یافت نشد.' };

//     const contact = await prisma.contact.findFirst({
//       where: { userId: targetUserId, phoneNumber: normalizedPhone },
//     });

//     const newMetadata = {
//       permanent_profile: memoryData.permanentProfile?.trim() || '',
//       last_interaction: memoryData.lastInteraction?.trim() || '',
//       next_step: memoryData.nextStep?.trim() || '',
//       updated_at: new Date().toISOString()
//     };

//     if (!contact) {
//       // ایجاد پرونده جدید با شناسنامه اولیه
//       await prisma.contact.create({
//         data: {
//           userId: targetUserId,
//           phoneNumber: normalizedPhone,
//           name: null,
//           totalCalls: 1,
//           metadata: newMetadata,
//           lastCallAt: new Date()
//         }
//       });
//     } else {
//       // بروزرسانی پرونده مشتری بدون دستکاری نام
//       await prisma.contact.update({
//         where: { id: contact.id },
//         data: {
//           metadata: newMetadata,
//           lastCallAt: new Date(),
//           totalCalls: { increment: 1 }
//         }
//       });
//     }

//     console.log(`💾 [TWO-TIER MEMORY SAVED] شناسنامه دائمی و تعامل اخیر برای ${normalizedPhone} در دیتابیس ثبت شد.`);
//     return { success: true };
//   }
// }














// //integrations/src/contacts/contacts.service.ts
// import { prisma } from '../utils/prisma';

// export function normalizePhoneNumber(phone: string): string {
//   if (!phone) return '';
//   let cleaned = String(phone).replace(/\D/g, '');
//   if (cleaned.startsWith('98')) {
//     cleaned = '0' + cleaned.substring(2);
//   }
//   if (cleaned.length === 10 && cleaned.startsWith('9')) {
//     cleaned = '0' + cleaned;
//   }
//   return cleaned;
// }

// function isValidRealName(name: string): boolean {
//   if (!name || name.trim().length < 2 || name.trim().length > 35) return false;
//   const invalidKeywords = ['؟', '?', 'چیه', 'کیه', 'کجا', 'چرا', 'چطور', 'اسم من', 'کاربر', 'هستم', 'سلام', 'خداحافظ', 'الو'];
//   for (const word of invalidKeywords) {
//     if (name.includes(word)) return false;
//   }
//   return true;
// }

// export class ContactsService {

//   // پیدا کردن صاحب دستیار (بدون فال‌بک به Admin)
//   private async getTargetAssistant(assistantId: string) {
//     if (!assistantId) return null;
//     return prisma.assistant.findFirst({
//       where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
//       select: { id: true, userId: true },
//     });
//   }

//   private getUnknownPayload(phone: string) {
//     return {
//       caller_name: null, business_name: null, customer_address: null, is_known: false,
//       phone_number: phone, total_calls: 0,
//       permanent_profile: 'اولین تماس مشتری است؛ هنوز هیچ فکت ثابتی ثبت نشده است.',
//       last_interaction: 'اولین تماس برقرار شده است.'
//     };
//   }

//   /**
//    * 📞 ۱. استعلام قبل از تماس (خواندن حافظه ایزوله‌شده از متادیتا)
//    */
//   async lookupContact(assistantId: string, rawPhone: string) {
//     if (!rawPhone || rawPhone.trim() === '' || rawPhone === 'web' || rawPhone === 'anonymous') {
//       return this.getUnknownPayload(rawPhone);
//     }

//     const normalizedPhone = normalizePhoneNumber(rawPhone);
//     const target = await this.getTargetAssistant(assistantId);

//     if (!target) return this.getUnknownPayload(normalizedPhone);

//     const PLACEHOLDER_NAME = 'اسم کاربر موجود نیست. اسم کاربر رو بپرس';

//     let matchedUser: any = null;
//     try {
//       matchedUser = await (prisma as any).user.findUnique({ where: { phoneNumber: normalizedPhone } });
//     } catch {}

//     // جستجو بر اساس همان ساختار قدیمی (userId و شماره)
//     let contact = await prisma.contact.findUnique({
//       where: { userId_phoneNumber: { userId: target.userId, phoneNumber: normalizedPhone } },
//     });

//     if (!contact) {
//       const initialName = (matchedUser?.name && isValidRealName(matchedUser.name)) ? matchedUser.name.trim() : PLACEHOLDER_NAME;
//       contact = await prisma.contact.create({
//         data: {
//           userId: target.userId,
//           phoneNumber: normalizedPhone,
//           name: initialName,
//           totalCalls: 1,
//           lastCallAt: new Date(),
//           metadata: { memories: {} } // ساختار حافظه ایزوله
//         }
//       });
//     } else {
//       contact = await prisma.contact.update({
//         where: { id: contact.id },
//         data: { totalCalls: { increment: 1 }, lastCallAt: new Date() }
//       });
//     }

//     const isKnown = Boolean(contact.name && contact.name !== PLACEHOLDER_NAME);
    
//     // 🌟 خواندن حافظه فقط و فقط مخصوص همین دستیار
//     let metadata: any = typeof contact.metadata === 'string' ? JSON.parse(contact.metadata) : (contact.metadata || {});
//     let assistantMemory = (metadata.memories && metadata.memories[target.id]) || {};

//     return { 
//       caller_name: isKnown ? contact.name : null, 
//       business_name: contact.businessName || null,
//       customer_address: contact.address || null,
//       is_known: isKnown, 
//       phone_number: normalizedPhone,
//       permanent_profile: assistantMemory.permanent_profile || 'اولین تماس مشتری است؛ هنوز هیچ فکت ثابتی ثبت نشده است.',
//       last_interaction: assistantMemory.last_interaction || 'اولین تماس برقرار شده است.',
//       total_calls: contact.totalCalls
//     };
//   }

//   /**
//    * 💾 ۲. آپدیت پرونده مشتری حین مکالمه (نوشتن در حافظه ایزوله)
//    */
//   async updateContactLive(
//     assistantId: string, 
//     rawPhone: string, 
//     data: { name?: string; permanentProfile?: string; lastInteraction?: string }
//   ) {
//     const normalizedPhone = normalizePhoneNumber(rawPhone);
//     const target = await this.getTargetAssistant(assistantId);
//     if (!target) throw new Error('دستیار صوتی یافت نشد.');

//     const contact = await prisma.contact.findUnique({
//       where: { userId_phoneNumber: { userId: target.userId, phoneNumber: normalizedPhone } },
//     });

//     if (!contact) throw new Error('مخاطب در دیتابیس یافت نشد.');

//     let metadata: any = typeof contact.metadata === 'string' ? JSON.parse(contact.metadata) : (contact.metadata || {});
//     if (!metadata.memories) metadata.memories = {};
//     if (!metadata.memories[target.id]) metadata.memories[target.id] = {};

//     // 🌟 ذخیره حافظه فقط در کلید مخصوص همین دستیار
//     if (data.permanentProfile) metadata.memories[target.id].permanent_profile = data.permanentProfile;
//     if (data.lastInteraction) metadata.memories[target.id].last_interaction = data.lastInteraction;

//     let newName = contact.name;
//     if (data.name && isValidRealName(data.name)) newName = data.name.trim();

//     return prisma.contact.update({
//       where: { id: contact.id },
//       data: { name: newName, metadata, lastCallAt: new Date() }
//     });
//   }

//   // بقیه متدها مثل قبل استفاده از userId_phoneNumber
//   async saveContact(assistantId: string, rawPhone: string, name: string) {
//     if (!rawPhone || !isValidRealName(name)) throw new Error('ورودی نامعتبر');
//     const target = await this.getTargetAssistant(assistantId);
//     if (!target) throw new Error('دستیار یافت نشد.');

//     return prisma.contact.upsert({
//       where: { userId_phoneNumber: { userId: target.userId, phoneNumber: normalizePhoneNumber(rawPhone) } },
//       update: { name: name.trim(), lastCallAt: new Date() },
//       create: { userId: target.userId, phoneNumber: normalizePhoneNumber(rawPhone), name: name.trim(), totalCalls: 1 },
//     });
//   }

//   async updateContactMemory(
//     assistantId: string, 
//     rawPhone: string, 
//     memoryData: { permanentProfile: string; lastInteraction: string; nextStep?: string }
//   ) {
//     return this.updateContactLive(assistantId, rawPhone, memoryData);
//   }
// }