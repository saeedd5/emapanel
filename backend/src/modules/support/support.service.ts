// backend/src/modules/support/support.service.ts
import { Prisma } from '@prisma/client';
import { prisma } from '../../utils/prisma';
import { AgentRunner } from './agent/agent.runner';

const agentRunner = new AgentRunner();

const ACTIVE_CHAT_TTL_MS =
  Math.max(5, Number(process.env.DASHBOARD_CHAT_TTL_MINUTES || 120)) * 60 * 1000;

export class SupportService {
  private sanitizeSessionKey(sessionId: string): string {
    const safe = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safe) throw new Error('شناسه جلسه نامعتبر است.');
    return safe;
  }

  private buildInitialGreeting(userName?: string | null): string {
    return userName
      ? `سلام ${userName} عزیز! خوش برگشتید 😊 چه کاری براتون انجام بدم؟`
      : 'سلام! به پنل اِما خوش اومدید 😊 من دستیار هوشمند شما هستم. برای شروع، اسمتون چیه تا توی سیستم ثبتش کنم؟';
  }

  private mapMessageForClient(m: any) {
    return {
      id: m.id,
      role: m.role,
      content: m.content,
      timestamp: m.createdAt instanceof Date ? m.createdAt.toISOString() : m.createdAt,
      ...(m.actionButtons ? { actionButtons: m.actionButtons } : {}),
      ...(m.timer ? { timer: m.timer } : {}),
      ...(m.richWidget ? { richWidget: m.richWidget } : {}),
    };
  }

  private formatSessionResponse(session: any) {
    return {
      id: session.id,
      sessionId: session.sessionKey,
      title: session.title,
      userId: session.userId,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      messages: (session.messages || []).map((m: any) => this.mapMessageForClient(m)),
    };
  }

  private isSessionReusable(session: any): boolean {
    if (!session) return false;
    const messages = Array.isArray(session.messages) ? session.messages : [];
    const hasUserMessage = messages.some((m: any) => m.role === 'user');
    if (!hasUserMessage) return true;

    const lastTime = new Date(session.updatedAt || session.createdAt || 0).getTime();
    if (!lastTime || Number.isNaN(lastTime)) return false;

    return Date.now() - lastTime <= ACTIVE_CHAT_TTL_MS;
  }

  async listUserSessions(userId: string) {
    const sessions = await prisma.supportChatSession.findMany({
      where: {
        userId,
        NOT: { sessionKey: { startsWith: 'tg_' } },
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true },
        },
      },
    });

    return sessions.map(s => ({
      sessionId: s.sessionKey,
      title: s.title || 'گفتگوی جدید',
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      messageCount: s._count.messages,
      lastMessagePreview: s.messages[0]?.content
        ? s.messages[0].content.slice(0, 75) + '...'
        : 'مکالمه جدید',
    }));
  }

  async createNewSession(userId: string, initialTitle?: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    const sessionKey = `chat_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const created = await prisma.supportChatSession.create({
      data: {
        sessionKey,
        userId: user.id,
        title: initialTitle || 'گفتگوی جدید',
        messages: {
          create: {
            role: 'assistant',
            content: this.buildInitialGreeting(user.name),
          },
        },
      },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    return this.formatSessionResponse(created);
  }

  async getOrCreateDashboardSession(userId: string, preferredSessionId?: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    let selectedSession: any = null;
    const cleanPreferred = preferredSessionId
      ? String(preferredSessionId).replace(/[^a-zA-Z0-9_-]/g, '')
      : '';

    if (cleanPreferred && !cleanPreferred.startsWith('tg_')) {
      const pref = await prisma.supportChatSession.findFirst({
        where: {
          userId,
          NOT: { sessionKey: { startsWith: 'tg_' } },
          OR: [{ sessionKey: cleanPreferred }, { id: cleanPreferred }],
        },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      });
      if (pref && this.isSessionReusable(pref)) {
        selectedSession = pref;
      }
    }

    if (!selectedSession) {
      const latest = await prisma.supportChatSession.findFirst({
        where: {
          userId,
          NOT: { sessionKey: { startsWith: 'tg_' } },
        },
        orderBy: { updatedAt: 'desc' },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      });
      if (latest && this.isSessionReusable(latest)) {
        selectedSession = latest;
      }
    }

    if (!selectedSession) {
      const fresh = await this.createNewSession(userId, 'گفتگوی جدید');
      return {
        session: fresh,
        userName: user.name || null,
      };
    }

    const hasUserMessage = selectedSession.messages.some((m: any) => m.role === 'user');
    if (!hasUserMessage && selectedSession.messages.length === 1) {
      const expectedGreeting = this.buildInitialGreeting(user.name);
      if (selectedSession.messages[0].content !== expectedGreeting) {
        const updatedMsg = await prisma.supportChatMessage.update({
          where: { id: selectedSession.messages[0].id },
          data: { content: expectedGreeting },
        });
        selectedSession.messages[0] = updatedMsg;
      }
    }

    return {
      session: this.formatSessionResponse(selectedSession),
      userName: user.name || null,
    };
  }

  async getSessionDetails(userId: string, sessionId: string) {
    const safeKey = this.sanitizeSessionKey(sessionId);
    const session = await prisma.supportChatSession.findFirst({
      where: {
        userId,
        OR: [{ sessionKey: safeKey }, { id: safeKey }],
      },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!session) throw new Error('جلسه گفتگو یافت نشد.');
    return this.formatSessionResponse(session);
  }

  async sendMessageInSession(userId: string, sessionId: string, userText: string) {
    const cleanText = String(userText || '').trim();
    if (!cleanText) throw new Error('متن پیام نمی‌تواند خالی باشد.');

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    const safeKey = this.sanitizeSessionKey(sessionId);
    const session = await prisma.supportChatSession.findFirst({
      where: {
        userId,
        OR: [{ sessionKey: safeKey }, { id: safeKey }],
      },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!session) throw new Error('جلسه گفتگو یافت نشد.');

    const hasPreviousUserMsg = session.messages.some(m => m.role === 'user');
    const nextTitle = !hasPreviousUserMsg
      ? cleanText.slice(0, 35) + (cleanText.length > 35 ? '...' : '')
      : session.title;

    const userMsg = await prisma.supportChatMessage.create({
      data: {
        sessionId: session.id,
        role: 'user',
        content: cleanText,
      },
    });

    const historyForAgent = [...session.messages, userMsg].map(m => ({
      role: m.role,
      content: m.content,
    }));

    const turnResult = await agentRunner.runTurn({
      ctx: {
        userId: user.id,
        userRole: user.role,
        phoneNumber: user.phoneNumber,
        userName: user.name,
      },
      userText: cleanText,
      historyMessages: historyForAgent,
      pendingAction: (session.pendingAction as any) || null,
    });

    const normalizedButtons =
      turnResult.actionButtons && turnResult.actionButtons.length > 0
        ? turnResult.actionButtons
        : turnResult.actionButton
          ? [turnResult.actionButton]
          : undefined;

    const aiMsg = await prisma.supportChatMessage.create({
      data: {
        sessionId: session.id,
        role: 'assistant',
        content: turnResult.reply,
        ...(normalizedButtons ? { actionButtons: normalizedButtons as any } : {}),
        ...(turnResult.timer ? { timer: turnResult.timer as any } : {}),
        ...(turnResult.richWidget ? { richWidget: turnResult.richWidget as any } : {}),
      },
    });

    await prisma.supportChatSession.update({
      where: { id: session.id },
      data: {
        title: nextTitle,
        pendingAction: turnResult.nextPendingAction
          ? (turnResult.nextPendingAction as any)
          : Prisma.JsonNull,
      },
    });

    return {
      reply: turnResult.reply,
      actionButtons: normalizedButtons || [],
      timer: turnResult.timer || null,
      richWidget: turnResult.richWidget || null,
      timestamp: aiMsg.createdAt.toISOString(),
      title: nextTitle,
      savedName: turnResult.savedName,
      userName: turnResult.savedName ?? user.name ?? null,
    };
  }

  // ==================== 👨‍💼 بخش مدیریت چت‌ها (فقط ادمین) ====================

  async adminListSessions(query: {
    page?: number;
    limit?: number;
    search?: string;
    userId?: string;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;
    const search = String(query.search || '').trim();
    const userId = String(query.userId || '').trim();

    const andConditions: Prisma.SupportChatSessionWhereInput[] = [];
    if (userId) {
      andConditions.push({ userId });
    }
    if (search) {
      andConditions.push({
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { user: { phoneNumber: { contains: search, mode: 'insensitive' } } },
          { user: { name: { contains: search, mode: 'insensitive' } } },
          { messages: { some: { content: { contains: search, mode: 'insensitive' } } } },
        ],
      });
    }

    const where: Prisma.SupportChatSessionWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

    const [items, total] = await Promise.all([
      prisma.supportChatSession.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, phoneNumber: true } },
          _count: { select: { messages: true } },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { content: true, role: true, createdAt: true },
          },
        },
      }),
      prisma.supportChatSession.count({ where }),
    ]);

    return {
      items: items.map(s => ({
        id: s.id,
        sessionKey: s.sessionKey,
        title: s.title,
        user: s.user,
        messageCount: s._count.messages,
        lastMessage: s.messages[0]?.content || '',
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async adminListChatUsers() {
    const users = await prisma.user.findMany({
      where: { supportChats: { some: {} } },
      select: {
        id: true,
        name: true,
        phoneNumber: true,
        _count: { select: { supportChats: true } },
        supportChats: {
          orderBy: { updatedAt: 'desc' },
          take: 1,
          select: { updatedAt: true },
        },
      },
    });

    return users
      .map(u => ({
        id: u.id,
        name: u.name,
        phoneNumber: u.phoneNumber,
        sessionCount: u._count.supportChats,
        lastChatAt: u.supportChats[0]?.updatedAt || null,
      }))
      .sort((a, b) => {
        const ta = a.lastChatAt ? new Date(a.lastChatAt).getTime() : 0;
        const tb = b.lastChatAt ? new Date(b.lastChatAt).getTime() : 0;
        return tb - ta;
      });
  }

  async adminGetSessionDetails(sessionUuid: string) {
    const session = await prisma.supportChatSession.findUnique({
      where: { id: sessionUuid },
      include: {
        user: { select: { id: true, name: true, phoneNumber: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!session) throw new Error('جلسه چت یافت نشد.');

    return {
      id: session.id,
      sessionKey: session.sessionKey,
      title: session.title,
      user: session.user,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      messages: session.messages.map(m => this.mapMessageForClient(m)),
    };
  }

  async adminDeleteSession(sessionUuid: string) {
    const existing = await prisma.supportChatSession.findUnique({
      where: { id: sessionUuid },
      select: { id: true },
    });
    if (!existing) throw new Error('جلسه چت یافت نشد.');

    await prisma.supportChatSession.delete({
      where: { id: sessionUuid },
    });

    return { deleted: true, id: sessionUuid };
  }
}