// backend/src/modules/auth/auth.routes.ts
import { Router } from 'express';
import { AuthController } from './auth.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new AuthController();

// روت‌های عمومی
router.post('/send-otp', controller.sendOtp);
router.post('/verify-otp', controller.verifyOtp);
router.post('/logout', controller.logout);

// 🌟 روت‌های پروفایل کاربری (نیاز به توکن JWT)
router.get('/profile', authenticateJwt, controller.getProfile);
router.put('/profile', authenticateJwt, controller.updateProfile);

// برای سازگاری در صورتی که فرانت‌اند به /me درخواست بزند
router.get('/me', authenticateJwt, controller.getProfile);

export default router;