// backend/src/modules/assistants/providers/crm.provider.ts
import { runDograhQuery, generateDeterministicUUID, escapeSqlString } from '../dograh.utils';

export class CrmProvider {
  static readonly slug = 'contacts';
  static readonly isDefaultAlwaysOn = true;

  static compile(dograhAgentId: string) {
    const toolUuids: string[] = [];

    // ۱. ابزار جامع مدیریت پرونده با UUID اختصاصی برای هر دستیار
    const updateMemoryUuid = generateDeterministicUUID(`contact_memory_tool_${dograhAgentId}`);
    const updateMemoryTool = `update_contact_memory`;
    
    const memDef = {
      schema_version: 1, 
      type: "http_api",
      config: {
        method: "POST", 
        // 👈 ارسال آیدی داگراه در URL تا точно بداند مال کدام دستیار است:
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
        parameters: [
          { name: "name", type: "string", description: "نام و نام خانوادگی مشتری (در صورت اعلام)", required: false },
          { name: "permanent_profile", type: "string", description: "شناسنامه، فکت‌های ماندگار، علایق غذایی و شغلی", required: false },
          { name: "last_interaction", type: "string", description: "خلاصه تماس جاری و نتیجه گفتگو", required: false },
          { name: "next_step", type: "string", description: "اقدام بعدی", required: false }
        ],
        timeout_ms: 5000, 
        customMessageType: "text"
      }
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${updateMemoryUuid}', 2, '${updateMemoryTool}', 'بروزرسانی مشخصات و حافظه CRM مشتری', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(memDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(memDef))}', updated_at = NOW();
    `);
    
    toolUuids.push(updateMemoryUuid);

    // 🌟 ۲. پرامپت دقیق شما که به صورت خودکار به نود گلوبال متصل می‌شود
    const promptSection = `\n\n=========================================
[شناسنامه، هویت و پرونده زنده مشتری (CRM)]:
- وضعیت شناسایی: {{is_known}}
- نام مشتری: {{caller_name}}
- آدرس ثبت‌شده: {{customer_address}}
- تعداد تماس‌های قبلی: {{total_calls}} بار
- شناسنامه و علایق ماندگار: {{permanent_profile}}
- خلاصه آخرین تماس قبلی: {{last_interaction}}

[دستورالعمل رفتار با پرونده]:
- اگر {{is_known}} برابر با 'false' است، حتماً نام مشتری را بپرس. با احترام پیگیر نام مشتری باش.
- اگر {{is_known}} برابر با 'true' بود، از نام مشتری {{caller_name}} استفاده بکن.
- نام مشتری را فقط در اول تماس یک بار بگو و از تکرار آزاردهنده آن پرهیز کن.
- با توجه به {{last_interaction}} و {{permanent_profile}} نشان بده که سلیقه و گذشته او را به یاد داری.
- در طول تماس، اگر مشتری علاقه جدید، شغل، غذا، نوشیدنی یا نکته خاصی گفت، ابزار update_contact_memory را اجرا کن تا در permanent_profile ثبت شود (آدرس را اینجا ذخیره نکن، آدرس در زمان ثبت سفارش خودکار ذخیره می‌شود).

[آپدیت حافظه]:
- حواست به تمام مکالمه باشه. به تمام مکالمه هوشیار باش و هر نکته‌ای که متوجه شدی رو بلافاصله update_contact_memory رو اجرا کن در سکوت کامل بدون اینکه چیزی به کاربر بگی تا حافظه آپدیت بشه.
- در آخر تماس جمع‌بندی کن و یک خلاصه عالی برای last_interaction بنویس و ابزار update_contact_memory را اجرا کن.`;

    return { toolUuids, promptSection };
  }
}