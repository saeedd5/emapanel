// backend/src/modules/contacts/contacts.service.ts
import { prisma } from '../../utils/prisma';
import { ContactType } from '@prisma/client';
import { normalizePhoneNumber, isValidContactPhone } from '../../utils/phone';

const LEGACY_PLACEHOLDER_PREFIX = 'اسم کاربر موجود نیست';

function sanitizeContactName(name?: string | null): string | null {
  if (!name || typeof name !== 'string') return null;
  const clean = name.trim();
  if (!clean || clean.includes(LEGACY_PLACEHOLDER_PREFIX)) return null;
  return clean;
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

export interface CreateContactDTO {
  phoneNumber: string;
  assistantId?: string | null;
  name?: string | null;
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
   * ۱. دریافت لیست مخاطبین تمام دستیارهای کاربر (با پشتیبانی از فیلتر دستیار و صفحه‌بندی)
   */
  async getContacts(
    userId: string,
    query: { page?: number; limit?: number; search?: string; assistantId?: string }
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Number(query.limit) || 15);
    const skip = (page - 1) * limit;

    const where: any = { userId };

    if (query.assistantId && query.assistantId.trim() !== '') {
      if (query.assistantId === 'unassigned') {
        where.assistantId = null;
      } else {
        where.assistantId = query.assistantId.trim();
      }
    }

    if (query.search && query.search.trim() !== '') {
      const s = query.search.trim();
      const normalizedSearchPhone = normalizePhoneNumber(s);
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { phoneNumber: { contains: s, mode: 'insensitive' } },
        ...(normalizedSearchPhone && normalizedSearchPhone !== s
          ? [{ phoneNumber: { contains: normalizedSearchPhone } }]
          : []),
        { businessName: { contains: s, mode: 'insensitive' } },
        { businessType: { contains: s, mode: 'insensitive' } },
        { fileNumber: { contains: s, mode: 'insensitive' } },
        { nationalId: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [rawItems, total] = await Promise.all([
      prisma.contact.findMany({
        where,
        skip,
        take: limit,
        orderBy: { lastCallAt: 'desc' },
        include: {
          assistant: {
            select: { id: true, name: true },
          },
        },
      }),
      prisma.contact.count({ where }),
    ]);

    const items = rawItems.map(item => {
      const meta = parseMetadata(item.metadata);
      const memory = item.assistantId ? meta?.memories?.[item.assistantId] || {} : {};
      return {
        ...item,
        name: sanitizeContactName(item.name),
        assistantName: item.assistant?.name || null,
        memorySummary: memory.last_interaction || meta.last_interaction || null,
        permanentProfile: memory.permanent_profile || null,
      };
    });

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
      hasLicense: true,
    };
  }

  /**
   * ۲. افزودن یا بروزرسانی دستی مخاطب (ایزوله‌شده برای دستیار انتخابی بدون پاک کردن حافظه AI)
   */
  async createContact(userId: string, data: CreateContactDTO) {
    if (!data.phoneNumber || !isValidContactPhone(data.phoneNumber)) {
      throw new Error('لطفاً یک شماره تلفن معتبر وارد کنید.');
    }

    const normalizedPhone = normalizePhoneNumber(data.phoneNumber);
    const cleanName = sanitizeContactName(data.name);

    let targetAssistantId: string | null = data.assistantId ? data.assistantId.trim() : null;
    if (targetAssistantId) {
      const ownedAssistant = await prisma.assistant.findFirst({
        where: { id: targetAssistantId, userId },
        select: { id: true },
      });
      if (!ownedAssistant) {
        throw new Error('دستیار انتخاب‌شده یافت نشد یا متعلق به شما نیست.');
      }
      targetAssistantId = ownedAssistant.id;
    }

    if (targetAssistantId) {
      const existing = await prisma.contact.findUnique({
        where: {
          assistantId_phoneNumber: {
            assistantId: targetAssistantId,
            phoneNumber: normalizedPhone,
          },
        },
      });

      const mergedMetadata = {
        ...parseMetadata(existing?.metadata),
        ...(data.metadata && typeof data.metadata === 'object' ? data.metadata : {}),
      };

      if (existing) {
        return prisma.contact.update({
          where: { id: existing.id },
          data: {
            ...(cleanName !== null ? { name: cleanName } : {}),
            ...(data.contactType !== undefined ? { contactType: data.contactType } : {}),
            ...(data.businessType !== undefined ? { businessType: data.businessType } : {}),
            ...(data.businessName !== undefined ? { businessName: data.businessName } : {}),
            ...(data.address !== undefined ? { address: data.address?.trim() || null } : {}),
            ...(data.googleMapUrl !== undefined ? { googleMapUrl: data.googleMapUrl } : {}),
            ...(data.nationalId !== undefined ? { nationalId: data.nationalId } : {}),
            ...(data.fileNumber !== undefined ? { fileNumber: data.fileNumber } : {}),
            metadata: mergedMetadata,
          },
          include: { assistant: { select: { id: true, name: true } } },
        });
      }

      return prisma.contact.create({
        data: {
          userId,
          assistantId: targetAssistantId,
          phoneNumber: normalizedPhone,
          name: cleanName,
          contactType: data.contactType || 'CUSTOMER',
          businessType: data.businessType,
          businessName: data.businessName,
          address: data.address?.trim() || null,
          googleMapUrl: data.googleMapUrl,
          nationalId: data.nationalId,
          fileNumber: data.fileNumber,
          metadata: mergedMetadata,
          totalCalls: 0,
        },
        include: { assistant: { select: { id: true, name: true } } },
      });
    }

    // حالت بدون دستیار (برای سازگاری با درخواست‌های عمومی بدون assistantId)
    const existingUnassigned = await prisma.contact.findFirst({
      where: { userId, assistantId: null, phoneNumber: normalizedPhone },
    });

    if (existingUnassigned) {
      const mergedMetadata = {
        ...parseMetadata(existingUnassigned.metadata),
        ...(data.metadata && typeof data.metadata === 'object' ? data.metadata : {}),
      };
      return prisma.contact.update({
        where: { id: existingUnassigned.id },
        data: {
          ...(cleanName !== null ? { name: cleanName } : {}),
          ...(data.address !== undefined ? { address: data.address?.trim() || null } : {}),
          metadata: mergedMetadata,
        },
      });
    }

    return prisma.contact.create({
      data: {
        userId,
        assistantId: null,
        phoneNumber: normalizedPhone,
        name: cleanName,
        contactType: data.contactType || 'CUSTOMER',
        businessType: data.businessType,
        businessName: data.businessName,
        address: data.address?.trim() || null,
        googleMapUrl: data.googleMapUrl,
        nationalId: data.nationalId,
        fileNumber: data.fileNumber,
        metadata: data.metadata && typeof data.metadata === 'object' ? data.metadata : {},
        totalCalls: 0,
      },
    });
  }

  /**
   * ۳. ویرایش مشخصات مخاطب موجود (با حفظ کامل حافظه AI در metadata)
   */
  async updateContact(userId: string, id: string, data: Partial<CreateContactDTO>) {
    const existing = await prisma.contact.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new Error('مخاطب یافت نشد یا دسترسی غیرمجاز است.');
    }

    let targetPhone = existing.phoneNumber;
    if (data.phoneNumber !== undefined) {
      if (!isValidContactPhone(data.phoneNumber)) {
        throw new Error('شماره تلفن وارد شده معتبر نیست.');
      }
      targetPhone = normalizePhoneNumber(data.phoneNumber);
    }

    let targetAssistantId = existing.assistantId;
    if (data.assistantId !== undefined) {
      if (data.assistantId === null || data.assistantId === '') {
        targetAssistantId = null;
      } else {
        const ownedAssistant = await prisma.assistant.findFirst({
          where: { id: data.assistantId, userId },
          select: { id: true },
        });
        if (!ownedAssistant) {
          throw new Error('دستیار انتخاب‌شده یافت نشد.');
        }
        targetAssistantId = ownedAssistant.id;
      }
    }

    // جلوگیری از خطای تکراری در دستیار مقصد
    if (
      targetAssistantId &&
      (targetPhone !== existing.phoneNumber || targetAssistantId !== existing.assistantId)
    ) {
      const duplicate = await prisma.contact.findUnique({
        where: {
          assistantId_phoneNumber: {
            assistantId: targetAssistantId,
            phoneNumber: targetPhone,
          },
        },
      });
      if (duplicate && duplicate.id !== existing.id) {
        throw new Error('مخاطبی با این شماره تلفن قبلاً در این دستیار ثبت شده است.');
      }
    }

    const mergedMetadata = {
      ...parseMetadata(existing.metadata),
      ...(data.metadata && typeof data.metadata === 'object' ? data.metadata : {}),
    };

    return prisma.contact.update({
      where: { id },
      data: {
        phoneNumber: targetPhone,
        assistantId: targetAssistantId,
        ...(data.name !== undefined ? { name: sanitizeContactName(data.name) } : {}),
        ...(data.contactType !== undefined ? { contactType: data.contactType } : {}),
        ...(data.businessType !== undefined ? { businessType: data.businessType } : {}),
        ...(data.businessName !== undefined ? { businessName: data.businessName } : {}),
        ...(data.address !== undefined ? { address: data.address?.trim() || null } : {}),
        ...(data.googleMapUrl !== undefined ? { googleMapUrl: data.googleMapUrl } : {}),
        ...(data.nationalId !== undefined ? { nationalId: data.nationalId } : {}),
        ...(data.fileNumber !== undefined ? { fileNumber: data.fileNumber } : {}),
        metadata: mergedMetadata,
      },
      include: { assistant: { select: { id: true, name: true } } },
    });
  }

  /**
   * ۴. حذف مخاطب
   */
  async deleteContact(userId: string, id: string) {
    const existing = await prisma.contact.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new Error('مخاطب یافت نشد یا دسترسی غیرمجاز است.');
    }

    return prisma.contact.delete({
      where: { id },
    });
  }
}