//emapanel/backend/src/modules/auth/auth.controller.ts
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthService } from './auth.service';

const authService = new AuthService();

const sendOtpSchema = z.object({
  phoneNumber: z.string().regex(/^09[0-9]{9}$/, 'شماره موبایل نامعتبر است (الگوی صحیح: 09xxxxxxxxx)'),
});

const verifyOtpSchema = z.object({
  phoneNumber: z.string().regex(/^09[0-9]{9}$/, 'شماره موبایل نامعتبر است'),
  code: z.string().length(4, 'کد باید ۴ رقم باشد'),
});

export class AuthController {
  async sendOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = sendOtpSchema.parse(req.body);
      const result = await authService.requestOtp(validated.phoneNumber);
      return res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      next(error);
    }
  }

  async verifyOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = verifyOtpSchema.parse(req.body);
      const userAgent = req.headers['user-agent'];
      const ipAddress = req.ip;

      const result = await authService.verifyOtp(
        validated.phoneNumber,
        validated.code,
        userAgent,
        ipAddress
      );
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      next(error);
    }
  }







  // 🌟 ۱. متد خواندن پروفایل و دیتای تماس‌ها (حل خطای ۴۰۴ موقع رفرش)
  async getProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const result = await authService.getProfile(userId);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      next(error);
    }
  }

  // 🌟 ۲. متد ذخیره و ویرایش نام پروفایل
  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const result = await authService.updateProfile(userId, req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      next(error);
    }
  }




  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;
      if (refreshToken) {
        await authService.logout(refreshToken);
      }
      return res.status(200).json({ success: true, message: 'با موفقیت خارج شدید.' });
    } catch (error: any) {
      next(error);
    }
  }








}




