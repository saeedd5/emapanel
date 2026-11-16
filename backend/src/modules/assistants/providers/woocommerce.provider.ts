//emapanel/backend/src/modules/assistants/providers/woocommerce.provider.ts
import { runDograhQuery, generateDeterministicUUID, escapeSqlString } from '../dograh.utils';

export class WooCommerceProvider {
  static readonly slug = 'woocommerce';

  static compile(assistant: any, dograhAgentId: string) {
    const isWooActive = 
      assistant.plugins.some((p: any) => p.pluginSlug === 'woocommerce' && p.isActive) ||
      assistant.addons.some((a: any) => a.addonSlug === 'woocommerce' && a.status === 'ACTIVE');

    if (!isWooActive) return { toolUuids: [], promptSection: '' };

    const toolUuids: string[] = [];
    
    // ۱. ابزار استعلام و جستجوی محصولات
    const checkProductUuid = generateDeterministicUUID(`global_check_product_tool`);
    const checkProductTool = `check_product`;

    const productToolDefinition = {
      schema_version: 1, 
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool?phone={{caller_number}}&action=check_product`,
        parameters: [
          { 
            name: "product_name", 
            type: "string", 
            description: "نام محصول یا کلمه 'لیست' برای دریافت محصولات جدید", 
            required: true 
          }
        ],
        timeout_ms: 6000, 
        customMessage: "یک لحظه اجازه بدید فروشگاه رو بررسی کنم...", 
        customMessageType: "text"
      }
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${checkProductUuid}', 2, '${checkProductTool}', 'استعلام محصولات و منوی فروشگاه اینترنتی', 'http_api', 'shopping-bag', '#10B981', 'active', '${escapeSqlString(JSON.stringify(productToolDefinition))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(productToolDefinition))}', updated_at = NOW();
    `);
    toolUuids.push(checkProductUuid);

    // ۲. ابزار جدید استعلام سفارشات مشتری با شماره تلفن تماس‌گیرنده
    const checkOrdersUuid = generateDeterministicUUID(`global_check_orders_tool`);
    const checkOrdersTool = `check_customer_orders`;

    const ordersToolDefinition = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        // شماره تماس خودکار از کانتکست داگراه ارسال می‌شود
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool?phone={{caller_number}}&action=check_orders`,
        parameters: [
          {
            name: "order_id",
            type: "string",
            description: "شناسه یا شماره فاکتور (در صورتی که مشتری آن را اعلام کرد، در غیر این صورت خالی بگذارید)",
            required: false
          }
        ],
        timeout_ms: 6000,
        customMessage: "یک لحظه اجازه بدید وضعیت سفارش شما رو بررسی کنم...",
        customMessageType: "text"
      }
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${checkOrdersUuid}', 2, '${checkOrdersTool}', 'پیگیری و استعلام سفارشات ووکامرس بر اساس شماره مشتری', 'http_api', 'package', '#F59E0B', 'active', '${escapeSqlString(JSON.stringify(ordersToolDefinition))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(ordersToolDefinition))}', updated_at = NOW();
    `);
    toolUuids.push(checkOrdersUuid);

    // ۳. دستورالعمل صوتی برای هدایت هوش مصنوعی
    const promptSection = `\n\n[دستورالعمل سیستم فروشگاه ووکامرس]:
- استعلام محصولات:
  * برای سوالات عمومی («چه کالاهایی دارید»، «لیست اجناس»): ابزار ${checkProductTool} را با product_name="لیست" اجرا کن.
  * برای استعلام قیمت یا موجودی یک کالای خاص: ابزار ${checkProductTool} را با نام کالا اجرا کن.
- پیگیری سفارشات مشتری:
  * اگر مشتری درباره خرید قبلی، بسته یا سفارش خود پرسید («سفارش من ثبت شد؟»، «سفارشم کی می‌رسه؟»، «وضعیت خریدم چیه؟»): بلافاصله ابزار ${checkOrdersTool} را اجرا کن (شماره تلفن مشتری به طور خودکار به فروشگاه ارسال می‌شود).
  * پس از دریافت نتیجه، وضعیت، تاریخ ثبت و اقلام را بسیار خلاصه، شمرده و محترمانه به مشتری بگو.
  * اگر سفارشی یافت نشد، با احترام بگو سفارشی با این شماره در سیستم ثبت نشده است.
  * هرگز وضعیت یا جزئیات سفارش را از خودت حدس نزن.`;

    return { toolUuids, promptSection };
  }
}