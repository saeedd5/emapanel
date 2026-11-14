// backend/src/modules/contacts/identity-sync.service.ts
import { prisma } from '../../utils/prisma';

const PLACEHOLDER_NAME = 'اسم کاربر موجود نیست. اسم کاربر رو بپرس';

// اعتبارسنجی نام واقعی فارسی
function isValidRealName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return false;
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 35) return false;
  if (clean === PLACEHOLDER_NAME || clean.includes('کاربر موجود نیست')) return false;

  const blacklist = ['؟', '?', 'چیه', 'کیه', 'سلام', 'الو', 'خداحافظ', 'ناشناس', 'کاربر', 'مهمان'];
  return !blacklist.some(word => clean.includes(word));
}

// نرمال‌سازی شماره تلفن
function normalizePhone(phone: string): string {
  if (!phone) return '';
  let cleaned = String(phone).replace(/\D/g, '');
  if (cleaned.startsWith('98') && cleaned.length > 10) cleaned = '0' + cleaned.substring(2);
  if (cleaned.length === 10 && cleaned.startsWith('9')) cleaned = '0' + cleaned;
  return cleaned;
}

export class IdentitySyncService {
  
  /**
   * 🌟 موتور اصلی هماهنگ‌سازی دوطرفه User و Contact
   * @param rawPhone شماره تلفن (از هر منبعی: وب یا تلفن)
   * @param incomingName نام جدیدی که ممکن است تازه کشف شده باشد (اختیاری)
   * @param targetUserId شناسه کاربری جهت ایجاد مخاطب (اختیاری)
   */
  static async syncIdentity(rawPhone: string, incomingName?: string | null, targetUserId?: string | null) {
    const phoneNumber = normalizePhone(rawPhone);
    if (!phoneNumber || phoneNumber.length < 3) return null;

    try {
      // ۱. استعلام موازی از هر دو جدول
      const [user, contacts] = await Promise.all([
        prisma.user.findUnique({ where: { phoneNumber } }),
        prisma.contact.findMany({ where: { phoneNumber } })
      ]);

      // ۲. کشف «نام برتر و معتبر» بین تمام منابع
      let masterName: string | null = null;

      if (isValidRealName(incomingName)) {
        masterName = incomingName!.trim();
      } else if (user && isValidRealName(user.name)) {
        masterName = user.name!.trim();
      } else {
        const validContact = contacts.find(c => isValidRealName(c.name));
        if (validContact) masterName = validContact.name!.trim();
      }

      // ۳. پر کردن کمبودهای جدول User
      if (user && masterName && user.name !== masterName) {
        await prisma.user.update({
          where: { id: user.id },
          data: { name: masterName }
        });
        console.log(`🔄 [IDENTITY SYNC] نام کاربر پنل (${phoneNumber}) به «${masterName}» آپدیت شد.`);
      }

      // ۴. پر کردن کمبودهای جدول Contact
      if (contacts.length > 0) {
        for (const contact of contacts) {
          const needsNameUpdate = masterName && (!isValidRealName(contact.name) || contact.name !== masterName);
          if (needsNameUpdate) {
            await prisma.contact.update({
              where: { id: contact.id },
              data: { name: masterName }
            });
            console.log(`🔄 [IDENTITY SYNC] پرونده مخاطب (${phoneNumber}) به نام «${masterName}» همگام شد.`);
          }
        }
      } else if (user || targetUserId) {
        // ۵. اگر در مخاطبین اصلاً رکوردی نبود، یک مخاطب جدید بساز تا در CRM ثبت باشد
        const ownerId = targetUserId || user?.id;
        if (ownerId) {
          await prisma.contact.create({
            data: {
              userId: ownerId,
              phoneNumber,
              name: masterName || PLACEHOLDER_NAME,
              totalCalls: 0,
              metadata: { source: 'auto_identity_sync' }
            }
          });
          console.log(`✨ [IDENTITY SYNC] مخاطب جدید برای (${phoneNumber}) در دیتابیس ساخته شد.`);
        }
      }

      return {
        phoneNumber,
        masterName,
        hasUserAccount: Boolean(user),
        contactsCount: contacts.length
      };

    } catch (error: any) {
      console.error('⚠️ [IDENTITY SYNC ERROR]:', error.message);
      return null;
    }
  }
}