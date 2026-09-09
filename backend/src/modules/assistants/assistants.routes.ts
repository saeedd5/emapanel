import { Router, Request } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { AssistantsController } from './assistants.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';
import { requireAdmin } from '../../middlewares/role.middleware';
import { prisma } from '../../utils/prisma';

// 💾 پیکربندی ذخیره‌سازی فایل‌های آواتار .vrm روی هارد سرور به همراه تایپ‌های صریح تایپ‌اسکریپت
const storage = multer.diskStorage({
  destination: (req: Request, file: Express.Multer.File, cb: (error: Error | null, destination: string) => void) => {
    const dir = '/var/www/embed/avatars';
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (req: Request, file: Express.Multer.File, cb: (error: Error | null, filename: string) => void) => {
    const assistantId = req.params.id;
    cb(null, `${assistantId}.vrm`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 40 * 1024 * 1024 }, // سقف حجم فایل ۴۰ مگابایت
  fileFilter: (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.vrm' && ext !== '.glb' && ext !== '.gltf') {
      return cb(new Error('فقط فایل‌های سه بعدی با فرمت .vrm مجاز هستند.'));
    }
    cb(null, true);
  }
});

const router = Router();
const controller = new AssistantsController();

// احراز هویت سراسری لایه JWT برای تمامی روت‌های زیر
router.use(authenticateJwt);

// ۱. روت‌های مدیریت دستیار کاربر لاگین شده
router.post('/', controller.create);
router.get('/', controller.listSelf);
router.get('/:id/embed', controller.getEmbed); // روت دریافت کدهای امبد
router.put('/:id', controller.update);
router.delete('/:id', controller.delete);

// 🎭 روت جدید آپلود فایل آواتار سه‌بعدی و ثبت آدرس آن در دیتابیس
router.post('/:id/avatar', upload.single('avatar'), async (req: Request, res, next) => {
  try {
    const userId = req.user?.userId;
    const { id } = req.params;

    // تایید مالکیت دستیار توسط کاربر جاری
    const assistant = await prisma.assistant.findFirst({
      where: { id, userId }
    });

    if (!assistant) {
      return res.status(404).json({ message: 'دستیار یافت نشد یا دسترسی مجاز نیست.' });
    }

    const avatarPublicUrl = `https://panel.emait.ir/avatars/${id}.vrm`;

    // به‌روزرسانی فیلد آدرس آواتار در دیتابیس
    await prisma.assistant.update({
      where: { id },
      data: { avatarUrl: avatarPublicUrl }
    });

    return res.status(200).json({
      success: true,
      message: 'فایل آواتار سه بعدی با موفقیت آپلود و فعال گردید.',
      avatarUrl: avatarPublicUrl
    });
  } catch (error) {
    next(error);
  }
});

// ۲. روت‌های تایید دستیار توسط ادمین سیستم
router.get('/admin/all', requireAdmin, controller.adminList);
router.post('/admin/:id/approve', requireAdmin, controller.adminApprove);
router.post('/admin/:id/reject', requireAdmin, controller.adminReject);

export default router;