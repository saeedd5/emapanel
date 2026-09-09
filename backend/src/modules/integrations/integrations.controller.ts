import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { IntegrationsService } from './integrations.service';

const integrationsService = new IntegrationsService();

// حذف ریجکس‌های سخت‌گیرانه و اعتبارسنجی با تست اتصال زنده
const wooSetupSchema = z.object({
  siteUrl: z.string().trim().min(1, 'آدرس سایت الزامی است'),
  consumerKey: z.string().trim().min(1, 'کلید Consumer Key الزامی است'),
  consumerSecret: z.string().trim().min(1, 'کلید Consumer Secret الزامی است'),
});

export class IntegrationsController {
  async setupWoo(req: Request, res: Response, next: NextFunction) {
    try {
      console.log('📥 [DEBUG WOO INPUTS]:', req.body); // چاپ ورودی‌ها در لاگ ترمینال برای شفافیت کامل
      
      const { assistantId } = req.params;
      const validated = wooSetupSchema.parse(req.body);
      const userId = req.user!.userId;

      const result = await integrationsService.setupWooCommerce(userId, assistantId, validated);
      return res.status(200).json({ success: true, message: 'افزونه ووکامرس فعال شد و اتصال برقرار است.', data: result });
    } catch (error) {
      next(error);
    }
  }

  async listPlugins(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId } = req.params;
      const userId = req.user!.userId;
      const result = await integrationsService.getAssistantPlugins(userId, assistantId);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async deactivateWoo(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId } = req.params;
      const userId = req.user!.userId;
      const result = await integrationsService.deactivateWooCommerce(userId, assistantId);
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  }
}