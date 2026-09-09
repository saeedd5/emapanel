import { Router } from 'express';
import { MonitoringController } from './monitoring.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new MonitoringController();

// ثبت دانلود PDF (پشتیبانی از هر دو آدرس روت)
router.post('/monitoring/track-pdf-download', controller.trackPdf);
router.post('/track-pdf-download', controller.trackPdf);

// ثبت پارتنرشیپ (پشتیبانی از هر دو آدرس روت)
router.post('/partner-requests', controller.submitPartner);
router.post('/monitoring/partner-requests', controller.submitPartner);

// ثبت خط تلفن SIP
router.post('/sip-submissions', authenticateJwt, controller.submitSip);
router.post('/monitoring/sip-submissions', authenticateJwt, controller.submitSip);

// روت‌های مخصوص ادمین
router.get('/admin/monitoring/stats', authenticateJwt, controller.getStats);
router.get('/admin/monitoring/partners', authenticateJwt, controller.getPartners);
router.get('/admin/monitoring/sip-lines', authenticateJwt, controller.getSipLines);

export default router;