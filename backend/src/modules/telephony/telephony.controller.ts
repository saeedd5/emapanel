//backend/src/modules/telephony/telephony.controller.ts
import { Request, Response, NextFunction } from 'express';
import { TelephonyService } from './telephony.service';
import axios from 'axios';

const telephonyService = new TelephonyService();

export class TelephonyController {
  async triggerSync(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const result = await telephonyService.syncLogsFromDograh(userId);
      return res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async handleWebhook(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await telephonyService.handleIncomingWebhook(req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // 🎧 متد پروکسی صوتی مستقیم و استریم هوشمند با لود تکه‌تکه‌ای صوتی (Range Request) از MinIO داکر
  async serveRecording(req: Request, res: Response, next: NextFunction) {
    try {
      const relativePath = req.params[0]; // دریافت نام فایل صوتی یا ساختار درختی آن
      const localMinioAudioUrl = `http://127.0.0.1:9000/voice-audio/recordings/${relativePath}`;

      // فوروارد هدر Range مکالمه از مرورگر کاربر به MinIO جهت جلو و عقب بردن صدا
      const headers: any = {};
      if (req.headers.range) {
        headers['range'] = req.headers.range;
      }

      // ارسال درخواست استریم به MinIO لوکال
      const minioResponse = await axios({
        method: 'get',
        url: localMinioAudioUrl,
        responseType: 'stream',
        headers,
        timeout: 10000
      });

      // تنظیم هدرها و پاسخ صوتی (200 یا 206) به مرورگر
      res.status(minioResponse.status);
      
      const importantHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
      importantHeaders.forEach(h => {
        if (minioResponse.headers[h]) {
          res.setHeader(h, minioResponse.headers[h]);
        }
      });

      minioResponse.data.pipe(res);
    } catch (error: any) {
      console.error('Error proxying recording from local MinIO:', error.message);
      return res.status(404).send('Recording file not found');
    }
  }
}