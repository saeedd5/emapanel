//backend/src/modules/booking/booking.service.ts

import axios from 'axios';
import { prisma } from '../../utils/prisma';

export interface BookingScheduleConfig {
  serviceName: string;
  defaultSlots: string[];      // لیست ساعت‌های نوبت (مثال: ["10:00", "11:30", "15:00", "17:30"])
  workingDays: string[];       // روزهای کاری هفته
  slotDurationMinutes: number; // مدت زمان هر نوبت
  autoConfirm: boolean;
}

const DEFAULT_CONFIG: BookingScheduleConfig = {
  serviceName: 'مشاوره و خدمات تخصصی',
  defaultSlots: ['10:00', '11:30', '14:00', '16:30', '18:00'],
  workingDays: ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه'],
  slotDurationMinutes: 45,
  autoConfirm: true
};

export class BookingService {
  private pbClient = axios.create({
    baseURL: 'http://127.0.0.1:8090/api',
    timeout: 4000,
  });

  // ۱. دریافت کانفیگ ساعت‌های کاری و وضعیت لایسنس دستیار
  async getAssistantBookingConfig(userId: string, assistantId: string) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
      include: {
        addons: {
          where: { addonSlug: 'booking' }
        }
      }
    });

    if (!assistant) throw new Error('دستیار یافت نشد.');

    const bookingAddon = assistant.addons.find(a => a.addonSlug === 'booking');
    const hasLicense = Boolean(bookingAddon && bookingAddon.status === 'ACTIVE' && (!bookingAddon.expiresAt || bookingAddon.expiresAt >= new Date()));
    
    // لود کانفیگ ذخیره‌شده یا مقدار پیش‌فرض
    const rawConfig = (bookingAddon?.config as any) || {};
    const config: BookingScheduleConfig = {
      serviceName: rawConfig.serviceName || DEFAULT_CONFIG.serviceName,
      defaultSlots: Array.isArray(rawConfig.defaultSlots) && rawConfig.defaultSlots.length > 0 ? rawConfig.defaultSlots : DEFAULT_CONFIG.defaultSlots,
      workingDays: Array.isArray(rawConfig.workingDays) ? rawConfig.workingDays : DEFAULT_CONFIG.workingDays,
      slotDurationMinutes: rawConfig.slotDurationMinutes || DEFAULT_CONFIG.slotDurationMinutes,
      autoConfirm: rawConfig.autoConfirm ?? DEFAULT_CONFIG.autoConfirm,
    };

    return {
      assistantId: assistant.id,
      assistantName: assistant.name,
      dograhAgentId: assistant.dograhAgentId,
      hasLicense,
      expiresAt: bookingAddon?.expiresAt || null,
      config
    };
  }

  // ۲. به‌روزرسانی ساعت‌های کاری و اسلات‌های خالی دستیار توسط کاربر
  async updateAssistantBookingConfig(userId: string, assistantId: string, newConfig: Partial<BookingScheduleConfig>) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId }
    });

    if (!assistant) throw new Error('دستیار یافت نشد.');

    const existingAddon = await prisma.assistantAddon.findUnique({
      where: {
        assistantId_addonSlug: { assistantId, addonSlug: 'booking' }
      }
    });

    const currentConfig = (existingAddon?.config as any) || DEFAULT_CONFIG;
    const mergedConfig = { ...currentConfig, ...newConfig };

    const updated = await prisma.assistantAddon.upsert({
      where: {
        assistantId_addonSlug: { assistantId, addonSlug: 'booking' }
      },
      update: {
        config: mergedConfig
      },
      create: {
        assistantId,
        addonSlug: 'booking',
        config: mergedConfig
      }
    });

    console.log(`⏰ [SCHEDULE UPDATED] ساعت‌های کاری دستیار ${assistant.name} با موفقیت در دیتابیس به‌روزرسانی شد.`);
    return { success: true, config: updated.config };
  }

  // ۳. استخراج نوبت‌های تقویم و جدول از دیتابیس پاکت‌بیس
  async getAppointments(userId: string, assistantId: string, query: { page?: number; limit?: number; search?: string; status?: string; date?: string }) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 20;

    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
      include: { addons: { where: { addonSlug: 'booking' } } }
    });

    if (!assistant) throw new Error('دستیار یافت نشد.');

    const bookingAddon = assistant.addons[0];
    const hasLicense = Boolean(bookingAddon && bookingAddon.status === 'ACTIVE' && (!bookingAddon.expiresAt || bookingAddon.expiresAt >= new Date()));

    if (!hasLicense) {
      return { items: [], pagination: { page, limit, total: 0, totalPages: 1 }, hasLicense: false };
    }

    // شناسه‌های دستیار برای مچ شدن در پاکت‌بیس
    const validIds = [assistant.id, assistant.dograhAgentId].filter(Boolean) as string[];
    const idFilters = validIds.map(id => `assistant_id = "${id}"`).join(' || ');
    let filterStr = `(${idFilters})`;

    if (query.search && query.search.trim()) {
      const s = query.search.trim();
      filterStr += ` && (customer_name ~ "${s}" || customer_phone ~ "${s}")`;
    }

    if (query.status && query.status.trim()) {
      filterStr += ` && status = "${query.status.trim()}"`;
    }

 if (query.date && query.date.trim()) {
      const cleanDate = query.date.trim().replace(/-/g, '/');
      filterStr += ` && date ~ "${cleanDate}"`;
    }

    try {
      const pbRes = await this.pbClient.get('/collections/appointments/records', {
        params: {
          page,
          perPage: limit,
          filter: filterStr,
          sort: '-created'
        }
      });

      const items = (pbRes.data?.items || []).map((item: any) => ({
        id: item.id,
        assistantId: assistant.id,
        assistantName: assistant.name,
        customerName: item.customer_name || 'کاربر ناشناس',
        customerPhone: item.customer_phone || '-',
        serviceName: item.service_name || 'مشاوره و خدمات',
        date: item.date,
        time: item.time,
        status: item.status || 'confirmed',
        notes: item.notes || '',
        createdAt: item.created,
      }));

      return {
        items,
        pagination: {
          page: pbRes.data?.page || 1,
          limit: pbRes.data?.perPage || limit,
          total: pbRes.data?.totalItems || 0,
          totalPages: pbRes.data?.totalPages || 1
        },
        hasLicense: true
      };
    } catch (error: any) {
      return { items: [], pagination: { page, limit, total: 0, totalPages: 1 }, hasLicense: true };
    }
  }

  // ۴. ثبت دستی نوبت جدید از پنل
  async createManualAppointment(userId: string, data: { assistantId: string; customerName: string; customerPhone: string; serviceName?: string; date: string; time: string; notes?: string }) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: data.assistantId, userId }
    });

    if (!assistant) throw new Error('دستیار یافت نشد.');

    const pbRes = await this.pbClient.post('/collections/appointments/records', {
      assistant_id: assistant.dograhAgentId || assistant.id,
      customer_name: data.customerName,
      customer_phone: data.customerPhone,
      service_name: data.serviceName || 'مشاوره و خدمات',
      date: data.date,
      time: data.time,
      status: 'confirmed',
      notes: data.notes || '',
    });

    return pbRes.data;
  }

  // ۵. تغییر وضعیت نوبت (تایید / لغو)
  async updateAppointmentStatus(userId: string, appointmentId: string, status: string) {
    const pbRes = await this.pbClient.patch(`/collections/appointments/records/${appointmentId}`, {
      status
    });
    return pbRes.data;
  }

  // ۶. حذف فیزیکی نوبت
  async deleteAppointment(userId: string, appointmentId: string) {
    await this.pbClient.delete(`/collections/appointments/records/${appointmentId}`);
    return { success: true, message: 'نوبت با موفقیت حذف شد.' };
  }
}