import { Router } from 'express';
import { BillingController } from './billing.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new BillingController();

// تمام روت‌های مالی و لایسنس نیازمند توکن احراز هویت هستند
router.use(authenticateJwt);

// ۱. دریافت کاتالوگ فروشگاه افزونه‌ها
router.get('/addons', controller.getCatalog);

// 🌟 ۲. دریافت وضعیت کلی لایسنس‌های کاربر (استفاده‌شده در کارت داشبورد)
router.get('/global-subscriptions', controller.getGlobalSubscriptions);

// ۳. دریافت وضعیت اشتراک‌های یک دستیار خاص
router.get('/subscriptions/:assistantId', controller.getSubscriptions);

// 🌟 ۴. فعال‌سازی یا غیرفعال‌سازی کاملاً رایگان ابزار برای یک دستیار
router.post('/addons/toggle-free', controller.toggleFree);

// ۵. ایجاد فاکتور خرید (جهت استفاده در آینده یا خرید شارژ مکالمه)
router.post('/purchase', controller.initiatePurchase);

// ۶. تست پرداخت موفق و شارژ آنی بسته‌های مکالمه
router.post('/simulate-success', controller.simulateSuccess);
router.post('/addons/configure', controller.configureAddon);

export default router;