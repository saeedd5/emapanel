//emapanel/backend/src/modules/assistants/dograh.compiler.tools-old.ts
import { prisma } from '../../utils/prisma';
import {
  runDograhQuery,
  generateDeterministicUUID,
  escapeSqlString
} from './dograh.utils';

export interface CompiledToolResult {
  toolUuids: string[];
  promptSection: string;
}

export class DograhCompilerTools {

  /**
   * ۱. ابزار دفترچه تلفن، CRM و استعلام پرونده کامل (همیشه و برای همه دستیارها فعال است)
   */
  static compileCrmTools(dograhAgentId: string): CompiledToolResult {
    const toolUuids: string[] = [];

    // الف) ابزار ذخیره نام
    const saveContactUuid = generateDeterministicUUID(`save_contact-${dograhAgentId}`);
    const dynamicSaveContactTool = `save_contact_${dograhAgentId}`;
    const saveContactDef = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
        parameters: [{ name: "name", type: "string", description: "نام کاربر یا تماس‌گیرنده", required: true }],
        timeout_ms: 5000,
        customMessageType: "text"
      }
    };
    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${saveContactUuid}', 2, '${dynamicSaveContactTool}', 'ذخیره کردن نام مخاطب', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(saveContactDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET name = '${dynamicSaveContactTool}', definition = '${escapeSqlString(JSON.stringify(saveContactDef))}', updated_at = NOW();
    `);
    toolUuids.push(saveContactUuid);

    // ب) ابزار آپدیت حافظه مکالمه
    const updateMemoryUuid = generateDeterministicUUID(`update_contact_memory-${dograhAgentId}`);
    const dynamicUpdateMemoryTool = `update_contact_memory_${dograhAgentId}`;
    const updateMemoryDef = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
        parameters: [
          { name: "permanent_profile", type: "string", description: "شناسنامه و فکت‌های ماندگار مشتری", required: true },
          { name: "last_interaction", type: "string", description: "خلاصه تماس جاری", required: true },
          { name: "next_step", type: "string", description: "اقدام بعدی", required: false }
        ],
        timeout_ms: 5000,
        customMessageType: "text"
      }
    };
    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${updateMemoryUuid}', 2, '${dynamicUpdateMemoryTool}', 'بروزرسانی شناسنامه و حافظه CRM', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(updateMemoryDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET name = '${dynamicUpdateMemoryTool}', definition = '${escapeSqlString(JSON.stringify(updateMemoryDef))}', updated_at = NOW();
    `);
    toolUuids.push(updateMemoryUuid);

    // ج) 🌟 ابزار امنیتی جدید: دریافت پرونده کامل (کد ملی، شماره پرونده/لایسنس، آدرس)
    const getProfileUuid = generateDeterministicUUID(`get_full_profile-${dograhAgentId}`);
    const dynamicProfileTool = `get_full_profile_${dograhAgentId}`;
    const getProfileDef = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
        parameters: [{ name: "action", type: "string", description: "باید همیشه مقدار get_full_profile ارسال شود", required: true }],
        timeout_ms: 5000,
        customMessage: "یک لحظه پرونده شما را چک می‌کنم...",
        customMessageType: "text"
      }
    };
    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${getProfileUuid}', 2, '${dynamicProfileTool}', 'دریافت مشخصات کامل، کد ملی، شماره پرونده و آدرس بر اساس شماره تماس', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(getProfileDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET name = '${dynamicProfileTool}', definition = '${escapeSqlString(JSON.stringify(getProfileDef))}', updated_at = NOW();
    `);
    toolUuids.push(getProfileUuid);

    const promptSection = `\n\n[دستورالعمل سیستم ثبت اطلاعات و CRM - پیش‌فرض]:
- نام مشتری: {{caller_name}} | نام کسب‌وکار: {{business_name}}
- شناسنامه دائمی: {{permanent_profile}}
- خلاصه آخرین گفتگو: {{last_interaction}}
- اگر تماس جدید است ({{is_known}} برابر با 'false')، با احترام نام ایشان را بپرس و با ${dynamicSaveContactTool} ثبت کن.
- به محض مطرح شدن نکته ماندگار یا پایان سفارش، سریعاً ابزار ${dynamicUpdateMemoryTool} را جهت ثبت پرونده اجرا کن.
- 🚨 دسترسی به پرونده هویتی: اگر مشتری درباره "شماره پرونده"، "کد ملی"، "شماره لایسنس" یا "آدرس" خود سوال کرد، هرگز حدس نزن و فوراً ابزار ${dynamicProfileTool} (با action="get_full_profile") را اجرا کن تا سیستم مشخصات پرونده خود او را بخواند.`;

    return { toolUuids, promptSection };
  }

  /**
   * ۲. ابزار فروشگاه اینترنتی ووکامرس
   */
  static compileWooCommerceTools(assistant: any, dograhAgentId: string): CompiledToolResult {
    const isWooActive = 
      assistant.plugins.some((p: any) => p.pluginSlug === 'woocommerce' && p.isActive) ||
      assistant.addons.some((a: any) => a.addonSlug === 'woocommerce' && a.status === 'ACTIVE');

    if (!isWooActive) return { toolUuids: [], promptSection: '' };

    const checkProductUuid = generateDeterministicUUID(`check_product-${dograhAgentId}`);
    const dynamicToolName = `check_product_${dograhAgentId}`;
    const toolDefinition = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
        parameters: [{ name: "product_name", type: "string", description: "نام محصول یا کلمه 'لیست'", required: true }],
        timeout_ms: 6000,
        customMessage: "یک لحظه اجازه بدید بررسی کنم...",
        customMessageType: "text"
      }
    };

    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${checkProductUuid}', 2, '${dynamicToolName}', 'استعلام محصولات فروشگاه اینترنتی', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(toolDefinition))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET name = '${dynamicToolName}', definition = '${escapeSqlString(JSON.stringify(toolDefinition))}', updated_at = NOW();
    `);

    const promptSection = `\n\n[ابزار فروشگاه]:
- برای سوالات کلی («محصولات چی دارید»، «لیست کالاها»، «منو»): ابزار ${dynamicToolName} را با product_name="لیست" اجرا کن.
- برای استعلام قیمت یا موجودی یک کالای خاص: ابزار ${dynamicToolName} را با نام خالص کالا اجرا کن.
- هرگز قیمت یا موجودی از خودت حدس نزن و فقط طبق نتیجه ابزار جواب بده.`;

    return { toolUuids: [checkProductUuid], promptSection };
  }

  /**
   * ۳. ابزار تقویم و نوبت‌دهی هوشمند
   */
  static compileBookingTools(assistant: any, dograhAgentId: string): CompiledToolResult {
    const bookingAddon = assistant.addons.find((a: any) => a.addonSlug === 'booking' && a.status === 'ACTIVE');
    if (!bookingAddon) return { toolUuids: [], promptSection: '' };

    const checkSlotsUuid = generateDeterministicUUID(`check_slots-${dograhAgentId}`);
    const dynamicCheckSlotsTool = `check_slots_${dograhAgentId}`;
    const checkSlotsDef = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
        parameters: [{ name: "date", type: "string", description: "تاریخ نوبت به شمسی", required: true }],
        timeout_ms: 5000,
        customMessage: "یک لحظه اجازه بدید تقویم و ساعت‌های خالی را چک کنم",
        customMessageType: "text"
      }
    };
    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${checkSlotsUuid}', 2, '${dynamicCheckSlotsTool}', 'بررسی ساعت‌های خالی تقویم', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(checkSlotsDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET name = '${dynamicCheckSlotsTool}', definition = '${escapeSqlString(JSON.stringify(checkSlotsDef))}', updated_at = NOW();
    `);

    const bookApptUuid = generateDeterministicUUID(`book_appointment-${dograhAgentId}`);
    const dynamicBookTool = `book_appointment_${dograhAgentId}`;
    const bookApptDef = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
        parameters: [
          { name: "date", type: "string", description: "تاریخ نوبت به شمسی", required: true },
          { name: "time", type: "string", description: "ساعت نوبت تایید شده", required: true },
          { name: "name", type: "string", description: "نام مشتری", required: false }
        ],
        timeout_ms: 5000,
        customMessageType: "text"
      }
    };
    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${bookApptUuid}', 2, '${dynamicBookTool}', 'ثبت قطعی نوبت در تقویم', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(bookApptDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET name = '${dynamicBookTool}', definition = '${escapeSqlString(JSON.stringify(bookApptDef))}', updated_at = NOW();
    `);

    const promptSection = `\n\n[دستورالعمل سیستم تقویم و رزرواسیون]:
- هرگز ساعت خالی از خودت حدس نزن.
- تاریخ شمسی را مشخص کن و ابزار ${dynamicCheckSlotsTool} را اجرا کن.
- پس از تایید مشتری، ابزار ${dynamicBookTool} را با تاریخ، ساعت و نام اجرا کن تا ثبت شود.`;

    return { toolUuids: [checkSlotsUuid, bookApptUuid], promptSection };
  }

  /**
   * ۴. ابزار منو و سفارش رستوران
   */
  static async compileRestaurantTools(assistant: any, dograhAgentId: string): Promise<CompiledToolResult> {
    const restaurantAddon = assistant.addons.find((a: any) => a.addonSlug === 'restaurant' && a.status === 'ACTIVE');
    if (!restaurantAddon) return { toolUuids: [], promptSection: '' };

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

    const checkMenuUuid = generateDeterministicUUID(`check_menu-${dograhAgentId}`);
    const dynamicCheckMenuTool = `check_menu_${dograhAgentId}`;
    const checkMenuDef = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
        parameters: [{ name: "query", type: "string", description: "نام غذا یا کلمه منو", required: false }],
        timeout_ms: 4500,
        customMessage: "یک لحظه اجازه بدید منو رو بررسی کنم",
        customMessageType: "text"
      }
    };
    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${checkMenuUuid}', 2, '${dynamicCheckMenuTool}', 'استعلام منوی رستوران', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(checkMenuDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET name = '${dynamicCheckMenuTool}', definition = '${escapeSqlString(JSON.stringify(checkMenuDef))}', updated_at = NOW();
    `);

    const submitOrderUuid = generateDeterministicUUID(`submit_order-${dograhAgentId}`);
    const dynamicSubmitOrderTool = `submit_order_${dograhAgentId}`;
    const submitOrderDef = {
      schema_version: 1,
      type: "http_api",
      config: {
        method: "POST",
        url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
        parameters: [
          { name: "items", type: "string", description: "اقلام و تعداد سفارش", required: true },
          { name: "total_amount", type: "number", description: "مبلغ کل سفارش به تومان", required: true },
          { name: "customer_name", type: "string", description: "نام مشتری", required: false },
          { name: "address", type: "string", description: "آدرس تحویل", required: false }
        ],
        timeout_ms: 5000,
        customMessageType: "text"
      }
    };
    runDograhQuery(`
      INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
      VALUES ('${submitOrderUuid}', 2, '${dynamicSubmitOrderTool}', 'ثبت سفارش غذا', 'http_api', 'globe', '#3B82F6', 'active', '${escapeSqlString(JSON.stringify(submitOrderDef))}', 2, NOW(), NOW())
      ON CONFLICT (tool_uuid) DO UPDATE SET name = '${dynamicSubmitOrderTool}', definition = '${escapeSqlString(JSON.stringify(submitOrderDef))}', updated_at = NOW();
    `);

    const promptSection = `\n\n[دستورالعمل سیستم رستوران و سفارش غذا]:
${topMenuPromptText}
- اگر غذایی خارج از منوی بالا خواستند، ابزار ${dynamicCheckMenuTool} را اجرا کن.
- برای ثبت سفارش نهایی، اقلام و آدرس را تایید کرده و ابزار ${dynamicSubmitOrderTool} را اجرا کن.`;

    return { toolUuids: [checkMenuUuid, submitOrderUuid], promptSection };
  }
}