import { Router } from 'express';
import { SupportController } from './support.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new SupportController();

router.use(authenticateJwt);

router.get('/sessions', controller.listSessions);
router.post('/sessions', controller.createSession);
router.get('/sessions/:sessionId', controller.getSession);
router.post('/sessions/:sessionId/message', controller.sendMessage);

export default router;