// import jwt from 'jsonwebtoken';
// import { prisma } from '../../utils/prisma';
// import { redis } from '../../utils/redis';
// import { ENV } from '../../config/env';
// import { getSmsProvider } from './sms.provider';

// export class AuthService {
//   private smsProvider = getSmsProvider();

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
//           role: targetRole,
//         },
//       });
//     } else if (isWhitelistedAdmin && user.role !== 'ADMIN') {
//       user = await prisma.user.update({
//         where: { id: user.id },
//         data: { role: 'ADMIN' },
//       });
//     }

//     if (!user.isActive) {
//       throw new Error('حساب کاربری شما غیرفعال شده است.');
//     }

//     // 🌟 صدور توکن ۳۰ روزه برای ماندگاری طولانی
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
//         phoneNumber: user.phoneNumber,
//         role: user.role,
//       },
//     };
//   }

//   async logout(refreshToken: string) {
//     await prisma.session.deleteMany({ where: { refreshToken } });
//     return { message: 'خروج موفقیت‌آمیز بود.' };
//   }
// }





import jwt from 'jsonwebtoken';
import { prisma } from '../../utils/prisma';
import { redis } from '../../utils/redis';
import { ENV } from '../../config/env';
import { getSmsProvider } from './sms.provider';

export class AuthService {
  private smsProvider = getSmsProvider();

  async requestOtp(phoneNumber: string) {
    const rateLimitKey = `otp_cooldown:${phoneNumber}`;
    const isCooldown = await redis.get(rateLimitKey);
    if (isCooldown) {
      throw new Error('لطفاً قبل از ارسال مجدد ۱ دقیقه صبر کنید.');
    }

    const otpCode = Math.floor(1000 + Math.random() * 9000).toString();

    await redis.setex(`otp:${phoneNumber}`, 120, otpCode);
    await redis.setex(rateLimitKey, 60, '1');

    console.log('======================================================');
    console.log(`🔑 [LOGIN OTP CODE] شماره: ${phoneNumber} | کد تایید: ${otpCode}`);
    console.log('======================================================');

    await this.smsProvider.sendOtp(phoneNumber, otpCode);
    return { message: 'کد تایید با موفقیت ارسال شد.' };
  }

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
      // 🌟 ایجاد کاربر جدید با شارژ هدیه اولیه ۱۵۰ دقیقه‌ای صوتی
      user = await prisma.user.create({
        data: {
          phoneNumber,
          role: targetRole,
          minutesBalance: 150.0, 
        },
      });
      console.log(`🎁 [GIFT CHARGE] کاربر جدید ${phoneNumber} ثبت شد و ۱۵۰ دقیقه هدیه صعودی به او تعلق گرفت.`);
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
        phoneNumber: user.phoneNumber,
        role: user.role,
        minutesBalance: user.minutesBalance
      },
    };
  }

  async logout(refreshToken: string) {
    await prisma.session.deleteMany({ where: { refreshToken } });
    return { message: 'خروج موفقیت‌آمیز بود.' };
  }
}