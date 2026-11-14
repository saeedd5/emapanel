//emapanel/backend/src/modules/admin/admin.service.ts
import { prisma } from '../../utils/prisma';

export class AdminService {
  // افزودن شماره تلفن به لیست سفید ادمین‌ها
  async addAdminWhitelist(phoneNumber: string, note?: string) {
    const existing = await prisma.adminWhitelist.findUnique({ where: { phoneNumber } });
    if (existing) {
      throw new Error('این شماره قبلاً به عنوان ادمین ثبت شده است.');
    }

    const whitelistRecord = await prisma.adminWhitelist.create({
      data: { phoneNumber, note },
    });

    // در صورتی که کاربر قبلاً با این شماره ثبت‌نام کرده، نقشش ارتقا می‌یابد
    await prisma.user.updateMany({
      where: { phoneNumber },
      data: { role: 'ADMIN' },
    });

    return whitelistRecord;
  }

  // حذف ادمین از لیست سفید
  async removeAdminWhitelist(id: string) {
    const item = await prisma.adminWhitelist.delete({ where: { id } });
    // تغییر نقش کاربر به USER
    await prisma.user.updateMany({
      where: { phoneNumber: item.phoneNumber },
      data: { role: 'USER' },
    });
    return { message: 'شماره با موفقیت از لیست ادمین‌ها حذف شد.' };
  }

  // لیست ادمین‌های مجاز
  async getAdminWhitelist() {
    return prisma.adminWhitelist.findMany({ orderBy: { createdAt: 'desc' } });
  }

  // لیست تمامی کاربران
  async getAllUsers(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count(),
    ]);

    return { users, total, page, totalPages: Math.ceil(total / limit) };
  }
}