import { FarazSmsProvider } from './modules/auth/sms.provider';

async function test() {
  const provider = new FarazSmsProvider();
  const testPhone = '09129429239'; // شماره شما برای تست
  const testCode = '7890';

  console.log(`📱 در حال ارسال پیامک تستی به ${testPhone}...`);
  const success = await provider.sendOtp(testPhone, testCode);
  
  if (success) {
    console.log("🎉 پیامک با موفقیت به سامانه مخابراتی تحویل داده شد!");
  } else {
    console.log("❌ ارسال ناموفق بود. لطفاً کلید API را در فایل .env بررسی کنید.");
  }
  process.exit(0);
}

test();
