// backend/src/modules/telegram/telegram.controller.ts
import { Request, Response, NextFunction } from 'express';
import { TelegramUserService } from './telegram.service';
import { BillingService } from '../billing/billing.service';

const telegramUserService = new TelegramUserService();
const billingService = new BillingService();

export class TelegramController {
  async getStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await telegramUserService.getStatus(req.user!.userId);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async createAuthCode(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await telegramUserService.generateAuthCode(req.user!.userId);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async toggle(req: Request, res: Response, next: NextFunction) {
    try {
      const enabled = Boolean(req.body?.enabled);
      const data = await telegramUserService.toggleNotifications(req.user!.userId, enabled);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async toggleAssistant(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId } = req.params;
      const enable = Boolean(req.body?.enable);
      const data = await billingService.toggleAddonFree(req.user!.userId, assistantId, 'telegram', enable);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async disconnect(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await telegramUserService.disconnect(req.user!.userId);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }
}