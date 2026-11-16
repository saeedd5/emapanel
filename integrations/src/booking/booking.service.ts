// emapanel/integrations/src/booking/booking.service.ts
import { PocketBaseClient, BookingData } from './booking.client';
import { prisma } from '../utils/prisma';
import { ContactsService } from '../contacts/contacts.service';
import { normalizePhoneNumber, isValidContactPhone } from '../core/telephony.helper';

// 🗓️ مبدل ریاضی تاریخ شمسی به میلادی جهت استخراج روز هفته
function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  let sal_a, gy, gm, gd, days;
  jy += 1595;
  days =
    -355668 +
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  gd = days + 1;
  sal_a = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  for (gm = 0; gm < 13 && gd > sal_a[gm]; gm++) gd -= sal_a[gm];
  return [gy, gm, gd];
}

function getShamsiWeekday(shamsiDateStr: string): string {
  if (!shamsiDateStr) return '';
  const clean = shamsiDateStr.replace(/-/g, '/').trim();
  const parts = clean.split('/').map(Number);
  if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) {
    return '';
  }
  const [gy, gm, gd] = jalaliToGregorian(parts[0], parts[1], parts[2]);
  const d = new Date(gy, gm - 1, gd);
  const days = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];
  return days[d.getDay()];
}

export class BookingService {
  private pb = new PocketBaseClient();
  private contactsService = new ContactsService();

  // ۱. استعلام ساعت‌های خالی با بررسی روزهای کاری (workingDays) و ساعت‌های پرشده
  async checkAvailableSlots(assistantId: string, date: string) {
    const addon = await prisma.assistantAddon.findFirst({
      where: {
        OR: [{ assistantId }, { assistant: { dograhAgentId: assistantId } }],
        addonSlug: 'booking',
        status: 'ACTIVE',
      },
    });

    const config = (addon?.config as any) || {};
    const defaultSlots: string[] =
      Array.isArray(config.defaultSlots) && config.defaultSlots.length > 0
        ? config.defaultSlots
        : ['10:00', '11:30', '14:00', '16:30', '18:00'];

    const workingDays: string[] =
      Array.isArray(config.workingDays) && config.workingDays.length > 0
        ? config.workingDays
        : ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه'];

    const weekday = getShamsiWeekday(date);
    if (weekday && !workingDays.includes(weekday)) {
      console.log(`🚫 [CLOSED DAY] تاریخ ${date} (${weekday}) روز تعطیل مجموعه است.`);
      return {
        date,
        available_slots: [],
        is_working_day: false,
        message: `تاریخ ${date} روز ${weekday} است و مجموعه در این روز نوبت‌دهی ندارد. روزهای کاری مجموعه: ${workingDays.join('، ')} می‌باشد.`,
      };
    }

    const booked = await this.pb.getBookingsByDate(assistantId, date);
    const bookedTimes = booked.filter((b: any) => b.status !== 'cancelled').map((b: any) => b.time);

    const available = defaultSlots.filter(t => !bookedTimes.includes(t));

    return {
      date,
      available_slots: available,
      is_working_day: true,
      message:
        available.length > 0
          ? `برای تاریخ ${date} (${weekday})، ساعت‌های ${available.join('، ')} خالی و قابل رزرو است.`
          : `متاسفانه برای تاریخ ${date} تمام ساعت‌های نوبت‌دهی پر شده است.`,
    };
  }

  // همگام‌سازی مخاطب دستیار پس از ثبت قطعی نوبت
  async syncContactOnBooking(data: {
    assistantId: string;
    customerPhone?: string;
    customerName?: string;
    date: string;
    time: string;
  }) {
    if (!isValidContactPhone(data.customerPhone)) return null;
    const cleanPhone = normalizePhoneNumber(data.customerPhone);
    const safeName =
      data.customerName && data.customerName.trim() !== 'کاربر مهمان'
        ? data.customerName.trim()
        : null;

    return this.contactsService.updateContactLive(data.assistantId, cleanPhone, {
      name: safeName,
      lastInteraction: `ثبت نوبت برای تاریخ ${data.date} ساعت ${data.time}`,
    });
  }

  // ۲. ثبت قطعی نوبت مشتری به همراه قفل ضد تداخل و ثبت خودکار در مخاطبین دستیار
  async bookAppointment(data: BookingData) {
    const cleanPhone = isValidContactPhone(data.customerPhone)
      ? normalizePhoneNumber(data.customerPhone)
      : data.customerPhone;

    const booked = await this.pb.getBookingsByDate(data.assistantId, data.date);
    const isAlreadyTaken = booked.some((b: any) => b.time === data.time && b.status !== 'cancelled');

    if (isAlreadyTaken) {
      console.log(`⚠️ [SLOT COLLISION] ساعت ${data.time} در تاریخ ${data.date} همزمان پر شد.`);

      const addon = await prisma.assistantAddon.findFirst({
        where: {
          OR: [{ assistantId: data.assistantId }, { assistant: { dograhAgentId: data.assistantId } }],
          addonSlug: 'booking',
          status: 'ACTIVE',
        },
      });
      const config = (addon?.config as any) || {};
      const defaultSlots: string[] = config.defaultSlots || ['10:00', '11:30', '14:00', '16:30', '18:00'];
      const bookedTimes = booked.filter((b: any) => b.status !== 'cancelled').map((b: any) => b.time);
      const remainingSlots = defaultSlots.filter(t => !bookedTimes.includes(t) && t !== data.time);

      const altHelp =
        remainingSlots.length > 0
          ? `اما ساعت‌های ${remainingSlots.join('، ')} هنوز خالی هستند.`
          : `و متاسفانه برای این روز ساعت خالی دیگری نمانده است.`;

      return {
        success: false,
        message: `متاسفانه ساعت ${data.time} در تاریخ ${data.date} همین لحظه رزرو شد، ${altHelp} لطفاً یک ساعت دیگر را انتخاب بفرمایید.`,
      };
    }

    const result = await this.pb.createAppointment({
      ...data,
      customerPhone: cleanPhone,
    });

    try {
      await this.syncContactOnBooking({
        assistantId: data.assistantId,
        customerPhone: cleanPhone,
        customerName: data.customerName,
        date: data.date,
        time: data.time,
      });
    } catch (err: any) {
      console.warn('⚠️ [BOOKING CONTACT SYNC WARN]:', err.message);
    }

    return {
      success: true,
      booking_id: result.id,
      message: `نوبت شما برای تاریخ ${data.date} ساعت ${data.time} به نام ${data.customerName} با موفقیت ثبت قطعی شد.`,
    };
  }
}