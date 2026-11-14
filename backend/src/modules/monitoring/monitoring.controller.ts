//emapanel/backend/src/modules/monitoring/monitoring.controller.ts
import { Request, Response, NextFunction } from 'express';
import { MonitoringService } from './monitoring.service';

const service = new MonitoringService();

export class MonitoringController {
  // ۱. ثبت دانلود PDF
  async trackPdf(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await service.trackPdfDownload();
      return res.status(200).json({ success: true, message: 'دانلود کاتالوگ ثبت شد.', data: result });
    } catch (error) {
      next(error);
    }
  }

  // ۲. ثبت پارتنرشیپ (با پشتیبانی از تمام نام‌های متغیر فرانت‌اند)
  async submitPartner(req: Request, res: Response, next: NextFunction) {
    try {
      const body = req.body || {};
      const name = body.name || body.fullName || body.userName || body.contactName;
      const phone = body.phone || body.phoneNumber || body.mobile || body.userPhone;
      const job = body.job || body.career || body.title || body.jobTitle || 'نامشخص';
      const note = body.note || body.description || body.message || body.notes || '';

      if (!name || !phone) {
        return res.status(400).json({ success: false, message: 'وارد کردن نام و شماره تماس الزامی است.' });
      }

      const result = await service.createPartnerRequest({ name, job, phone, note });
      return res.status(201).json({ success: true, message: 'درخواست همکاری با موفقیت ثبت شد.', data: result });
    } catch (error) {
      next(error);
    }
  }

  // ۳. ثبت مشخصات SIP (با پشتیبانی از تمام نام‌های متغیر فرانت‌اند)
  async submitSip(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const body = req.body || {};
      const name = body.name || body.companyName || body.title || 'خط شخصی';
      const sipServer = body.sipServer || body.server || body.host || body.sipHost;
      const sipPassword = body.sipPassword || body.password || body.pass;

      if (!sipServer || !sipPassword) {
        return res.status(400).json({ success: false, message: 'آدرس سرور SIP و پسورد الزامی هستند.' });
      }

      const result = await service.createSipSubmission(userId, { name, sipServer, sipPassword });
      return res.status(201).json({ success: true, message: 'مشخصات خط تلفن ثبت شد و در انتظار بررسی است.', data: result });
    } catch (error) {
      next(error);
    }
  }

  // ۴. آمار مانیتورینگ برای ادمین
  async getStats(req: Request, res: Response, next: NextFunction) {
    try {
      if (req.user?.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'دسترسی فقط مخصوص ادمین است.' });
      }
      const stats = await service.getAdminStats();
      return res.status(200).json({ success: true, data: stats });
    } catch (error) {
      next(error);
    }
  }

  // ۵. لیست پارتنرها برای ادمین
  async getPartners(req: Request, res: Response, next: NextFunction) {
    try {
      if (req.user?.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'دسترسی فقط مخصوص ادمین است.' });
      }
      const partners = await service.getAdminPartners();
      return res.status(200).json({ success: true, data: partners });
    } catch (error) {
      next(error);
    }
  }

  // ۶. لیست SIP ها برای ادمین
  async getSipLines(req: Request, res: Response, next: NextFunction) {
    try {
      if (req.user?.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'دسترسی فقط مخصوص ادمین است.' });
      }
      const lines = await service.getAdminSipLines();
      return res.status(200).json({ success: true, data: lines });
    } catch (error) {
      next(error);
    }
  }
}