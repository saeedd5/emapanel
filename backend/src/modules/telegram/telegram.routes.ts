// backend/src/modules/telegram/telegram.routes.ts
import { Router } from 'express';
import { TelegramController } from './telegram.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new TelegramController();

router.use(authenticateJwt);

router.get('/status', controller.getStatus);
router.post('/auth-code', controller.createAuthCode);
router.post('/toggle', controller.toggle);
router.post('/assistant/:assistantId/toggle', controller.toggleAssistant);
router.post('/disconnect', controller.disconnect);

export default router;