// backend/src/modules/assistants/providers/booking.provider.ts
import { runDograhQuery, generateDeterministicUUID, escapeSqlString } from '../dograh.utils';

export class BookingProvider {
  static readonly slug = 'booking';

  static compile(assistant: any, _dograhAgentId?: string) {
    const isBookingActive = assistant.addons.some(
      (a: any) => a.addonSlug === 'booking' && a.status === 'ACTIVE'
    );
    if (!isBookingActive) return { toolUuids: [], promptSection: '' };

    const toolUuids: string[] = [];

    // ۱. ابزار استعلام ساعت‌های خالی (ثابت برای کل سیستم)
    const checkSlotsUuid = generateDeterministicUUID('global_booking_check_slots_tool');
    const checkSlotsTool = 'check_slots';

    const checkDef = {
      schema_version: 1,
      type: 'http_api',
      config: {
        method: 'POST',
        url: 'https://panel.emait.ir/api/v1/integrations/execute-tool?tool=check_slots&phone={{caller_number | fallback:unknown}}',
        preset_parameters: [
          {
            name: 'assistant_id',
            type: 'string',
            value_template: '{{assistant_id}}',
            required: false,
          },
        ],
        parameters: [
          {
            name: 'date',
            type: 'string',
            description:
              'تاریخ نوبت دقیقاً به فرمت عددی شمسی YYYY/MM/DD (مثال: 1403/08/15). هرگز کلماتی مثل فردا، پس‌فردا یا اسم روزهای هفته را ارسال نکن.',
            required: true,
          },
        ],
        timeout_ms: 5000,
        customMessage: 'یک لحظه اجازه بدید تقویم و ساعت‌های خالی رو چک کنم...',
        customMessageType: 'text',
      },
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${checkSlotsUuid}', 2, '${checkSlotsTool}', 'بررسی ساعت‌های خالی تقویم', 'http_api', 'calendar', '#F59E0B', 'active', '${escapeSqlString(JSON.stringify(checkDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(checkDef))}', updated_at = NOW();
    `);

    toolUuids.push(checkSlotsUuid);

    // ۲. ابزار ثبت قطعی نوبت (ثابت برای کل سیستم)
    const bookApptUuid = generateDeterministicUUID('global_booking_book_appointment_tool');
    const bookApptTool = 'book_appointment';

    const bookDef = {
      schema_version: 1,
      type: 'http_api',
      config: {
        method: 'POST',
        url: 'https://panel.emait.ir/api/v1/integrations/execute-tool?tool=book_appointment&phone={{caller_number | fallback:unknown}}',
        preset_parameters: [
          {
            name: 'assistant_id',
            type: 'string',
            value_template: '{{assistant_id}}',
            required: false,
          },
        ],
        parameters: [
          {
            name: 'date',
            type: 'string',
            description:
              'تاریخ نوبت دقیقاً به فرمت عددی شمسی YYYY/MM/DD (مثال: 1403/08/15). هرگز کلمات متنی یا نسبی ارسال نکن.',
            required: true,
          },
          {
            name: 'time',
            type: 'string',
            description: 'ساعت دقیق نوبت به فرمت استاندارد ۲۴ ساعته HH:MM (مثال: 11:30 یا 17:00)',
            required: true,
          },
          {
            name: 'name',
            type: 'string',
            description: 'نام و نام خانوادگی مشتری',
            required: false,
          },
          {
            name: 'phone_number',
            type: 'string',
            description: 'شماره تماس مشتری (مخصوصاً در وب‌چت یا زمانی که شماره دیگری برای نوبت اعلام شود)',
            required: false,
          },
        ],
        timeout_ms: 5000,
        customMessage: 'دارم نوبتتون رو در سیستم ثبت می‌کنم...',
        customMessageType: 'text',
      },
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${bookApptUuid}', 2, '${bookApptTool}', 'ثبت قطعی نوبت در تقویم', 'http_api', 'calendar', '#F59E0B', 'active', '${escapeSqlString(JSON.stringify(bookDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(bookDef))}', updated_at = NOW();
    `);

    toolUuids.push(bookApptUuid);

    const promptSection = `\n\n[دستورالعمل سیستم تقویم و نوبت‌دهی]:
- اطلاعات زمانی امروز: تاریخ امروز {{today_date}} و روز هفته {{today_weekday}} است.
- قوانین طلایی رزرو:
  ۱. هرگز ساعت خالی یا روزهای کاری را از خودت حدس نزن.
  ۲. محاسبه تاریخ: اگر مشتری گفت "فردا"، "پس‌فردا" یا یک روز خاص (مثلاً "دوشنبه آینده")، بر اساس تاریخ امروز ({{today_date}}) تاریخ عددی شمسی آن روز را دقیق محاسبه کن (به فرمت YYYY/MM/DD).
  ۳. استعلام اسلات‌های خالی: فوراً ابزار ${checkSlotsTool} را با فیلد date عددی اجرا کن تا فقط ساعت‌های مجاز و باز را دریافت کنی.
  ۴. اعلام ساعت‌ها به مشتری: فقط ساعت‌هایی که ابزار برگرداند را به مشتری پیشنهاد بده.
  ۵. ثبت قطعی نوبت: به محض تایید ساعت توسط مشتری، ابزار ${bookApptTool} را با فیلدهای date (عددی مثل 1403/08/15)، time (مثل 17:30)، نام مشتری و در صورت نبود شماره تماس، شماره موبایل مشتری (phone_number) اجرا کن تا نوبت در تقویم ثبت شود.
  ۶. هشدار مهم: هرگز کلمات متنی مثل "فردا" یا "دوشنبه" را به پارامتر date ابزارها ارسال نکن؛ پارامتر date باید همیشه فرمت استاندارد YYYY/MM/DD باشد.`;

    return { toolUuids, promptSection };
  }
}