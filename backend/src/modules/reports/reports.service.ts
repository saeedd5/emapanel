//root/emapanel/backend/src/modules/reports/reports.service.ts

import { prisma } from '../../utils/prisma';
import { CallStatus } from '@prisma/client';

export interface GetCallsFilter {
  page?: number;
  limit?: number;
  status?: CallStatus;
  search?: string;
  assistantId?: string;
}

export class ReportsService {
  
  // ۱. آمار داشبورد فقط برای دستیارهای متعلق به خود کاربر
// ۱. آمار داشبورد فقط برای دستیارهای متعلق به خود کاربر به همراه موجودی زنده دقایق
  async getDashboardStats(userId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // استخراج دستیارهای اختصاصی کاربر جاری
    const userAssistants = await prisma.assistant.findMany({
      where: { userId },
      select: { id: true, dograhAgentId: true },
    });

    const validAgentIds = userAssistants
      .flatMap(a => [a.id, a.dograhAgentId])
      .filter(Boolean) as string[];

    if (validAgentIds.length === 0) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { minutesBalance: true } });
      return { totalCalls: 0, todayCalls: 0, successfulCalls: 0, totalDurationMinutes: 0, successRate: '0%', minutesBalance: user?.minutesBalance || 0 };
    }

    const where = {
      agentId: { in: validAgentIds },
    };

    const [userRecord, totalCalls, todayCalls, successfulCalls, totalDuration] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { minutesBalance: true } }), // 👈 واکشی زنده موجودی دقایق از دیتابیس
      prisma.callLog.count({ where }),
      prisma.callLog.count({ where: { ...where, startedAt: { gte: today } } }),
      prisma.callLog.count({ where: { ...where, status: CallStatus.COMPLETED } }),
      prisma.callLog.aggregate({
        where,
        _sum: { durationSec: true },
      }),
    ]);

    const successRate = totalCalls > 0 ? ((successfulCalls / totalCalls) * 100).toFixed(1) : '0';

    return {
      totalCalls,
      todayCalls,
      successfulCalls,
      totalDurationMinutes: Math.floor((totalDuration._sum.durationSec || 0) / 60),
      successRate: `${successRate}%`,
      minutesBalance: userRecord?.minutesBalance || 0 // 👈 بازگرداندن موجودی زنده
    };
  }

  // ۲. دریافت لاگ‌های تماس اختصاصی کاربر (با پشتیبانی کامل از فیلتر دستیار، وضعیت و جستجو)
  async getCallLogs(userId: string, filter: GetCallsFilter) {
    const page = filter.page || 1;
    const limit = filter.limit || 15;
    const skip = (page - 1) * limit;

    // پیدا کردن دستیارهای متعلق به این کاربر
    const userAssistants = await prisma.assistant.findMany({
      where: { userId },
      select: { id: true, dograhAgentId: true },
    });

    if (userAssistants.length === 0) {
      return { items: [], pagination: { page, limit, total: 0, totalPages: 1 } };
    }

    // اگر کاربر دستیار خاصی را از منوی کشویی انتخاب کرده بود
    let validAgentIds: string[] = [];
    if (filter.assistantId && filter.assistantId.trim() !== '') {
      const matched = userAssistants.find(a => a.id === filter.assistantId || a.dograhAgentId === filter.assistantId);
      if (matched) {
        validAgentIds = [matched.id, matched.dograhAgentId].filter(Boolean) as string[];
      }
    } else {
      // در غیر این صورت تمام دستیارهای این کاربر
      validAgentIds = userAssistants.flatMap(a => [a.id, a.dograhAgentId]).filter(Boolean) as string[];
    }

    const where: any = {
      agentId: { in: validAgentIds },
    };

    if (filter.status) {
      where.status = filter.status;
    }

    if (filter.search && filter.search.trim() !== '') {
      const searchStr = filter.search.trim();
      where.AND = [
        {
          OR: [
            { callerNumber: { contains: searchStr, mode: 'insensitive' } },
            { receiverNumber: { contains: searchStr, mode: 'insensitive' } },
            { agentName: { contains: searchStr, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.callLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startedAt: 'desc' },
      }),
      prisma.callLog.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }
}
