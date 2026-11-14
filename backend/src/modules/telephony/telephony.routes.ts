//backend/src/modules/telephony/telephony.routes.ts
import { Router } from 'express';
import { TelephonyController } from './telephony.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new TelephonyController();

// دریافت وب‌هوک مستقیم از Dograh
router.post('/webhook', controller.handleWebhook);

// پروکسی استریم صوتی مستقیم فایل‌های WAV از روی هارد سرور (بدون نیاز به توکن برای تگ audio مرورگر)
router.get('/recordings/*', controller.serveRecording);

// درخواست دستی سینک لاگ‌ها (نیازمند لاگین)
router.post('/sync', authenticateJwt, controller.triggerSync);

export default router;