import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.ema_session as string | undefined;
  if (!token) {
    res.status(401).json({ message: 'برای ادامه وارد حساب کاربری شوید.' });
    return;
  }

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is not configured');
    const payload = jwt.verify(token, secret) as jwt.JwtPayload;
    if (typeof payload.sub !== 'string') throw new Error('Invalid session');
    req.userId = payload.sub;
    next();
  } catch {
    res.clearCookie('ema_session', cookieOptions());
    res.status(401).json({ message: 'نشست شما معتبر نیست؛ دوباره وارد شوید.' });
  }
}

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true' || (process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false'),
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}
