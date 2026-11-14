//backend/src/modules/billing/billing.controller.ts
import { Request, Response, NextFunction } from 'express';
import { BillingService } from './billing.service';
import { z } from 'zod';

const billingService = new BillingService();

// ==========================================
// 🛡️ اسکیمای اعتبارسنجی ورودی‌ها با Zod
// ==========================================

const purchaseSchema = z.object({
  assistantId: z.string().uuid('شناسه دستیار نامعتبر است'),
  addonSlug: z.string().min(1, 'شناسه افزونه الزامی است'),
  isMock: z.boolean().optional(),
});

const toggleFreeSchema = z.object({
  assistantId: z.string().uuid('شناسه دستیار نامعتبر است'),
  addonSlug: z.string().min(1, 'شناسه افزونه الزامی است'),
  enable: z.boolean({ required_error: 'وضعیت فعال‌سازی (enable) باید مشخص باشد' }),
});

const configureAddonSchema = z.object({
  assistantId: z.string().uuid('شناسه دستیار نامعتبر است'),
  addonSlug: z.string().min(1, 'شناسه افزونه الزامی است'),
  config: z.record(z.any(), { required_error: 'ساختار تنظیمات (config) الزامی است' }),
});

const simulateSuccessSchema = z.object({
  invoiceId: z.string().min(1, 'شناسه فاکتور الزامی است'),
});

// ==========================================
// 🎮 کنترلر اصلی سیستم مالی و لایسنس
// ==========================================

export class BillingController {
  
  /**
   * ۱. دریافت کاتالوگ تمام افزونه‌های فروشگاه
   */
  async getCatalog(req: Request, res: Response, next: NextFunction) {
    try {
      const addons = await billingService.getMarketplaceAddons();
      return res.status(200).json({ success: true, data: addons });
    } catch (error) {
      next(error);
    }
  }

  /**
   * ۲. دریافت وضعیت اشتراک‌ها و لایسنس‌های یک دستیار خاص
   */
  async getSubscriptions(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId } = req.params;
      const userId = req.user!.userId;
      const data = await billingService.getAssistantSubscriptions(userId, assistantId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  /**
   * ۳. فعال‌سازی یا غیرفعال‌سازی کاملاً رایگان افزونه (بدون فاکتور)
   */
  async toggleFree(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId, addonSlug, enable } = toggleFreeSchema.parse(req.body);
      const userId = req.user!.userId;
      const result = await billingService.toggleAddonFree(userId, assistantId, addonSlug, enable);
      return res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * ۴. 🎛️ ذخیره انتخاب‌های زیرابزارهای MCP (پاپ‌آپ فرانت‌اند) و کامپایل آنی
   */
  async configureAddon(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId, addonSlug, config } = configureAddonSchema.parse(req.body);
      const userId = req.user!.userId;

      const result = await billingService.configureAddon(userId, assistantId, addonSlug, config);
      return res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * ۵. دریافت وضعیت کلی لایسنس‌های کاربر (برای نمایش زنده در داشبورد)
   */
  async getGlobalSubscriptions(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const result = await billingService.getGlobalSubscriptions(userId);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * ۶. ایجاد فاکتور خرید (جهت خرید شارژ مکالمه یا استفاده‌های آینده)
   */
  async initiatePurchase(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId, addonSlug, isMock } = purchaseSchema.parse(req.body);
      const userId = req.user!.userId;
      const result = await billingService.purchaseAddon(userId, assistantId, addonSlug, isMock || false);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * ۷. شبیه‌سازی پرداخت موفق و شارژ آنی بسته‌های مکالمه
   */
  async simulateSuccess(req: Request, res: Response, next: NextFunction) {
    try {
      const { invoiceId } = simulateSuccessSchema.parse(req.body);
      const userId = req.user!.userId;
      const result = await billingService.simulateInstantPaymentSuccess(userId, invoiceId);
      return res.status(200).json({ success: true, message: 'عملیات با موفقیت انجام شد.', data: result });
    } catch (error) {
      next(error);
    }
  }
}