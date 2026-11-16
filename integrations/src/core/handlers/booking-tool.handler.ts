// integrations/src/core/handlers/booking-tool.handler.ts
import { BookingService } from '../../booking/booking.service';
import {
  ensureShamsiDate,
  convertPersianToEnglishNumbers,
  isValidContactPhone,
} from '../telephony.helper';

const bookingService = new BookingService();

export async function handleCheckSlotsTool(assistantId: string, args: any) {
  const slotsResult = await bookingService.checkAvailableSlots(
    assistantId,
    ensureShamsiDate(args.date)
  );
  return {
    status: 'success',
    result: slotsResult.message,
    is_working_day: slotsResult.is_working_day,
  };
}

export async function handleBookAppointmentTool(params: {
  assistantId: string;
  targetPhone: string;
  args: any;
}) {
  const { assistantId, targetPhone, args } = params;
  const customerName = (args.name || args.customer_name || 'کاربر مهمان').trim();
  const customerPhone = isValidContactPhone(targetPhone) ? targetPhone : 'وب چت';

  const bookResult = await bookingService.bookAppointment({
    assistantId,
    customerName,
    customerPhone,
    date: ensureShamsiDate(args.date),
    time: convertPersianToEnglishNumbers(args.time),
  });

  return { status: 'success', result: bookResult.message };
}