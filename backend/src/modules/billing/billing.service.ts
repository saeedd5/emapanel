// backend/src/modules/billing/billing.service.ts
import { prisma } from '../../utils/prisma';
import { getPaymentGateway } from './payment.gateway';
import { InvoiceStatus, SubscriptionStatus } from '@prisma/client';
import { AssistantsService } from '../assistants/assistants.service';

export class BillingService {
  private assistantsService = new AssistantsService();

  async getMarketplaceAddons() {
    return prisma.addon.findMany({
      where: { isActive: true },
      orderBy: { priceYearly: 'asc' },
    });
  }

  async getAssistantSubscriptions(userId: string, assistantId: string) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
      include: {
        addons: {
          include: { addon: true },
        },
      },
    });

    if (!assistant) {
      throw new Error('دستیار یافت نشد.');
    }

    return assistant.addons.map(sub => ({
      addonSlug: sub.addonSlug,
      title: sub.addon.title,
      icon: sub.addon.icon,
      status: sub.status,
      startsAt: sub.startsAt,
      expiresAt: sub.expiresAt,
      isExpired: sub.expiresAt ? sub.expiresAt < new Date() : true,
      config: sub.config,
    }));
  }

  async toggleAddonFree(userId: string, assistantId: string, addonSlug: string, enable: boolean) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
    });

    if (!assistant) {
      throw new Error('دستیار یافت نشد یا دسترسی غیرمجاز است.');
    }

    await prisma.addon.upsert({
      where: { slug: addonSlug },
      update: {},
      create: {
        slug: addonSlug,
        title: this.getAddonTitle(addonSlug),
        description: 'ماژول هوشمند صوتی',
        priceYearly: 0,
        icon: addonSlug,
        isActive: true,
      },
    });

    if (enable) {
      const tenYearsLater = new Date();
      tenYearsLater.setFullYear(tenYearsLater.getFullYear() + 10);

      await prisma.assistantAddon.upsert({
        where: {
          assistantId_addonSlug: { assistantId, addonSlug },
        },
        update: {
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(),
          expiresAt: tenYearsLater,
        },
        create: {
          assistantId,
          addonSlug,
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(),
          expiresAt: tenYearsLater,
          config: {},
        },
      });
      console.log(`🟢 [ADDON ENABLED FREE] افزونه ${addonSlug} برای دستیار ${assistant.name} فعال شد.`);
    } else {
      await prisma.assistantAddon.updateMany({
        where: { assistantId, addonSlug },
        data: { status: SubscriptionStatus.EXPIRED },
      });
      console.log(`🔴 [ADDON DISABLED] افزونه ${addonSlug} برای دستیار ${assistant.name} غیرفعال شد.`);
    }

    if (addonSlug !== 'telegram') {
      try {
        await this.assistantsService.compileAndPublishWorkflow(assistantId);
        console.log(`🚀 [DOGRAH UPDATED] دستیار ${assistant.name} با وضعیت جدید ابزارها لایو شد.`);
      } catch (err: any) {
        console.error(`❌ [DOGRAH ERROR] خطا در کامپایل مجدد دستیار ${assistantId}:`, err.message);
        if (enable) {
          await prisma.assistantAddon.updateMany({
            where: { assistantId, addonSlug },
            data: { status: SubscriptionStatus.EXPIRED },
          });
        }
        throw new Error(`خطا در به‌روزرسانی ورک‌فلو در پلتفرم داگراه: ${err.message}`);
      }
    }

    return {
      success: true,
      addonSlug,
      isActive: enable,
      message: enable ? 'افزونه با موفقیت فعال و به دستیار متصل شد.' : 'افزونه با موفقیت غیرفعال شد.',
    };
  }

  async getGlobalSubscriptions(userId: string) {
    const assistants = await prisma.assistant.findMany({
      where: { userId },
      include: { addons: true, plugins: true },
    });

    return {
      hasContacts: true,
      hasTelegram: assistants.some(ast =>
        ast.addons.some(a => a.addonSlug === 'telegram' && a.status === 'ACTIVE')
      ),
      hasDigikala: assistants.some(ast =>
        ast.addons.some(a => a.addonSlug === 'digikala' && a.status === 'ACTIVE')
      ),
      hasKhanoumi: assistants.some(ast =>
        ast.addons.some(a => a.addonSlug === 'khanoumi' && a.status === 'ACTIVE')
      ),
      hasFidibo: assistants.some(ast =>
        ast.addons.some(a => a.addonSlug === 'fidibo' && a.status === 'ACTIVE')
      ),
      hasDivar: assistants.some(ast =>
        ast.addons.some(a => a.addonSlug === 'divar' && a.status === 'ACTIVE')
      ),
      hasWooCommerce: assistants.some(
        ast =>
          ast.addons.some(a => a.addonSlug === 'woocommerce' && a.status === 'ACTIVE') ||
          ast.plugins.some(p => p.pluginSlug === 'woocommerce' && p.isActive)
      ),
      hasBooking: assistants.some(ast =>
        ast.addons.some(a => a.addonSlug === 'booking' && a.status === 'ACTIVE')
      ),
      hasRestaurant: assistants.some(ast =>
        ast.addons.some(a => a.addonSlug === 'restaurant' && a.status === 'ACTIVE')
      ),
    };
  }

  async purchaseAddon(userId: string, assistantId: string, addonSlug: string, isMockTest = false) {
    const [user, assistant, addon] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.assistant.findFirst({ where: { id: assistantId, userId } }),
      prisma.addon.findUnique({ where: { slug: addonSlug } }),
    ]);

    if (!user || !assistant || !addon) {
      throw new Error('اطلاعات خرید نامعتبر است.');
    }

    const invoice = await prisma.invoice.create({
      data: {
        userId,
        assistantId,
        addonSlug,
        amount: addon.priceYearly,
        status: InvoiceStatus.PENDING,
      },
    });

    const gateway = getPaymentGateway(isMockTest);
    const callbackUrl = `https://panel.emait.ir/api/v1/billing/verify`;

    const paymentResult = await gateway.initiatePayment({
      invoiceId: invoice.id,
      amount: Number(addon.priceYearly),
      description: `خرید ${addon.title} برای دستیار ${assistant.name}`,
      userPhone: user.phoneNumber,
      callbackUrl,
    });

    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { factorId: paymentResult.transId },
    });

    return {
      invoiceId: invoice.id,
      paymentUrl: paymentResult.paymentUrl,
      isMock: paymentResult.isMock,
    };
  }

  async simulateInstantPaymentSuccess(userId: string, invoiceId: string) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, userId },
    });

    if (!invoice) throw new Error('فاکتور یافت نشد.');

    let minutesToCredit = 0;
    if (invoice.addonSlug === 'pkg_200') minutesToCredit = 200;
    else if (invoice.addonSlug === 'pkg_600') minutesToCredit = 600;

    if (minutesToCredit > 0) {
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
          minutesBalance: { increment: minutesToCredit },
        },
        include: { assistants: true },
      });

      await prisma.invoice.update({
        where: { id: invoiceId },
        data: {
          status: InvoiceStatus.SIMULATED,
          paidAt: new Date(),
        },
      });

      if (updatedUser.minutesBalance > 0) {
        for (const assistant of updatedUser.assistants) {
          if (assistant.dograhAgentId && assistant.status === 'APPROVED') {
            try {
              await this.assistantsService.compileAndPublishWorkflow(assistant.id);
            } catch (err: any) {
              console.warn(`Could not re-compile assistant ${assistant.id}:`, err.message);
            }
          }
        }
      }

      return { success: true, message: `حساب شما با موفقیت به میزان ${minutesToCredit} دقیقه شارژ گردید.` };
    }

    const oneYearLater = new Date();
    oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);

    await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: InvoiceStatus.SIMULATED,
        paidAt: new Date(),
      },
    });

    const subscription = await prisma.assistantAddon.upsert({
      where: {
        assistantId_addonSlug: {
          assistantId: invoice.assistantId!,
          addonSlug: invoice.addonSlug,
        },
      },
      update: {
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: oneYearLater,
      },
      create: {
        assistantId: invoice.assistantId!,
        addonSlug: invoice.addonSlug,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: oneYearLater,
      },
    });

    if (invoice.assistantId) {
      try {
        await this.assistantsService.compileAndPublishWorkflow(invoice.assistantId);
      } catch (err: any) {
        console.warn(`⚠️ [AUTO-COMPILE ERROR]:`, err.message);
      }
    }

    return { success: true, subscription };
  }

  private getAddonTitle(slug: string): string {
    const titles: Record<string, string> = {
      contacts: 'دفترچه تلفن و CRM',
      telegram: 'ربات گزارش‌گیر تلگرام',
      digikala: 'دستیار دیجی‌کالا',
      divar: 'پلتفرم آگهی‌های دیوار',
      khanoumi: 'دستیار آرایشی خانومی',
      fidibo: 'کتابخانه صوتی فیدیبو',
      woocommerce: 'فروشگاه ووکامرس',
      booking: 'تقویم و نوبت‌دهی هوشمند',
      restaurant: 'منو و سفارش رستوران',
    };
    return titles[slug] || slug;
  }

  async configureAddon(userId: string, assistantId: string, addonSlug: string, config: any) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
    });

    if (!assistant) {
      throw new Error('دستیار یافت نشد یا دسترسی غیرمجاز است.');
    }

    await prisma.assistantAddon.updateMany({
      where: { assistantId, addonSlug },
      data: { config },
    });

    if (addonSlug !== 'telegram') {
      await this.assistantsService.compileAndPublishWorkflow(assistantId);
    }

    return {
      success: true,
      message: 'تنظیمات ابزارها ذخیره و هوش مصنوعی با موفقیت آپدیت شد.',
    };
  }
}