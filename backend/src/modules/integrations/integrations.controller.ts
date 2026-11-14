//backend/src/modules/integrations/integrations.controller.ts
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { IntegrationsService } from './integrations.service';

const integrationsService = new IntegrationsService();

const wooSetupSchema = z.object({
  siteUrl: z.string().trim().min(1, 'آدرس سایت الزامی است'),
  connectionType: z.enum(['plugin', 'api_keys']).default('plugin'),
  pluginToken: z.string().trim().optional(),
  consumerKey: z.string().trim().optional(),
  consumerSecret: z.string().trim().optional(),
});

export class IntegrationsController {
  async setupWoo(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId } = req.params;
      const validated = wooSetupSchema.parse(req.body);
      const userId = req.user!.userId;

      const result = await integrationsService.setupWooCommerce(userId, assistantId, validated as any);
      return res.status(200).json({ success: true, message: 'اتصال ووکامرس با موفقیت برقرار و فعال شد.', data: result });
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



