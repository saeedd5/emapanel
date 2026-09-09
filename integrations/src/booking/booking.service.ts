import { PocketBaseClient, BookingData } from './booking.client';
import { prisma } from '../utils/prisma';

export class BookingService {
  private pb = new PocketBaseClient();

  // ۱. استعلام ساعت‌های خالی بر اساس ساعت‌های تنظیمی کاربر و حذف ساعت‌های پرشده
  async checkAvailableSlots(assistantId: string, date: string) {
    const addon = await prisma.assistantAddon.findFirst({
      where: {
        OR: [{ assistantId }, { assistant: { dograhAgentId: assistantId } }],
        addonSlug: 'booking',
        status: 'ACTIVE'
      }
    });

    const config = (addon?.config as any) || {};
    const defaultSlots: string[] = Array.isArray(config.defaultSlots) && config.defaultSlots.length > 0
      ? config.defaultSlots
      : ['10:00', '11:30', '14:00', '16:30', '18:00'];

    const booked = await this.pb.getBookingsByDate(assistantId, date);
    // فقط نوبت‌های تاییدشده یا در انتظار را به عنوان نوبت پر در نظر می‌گیریم
    const bookedTimes = booked.filter((b: any) => b.status !== 'cancelled').map((b: any) => b.time);

    // فیلتر کردن ساعت‌های پرشده
    const available = defaultSlots.filter(t => !bookedTimes.includes(t));

    return {
      date,
      available_slots: available,
      message: available.length > 0
        ? `برای تاریخ ${date}، ساعت‌های ${available.join('، ')} خالی و قابل رزرو است.`
        : `متاسفانه برای تاریخ ${date} تمام ساعت‌های نوبت‌دهی پر شده است.`
    };
  }

  // ۲. ثبت قطعی نوبت مشتری به همراه قفل ضد تداخل (Anti Double-Booking)
  async bookAppointment(data: BookingData) {
    // 🔒 بررسی فیزیکی در پاکت‌بیس: آیا این ساعت قبلاً توسط شخص دیگری رزرو شده است؟
    const booked = await this.pb.getBookingsByDate(data.assistantId, data.date);
    const isAlreadyTaken = booked.some((b: any) => b.time === data.time && b.status !== 'cancelled');

    if (isAlreadyTaken) {
      console.log(`⚠️ [SLOT COLLISION] ساعت ${data.time} برای تاریخ ${data.date} قبلاً پر شده است.`);
      return {
        success: false,
        message: `متاسفانه ساعت ${data.time} در تاریخ ${data.date} قبلاً توسط مشتری دیگری رزرو شده است. لطفاً یک ساعت خالی دیگر را انتخاب بفرمایید.`
      };
    }

    const result = await this.pb.createAppointment(data);
    return {
      success: true,
      booking_id: result.id,
      message: `نوبت شما برای تاریخ ${data.date} ساعت ${data.time} به نام ${data.customerName} با موفقیت ثبت شد.`
    };
  }
}