//backend/src/modules/integrations/integrations.service.ts
import { prisma } from '../../utils/prisma';
import { encrypt, decrypt } from '../../utils/crypto';
import { WooCommerceClient, WooConfig } from './woocommerce.client';
import { AssistantsService } from '../assistants/assistants.service'; // 👈 لود کمپایلر دستیارها

export class IntegrationsService {
  private assistantsService = new AssistantsService(); // 👈 نمونه‌سازی برای دسترسی به متد کامپایلر دگراه

  async setupWooCommerce(userId: string, assistantId: string, config: WooConfig) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
    });

    if (!assistant) {
      throw new Error('دستیار صوتی یافت نشد.');
    }

    // تست اتصال به سایت قبل از ذخیره‌سازی
    const wooClient = new WooCommerceClient(config);
    const isConnected = await wooClient.testConnection();
    if (!isConnected) {
      throw new Error('اتصال برقرار نشد. لطفاً آدرس سایت یا کلیدهای API را بررسی کنید.');
    }

    const encryptedConfig = encrypt(JSON.stringify(config));

    const pluginResult = await prisma.assistantPlugin.upsert({
      where: {
        assistantId_pluginSlug: { assistantId, pluginSlug: 'woocommerce' },
      },
      update: {
        encryptedConfig,
        isActive: true,
      },
      create: {
        assistantId,
        pluginSlug: 'woocommerce',
        encryptedConfig,
        isActive: true,
      },
    });

  // 🚀 تریگر داگراه: کامپایل و ثبت قطعی در پلتفرم داگراه
    try {
      await this.assistantsService.compileAndPublishWorkflow(assistantId);
      console.log(`✅ [DOGRAH SYNC] دستیار ${assistantId} پس از فعال‌سازی ووکامرس با موفقیت بروزرسانی شد.`);
    } catch (compileError: any) {
      console.error('❌ [DOGRAH SYNC FAILED]:', compileError.message);

      // رول‌بک دیتابیس در صورت خطای داگراه تا وضعیت‌ها متناقض نشوند
      await prisma.assistantPlugin.update({
        where: { assistantId_pluginSlug: { assistantId, pluginSlug: 'woocommerce' } },
        data: { isActive: false },
      });

      throw new Error(`اتصال به سایت انجام شد اما ثبت ابزار در داگراه ناموفق بود: ${compileError.message}`);
    }

    return pluginResult;

  }

  async getAssistantPlugins(userId: string, assistantId: string) {
    return prisma.assistantPlugin.findMany({
      where: {
        assistantId,
        assistant: { userId },
      },
      select: {
        pluginSlug: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async deactivateWooCommerce(userId: string, assistantId: string) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
    });

    if (!assistant) throw new Error('دستیار یافت نشد.');

    await prisma.assistantPlugin.deleteMany({
      where: { assistantId, pluginSlug: 'woocommerce' },
    });

    // 🚀 تریگر دگراه: ارکستراتور را صدا می‌زنیم تا ابزار ووکامرس حذف شده و دستیار به حالت ساده و بدون ابزار ووکامرس کامپایل شود.
 // 🚀 تریگر داگراه جهت ری‌کامپایل
 try {
      await this.assistantsService.compileAndPublishWorkflow(assistantId);
      console.log(`✅ [DOGRAH SYNC] افزونه ووکامرس دستیار ${assistantId} غیرفعال شد و دستیار در دگراه ری‌کامپایل گردید.`);
    } catch (compileError: any) {
      console.error('⚠️ [DOGRAH SYNC ERROR]:', compileError.message);
      throw new Error(`خطا در ری‌کامپایل دستیار در داگراه: ${compileError.message}`);
    }

    return { message: 'افزونه ووکامرس با موفقیت غیرفعال شد.' };
  }
}