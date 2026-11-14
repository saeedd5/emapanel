//backend/src/modules/assistants/assistants.routes.ts
import { Router, Request } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { AssistantsController } from './assistants.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';
import { requireAdmin } from '../../middlewares/role.middleware';
import { prisma } from '../../utils/prisma';

const router = Router();
const controller = new AssistantsController();

// 💾 ۱. پیکربندی ذخیره آواتارهای ۳ بعدی (.vrm) روی دیسک
const avatarStorage = multer.diskStorage({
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
const avatarUpload = multer({ storage: avatarStorage });

// 📄 ۲. پیکربندی حافظه‌ای آپلود فایل‌های اسناد (سقف ۵ مگابایت، فقط txt و pdf)
const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype === 'text/plain' ||
      file.mimetype === 'application/pdf' ||
      file.originalname.endsWith('.txt') ||
      file.originalname.endsWith('.pdf')
    ) {
      cb(null, true);
    } else {
      cb(new Error('فقط فایل‌های متنی (txt) و فایل PDF مجاز هستند.'));
    }
  },
});

// احراز هویت سراسری لایه JWT برای تمامی روت‌های زیر
router.use(authenticateJwt);

// ۱. روت‌های مدیریت دستیار کاربر لاگین شده
router.post('/', controller.create);
router.get('/', controller.listSelf);
router.get('/:id/embed', controller.getEmbed);
router.put('/:id', controller.update);
router.delete('/:id', controller.delete);

// 📂 روت‌های اختصاصی پایگاه دانش (آپلود و حذف سند ۵ مگابایتی)
router.post('/:id/document', documentUpload.single('file'), controller.uploadDocument);
router.delete('/:id/document', controller.deleteDocument);

// 🎭 روت آپلود فایل آواتار سه‌بعدی
router.post('/:id/avatar', avatarUpload.single('avatar'), async (req: Request, res, next) => {
  try {
    const userId = req.user?.userId;
    const { id } = req.params;

    const assistant = await prisma.assistant.findFirst({
      where: { id, userId }
    });

    if (!assistant) {
      return res.status(404).json({ message: 'دستیار یافت نشد یا دسترسی مجاز نیست.' });
    }

    const avatarPublicUrl = `https://panel.emait.ir/avatars/${id}.vrm`;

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