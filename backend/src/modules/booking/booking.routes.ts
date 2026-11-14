//backend/src/modules/booking/booking.routes.ts

import { Router } from 'express';
import { BookingController } from './booking.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new BookingController();

router.use(authenticateJwt);

// روت‌های تنظیمات ساعت‌های کاری و اسلات‌ها
router.get('/config/:assistantId', controller.getConfig);
router.put('/config/:assistantId', controller.saveConfig);

// روت‌های نوبت‌های تقویم
router.get('/assistant/:assistantId', controller.listAppointments);
router.post('/appointments', controller.createManual);
router.patch('/appointments/:id/status', controller.updateStatus);
router.delete('/appointments/:id', controller.delete);

export default router;