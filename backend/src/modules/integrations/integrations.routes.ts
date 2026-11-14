//backend/src/modules/integrations/integrations.routes.ts
import { Router } from 'express';
import { IntegrationsController } from './integrations.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new IntegrationsController();

router.use(authenticateJwt);
router.get('/assistant/:assistantId', controller.listPlugins);
router.post('/assistant/:assistantId/woocommerce', controller.setupWoo);
router.delete('/assistant/:assistantId/woocommerce', controller.deactivateWoo);

export default router;