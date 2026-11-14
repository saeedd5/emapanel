import { Request, Response, NextFunction } from 'express';
import { SupportService } from './support.service';

const supportService = new SupportService();

export class SupportController {
  // لیست باکس‌ها
  async listSessions(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const data = await supportService.listUserSessions(userId);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  // ایجاد باکس جدید
  async createSession(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { title } = req.body;
      const data = await supportService.createNewSession(userId, title);
      return res.status(201).json({ success: true, data });
    } catch (e) { next(e); }
  }

  // لود یک چت خاص
  async getSession(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { sessionId } = req.params;
      const data = await supportService.getSessionDetails(userId, sessionId);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  // ارسال پیام
  async sendMessage(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { sessionId } = req.params;
      const { message } = req.body;
      const data = await supportService.sendMessageInSession(userId, sessionId, message);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }
}