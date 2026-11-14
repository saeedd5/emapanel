import axios from 'axios';

export interface ISmsProvider {
  sendOtp(phoneNumber: string, code: string): Promise<boolean>;
}

export class MockSmsProvider implements ISmsProvider {
  async sendOtp(phoneNumber: string, code: string): Promise<boolean> {
    console.log('----------------------------------------------------');
    console.log(`📩 [MOCK SMS] To: ${phoneNumber} | کد تایید: ${code}`);
    console.log('----------------------------------------------------');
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
  private apiUrl = 'https://api.iranpayamak.com/ws/v1/sms/pattern';

  async sendOtp(phoneNumber: string, code: string): Promise<boolean> {
    try {
      const apiKey = process.env.FARAZSMS_API_KEY;
      const patternCode = process.env.FARAZSMS_PATTERN_CODE?.trim();

      if (!apiKey || apiKey.trim() === '' || !patternCode) {
        console.warn('⚠️ [FARAZSMS] مشخصات API فراز تنظیم نشده. کد به صورت موک در لاگ چاپ می‌شود:');
        return new MockSmsProvider().sendOtp(phoneNumber, code);
      }

      const recipient = normalizeRecipient(phoneNumber);
      const rawLine = process.env.FARAZSMS_ORIGINATOR || '3000505';
      const lineNumber = rawLine.replace(/^\+?98/, '').replace(/^\+/, '');

      console.log(`📤 [FARAZSMS] ارسال پیامک کد تایید به شماره ${recipient}...`);

      const response = await axios.post(
        this.apiUrl,
        {
          code: patternCode,
          recipient: recipient,
          line_number: lineNumber,
          number_format: 'english',
          attributes: {
            codepanel: code,
            code: code,
            otp: code,
            pin: code,
          },
        },
        {
          headers: {
            'Api-Key': apiKey,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          timeout: 8000,
        }
      );

      console.log(`✅ [FARAZSMS SUCCESS] پیامک ارسال شد (شناسه: ${response.data?.data?.id})`);
      return true;
    } catch (error: any) {
      console.error('❌ [FARAZSMS ERROR]:', error.response?.data || error.message);
      return false;
    }
  }
}

export const getSmsProvider = (): ISmsProvider => {
  if (process.env.SMS_PROVIDER === 'farazsms' || process.env.SMS_PROVIDER === 'iranpayamak') {
    return new FarazSmsProvider();
  }
  return new MockSmsProvider();
};
