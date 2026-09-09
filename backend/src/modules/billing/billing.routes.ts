import { Router } from 'express';
import { BillingController } from './billing.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new BillingController();

router.use(authenticateJwt);

router.get('/addons', controller.getCatalog);
router.get('/subscriptions/:assistantId', controller.getSubscriptions);
router.post('/purchase', controller.initiatePurchase);
router.post('/simulate-success', controller.simulateSuccess);

export default router;
