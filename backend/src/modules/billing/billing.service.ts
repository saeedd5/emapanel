// // import { prisma } from '../../utils/prisma';
// // import { getPaymentGateway } from './payment.gateway';
// // import { InvoiceStatus, SubscriptionStatus } from '@prisma/client';

// // export class BillingService {
  
// //   // ۱. لیست تمام افزونه‌های فروشگاه با قیمت‌ها
// //   async getMarketplaceAddons() {
// //     return prisma.addon.findMany({
// //       where: { isActive: true },
// //       orderBy: { priceYearly: 'asc' },
// //     });
// //   }

// //   // ۲. وضعیت اشتراک‌های فعال یک دستیار
// //   async getAssistantSubscriptions(userId: string, assistantId: string) {
// //     const assistant = await prisma.assistant.findFirst({
// //       where: { id: assistantId, userId },
// //       include: {
// //         addons: {
// //           include: { addon: true },
// //         },
// //       },
// //     });

// //     if (!assistant) throw new Error('دستیار یافت نشد.');

// //     return assistant.addons.map(sub => ({
// //       addonSlug: sub.addonSlug,
// //       title: sub.addon.title,
// //       icon: sub.addon.icon,
// //       status: sub.status,
// //       startsAt: sub.startsAt,
// //       expiresAt: sub.expiresAt,
// //       isExpired: sub.expiresAt ? sub.expiresAt < new Date() : true,
// //       config: sub.config,
// //     }));
// //   }

// //   // ۳. ایجاد فاکتور و ارسال به درگاه (یا شبیه‌ساز)
// //   async purchaseAddon(userId: string, assistantId: string, addonSlug: string, isMockTest = false) {
// //     const [user, assistant, addon] = await Promise.all([
// //       prisma.user.findUnique({ where: { id: userId } }),
// //       prisma.assistant.findFirst({ where: { id: assistantId, userId } }),
// //       prisma.addon.findUnique({ where: { slug: addonSlug } }),
// //     ]);

// //     if (!user || !assistant || !addon) {
// //       throw new Error('اطلاعات خرید نامعتبر است.');
// //     }

// //     // ایجاد فاکتور
// //     const invoice = await prisma.invoice.create({
// //       data: {
// //         userId,
// //         assistantId,
// //         addonSlug,
// //         amount: addon.priceYearly,
// //         status: InvoiceStatus.PENDING,
// //       },
// //     });

// //     const gateway = getPaymentGateway(isMockTest);
// //     const callbackUrl = `https://panel.emait.ir/api/v1/billing/verify`;

// //     const paymentResult = await gateway.initiatePayment({
// //       invoiceId: invoice.id,
// //       amount: Number(addon.priceYearly),
// //       description: `خرید اشتراک سالانه ${addon.title} برای دستیار ${assistant.name}`,
// //       userPhone: user.phoneNumber,
// //       callbackUrl,
// //     });

// //     await prisma.invoice.update({
// //       where: { id: invoice.id },
// //       data: { factorId: paymentResult.transId },
// //     });

// //     return {
// //       invoiceId: invoice.id,
// //       paymentUrl: paymentResult.paymentUrl,
// //       isMock: paymentResult.isMock,
// //     };
// //   }

// //   // ۴. ⚡ متد اختصاصی: دکمه تست پرداخت فوری (فعال‌سازی آنی لایسنس ۳۶۵ روزه)
// //   async simulateInstantPaymentSuccess(userId: string, invoiceId: string) {
// //     const invoice = await prisma.invoice.findFirst({
// //       where: { id: invoiceId, userId },
// //     });

// //     if (!invoice) throw new Error('فاکتور یافت نشد.');

// //     const oneYearLater = new Date();
// //     oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);

// //     // ۱. تایید فاکتور
// //     await prisma.invoice.update({
// //       where: { id: invoiceId },
// //       data: {
// //         status: InvoiceStatus.SIMULATED,
// //         paidAt: new Date(),
// //       },
// //     });

// //     // ۲. فعال‌سازی یا تمدید لایسنس ۳۶۵ روزه افزونه
// //     const subscription = await prisma.assistantAddon.upsert({
// //       where: {
// //         assistantId_addonSlug: {
// //           assistantId: invoice.assistantId,
// //           addonSlug: invoice.addonSlug,
// //         },
// //       },
// //       update: {
// //         status: SubscriptionStatus.ACTIVE,
// //         startsAt: new Date(),
// //         expiresAt: oneYearLater,
// //       },
// //       create: {
// //         assistantId: invoice.assistantId,
// //         addonSlug: invoice.addonSlug,
// //         status: SubscriptionStatus.ACTIVE,
// //         startsAt: new Date(),
// //         expiresAt: oneYearLater,
// //       },
// //     });

// //     console.log(`🎉 [SUBSCRIPTION ACTIVATED] اشتراک سالانه افزونه ${invoice.addonSlug} فعال شد تا: ${oneYearLater.toISOString()}`);
// //     return { success: true, subscription };
// //   }
// // }






// import { prisma } from '../../utils/prisma';
// import { getPaymentGateway } from './payment.gateway';
// import { InvoiceStatus, SubscriptionStatus } from '@prisma/client';
// import axios from 'axios';
// import { ENV } from '../../config/env';

// export class BillingService {
  
//   async getMarketplaceAddons() {
//     return prisma.addon.findMany({
//       where: { isActive: true },
//       orderBy: { priceYearly: 'asc' },
//     });
//   }

//   async getAssistantSubscriptions(userId: string, assistantId: string) {
//     const assistant = await prisma.assistant.findFirst({
//       where: { id: assistantId, userId },
//       include: {
//         addons: {
//           include: { addon: true },
//         },
//       },
//     });

//     if (!assistant) throw new Error('دستیار یافت نشد.');

//     return assistant.addons.map(sub => ({
//       addonSlug: sub.addonSlug,
//       title: sub.addon.title,
//       icon: sub.addon.icon,
//       status: sub.status,
//       startsAt: sub.startsAt,
//       expiresAt: sub.expiresAt,
//       isExpired: sub.expiresAt ? sub.expiresAt < new Date() : true,
//       config: sub.config,
//     }));
//   }

//   async purchaseAddon(userId: string, assistantId: string, addonSlug: string, isMockTest = false) {
//     const [user, assistant, addon] = await Promise.all([
//       prisma.user.findUnique({ where: { id: userId } }),
//       prisma.assistant.findFirst({ where: { id: assistantId, userId } }),
//       prisma.addon.findUnique({ where: { slug: addonSlug } }),
//     ]);

//     if (!user || !assistant || !addon) {
//       throw new Error('اطلاعات خرید نامعتبر است.');
//     }

//     const invoice = await prisma.invoice.create({
//       data: {
//         userId,
//         assistantId,
//         addonSlug,
//         amount: addon.priceYearly,
//         status: InvoiceStatus.PENDING,
//       },
//     });

//     const gateway = getPaymentGateway(isMockTest);
//     const callbackUrl = `https://panel.emait.ir/api/v1/billing/verify`;

//     const paymentResult = await gateway.initiatePayment({
//       invoiceId: invoice.id,
//       amount: Number(addon.priceYearly),
//       description: `خرید ${addon.title} برای دستیار ${assistant.name}`,
//       userPhone: user.phoneNumber,
//       callbackUrl,
//     });

//     await prisma.invoice.update({
//       where: { id: invoice.id },
//       data: { factorId: paymentResult.transId },
//     });

//     return {
//       invoiceId: invoice.id,
//       paymentUrl: paymentResult.paymentUrl,
//       isMock: paymentResult.isMock,
//     };
//   }

//   // تایید فاکتور و شارژ آنی لایسنس‌ها یا بسته‌های دقایق مکالمه (۲۰۰ یا ۶۰۰ دقیقه)
//   async simulateInstantPaymentSuccess(userId: string, invoiceId: string) {
//     const invoice = await prisma.invoice.findFirst({
//       where: { id: invoiceId, userId },
//     });

//     if (!invoice) throw new Error('فاکتور یافت نشد.');

//     // ⚡ الف) بررسی اینکه آیا فاکتور خریداری‌شده متعلق به بسته شارژ مکالمه است؟
//     let minutesToCredit = 0;
//     if (invoice.addonSlug === 'pkg_200') {
//       minutesToCredit = 200;
//     } else if (invoice.addonSlug === 'pkg_600') {
//       minutesToCredit = 600;
//     }

//     if (minutesToCredit > 0) {
//       console.log(`🔋 [RECHARGE PROCESSING] در حال شارژ حساب به میزان ${minutesToCredit} دقیقه صوتی...`);
      
//       // ۱. شارژ مستقیم دقایق مکالمه در جدول User
//       const updatedUser = await prisma.user.update({
//         where: { id: userId },
//         data: {
//           minutesBalance: {
//             increment: minutesToCredit
//           }
//         },
//         include: { assistants: true }
//       });

//       // ۲. تایید نهایی فاکتور خرید پکیج
//       await prisma.invoice.update({
//         where: { id: invoiceId },
//         data: {
//           status: InvoiceStatus.SIMULATED,
//           paidAt: new Date(),
//         },
//       });

//       // ۳. اگر پس از شارژ موجودی کاربر مثبت شد، دستیارها را مجدداً در دگراه منتشر (Publish) میکنیم تا فعال شوند!
//       if (updatedUser.minutesBalance > 0) {
//         const headers = {
//           headers: {
//             'X-API-Key': ENV.DOGRAH_API_KEY,
//             'Content-Type': 'application/json',
//           }
//         };

//         for (const assistant of updatedUser.assistants) {
//           if (assistant.dograhAgentId && assistant.status === 'APPROVED') {
//             try {
//               await axios.post(
//                 `${ENV.DOGRAH_API_URL}/api/v1/workflow/${assistant.dograhAgentId}/publish`,
//                 {},
//                 headers
//               );
//               console.log(`🔓 [QUOTA RE-PUBLISHED] دستیار ${assistant.name} مجدداً با موفقیت منتشر و فعال گردید.`);
//             } catch (err: any) {
//               console.warn(`Could not re-publish assistant ${assistant.dograhAgentId}:`, err.message);
//             }
//           }
//         }
//       }

//       return { success: true, message: `حساب شما با موفقیت به میزان ${minutesToCredit} دقیقه شارژ گردید.` };
//     }

//     // ⚡ ب) سناریوی عادی لایسنس افزونه سالانه ۳۶۵ روزه دستیارها
//     const oneYearLater = new Date();
//     oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);

//     await prisma.invoice.update({
//       where: { id: invoiceId },
//       data: {
//         status: InvoiceStatus.SIMULATED,
//         paidAt: new Date(),
//       },
//     });

//     const subscription = await prisma.assistantAddon.upsert({
//       where: {
//         assistantId_addonSlug: {
//           assistantId: invoice.assistantId!,
//           addonSlug: invoice.addonSlug,
//         },
//       },
//       update: {
//         status: SubscriptionStatus.ACTIVE,
//         startsAt: new Date(),
//         expiresAt: oneYearLater,
//       },
//       create: {
//         assistantId: invoice.assistantId!,
//         addonSlug: invoice.addonSlug,
//         status: SubscriptionStatus.ACTIVE,
//         startsAt: new Date(),
//         expiresAt: oneYearLater,
//       },
//     });

//     console.log(`🎉 [SUBSCRIPTION ACTIVATED] افزونه ${invoice.addonSlug} فعال شد.`);
//     return { success: true, subscription };
//   }
// }


import { prisma } from '../../utils/prisma';
import { getPaymentGateway } from './payment.gateway';
import { InvoiceStatus, SubscriptionStatus } from '@prisma/client';
import { AssistantsService } from '../assistants/assistants.service'; // 👈 ایمپورت کردن سرویس دستیارها

export class BillingService {
  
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

    if (!assistant) throw new Error('دستیار یافت نشد.');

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

  // تایید فاکتور و شارژ آنی لایسنس‌ها یا بسته‌های دقایق مکالمه (۲۰۰ یا ۶۰۰ دقیقه)
  async simulateInstantPaymentSuccess(userId: string, invoiceId: string) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, userId },
    });

    if (!invoice) throw new Error('فاکتور یافت نشد.');

    // ⚡ الف) بررسی اینکه آیا فاکتور خریداری‌شده متعلق به بسته شارژ مکالمه است؟
    let minutesToCredit = 0;
    if (invoice.addonSlug === 'pkg_200') {
      minutesToCredit = 200;
    } else if (invoice.addonSlug === 'pkg_600') {
      minutesToCredit = 600;
    }

    if (minutesToCredit > 0) {
      console.log(`🔋 [RECHARGE PROCESSING] در حال شارژ حساب به میزان ${minutesToCredit} دقیقه صوتی...`);
      
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
          minutesBalance: {
            increment: minutesToCredit
          }
        },
        include: { assistants: true }
      });

      await prisma.invoice.update({
        where: { id: invoiceId },
        data: {
          status: InvoiceStatus.SIMULATED,
          paidAt: new Date(),
        },
      });

      // ۳. اگر پس از شارژ موجودی کاربر مثبت شد، دستیارها را با استفاده از کامپایلر مجدداً منتشر میکنیم تا با افزونه‌هایشان لایو شوند!
      if (updatedUser.minutesBalance > 0) {
        const assistantsService = new AssistantsService();
        for (const assistant of updatedUser.assistants) {
          if (assistant.dograhAgentId && assistant.status === 'APPROVED') {
            try {
              await assistantsService.compileAndPublishWorkflow(assistant.id);
              console.log(`🔓 [QUOTA RE-PUBLISHED] دستیار ${assistant.name} مجدداً با کامپایل جدید فعال گردید.`);
            } catch (err: any) {
              console.warn(`Could not compile/publish assistant ${assistant.id} after recharge:`, err.message);
            }
          }
        }
      }

      return { success: true, message: `حساب شما با موفقیت به میزان ${minutesToCredit} دقیقه شارژ گردید.` };
    }

    // ⚡ ب) سناریوی لایسنس افزونه سالانه ۳۶۵ روزه دستیارها (مخاطبین، ووکامرس، رزرو)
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

    // 🚀 ارکستراتور آنی لایسنس: به محض خرید موفق هر افزونه (مخاطبین، ووکامرس یا رزرو)،
    // دستیار مربوطه را بدون برگرداندن به حالت PENDING، مجدداً کامپایل و لایو منتشر می‌کنیم!
    if (invoice.assistantId) {
      try {
        const assistantsService = new AssistantsService();
        await assistantsService.compileAndPublishWorkflow(invoice.assistantId);
        console.log(`⚡ [INSTANT ADDON ACTIVATED] افزونه ${invoice.addonSlug} با موفقیت به صورت خودکار کامپایل و در دگراه لایو شد.`);
      } catch (err: any) {
        console.warn(`⚠️ [AUTO-COMPILE ERROR AFTER PURCHASE]: Could not re-compile assistant ${invoice.assistantId}:`, err.message);
      }
    }

    console.log(`🎉 [SUBSCRIPTION ACTIVATED] افزونه ${invoice.addonSlug} فعال شد.`);
    return { success: true, subscription };
  }
}