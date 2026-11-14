//emapanel/backend/src/modules/admin/admin.routes.ts
import { Router } from 'express';
import { AdminController } from './admin.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';
import { requireAdmin } from '../../middlewares/role.middleware';

const router = Router();
const controller = new AdminController();

// تمام این روت‌ها نیازمند احراز هویت و نقش ادمین هستند
router.use(authenticateJwt, requireAdmin);

router.post('/whitelist', controller.addWhitelist);
router.delete('/whitelist/:id', controller.removeWhitelist);
router.get('/whitelist', controller.listWhitelist);
router.get('/users', controller.listUsers);

export default router;