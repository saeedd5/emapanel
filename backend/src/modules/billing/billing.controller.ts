import { Request, Response, NextFunction } from 'express';
import { BillingService } from './billing.service';
import { z } from 'zod';

const billingService = new BillingService();

const purchaseSchema = z.object({
  assistantId: z.string().uuid(),
  addonSlug: z.string(),
  isMock: z.boolean().optional(),
});

export class BillingController {
  
  async getCatalog(req: Request, res: Response, next: NextFunction) {
    try {
      const addons = await billingService.getMarketplaceAddons();
      return res.status(200).json({ success: true, data: addons });
    } catch (error) {
      next(error);
    }
  }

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

  // اکشن اختصاصی دکمه تست پرداخت در فرانت‌اند
  async simulateSuccess(req: Request, res: Response, next: NextFunction) {
    try {
      const { invoiceId } = req.body;
      const userId = req.user!.userId;
      const result = await billingService.simulateInstantPaymentSuccess(userId, invoiceId);
      return res.status(200).json({ success: true, message: 'اشتراک ۱ ساله تستی با موفقیت فعال شد.', data: result });
    } catch (error) {
      next(error);
    }
  }
}
