// backend/src/modules/auth/auth.service.ts
import jwt from 'jsonwebtoken';
import axios from 'axios';
import { prisma } from '../../utils/prisma';
import { redis } from '../../utils/redis';
import { ENV } from '../../config/env';
import { getSmsProvider } from './sms.provider';
import { telegramService } from '../../utils/telegram';

function otpToPersianWords(code: string): string {
  const digitNames = ['صفر', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
  return code
    .split('')
    .map(d => digitNames[Number(d)] ?? d)
    .join(' ، ');
}

export class AuthService {
  private smsProvider = getSmsProvider();

  /**
   * ارسال کد تایید از طریق تماس صوتی با دستیار اختصاصی داگراه
   */
  private async sendOtpByVoiceCall(phoneNumber: string, otpCode: string) {
    const rawConfig = (ENV.OTP_VOICE_AGENT_URL || '').trim();
    if (!rawConfig) {
      throw new Error('سرویس تماس صوتی هنوز پیکربندی نشده است. لطفاً روش پیامک را انتخاب کنید.');
    }

    const triggerUrl = rawConfig.startsWith('http')
      ? rawConfig
      : `${ENV.DOGRAH_API_URL.replace(/\/$/, '')}/api/v1/public/agent/${rawConfig}`;

    const telinaSipEndpoint = `PJSIP/telina/sip:${phoneNumber}@ema.telina.ir`;
    const otpWords = otpToPersianWords(otpCode);
    const otpSpaced = otpCode.split('').join(' ، ');

    const payload = {
      phone_number: telinaSipEndpoint,
      caller_number: ENV.OTP_VOICE_CALLER_ID || '200',
      initial_context: {
        source: 'login_otp',
        phone_number: phoneNumber,
        otp_code: otpCode,
        otp_spaced: otpSpaced,
        otp_words: otpWords,
        requested_at: new Date().toISOString(),
      },
    };

    try {
      await axios.post(triggerUrl, payload, {
        headers: {
          'X-API-Key': ENV.DOGRAH_API_KEY,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      });
      console.log(`📞 [VOICE OTP TRIGGERED] تماس کد تایید به ${phoneNumber} برقرار شد.`);
    } catch (error: any) {
      console.error('❌ [VOICE OTP ERROR]:', error.response?.data || error.message);
      throw new Error('برقراری تماس صوتی ناموفق بود. لطفاً از روش پیامک استفاده کنید.');
    }
  }

  /**
   * ۱. درخواست ارسال کد تایید (پیامک یا تماس صوتی)
   */
  async requestOtp(phoneNumber: string, channel: 'sms' | 'voice' = 'sms') {
    const rateLimitKey = `otp_cooldown:${phoneNumber}`;
    const isCooldown = await redis.get(rateLimitKey);
    if (isCooldown) {
      throw new Error('لطفاً قبل از ارسال مجدد ۱ دقیقه صبر کنید.');
    }

    if (channel === 'voice' && !(ENV.OTP_VOICE_AGENT_URL || '').trim()) {
      throw new Error('سرویس تماس صوتی هنوز پیکربندی نشده است. لطفاً روش پیامک را انتخاب کنید.');
    }

    const otpCode = Math.floor(1000 + Math.random() * 9000).toString();
    await redis.setex(`otp:${phoneNumber}`, 120, otpCode);

    console.log('======================================================');
    console.log(`🔑 [LOGIN OTP CODE] روش: ${channel.toUpperCase()} | شماره: ${phoneNumber} | کد: ${otpCode}`);
    console.log('======================================================');

    if (channel === 'voice') {
      await this.sendOtpByVoiceCall(phoneNumber, otpCode);
      await redis.setex(rateLimitKey, 60, '1');
      return {
        message: 'تماس صوتی با شما برقرار شد؛ کد خوانده‌شده را وارد کنید.',
        channel: 'voice',
      };
    }

    await this.smsProvider.sendOtp(phoneNumber, otpCode);
    await redis.setex(rateLimitKey, 60, '1');
    return {
      message: 'کد تایید با موفقیت پیامک شد.',
      channel: 'sms',
    };
  }

  /**
   * ۲. تایید کد و ورود/ثبت‌نام ایزوله
   */
  async verifyOtp(phoneNumber: string, code: string, userAgent?: string, ipAddress?: string) {
    const savedCode = await redis.get(`otp:${phoneNumber}`);
    if (!savedCode || savedCode !== code) {
      throw new Error('کد وارد شده نامعتبر یا منقضی شده است.');
    }

    await redis.del(`otp:${phoneNumber}`);

    const isWhitelistedAdmin = await prisma.adminWhitelist.findUnique({
      where: { phoneNumber },
    });

    const targetRole = isWhitelistedAdmin ? 'ADMIN' : 'USER';
    let user = await prisma.user.findUnique({ where: { phoneNumber } });

    if (!user) {
      user = await prisma.user.create({
        data: {
          phoneNumber,
          name: null,
          role: targetRole,
          minutesBalance: 150.0,
        },
      });

      telegramService.sendNewUserAlert(phoneNumber, user.id);
      console.log(`🎁 [NEW USER] کاربر جدید با شماره ${phoneNumber} ثبت شد.`);
    } else if (isWhitelistedAdmin && user.role !== 'ADMIN') {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { role: 'ADMIN' },
      });
    }

    if (!user.isActive) {
      throw new Error('حساب کاربری شما غیرفعال شده است.');
    }

    const accessToken = jwt.sign(
      { userId: user.id, phoneNumber: user.phoneNumber, role: user.role },
      ENV.JWT_ACCESS_SECRET,
      { expiresIn: '30d' }
    );

    const refreshToken = jwt.sign(
      { userId: user.id },
      ENV.JWT_REFRESH_SECRET,
      { expiresIn: '90d' }
    );

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 90);

    await prisma.session.create({
      data: {
        userId: user.id,
        refreshToken,
        userAgent,
        ipAddress,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        phoneNumber: user.phoneNumber,
        role: user.role,
        minutesBalance: user.minutesBalance,
      },
    };
  }

  async updateProfile(userId: string, data: { name?: string }) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    const cleanName = data.name?.trim() || null;
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { name: cleanName },
    });

    return {
      id: updatedUser.id,
      name: updatedUser.name,
      phoneNumber: updatedUser.phoneNumber,
      role: updatedUser.role,
      minutesBalance: updatedUser.minutesBalance,
    };
  }

  async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        phoneNumber: true,
        role: true,
        minutesBalance: true,
        createdAt: true,
      },
    });

    if (!user) throw new Error('کاربر یافت نشد.');

    return {
      ...user,
      metadata: {},
    };
  }

  async logout(refreshToken: string) {
    await prisma.session.deleteMany({ where: { refreshToken } });
    return { message: 'خروج موفقیت‌آمیز بود.' };
  }
}

// // backend/src/modules/auth/auth.service.ts
// import jwt from 'jsonwebtoken';
// import { prisma } from '../../utils/prisma';
// import { redis } from '../../utils/redis';
// import { ENV } from '../../config/env';
// import { getSmsProvider } from './sms.provider';
// import { telegramService } from '../../utils/telegram';

// export class AuthService {
//   private smsProvider = getSmsProvider();

//   /**
//    * ۱. درخواست ارسال کد تایید پیامکی (OTP)
//    */
//   async requestOtp(phoneNumber: string) {
//     const rateLimitKey = `otp_cooldown:${phoneNumber}`;
//     const isCooldown = await redis.get(rateLimitKey);
//     if (isCooldown) {
//       throw new Error('لطفاً قبل از ارسال مجدد ۱ دقیقه صبر کنید.');
//     }

//     const otpCode = Math.floor(1000 + Math.random() * 9000).toString();

//     await redis.setex(`otp:${phoneNumber}`, 120, otpCode);
//     await redis.setex(rateLimitKey, 60, '1');

//     console.log('======================================================');
//     console.log(`🔑 [LOGIN OTP CODE] شماره: ${phoneNumber} | کد تایید: ${otpCode}`);
//     console.log('======================================================');

//     await this.smsProvider.sendOtp(phoneNumber, otpCode);
//     return { message: 'کد تایید با موفقیت ارسال شد.' };
//   }

//   /**
//    * ۲. تایید کد پیامکی + ثبت‌نام/ورود ایزوله (بدون دستکاری یا نشت مخاطبین)
//    */
//   async verifyOtp(phoneNumber: string, code: string, userAgent?: string, ipAddress?: string) {
//     const savedCode = await redis.get(`otp:${phoneNumber}`);
//     if (!savedCode || savedCode !== code) {
//       throw new Error('کد وارد شده نامعتبر یا منقضی شده است.');
//     }

//     await redis.del(`otp:${phoneNumber}`);

//     const isWhitelistedAdmin = await prisma.adminWhitelist.findUnique({
//       where: { phoneNumber },
//     });

//     const targetRole = isWhitelistedAdmin ? 'ADMIN' : 'USER';
//     let user = await prisma.user.findUnique({ where: { phoneNumber } });

//     if (!user) {
//       user = await prisma.user.create({
//         data: {
//           phoneNumber,
//           name: null,
//           role: targetRole,
//           minutesBalance: 150.0,
//         },
//       });

//       telegramService.sendNewUserAlert(phoneNumber, user.id);
//       console.log(`🎁 [NEW USER] کاربر جدید با شماره ${phoneNumber} ثبت شد.`);
//     } else if (isWhitelistedAdmin && user.role !== 'ADMIN') {
//       user = await prisma.user.update({
//         where: { id: user.id },
//         data: { role: 'ADMIN' },
//       });
//     }

//     if (!user.isActive) {
//       throw new Error('حساب کاربری شما غیرفعال شده است.');
//     }

//     const accessToken = jwt.sign(
//       { userId: user.id, phoneNumber: user.phoneNumber, role: user.role },
//       ENV.JWT_ACCESS_SECRET,
//       { expiresIn: '30d' }
//     );

//     const refreshToken = jwt.sign(
//       { userId: user.id },
//       ENV.JWT_REFRESH_SECRET,
//       { expiresIn: '90d' }
//     );

//     const expiresAt = new Date();
//     expiresAt.setDate(expiresAt.getDate() + 90);

//     await prisma.session.create({
//       data: {
//         userId: user.id,
//         refreshToken,
//         userAgent,
//         ipAddress,
//         expiresAt,
//       },
//     });

//     return {
//       accessToken,
//       refreshToken,
//       user: {
//         id: user.id,
//         name: user.name,
//         phoneNumber: user.phoneNumber,
//         role: user.role,
//         minutesBalance: user.minutesBalance,
//       },
//     };
//   }

//   /**
//    * ۳. ویرایش پروفایل کاربر (فقط جدول User — بدون سرایت به مخاطبین دستیارها)
//    */
//   async updateProfile(userId: string, data: { name?: string }) {
//     const user = await prisma.user.findUnique({ where: { id: userId } });
//     if (!user) throw new Error('کاربر یافت نشد.');

//     const cleanName = data.name?.trim() || null;

//     const updatedUser = await prisma.user.update({
//       where: { id: userId },
//       data: { name: cleanName },
//     });

//     return {
//       id: updatedUser.id,
//       name: updatedUser.name,
//       phoneNumber: updatedUser.phoneNumber,
//       role: updatedUser.role,
//       minutesBalance: updatedUser.minutesBalance,
//     };
//   }

//   /**
//    * ۴. دریافت مشخصات پروفایل جاری (بدون خواندن متادیتای تماس اکانت‌های دیگر)
//    */
//   async getProfile(userId: string) {
//     const user = await prisma.user.findUnique({
//       where: { id: userId },
//       select: {
//         id: true,
//         name: true,
//         phoneNumber: true,
//         role: true,
//         minutesBalance: true,
//         createdAt: true,
//       },
//     });

//     if (!user) throw new Error('کاربر یافت نشد.');

//     return {
//       ...user,
//       metadata: {},
//     };
//   }

//   /**
//    * ۵. خروج از حساب
//    */
//   async logout(refreshToken: string) {
//     await prisma.session.deleteMany({ where: { refreshToken } });
//     return { message: 'خروج موفقیت‌آمیز بود.' };
//   }
// }



