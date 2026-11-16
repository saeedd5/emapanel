import { Router } from 'express';
import { SupportController } from './support.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';
import { requireAdmin } from '../../middlewares/role.middleware';

const router = Router();
const controller = new SupportController();

router.use(authenticateJwt);

router.get('/dashboard-session', controller.getDashboardSession);
router.get('/sessions', controller.listSessions);
router.post('/sessions', controller.createSession);
router.get('/sessions/:sessionId', controller.getSession);
router.post('/sessions/:sessionId/message', controller.sendMessage);

// 👨‍💼 روت‌های اختصاصی ادمین برای مشاهده چت‌های کاربران
router.get('/admin/users', requireAdmin, controller.adminListUsers);
router.get('/admin/sessions', requireAdmin, controller.adminListSessions);
router.get('/admin/sessions/:id', requireAdmin, controller.adminGetSession);
router.delete('/admin/sessions/:id', requireAdmin, controller.adminDeleteSession);
export default router;