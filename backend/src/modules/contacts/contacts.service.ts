import { prisma } from '../../utils/prisma';

// نرمال‌ساز پیشرفته شماره‌های ایران به صورت درون‌برنامه‌ای (بدون نیاز به فایل خارجی)
function normalizePhoneNumber(phone: string): string {
  if (!phone) return '';
  let cleaned = phone.replace(/\D/g, ''); // فقط نگه داشتن اعداد
  if (cleaned.startsWith('98')) {
    cleaned = '0' + cleaned.substring(2);
  }
  if (cleaned.length === 10 && cleaned.startsWith('9')) {
    cleaned = '0' + cleaned;
  }
  return cleaned;
}

export class ContactsService {
  // ۱. دریافت لیست مخاطبین با فیلتر لایسنس افزونه مخاطبین
  async getContacts(userId: string, query: { page?: number; limit?: number; search?: string }) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 15;
    const skip = (page - 1) * limit;

    // الف) استخراج دستیارهای کاربر
    const userAssistants = await prisma.assistant.findMany({
      where: { userId },
      select: { id: true }
    });

    const assistantIds = userAssistants.map(a => a.id);

    // ب) بررسی لایسنس فعال مخاطبین
    const activeAddon = await prisma.assistantAddon.findFirst({
      where: {
        assistantId: { in: assistantIds },
        addonSlug: 'contacts',
        status: 'ACTIVE',
        expiresAt: { gte: new Date() }
      }
    });

    if (!activeAddon) {
      return {
        items: [],
        pagination: { page, limit, total: 0, totalPages: 1 },
        hasLicense: false
      };
    }

    // ج) ساخت شرط فیلتر برای سرچ شماره یا نام مخاطب
    const where: any = { userId };

    if (query.search && query.search.trim() !== '') {
      const searchStr = query.search.trim();
      where.OR = [
        { name: { contains: searchStr, mode: 'insensitive' } },
        { phoneNumber: { contains: searchStr, mode: 'insensitive' } }
      ];
    }

    // د) گرفتن مخاطبین از دیتابیس محلی
    const [items, total] = await Promise.all([
      prisma.contact.findMany({
        where,
        skip,
        take: limit,
        orderBy: { lastCallAt: 'desc' }
      }),
      prisma.contact.count({ where })
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      },
      hasLicense: true
    };
  }

  // ۲. افزودن دستی مخاطب جدید یا آپدیت در صورت وجود شماره
  async createContact(userId: string, data: { name: string; phoneNumber: string; metadata?: any }) {
    const normalizedPhone = normalizePhoneNumber(data.phoneNumber);
    
    return prisma.contact.upsert({
      where: {
        userId_phoneNumber: {
          userId,
          phoneNumber: normalizedPhone
        }
      },
      update: {
        name: data.name,
        metadata: data.metadata || {}
      },
      create: {
        userId,
        phoneNumber: normalizedPhone,
        name: data.name,
        metadata: data.metadata || {},
        totalCalls: 1
      }
    });
  }

  // ۳. حذف فیزیکی مخاطب
  async deleteContact(userId: string, id: string) {
    return prisma.contact.delete({
      where: { id, userId }
    });
  }
}