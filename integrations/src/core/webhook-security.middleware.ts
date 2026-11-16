// integrations/src/core/webhook-security.middleware.ts
import { Request, Response, NextFunction } from 'express';
import { prisma } from '../utils/prisma';

const rateMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60 * 1000; // ۱ دقیقه
const MAX_REQUESTS_PER_WINDOW = 300;

export function webhookRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }

  entry.count += 1;
  if (entry.count > MAX_REQUESTS_PER_WINDOW) {
    return res.status(429).json({
      status: 'error',
      message: 'تعداد درخواست‌ها بیش از حد مجاز است.',
    });
  }

  // پاکسازی دوره‌ای برای جلوگیری از رشد حافظه
  if (rateMap.size > 5000) {
    for (const [k, v] of rateMap.entries()) {
      if (now > v.resetAt) rateMap.delete(k);
    }
  }

  return next();
}

export function verifyWebhookSecret(req: Request, res: Response, next: NextFunction) {
  const enforce = process.env.ENFORCE_WEBHOOK_SECRET === 'true';
  const expectedSecret = process.env.INTEGRATIONS_WEBHOOK_SECRET?.trim();

  if (!enforce || !expectedSecret) {
    return next();
  }

  const provided =
    (req.headers['x-webhook-secret'] as string) ||
    (req.query.secret as string) ||
    '';

  if (provided !== expectedSecret) {
    return res.status(401).json({
      status: 'error',
      message: 'دسترسی غیرمجاز به وب‌هوک.',
    });
  }

  return next();
}

export async function assertActiveAssistant(assistantId: string): Promise<boolean> {
  if (!assistantId) return false;
  const assistant = await prisma.assistant.findFirst({
    where: {
      OR: [{ id: assistantId }, { dograhAgentId: assistantId }],
      status: 'APPROVED',
      user: { isActive: true },
    },
    select: { id: true },
  });
  return Boolean(assistant);
}