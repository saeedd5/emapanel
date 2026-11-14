//sitebartar/backend/src/modules/auth/sms.provider.ts
import axios from 'axios';
import { ENV } from '../../config/env';

export interface ISmsProvider {
  sendOtp(phoneNumber: string, code: string): Promise<boolean>;
}

export class MockSmsProvider implements ISmsProvider {
  async sendOtp(phoneNumber: string, code: string): Promise<boolean> {
    console.log('------------------------------------------');
    console.log(`📩 [MOCK SMS] To: ${phoneNumber} | OTP Code: ${code}`);
    console.log('------------------------------------------');
    return true;
  }
}

function normalizeRecipient(phone: string): string {
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('98')) {
    cleaned = '0' + cleaned.substring(2);
  }
  if (cleaned.length === 10 && cleaned.startsWith('9')) {
    cleaned = '0' + cleaned;
  }
  return cleaned;
}

export class FarazSmsProvider implements ISmsProvider {
  // اندپوینت رسمی و تست‌شده وب‌سرویس پترن فراز اس‌ام‌اس / ایران‌پیامک
  private apiUrl = 'https://api.iranpayamak.com/ws/v1/sms/pattern';

  async sendOtp(phoneNumber: string, code: string): Promise<boolean> {
    try {
      if (!ENV.FARAZSMS_API_KEY || ENV.FARAZSMS_API_KEY.trim() === '') {
        console.warn('⚠️ [FARAZSMS] کلید API تنظیم نشده است. ارسال به صورت موک انجام می‌شود.');
        return new MockSmsProvider().sendOtp(phoneNumber, code);
      }

      const recipient = normalizeRecipient(phoneNumber);
      const patternCode = ENV.FARAZSMS_PATTERN_CODE?.trim();

      if (!patternCode) {
        console.warn('⚠️ [FARAZSMS] کد پترن تنظیم نشده است.');
        return false;
      }

      // حذف +98 یا علامت مثبت از شماره خط ارسال‌کننده
      const rawLine = ENV.FARAZSMS_ORIGINATOR || '3000505';
      const lineNumber = rawLine.replace(/^\+?98/, '').replace(/^\+/, '');

      console.log(`📤 [FARAZSMS] در حال ارسال پیامک کد تایید به شماره ${recipient}...`);

      const response = await axios.post(
        this.apiUrl,
        {
          code: patternCode,
          recipient: recipient,
          line_number: lineNumber,
          number_format: 'english',
          attributes: {
            codepanel: code, // 👈 متغیر اختصاصی و تست‌شده پترن شما
            code: code,
            otp: code,
            pin: code,
          },
        },
        {
          headers: {
            'Api-Key': ENV.FARAZSMS_API_KEY,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          timeout: 8000,
        }
      );

      console.log(`✅ [FARAZSMS SUCCESS] پیامک با موفقیت ارسال شد (شناسه پیامک: ${response.data?.data?.id}):`, response.data);
      return true;

    } catch (error: any) {
      console.error('❌ [FARAZSMS ERROR] خطا در ارسال پیامک با فراز اس‌ام‌اس:');
      console.error(error.response?.data || error.message);
      return false;
    }
  }
}

export const getSmsProvider = (): ISmsProvider => {
  if (ENV.SMS_PROVIDER === 'farazsms' || ENV.SMS_PROVIDER === 'iranpayamak') {
    return new FarazSmsProvider();
  }
  return new MockSmsProvider();
};