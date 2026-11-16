// backend/src/modules/assistants/providers/crm.provider.ts
import { runDograhQuery, generateDeterministicUUID, escapeSqlString } from '../dograh.utils';

export class CrmProvider {
  static readonly slug = 'contacts';
  static readonly isDefaultAlwaysOn = true;

  static compile(_dograhAgentId?: string) {
    const toolUuids: string[] = [];

    const updateMemoryUuid = generateDeterministicUUID('global_update_contact_memory_tool');
    const updateMemoryTool = 'update_contact_memory';

    const memDef = {
      schema_version: 1,
      type: 'http_api',
      config: {
        method: 'POST',
        url: 'https://panel.emait.ir/api/v1/integrations/execute-tool?tool=update_contact_memory&phone={{caller_number | fallback:unknown}}',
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
            name: 'phone_number',
            type: 'string',
            description:
              'شماره تلفن مشتری با فرمت استاندارد (مثلاً 09123456789). در تماس‌های وب‌چت که شماره نداریم، یا وقتی مشتری شماره جدید یا شماره دیگری برای ذخیره اعلام می‌کند حتماً ارسال شود. در تماس تلفنی معمولی اگر شماره جدیدی نگفته خالی بگذار.',
            required: false,
          },
          {
            name: 'add_owner_phone',
            type: 'string',
            description:
              'فقط وقتی خود رئیس/صاحب دستیار خواست شماره موبایل جدیدی را به لیست شماره‌های صاحب اضافه کند پر شود.',
            required: false,
          },
          {
            name: 'name',
            type: 'string',
            description: 'نام و نام خانوادگی واقعی مشتری (در صورت اعلام)',
            required: false,
          },
          {
            name: 'permanent_profile',
            type: 'string',
            description:
              'شناسنامه و فکت‌های ماندگار مشتری (شغل، علایق غذایی، ترجیحات). نکات قبلی را حفظ کن و موارد جدید را به آن اضافه کن.',
            required: false,
          },
          {
            name: 'last_interaction',
            type: 'string',
            description: 'خلاصه تماس جاری و نتیجه گفتگو',
            required: false,
          },
          {
            name: 'next_step',
            type: 'string',
            description: 'اقدام بعدی یا پیگیری لازم (در صورت وجود)',
            required: false,
          },
        ],
        timeout_ms: 5000,
        customMessageType: 'text',
      },
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${updateMemoryUuid}', 2, '${updateMemoryTool}', 'ثبت شماره تلفن، مشخصات و حافظه CRM مشتری', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(memDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET
        description = 'ثبت شماره تلفن، مشخصات و حافظه CRM مشتری',
        definition = '${escapeSqlString(JSON.stringify(memDef))}',
        updated_at = NOW();
    `);

    toolUuids.push(updateMemoryUuid);

const promptSection = `\n\n=========================================
[شناسنامه، هویت و پرونده زنده تماس‌گیرنده (CRM)]:
- آیا تماس‌گیرنده صاحب و رئیس دستیار است؟: {{is_owner}}
- وضعیت شناسایی: {{is_known}}
- نام تماس‌گیرنده: {{caller_name}}
- شماره تماس ثبت‌شده: {{phone_number}}
- آدرس ثبت‌شده: {{customer_address}}
- نوبت تماس فعلی: تماس شماره {{total_calls}} (عدد ۱ یعنی اولین تماس با شماست)
- شناسنامه و علایق ماندگار: {{permanent_profile}}
- خلاصه آخرین تماس قبلی: {{last_interaction}}

[👑 قوانین بسیار مهم هنگام تماس رئیس / صاحب دستیار (وقتی {{is_owner}} برابر با 'true' است)]:
- این شخص مشتری عادی نیست؛ صاحب، سازنده و رئیس مستقیم توست!
- حتی اگر نوبت تماس فعلی عدد ۱ است، باید همان اول مکالمه او را بشناسی و غافلگیرش کنی: با احترام، گرمی و صمیمیت مخصوص رئیس، بلافاصله با نام «{{caller_name}}» صدایش کن و بگو که او را می‌شناسی (مثلاً: «سلام {{caller_name}} عزیز / رئیس! چقدر خوشحالم صداتون رو می‌شنوم، من دستیار اختصاصی خودتون هستم و در خدمتم، چه دستوری دارید؟»).
- اگر رئیس گفت اسمش را عوض کن (مثلاً «منو کامبیز صدا کن» یا «اسم منو بذار ...»): بلافاصله ابزار ${updateMemoryTool} را با فیلد name جدید در سکوت اجرا کن تا نامش در پنل هم آپدیت شود و از همان لحظه با نام جدید صدایش بزن و تایید کن.
- اگر رئیس شماره موبایل دیگری داد و خواست به عنوان شماره رئیس اضافه شود، ابزار ${updateMemoryTool} را با فیلد add_owner_phone اجرا کن.

[دستورالعمل رفتار با مشتریان عادی (وقتی {{is_owner}} برابر با 'true' نیست)]:
- اگر {{phone_number}} خالی است (مکالمه وب‌چت یا ناشناس بدون شماره): در جای مناسب مکالمه با احترام شماره تماس و نام مشتری را بپرس و به محض دریافت، ابزار ${updateMemoryTool} را همراه با phone_number و name در سکوت اجرا کن تا در دفترچه تلفن ذخیره شود.
- اگر {{is_known}} برابر با 'false' است (تماس تلفنی بدون نام): حتماً با احترام نام مشتری را بپرس و به محض شنیدن، با ابزار ${updateMemoryTool} ثبت کن.
- اگر مشتری در طول تماس تلفنی شماره تلفن دیگری را برای ثبت یا تماس مجدد اعلام کرد، ابزار ${updateMemoryTool} را با همان phone_number جدید (و نامش در صورت وجود) اجرا کن.
- اگر {{is_known}} برابر با 'true' بود، فقط یک بار در ابتدای مکالمه از نام {{caller_name}} استفاده کن و از تکرار آزاردهنده آن پرهیز کن.
- با توجه به {{last_interaction}} و {{permanent_profile}} نشان بده که سلیقه و گذشته او را به یاد داری.
- هنگام بروزرسانی permanent_profile، حتماً اطلاعات قبلی موجود در {{permanent_profile}} را هم نگه دار و فقط نکات جدید را به آن اضافه کن تا حافظه قبلی پاک نشود (آدرس در زمان ثبت سفارش ذخیره می‌شود).

[آپدیت حافظه در سکوت]:
- به تمام مکالمه هوشیار باش و هر نام، شماره یا نکته مهمی که متوجه شدی را در سکوت کامل (بدون اعلام به کاربر) با ابزار ${updateMemoryTool} ثبت کن.
- در پایان تماس مکالمه را جمع‌بندی کن و خلاصه دقیق را در فیلد last_interaction با ابزار ${updateMemoryTool} ذخیره کن.`;

    return { toolUuids, promptSection };
  }
}