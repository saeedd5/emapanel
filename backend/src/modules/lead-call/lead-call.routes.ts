// emapanel/backend/src/modules/lead-call/lead-call.routes.ts
import { Router, Request, Response } from 'express';
import axios from 'axios';
import { ENV } from '../../config/env';

const router = Router();

const DOGRAH_TRIGGER_URL = 'https://voice.emait.online/api/v1/public/agent/bea51d22-db73-4e6b-8602-6ecec7a2d776';

/**
 * تبدیل شماره موبایل به فرمت استاندارد 09xxxxxxxxx
 */
function cleanPhoneNumber(raw: string): string {
  let cleaned = raw.replace(/\D/g, '');
  if (cleaned.startsWith('0098')) cleaned = '0' + cleaned.substring(4);
  else if (cleaned.startsWith('98')) cleaned = '0' + cleaned.substring(2);
  else if (cleaned.length === 10 && cleaned.startsWith('9')) cleaned = '0' + cleaned;
  return cleaned;
}

router.post('/', async (req: Request, res: Response) => {
  const startTime = Date.now();
  const clientIp = (req.headers['x-forwarded-for'] as string) || req.ip || req.socket.remoteAddress;

  console.log('\n======================================================');
  console.log(`📥 [LEAD CALL - TELINA TRUNK TRIGGER]`);
  console.log(`⏰ زمان: ${new Date().toLocaleString('fa-IR')}`);
  console.log(`🌐 آی‌پی فرستنده: ${clientIp}`);

  try {
    const rawPhoneNumber = req.body.phoneNumber || req.body.phone;

    if (!rawPhoneNumber || typeof rawPhoneNumber !== 'string' || rawPhoneNumber.trim() === '') {
      return res.status(400).json({ success: false, message: 'شماره تلفن الزامی است.' });
    }

    const cleanPhone = cleanPhoneNumber(rawPhoneNumber);

    // 🌟 ایجاد آدرس دقیق SIP طبق ترانک فعال شما در تلینا
    const telinaSipEndpoint = `PJSIP/telina/sip:${cleanPhone}@ema.telina.ir`;

    console.log(`📞 شماره تمیز: ${cleanPhone}`);
    console.log(`🎯 ترانک استریسک هدف: ${telinaSipEndpoint}`);

    const apiKey = (ENV as any).DOGRAH_API_KEY || process.env.DOGRAH_API_KEY;

    // پی‌لود دقیق و منطبق با لاگ موفق شما
    const payload = {
      phone_number: telinaSipEndpoint, // 👈 کلید حل مشکل
      caller_number: '200',            // 👈 شماره کالرآیدی ترانک
      initial_context: {
        source: 'wordpress_site',
        requested_at: new Date().toISOString()
      }
    };

    console.log(`📤 در حال ارسال به داگراه...`);

    const response = await axios.post(DOGRAH_TRIGGER_URL, payload, {
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json'
      },
      timeout: 15000
    });

    const duration = Date.now() - startTime;
    console.log(`✅ [SUCCESS] گوشی کاربر در حال زنگ خوردن است! (${duration}ms)`);
    console.log(`📄 پاسخ:`, response.data);
    console.log('======================================================\n');

    return res.status(200).json({
      success: true,
      message: 'درخواست تماس با موفقیت ثبت شد. تا چند لحظه دیگر با شما تماس گرفته می‌شود.',
      data: response.data
    });

  } catch (error: any) {
    const duration = Date.now() - startTime;
    console.error(`❌ [ERROR] (${duration}ms):`, error.response?.data || error.message);
    console.log('======================================================\n');

    return res.status(500).json({
      success: false,
      message: 'خطا در برقراری تماس از سمت سرور داگراه.',
      error: error.response?.data || error.message
    });
  }
});

export default router;