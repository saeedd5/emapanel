//backend/src/modules/booking/booking.controller.ts

import { Request, Response, NextFunction } from 'express';
import { BookingService } from './booking.service';

const bookingService = new BookingService();

export class BookingController {
  // دریافت کانفیگ و وضعیت لایسنس
  async getConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { assistantId } = req.params;
      const result = await bookingService.getAssistantBookingConfig(userId, assistantId);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // ذخیره ساعت‌ها و اسلات‌های کاری
  async saveConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { assistantId } = req.params;
      const result = await bookingService.updateAssistantBookingConfig(userId, assistantId, req.body);
      return res.status(200).json({ success: true, message: 'ساعت‌های کاری با موفقیت ذخیره شد.', data: result });
    } catch (error) {
      next(error);
    }
  }

  // دریافت نوبت‌های تقویم و جدول
  async listAppointments(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { assistantId } = req.params;
      const query = {
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
        search: req.query.search as string,
        status: req.query.status as string,
        date: req.query.date as string,
      };

      const result = await bookingService.getAppointments(userId, assistantId, query);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // ثبت دستی نوبت
  async createManual(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const result = await bookingService.createManualAppointment(userId, req.body);
      return res.status(201).json({ success: true, message: 'نوبت با موفقیت ثبت شد.', data: result });
    } catch (error) {
      next(error);
    }
  }

  // تغییر وضعیت
  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { id } = req.params;
      const { status } = req.body;
      const result = await bookingService.updateAppointmentStatus(userId, id, status);
      return res.status(200).json({ success: true, message: 'وضعیت نوبت به‌روزرسانی شد.', data: result });
    } catch (error) {
      next(error);
    }
  }

  // حذف نوبت
  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const { id } = req.params;
      const result = await bookingService.deleteAppointment(userId, id);
      return res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}