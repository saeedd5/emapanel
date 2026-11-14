//emapanel/backend/src/modules/monitoring/monitoring.service.ts
import { prisma } from '../../utils/prisma';

export class MonitoringService {
  // ۱. ثبت شمارنده دانلود PDF (اتومیک)
  async trackPdfDownload() {
    const record = await prisma.systemMetric.upsert({
      where: { key: 'pdf_downloads' },
      update: { value: { increment: 1 } },
      create: { key: 'pdf_downloads', value: 1 },
    });
    return { count: record.value };
  }

  // ۲. ذخیره فرم درخواست پارتنرشیپ
  async createPartnerRequest(data: { name: string; job: string; phone: string; note?: string }) {
    return prisma.partnerRequest.create({
      data: {
        name: data.name,
        job: data.job,
        phone: data.phone,
        note: data.note || null,
      },
    });
  }

  // ۳. ذخیره مشخصات ترانک SIP کاربر
  async createSipSubmission(userId: string, data: { name: string; sipServer: string; sipPassword: string }) {
    return prisma.sipSubmission.create({
      data: {
        userId,
        name: data.name,
        sipServer: data.sipServer,
        sipPassword: data.sipPassword,
      },
    });
  }

  // ۴. آمار مانیتورینگ برای ادمین
  async getAdminStats() {
    const [pdfMetric, partnerCount, sipCount] = await Promise.all([
      prisma.systemMetric.findUnique({ where: { key: 'pdf_downloads' } }),
      prisma.partnerRequest.count(),
      prisma.sipSubmission.count(),
    ]);

    return {
      pdfDownloads: pdfMetric?.value || 0,
      partnerCount,
      sipCount,
    };
  }

  // ۵. لیست درخواست‌های پارتنرشیپ مرتب بر اساس تاریخ
  async getAdminPartners() {
    return prisma.partnerRequest.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  // ۶. لیست خطوط و SIP های ارسالی به همراه شماره موبایل کاربر
  async getAdminSipLines() {
    const lines = await prisma.sipSubmission.findMany({
      include: {
        user: {
          select: { phoneNumber: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return lines.map(line => ({
      id: line.id,
      userId: line.userId,
      userPhone: line.user.phoneNumber,
      name: line.name,
      sipServer: line.sipServer,
      sipPassword: line.sipPassword,
      createdAt: line.createdAt,
    }));
  }
}