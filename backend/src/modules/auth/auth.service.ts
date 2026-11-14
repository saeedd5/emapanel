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



// backend/src/modules/auth/auth.service.ts
import jwt from 'jsonwebtoken';
import { prisma } from '../../utils/prisma';
import { redis } from '../../utils/redis';
import { ENV } from '../../config/env';
import { getSmsProvider } from './sms.provider';
import { telegramService } from '../../utils/telegram';
// 🌟 موتور ایزوله هماهنگ‌سازی هویت
import { IdentitySyncService } from '../contacts/identity-sync.service';

export class AuthService {
  private smsProvider = getSmsProvider();

  /**
   * ۱. درخواست ارسال کد تایید پیامکی (OTP)
   */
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

  /**
   * ۲. تایید کد پیامکی + ثبت‌نام/ورود با هماهنگ‌سازی بلادرنگ هویت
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

    // =========================================================================
    // 🌟 الف) اجرای موتور هویت: استخراج نام برتر قبل از هرگونه ساخت یا ورود
    // =========================================================================
    // اگر کاربر قبلاً به هوش مصنوعی زنگ زده و اسم گفته بود، همین الان نامش کشف می‌شود
    const syncPreCheck = await IdentitySyncService.syncIdentity(phoneNumber);
    const discoveredName = syncPreCheck?.masterName || null;

    if (!user) {
      // کاربر جدید با نام کشف‌شده از تماس‌های قبلی (در صورت وجود) ساخته می‌شود
      user = await prisma.user.create({
        data: {
          phoneNumber,
          name: discoveredName,
          role: targetRole,
          minutesBalance: 150.0, 
        },
      });

      // ساخت پرونده متناظر در مخاطبین
      await IdentitySyncService.syncIdentity(phoneNumber, discoveredName, user.id);

      telegramService.sendNewUserAlert(phoneNumber, user.id);
      console.log(`🎁 [NEW USER] کاربر ${phoneNumber} با نام «${discoveredName || 'بدون نام'}» ثبت شد.`);
    } else {
      // کاربر قدیمی: ارتقای نقش ادمین در صورت نیاز
      if (isWhitelistedAdmin && user.role !== 'ADMIN') {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { role: 'ADMIN' },
        });
      }

      // هماهنگ‌سازی کمبودهای هویتی بین User و Contact
      const syncResult = await IdentitySyncService.syncIdentity(phoneNumber, user.name, user.id);
      if (syncResult?.masterName && user.name !== syncResult.masterName) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { name: syncResult.masterName }
        });
      }
    }

    if (!user.isActive) {
      throw new Error('حساب کاربری شما غیرفعال شده است.');
    }

    // ایجاد توکن‌های نشست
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
        name: user.name, // 👈 نام ۱۰۰٪ هماهنگ‌شده
        phoneNumber: user.phoneNumber,
        role: user.role,
        minutesBalance: user.minutesBalance
      },
    };
  }

  /**
   * 🌟 ۳. ویرایش پروفایل کاربر (حل قطعی ارور ۴۰۴ فرانت‌اند در لاگ‌ها)
   * هر تغییری در نام کاربر در پنل، فوراً به پرونده‌های تلفنی و دستیار صوتی منتقل می‌شود
   */
  async updateProfile(userId: string, data: { name?: string }) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    const cleanName = data.name?.trim() || null;

    // ۱. آپدیت جدول User
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { name: cleanName }
    });

    // ۲. 🚀 شلیک به موتور هویت: آپدیت همزمان تمام مخاطبین و دفترچه تلفن این شماره
    if (cleanName) {
      await IdentitySyncService.syncIdentity(user.phoneNumber, cleanName, user.id);
      console.log(`🔄 [PROFILE UPDATED & SYNCED] نام کاربر ${user.phoneNumber} به «${cleanName}» در تمام جداول تغییر یافت.`);
    }

    return {
      id: updatedUser.id,
      name: updatedUser.name,
      phoneNumber: updatedUser.phoneNumber,
      role: updatedUser.role,
      minutesBalance: updatedUser.minutesBalance
    };
  }

  /**
   * ۴. دریافت مشخصات پروفایل جاری
   */
 async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        phoneNumber: true,
        role: true,
        minutesBalance: true,
        createdAt: true
      }
    });

    if (!user) throw new Error('کاربر یافت نشد.');

    // 🌟 استخراج متادیتای تماس‌های این شماره از جدول مخاطبین
    const contact = await prisma.contact.findFirst({
      where: { phoneNumber: user.phoneNumber },
      orderBy: { updatedAt: 'desc' }
    });

    let metadata: any = {};
    try {
      metadata = typeof contact?.metadata === 'string' ? JSON.parse(contact.metadata) : (contact?.metadata || {});
    } catch { metadata = {}; }

    return {
      ...user,
      metadata
    };
  }

  /**
   * ۵. خروج از حساب
   */
  async logout(refreshToken: string) {
    await prisma.session.deleteMany({ where: { refreshToken } });
    return { message: 'خروج موفقیت‌آمیز بود.' };
  }
}