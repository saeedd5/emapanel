import { Router } from 'express';
import { ReportsController } from './reports.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new ReportsController();

router.get('/dashboard-stats', authenticateJwt, controller.getDashboard);
router.get('/calls', authenticateJwt, controller.getLogs);

export default router;