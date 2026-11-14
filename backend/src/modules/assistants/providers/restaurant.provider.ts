// import { prisma } from '../../../utils/prisma';
// import { runDograhQuery, generateDeterministicUUID, escapeSqlString } from '../dograh.utils';

// export class RestaurantProvider {
//   static readonly slug = 'restaurant';

//   static async compile(assistant: any, dograhAgentId: string) {
//     const isRestaurantActive = assistant.addons.some((a: any) => a.addonSlug === 'restaurant' && a.status === 'ACTIVE');
//     if (!isRestaurantActive) return { toolUuids: [], promptSection: '' };

//     const topMenuItems = await prisma.menuItem.findMany({
//       where: { assistantId: assistant.id, isAvailable: true },
//       take: 5,
//       orderBy: { createdAt: 'asc' }
//     });

//     let topMenuText = '';
//     if (topMenuItems.length > 0) {
//       topMenuText = '\n[منوی اصلی کافه رستوران (قیمت قطعی)]:\n' + 
//         topMenuItems.map((item, idx) => `${idx + 1}. ${item.name} - قیمت: ${Number(item.price).toLocaleString('fa-IR')} تومان ${item.description ? '(' + item.description + ')' : ''}`).join('\n');
//     }

//     const checkMenuUuid = generateDeterministicUUID(`check_menu-${dograhAgentId}`);
//     const checkMenuTool = `check_menu_${dograhAgentId}`;
//     const checkDef = {
//       schema_version: 1, type: "http_api",
//       config: {
//         method: "POST", url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//         parameters: [{ name: "query", type: "string", description: "نام غذا یا کلمه منو", required: false }],
//         timeout_ms: 4500, customMessage: "یک لحظه اجازه بدید منو رو بررسی کنم", customMessageType: "text"
//       }
//     };
//     runDograhQuery(`
//       INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//       VALUES ('${checkMenuUuid}', 2, '${checkMenuTool}', 'استعلام منوی رستوران', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(checkDef))}', 2, NOW(), NOW())
//       ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(checkDef))}', updated_at = NOW();
//     `);

//     const submitOrderUuid = generateDeterministicUUID(`submit_order-${dograhAgentId}`);
//     const submitOrderTool = `submit_order_${dograhAgentId}`;
//     const orderDef = {
//       schema_version: 1, type: "http_api",
//       config: {
//         method: "POST", url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//         parameters: [
//           { name: "items", type: "string", description: "اقلام و تعداد سفارش", required: true },
//           { name: "total_amount", type: "number", description: "مبلغ کل سفارش به تومان", required: true },
//           { name: "customer_name", type: "string", description: "نام مشتری", required: false },
//           { name: "address", type: "string", description: "آدرس تحویل", required: false }
//         ],
//         timeout_ms: 5000, customMessageType: "text"
//       }
//     };
//     runDograhQuery(`
//       INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//       VALUES ('${submitOrderUuid}', 2, '${submitOrderTool}', 'ثبت سفارش غذا', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(orderDef))}', 2, NOW(), NOW())
//       ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(orderDef))}', updated_at = NOW();
//     `);

//     const promptSection = `\n\n[دستورالعمل سیستم رستوران و سفارش غذا]:
// ${topMenuText}
// - اگر غذایی خارج از منوی بالا خواستند، ابزار ${checkMenuTool} را اجرا کن.
// - برای ثبت سفارش نهایی، اقلام و آدرس را تایید کرده و ابزار ${submitOrderTool} را اجرا کن.`;

//     return { toolUuids: [checkMenuUuid, submitOrderUuid], promptSection };
//   }
// }





// backend/src/modules/assistants/providers/restaurant.provider.ts
import { runDograhQuery, generateDeterministicUUID, escapeSqlString } from '../dograh.utils';
import { prisma } from '../../../utils/prisma';

export class RestaurantProvider {
  static readonly slug = 'restaurant';

  static async compile(assistant: any, dograhAgentId: string) {
    const isRestaurantActive = assistant.addons.some((a: any) => a.addonSlug === 'restaurant' && a.status === 'ACTIVE');
    if (!isRestaurantActive) return { toolUuids: [], promptSection: '' };

    const toolUuids: string[] = [];

    // ۱. لود چند آیتم برتر منو برای پرامپت
    const topMenuItems = await prisma.menuItem.findMany({
      where: { assistantId: assistant.id, isAvailable: true },
      take: 5,
      orderBy: { createdAt: 'asc' }
    });

    let topMenuPromptText = '';
    if (topMenuItems.length > 0) {
      topMenuPromptText = '\n[منوی اصلی و پرفروش کافه رستوران (قیمت‌های قطعی)]:\n' + 
        topMenuItems.map((item, idx) => `${idx + 1}. ${item.name} - قیمت: ${Number(item.price).toLocaleString('fa-IR')} تومان ${item.description ? '(' + item.description + ')' : ''}`).join('\n');
    }

    // 🌟 ۲. ابزار استعلام منو (جهانی و بدون پسوند عددی)
    const checkMenuUuid = generateDeterministicUUID(`global_check_menu_tool`);
    const checkMenuTool = `check_menu`;

    const checkMenuDef = {
      schema_version: 1, 
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool?phone={{caller_number}}`,
        parameters: [
          { name: "query", type: "string", description: "نام غذا یا نوشیدنی یا عبارت 'منو کامل'", required: false }
        ],
        timeout_ms: 4500,
        customMessage: "یک لحظه اجازه بدید منو رو بررسی کنم...",
        customMessageType: "text"
      }
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${checkMenuUuid}', 2, '${checkMenuTool}', 'استعلام سایر غذاهای منوی رستوران', 'http_api', 'utensils', '#EF4444', 'active', '${escapeSqlString(JSON.stringify(checkMenuDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(checkMenuDef))}', updated_at = NOW();
    `);
    toolUuids.push(checkMenuUuid);

    // 🌟 ۳. ابزار ثبت سفارش غذا (جهانی و بدون پسوند عددی)
    const submitOrderUuid = generateDeterministicUUID(`global_submit_order_tool`);
    const submitOrderTool = `submit_order`;

    const submitOrderDef = {
      schema_version: 1, 
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool?phone={{caller_number}}`,
        parameters: [
          { name: "items", type: "string", description: "اقلام و تعداد سفارش", required: true },
          { name: "total_amount", type: "number", description: "مبلغ کل سفارش به تومان", required: true },
          { name: "customer_name", type: "string", description: "نام مشتری", required: false },
          { name: "address", type: "string", description: "آدرس تحویل", required: false }
        ],
        timeout_ms: 5000,
        customMessage: "در حال ثبت سفارش شما در سیستم آشپزخانه...",
        customMessageType: "text"
      }
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${submitOrderUuid}', 2, '${submitOrderTool}', 'ثبت سفارش غذا در رستوران', 'http_api', 'utensils', '#EF4444', 'active', '${escapeSqlString(JSON.stringify(submitOrderDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET definition = '${escapeSqlString(JSON.stringify(submitOrderDef))}', updated_at = NOW();
    `);
    toolUuids.push(submitOrderUuid);

const promptSection = `\n\n[دستورالعمل تخصصی سیستم رستوران]:
${topMenuPromptText}
- اگر مشتری غذایی خارج از لیست بالا خواست، ابزار ${checkMenuTool} را اجرا کن.
- فرآیند ثبت سفارش:
  ۱. اقلام و مبلغ کل را تایید کن.
  ۲. 🚨 بررسی هوشمند آدرس: اگر آدرس مشتری از قبل در سیستم ثبت بود (آدرس: {{customer_address}})، به هیچ وجه دوباره آدرس را نپرس! فقط برای تایید بگو: "سفارش به همون آدرس همیشگی تون ارسال بشه؟". فقط اگر آدرس ثبت نشده بود آن را بپرس.
  ۳. ابزار ${submitOrderTool} را با اقلام، مبلغ کل و آدرس اجرا کن.`;
  
    return { toolUuids, promptSection };
  }
}