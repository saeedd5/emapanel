import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from './prisma';
import { getSmsProvider } from './sms';

export const api = Router();
const smsProvider = getSmsProvider();

let sseClients: any[] = [];
let currentUiAction: { action: string; timestamp: number; payload?: any } | null = null;

// حافظه امن نگهداری نشست‌های فعال همزمان (Session Token -> User)
const activeSessionBindings = new Map<string, { user: any; expiresAt: number }>();

api.get('/sse/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  res.write('data: {"action":"CONNECTED"}\n\n');
  const clientId = Date.now();
  const newClient = { id: clientId, res };
  sseClients.push(newClient);

  const pingTimer = setInterval(() => { res.write(': keepalive\n\n'); }, 10000);
  req.on('close', () => {
    clearInterval(pingTimer);
    sseClients = sseClients.filter(c => c.id !== clientId);
  });
});

function broadcastEvent(data: any) {
  currentUiAction = { ...data, timestamp: Date.now() };
  sseClients.forEach(c => {
    try { c.res.write(`data: ${JSON.stringify(data)}\n\n`); } catch {}
  });
}

function toEnglishDigits(str: string): string {
  if (!str) return '';
  return String(str)
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
}

function normalizePhone(raw: string): string {
  if (!raw) return '';
  let cleaned = toEnglishDigits(raw).replace(/\D/g, '');
  if (cleaned.startsWith('98')) cleaned = '0' + cleaned.substring(2);
  if (cleaned.length === 10 && cleaned.startsWith('9')) cleaned = '0' + cleaned;
  if (cleaned.length === 11 && cleaned[1] === '9' && cleaned[0] !== '0') cleaned = '0' + cleaned.substring(1);
  return cleaned;
}

function generateToken(userId: string): string {
  const secret = process.env.JWT_SECRET || 'fallback_secret_32_characters_long_min!';
  return jwt.sign({ sub: userId }, secret, { expiresIn: '30d' });
}

api.get('/auth/me', async (req, res) => {
  try {
    const token = req.cookies?.token;
    if (!token) return res.status(401).json({ message: 'ناشناس' });
    const secret = process.env.JWT_SECRET || 'fallback_secret_32_characters_long_min!';
    const decoded = jwt.verify(token, secret) as { sub: string };
    const user = await prisma.user.findUnique({ where: { id: decoded.sub } });
    if (!user) return res.status(401).json({ message: 'کاربر یافت نشد' });
    res.json({ user });
  } catch {
    res.status(401).json({ message: 'نشست منقضی شده' });
  }
});

// باز کردن باکس توسط دستیار
api.post('/assistant/open-box', (_req, res) => {
  broadcastEvent({ action: 'OPEN_PHONE_BOX' });
  setTimeout(() => { currentUiAction = null; }, 5000);
  res.json({ success: true, message: 'باکس باز شد.' });
});

api.get('/assistant/pending-action', (req, res) => {
  const since = Number(req.query.since || 0);
  const isFresh = currentUiAction && (Date.now() - currentUiAction.timestamp < 15000);
  if (isFresh && currentUiAction && currentUiAction.timestamp > since) {
    res.json({ action: currentUiAction.action, timestamp: currentUiAction.timestamp, payload: currentUiAction.payload });
  } else {
    res.json({ action: null });
  }
});

// =========================================================================
// 🎯 بررسی وضعیت لاگین به صورت کاملاً تفکیک‌شده بر اساس session_id دستیار
// =========================================================================
api.post('/auth/check-status', async (req, res) => {
  try {
    const body = req.body || {};
    const sessionId = body.session_id || body.args?.session_id || body.parameters?.session_id;

    console.log(`🔍 [CHECK STATUS] استعلام وضعیت برای سشن: ${sessionId}`);

    // ۱. بررسی تطابق با شناسه اختصاصی سشن
    if (sessionId && activeSessionBindings.has(sessionId)) {
      const binding = activeSessionBindings.get(sessionId)!;
      if (binding.expiresAt > Date.now()) {
        console.log(`✅ [SESSION MATCHED] سشن ${sessionId} متعلق به ${binding.user.name} است`);
        return res.json({
          authenticated: true,
          user_name: binding.user.name,
          user_phone: binding.user.phone,
          user_prompt: binding.user.promt_assitant || '',
          message: `کاربر با موفقیت تایید هویت شد و نام او ${binding.user.name} است.`,
        });
      }
    }

    // ۲. بررسی کوکی (در صورتی که مرورگر مستقیم استعلام کرده باشد)
    const token = req.cookies?.token;
    if (token) {
      try {
        const secret = process.env.JWT_SECRET || 'fallback_secret_32_characters_long_min!';
        const decoded = jwt.verify(token, secret) as { sub: string };
        const user = await prisma.user.findUnique({ where: { id: decoded.sub } });
        if (user) {
          return res.json({
            authenticated: true,
            user_name: user.name,
            user_phone: user.phone,
            user_prompt: user.promt_assitant || '',
          });
        }
      } catch {}
    }

    res.json({ authenticated: false, message: 'هنوز کدی برای این تماس ثبت نشده است.' });
  } catch (err: any) {
    res.status(500).json({ authenticated: false, message: 'خطا در بررسی وضعیت' });
  }
});

api.post('/user/sync', async (req, res) => {
  try {
    const body = req.body || {};
    const rawName = body.name || body.new_name || body.args?.name || body.parameters?.name;
    const rawPrompt = body.promt_assitant !== undefined ? body.promt_assitant : (body.prompt || body.args?.prompt || body.parameters?.prompt);
    const rawPhone = body.phone || body.args?.phone || body.parameters?.phone;

    let userId: string | null = null;
    const token = req.cookies?.token;
    if (token) {
      try {
        const secret = process.env.JWT_SECRET || 'fallback_secret_32_characters_long_min!';
        const decoded = jwt.verify(token, secret) as { sub: string };
        userId = decoded.sub;
      } catch {}
    }

    const dataToUpdate: any = {};
    if (rawName && typeof rawName === 'string' && rawName.trim()) dataToUpdate.name = rawName.trim();
    if (rawPrompt !== undefined && typeof rawPrompt === 'string') dataToUpdate.promt_assitant = rawPrompt;

    let user = null;
    if (userId) {
      user = await prisma.user.update({ where: { id: userId }, data: dataToUpdate });
    } else if (rawPhone) {
      const normalized = normalizePhone(rawPhone);
      user = await prisma.user.update({ where: { phone: normalized }, data: dataToUpdate });
    }

    if (!user) return res.status(404).json({ message: 'کاربر یافت نشد' });

    broadcastEvent({ action: 'USER_UPDATED', payload: { user } });
    res.json({ success: true, message: 'ذخیره شد', user });
  } catch (err: any) {
    res.status(500).json({ message: 'خطا در ذخیره' });
  }
});

api.post('/auth/send-otp', async (req, res) => {
  try {
    const { phone } = req.body;
    const normalized = normalizePhone(phone);
    if (normalized.length !== 11 || !normalized.startsWith('09')) {
      return res.status(400).json({ message: 'شماره تلفن نامعتبر است.' });
    }

    const code = Math.floor(10000 + Math.random() * 90000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await prisma.otpVerification.create({ data: { phone: normalized, code, expiresAt } });

    await smsProvider.sendOtp(normalized, code);
    const existingUser = await prisma.user.findUnique({ where: { phone: normalized } });

    broadcastEvent({ action: 'OPEN_OTP_BOX', payload: { phone: normalized, userName: existingUser?.name || '' } });
    res.json({ success: true, message: 'کد ارسال شد', hasName: !!existingUser?.name, userName: existingUser?.name || null });
  } catch (error: any) {
    res.status(500).json({ message: 'خطا در ارسال پیامک' });
  }
});

// تایید کد و اتصال اختصاصی به session_id
api.post('/auth/verify-otp', async (req, res) => {
  try {
    const { phone, code, name, session_id } = req.body;
    const normalized = normalizePhone(phone);
    const normalizedCode = toEnglishDigits(code).trim();

    const recentOtps = await prisma.otpVerification.findMany({
      where: { phone: normalized },
      orderBy: { createdAt: 'desc' },
      take: 3,
    });

    const validOtp = recentOtps.find(o => {
      const isCodeMatch = o.code.trim() === normalizedCode;
      const isFresh = (Date.now() - new Date(o.createdAt).getTime()) < (5 * 60 * 1000);
      return isCodeMatch && isFresh;
    });

    if (!validOtp) return res.status(400).json({ message: 'کد تایید اشتباه است یا منقضی شده.' });

    await prisma.otpVerification.deleteMany({ where: { phone: normalized } });

    let user = await prisma.user.findUnique({ where: { phone: normalized } });
    if (!user) {
      user = await prisma.user.create({ data: { phone: normalized, name: name ? String(name).trim() : 'کاربر گرامی' } });
    } else if (name && String(name).trim() && user.name === 'کاربر گرامی') {
      user = await prisma.user.update({ where: { id: user.id }, data: { name: String(name).trim() } });
    }

    const token = generateToken(user.id);
    res.cookie('token', token, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 30 * 24 * 60 * 60 * 1000 });

    // 👈 اتصال شناسه سشن به این کاربر اختصاصی تا ۱ ساعت
    if (session_id) {
      console.log(`🔗 [BIND SESSION] سشن ${session_id} به کاربر ${user.name} پیوند داده شد.`);
      activeSessionBindings.set(session_id, {
        user,
        expiresAt: Date.now() + 60 * 60 * 1000,
      });
    }

    res.json({ success: true, user });
  } catch (error: any) {
    res.status(500).json({ message: 'خطا در احراز هویت' });
  }
});

api.post('/auth/logout', (_req, res) => {
  res.clearCookie('token');
  res.json({ success: true });
});
