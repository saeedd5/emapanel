//emapanel/backend/src/modules/contacts/contacts.service.ts
import { prisma } from '../../utils/prisma';
import { ContactType } from '@prisma/client';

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

export interface CreateContactDTO {
  phoneNumber: string;
  name?: string;
  contactType?: ContactType;
  businessType?: string;
  businessName?: string;
  address?: string;
  googleMapUrl?: string;
  nationalId?: string;
  fileNumber?: string;
  metadata?: any;
}

export class ContactsService {

  /**
   * ۱. دریافت لیست مخاطبین با جستجوی جامع و صفحه‌بندی (کاملاً رایگان و پیش‌فرض)
   */
  async getContacts(userId: string, query: { page?: number; limit?: number; search?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Number(query.limit) || 15);
    const skip = (page - 1) * limit;

    const where: any = { userId };

    if (query.search && query.search.trim() !== '') {
      const s = query.search.trim();
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { phoneNumber: { contains: s, mode: 'insensitive' } },
        { businessName: { contains: s, mode: 'insensitive' } },
        { businessType: { contains: s, mode: 'insensitive' } },
        { fileNumber: { contains: s, mode: 'insensitive' } },
        { nationalId: { contains: s, mode: 'insensitive' } }
      ];
    }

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
      hasLicense: true // قابلیت مخاطبین برای تمام کاربران سیستم فعال است
    };
  }

  /**
   * ۲. افزودن یا بروزرسانی دستی مخاطب همراه با تمامی فیلدهای جدید
   */
  async createContact(userId: string, data: CreateContactDTO) {
    if (!data.phoneNumber) {
      throw new Error('شماره تلفن الزامی است.');
    }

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
        contactType: data.contactType || 'CUSTOMER',
        businessType: data.businessType,
        businessName: data.businessName,
        address: data.address,
        googleMapUrl: data.googleMapUrl,
        nationalId: data.nationalId,
        fileNumber: data.fileNumber,
        metadata: data.metadata || {}
      },
      create: {
        userId,
        phoneNumber: normalizedPhone,
        name: data.name,
        contactType: data.contactType || 'CUSTOMER',
        businessType: data.businessType,
        businessName: data.businessName,
        address: data.address,
        googleMapUrl: data.googleMapUrl,
        nationalId: data.nationalId,
        fileNumber: data.fileNumber,
        metadata: data.metadata || {},
        totalCalls: 1
      }
    });
  }

  /**
   * ۳. ویرایش مشخصات مخاطب موجود
   */
  async updateContact(userId: string, id: string, data: Partial<CreateContactDTO>) {
    const existing = await prisma.contact.findFirst({
      where: { id, userId }
    });

    if (!existing) {
      throw new Error('مخاطب یافت نشد یا دسترسی غیرمجاز است.');
    }

    const updateData: any = { ...data };
    if (data.phoneNumber) {
      updateData.phoneNumber = normalizePhoneNumber(data.phoneNumber);
    }

    return prisma.contact.update({
      where: { id },
      data: updateData
    });
  }

  /**
   * ۴. حذف مخاطب
   */
  async deleteContact(userId: string, id: string) {
    const existing = await prisma.contact.findFirst({
      where: { id, userId }
    });

    if (!existing) {
      throw new Error('مخاطب یافت نشد یا دسترسی غیرمجاز است.');
    }

    return prisma.contact.delete({
      where: { id }
    });
  }
}