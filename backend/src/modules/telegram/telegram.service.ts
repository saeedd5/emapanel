// backend/src/modules/telegram/telegram.service.ts
import crypto from 'crypto';
import axios from 'axios';
import { prisma } from '../../utils/prisma';
import { redis } from '../../utils/redis';
import { ENV } from '../../config/env';

const CODE_TTL_SEC = 10 * 60;
let cachedBotUsername: string | null = ENV.TELEGRAM_USER_BOT_USERNAME || null;

export class TelegramUserService {
  async getBotUsername(): Promise<string> {
    if (cachedBotUsername) return cachedBotUsername;
    if (!ENV.TELEGRAM_USER_BOT_TOKEN) return '';
    try {
      const res = await axios.get(
        `https://api.telegram.org/bot${ENV.TELEGRAM_USER_BOT_TOKEN}/getMe`,
        { timeout: 5000 }
      );
      const uname = res.data?.result?.username;
      if (uname) cachedBotUsername = String(uname);
    } catch {}
    return cachedBotUsername || '';
  }

  async getStatus(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phoneNumber: true,
        name: true,
        telegramChatId: true,
        telegramUsername: true,
        telegramEnabled: true,
      },
    });
    if (!user) throw new Error('کاربر یافت نشد.');

    let activeCode: string | null = null;
    let expiresAt: number | null = null;

    try {
      const rawUserCode = await redis.get(`tg_auth:user:${user.id}`);
      if (rawUserCode) {
        const parsed = JSON.parse(rawUserCode);
        if (parsed?.code && parsed?.expiresAt > Date.now()) {
          activeCode = parsed.code;
          expiresAt = parsed.expiresAt;
        }
      }
    } catch {}

    const assistants = await prisma.assistant.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        addons: {
          where: { addonSlug: 'telegram', status: 'ACTIVE' },
          select: { id: true, expiresAt: true },
        },
      },
    });

    const now = new Date();
    const telegramAssistants = assistants.map(a => ({
      id: a.id,
      name: a.name,
      telegramActive: a.addons.some(ad => !ad.expiresAt || ad.expiresAt >= now),
    }));

    const botUsername = await this.getBotUsername();

    return {
      isConnected: Boolean(user.telegramChatId),
      telegramUsername: user.telegramUsername || null,
      telegramEnabled: user.telegramEnabled,
      phoneNumber: user.phoneNumber,
      botUsername,
      activeCode,
      expiresAt,
      botConfigured: Boolean(ENV.TELEGRAM_USER_BOT_TOKEN),
      assistants: telegramAssistants,
    };
  }

  async generateAuthCode(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, phoneNumber: true },
    });
    if (!user) throw new Error('کاربر یافت نشد.');

    const rateKey = `tg_auth:gen_rate:${user.id}`;
    const count = await redis.incr(rateKey);
    if (count === 1) await redis.expire(rateKey, CODE_TTL_SEC);
    if (count > 6) {
      throw new Error('تعداد درخواست کد زیاد است. لطفاً چند دقیقه صبر کنید.');
    }

    const prevRaw = await redis.get(`tg_auth:user:${user.id}`);
    if (prevRaw) {
      try {
        const prev = JSON.parse(prevRaw);
        if (prev?.code) await redis.del(`tg_auth:code:${prev.code}`);
      } catch {}
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expiresAt = Date.now() + CODE_TTL_SEC * 1000;

    await redis.setex(
      `tg_auth:code:${code}`,
      CODE_TTL_SEC,
      JSON.stringify({
        userId: user.id,
        phoneNumber: user.phoneNumber,
        expiresAt,
      })
    );

    await redis.setex(
      `tg_auth:user:${user.id}`,
      CODE_TTL_SEC,
      JSON.stringify({ code, expiresAt })
    );

    const botUsername = await this.getBotUsername();

    return {
      code,
      expiresAt,
      expiresInSeconds: CODE_TTL_SEC,
      phoneNumber: user.phoneNumber,
      botUsername,
    };
  }

  async toggleNotifications(userId: string, enabled: boolean) {
    return prisma.user.update({
      where: { id: userId },
      data: { telegramEnabled: Boolean(enabled) },
      select: { telegramEnabled: true },
    });
  }

  async disconnect(userId: string) {
    await prisma.user.update({
      where: { id: userId },
      data: {
        telegramChatId: null,
        telegramUsername: null,
      },
    });
    return { disconnected: true };
  }
}