//emapanel/backend/src/modules/admin/admin.controller.ts
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AdminService } from './admin.service';

const adminService = new AdminService();

const addAdminSchema = z.object({
  phoneNumber: z.string().regex(/^09[0-9]{9}$/, 'فرمت شماره همراه نامعتبر است'),
  note: z.string().optional(),
});

export class AdminController {
  async addWhitelist(req: Request, res: Response, next: NextFunction) {
    try {
      const { phoneNumber, note } = addAdminSchema.parse(req.body);
      const result = await adminService.addAdminWhitelist(phoneNumber, note);
      return res.status(201).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async removeWhitelist(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const result = await adminService.removeAdminWhitelist(id);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async listWhitelist(req: Request, res: Response, next: NextFunction) {
    try {
      const list = await adminService.getAdminWhitelist();
      return res.status(200).json({ success: true, data: list });
    } catch (error) {
      next(error);
    }
  }

  async listUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;
      const result = await adminService.getAllUsers(page, limit);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}