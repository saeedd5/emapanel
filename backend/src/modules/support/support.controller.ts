// backend/src/modules/support/support.controller.ts
import { Request, Response, NextFunction } from 'express';
import { SupportService } from './support.service';

const supportService = new SupportService();

export class SupportController {
  async listSessions(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const data = await supportService.listUserSessions(userId);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

async getDashboardSession(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const preferredSessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
      const data = await supportService.getOrCreateDashboardSession(userId, preferredSessionId);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async createSession(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { title } = req.body;
      const data = await supportService.createNewSession(userId, title);
      return res.status(201).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async getSession(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { sessionId } = req.params;
      const data = await supportService.getSessionDetails(userId, sessionId);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async sendMessage(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { sessionId } = req.params;
      const { message } = req.body;
      const data = await supportService.sendMessageInSession(userId, sessionId, message);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }


async adminListUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await supportService.adminListChatUsers();
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async adminListSessions(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await supportService.adminListSessions({
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 40,
        search: req.query.search as string,
        userId: req.query.userId as string,
      });
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async adminGetSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const data = await supportService.adminGetSessionDetails(id);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  async adminDeleteSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const data = await supportService.adminDeleteSession(id);
      return res.status(200).json({ success: true, data });
    } catch (e) { next(e); }
  }

  
}