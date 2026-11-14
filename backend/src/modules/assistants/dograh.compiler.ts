//backend/src/modules/assistants/dograh.compiler.ts
import { prisma } from '../../utils/prisma';
import {
  fetchDograhWorkflow,
  updateDograhWorkflow,
  publishDograhWorkflow
} from './dograh.utils';
import { DograhCompilerWorkflow } from './dograh.compiler.workflow';

// 🌟 ایمپورت تمام ابزارهای ماژولار از پوشه جدید providers
import {
  CrmProvider,
  WooCommerceProvider,
  BookingProvider,
  RestaurantProvider
} from './providers';

export class DograhCompiler {

  /**
   * ارکستراتور اصلی کامپایل، ثبت ابزارها و انتشار ورک‌فلو در داگراه
   */
  async compileAndPublishWorkflow(assistantId: string): Promise<void> {
    const assistant = await prisma.assistant.findUnique({
      where: { id: assistantId },
      include: { user: true, addons: true, plugins: true },
    });

    if (!assistant || !assistant.dograhAgentId) {
      throw new Error('دستیار یافت نشد یا شناسه دگراه ندارد.');
    }

    const dograhAgentId = assistant.dograhAgentId;
    const docUuids: string[] = assistant.documentUuid ? [assistant.documentUuid] : [];
    const activeToolUuids: string[] = [];

    // ۱. پرامپت زمان و تاریخ زنده تهران در شروع تماس
    let systemToolPrompt = `- زمان این تماس: هم‌اکنون ساعت {{current_time_text}} (روز {{today_date_text}}) است. اگر مشتری درباره زمان یا تاریخ پرسید بر همین اساس پاسخ بده.`;

    // =========================================================================
    // ۲. اجرای ابزارهای داخلی از پوشه providers/ (ایزوله و کاملاً مستقل)
    // =========================================================================

    // الف) ابزار CRM و دفترچه تلفن (همیشه فعال و رایگان)
    const crmResult = CrmProvider.compile(dograhAgentId);
    activeToolUuids.push(...crmResult.toolUuids);
    systemToolPrompt += crmResult.promptSection;

    // ب) ابزار ووکامرس (در صورت فعال بودن)
    const wooResult = WooCommerceProvider.compile(assistant, dograhAgentId);
    activeToolUuids.push(...wooResult.toolUuids);
    systemToolPrompt += wooResult.promptSection;

    // ج) ابزار نوبت‌دهی و تقویم (در صورت فعال بودن)
    const bookingResult = BookingProvider.compile(assistant, dograhAgentId);
    activeToolUuids.push(...bookingResult.toolUuids);
    systemToolPrompt += bookingResult.promptSection;

    // د) ابزار رستوران و ثبت سفارش غذا (در صورت فعال بودن)
    const restaurantResult = await RestaurantProvider.compile(assistant, dograhAgentId);
    activeToolUuids.push(...restaurantResult.toolUuids);
    systemToolPrompt += restaurantResult.promptSection;

    // =========================================================================
    // ۳. ساخت گراف داگراه + تزریق نودهای MCP (دیجی‌کالا، خانومی، فیدیبو)
    // =========================================================================
// =========================================================================
    // ۳. ساخت گراف داگراه + تزریق نودهای MCP (دیجی‌کالا، خانومی، فیدیبو)
    // =========================================================================
    const existingWorkflow = await fetchDograhWorkflow(dograhAgentId);
    const workflowPayload = DograhCompilerWorkflow.buildWorkflowPayload({
      assistant,
      existingWorkflow,
      systemToolPrompt,
      activeToolUuids,
      docUuids
    });

    // 🌟 تزریق قطعی آدرس وب‌هوک با آیدی دستیار به نود شروع تماس (startCall)
    const startNode = workflowPayload?.workflow_definition?.nodes?.find(
      (n: any) => n.type === 'startCall' || n.id === '1'
    );
    if (startNode && startNode.data) {
      startNode.data.pre_call_fetch_mode = 'always';
      startNode.data.pre_call_fetch_url = `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${assistant.id}`;
      console.log(`🔗 [DOGRAH COMPILER] آدرس وب‌هوک به ${startNode.data.pre_call_fetch_url} تنظیم شد.`);
    }

    // ۴. ارسال نهایی به سرور داگراه و انتشار زنده
    await updateDograhWorkflow(dograhAgentId, workflowPayload);
    await publishDograhWorkflow(dograhAgentId);
    console.log(`🚀 [DOGRAH COMPILED SUCCESSFULLY] دستیار ${assistant.name} با تمامی ابزارها و نودهای فعال کامپایل و منتشر شد.`);
  }
}