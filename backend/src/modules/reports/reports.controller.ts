import { Request, Response, NextFunction } from 'express';
import { ReportsService } from './reports.service';
import { CallStatus } from '@prisma/client';

const reportsService = new ReportsService();

export class ReportsController {
  async getDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const stats = await reportsService.getDashboardStats(userId);
      return res.status(200).json({ success: true, data: stats });
    } catch (error) {
      next(error);
    }
  }

  async getLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 15;
      const status = req.query.status as CallStatus;
      const search = req.query.search as string;
      const assistantId = req.query.assistantId as string;

      const data = await reportsService.getCallLogs(userId, {
        page,
        limit,
        status,
        search,
        assistantId,
      });

      return res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}
