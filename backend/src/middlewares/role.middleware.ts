//backend/src/middlewares/role.middleware.ts
import { Request, Response, NextFunction } from 'express';

export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || req.user.role !== 'ADMIN') {
    return res.status(403).json({
      success: false,
      message: 'دسترسی غیرمجاز: این بخش فقط برای ادمین‌ها مجاز است.',
    });
  }
  next();
};