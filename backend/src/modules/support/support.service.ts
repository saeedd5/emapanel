import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { prisma } from '../../utils/prisma';
import { SUPPORT_SYSTEM_PROMPT } from './support.prompt';

const BASE_STORAGE_DIR = path.join(process.cwd(), 'storage', 'chats');

export class SupportService {
  constructor() {
    if (!fs.existsSync(BASE_STORAGE_DIR)) {
      fs.mkdirSync(BASE_STORAGE_DIR, { recursive: true });
    }
  }

  // ایجاد یا گرفتن پوشه اختصاصی شماره کاربر
  private getUserChatDir(phoneNumber: string): string {
    const cleanPhone = phoneNumber.replace(/\D/g, '');
    const userDir = path.join(BASE_STORAGE_DIR, cleanPhone);
    if (!fs.existsSync(userDir)) {
      fs.mkdirSync(userDir, { recursive: true });
    }
    return userDir;
  }

  /**
   * ۱. دریافت لیست تمام باکس‌های پشتیبانی کاربر
   */
  async listUserSessions(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    const userDir = this.getUserChatDir(user.phoneNumber);
    const files = fs.readdirSync(userDir).filter(f => f.endsWith('.json'));

    const sessions = [];
    for (const file of files) {
      try {
        const content = JSON.parse(fs.readFileSync(path.join(userDir, file), 'utf-8'));
        const lastMsg = content.messages?.[content.messages.length - 1];
        sessions.push({
          sessionId: content.sessionId,
          title: content.title || 'گفتگوی پشتیبانی',
          createdAt: content.createdAt,
          updatedAt: content.updatedAt,
          messageCount: content.messages?.length || 0,
          lastMessagePreview: lastMsg ? lastMsg.content.slice(0, 75) + '...' : 'مکالمه جدید'
        });
      } catch {}
    }

    // مرتب‌سازی از جدیدترین به قدیمی‌ترین
    return sessions.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  /**
   * ۲. ایجاد یک باکس/جلسه پشتیبانی جدید
   */
  async createNewSession(userId: string, initialTitle?: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    const userDir = this.getUserChatDir(user.phoneNumber);
    const sessionId = `chat_${Date.now()}`;
    const filePath = path.join(userDir, `${sessionId}.json`);

    const newSessionData = {
      sessionId,
      title: initialTitle || 'پشتیبانی جدید',
      phoneNumber: user.phoneNumber,
      userId: user.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: []
    };

    fs.writeFileSync(filePath, JSON.stringify(newSessionData, null, 2), 'utf-8');
    return newSessionData;
  }

  /**
   * ۳. لود کردن یک جلسه پشتیبانی خاص با کل پیام‌ها
   */
  async getSessionDetails(userId: string, sessionId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    const userDir = this.getUserChatDir(user.phoneNumber);
    const filePath = path.join(userDir, `${sessionId}.json`);

    if (!fs.existsSync(filePath)) {
      throw new Error('جلسه پشتیبانی یافت نشد.');
    }

    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  }

  /**
   * ۴. ارسال پیام در یک جلسه خاص (با حافظه کامل پیام‌های قبلی همان جلسه)
   */
  async sendMessageInSession(userId: string, sessionId: string, userText: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('کاربر یافت نشد.');

    const userDir = this.getUserChatDir(user.phoneNumber);
    const filePath = path.join(userDir, `${sessionId}.json`);

    if (!fs.existsSync(filePath)) {
      throw new Error('جلسه پشتیبانی یافت نشد.');
    }

    const sessionData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    // اگر اولین پیام است، عنوان جلسه را هوشمند تنظیم کن
    if (sessionData.messages.length === 0) {
      sessionData.title = userText.slice(0, 35) + (userText.length > 35 ? '...' : '');
    }

    // ذخیره پیام کاربر
    const userMsg = {
      role: 'user',
      content: userText,
      timestamp: new Date().toISOString()
    };
    sessionData.messages.push(userMsg);

    // آماده‌سازی کل تاریخچه چت همین فایل برای ارسال به GPT-4o-mini
    const openAiPayload = [
      { role: 'system', content: SUPPORT_SYSTEM_PROMPT },
      ...sessionData.messages.map((m: any) => ({
        role: m.role,
        content: m.content
      }))
    ];

    let aiReplyText = 'متاسفانه در دریافت پاسخ خطایی رخ داد.';

    try {
      const openAiRes = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
          model: 'gpt-4o-mini',
          messages: openAiPayload,
          temperature: 0.7,
          max_tokens: 850
        },
        {
          headers: {
            'Authorization': `Bearer ${process.env.OPENAI_API_KEY || ''}`,
            'Content-Type': 'application/json'
          }
        }
      );

      aiReplyText = openAiRes.data?.choices?.[0]?.message?.content || aiReplyText;
    } catch (err: any) {
      console.error('❌ [OPENAI CHAT ERROR]:', err.response?.data || err.message);
      aiReplyText = 'در حال حاضر ترافیک سرور بالا است. لطفاً چند لحظه بعد پیام دهید.';
    }

    // ذخیره پاسخ هوش مصنوعی در همان فایل JSON
    const aiMsg = {
      role: 'assistant',
      content: aiReplyText,
      timestamp: new Date().toISOString()
    };
    sessionData.messages.push(aiMsg);
    sessionData.updatedAt = new Date().toISOString();

    fs.writeFileSync(filePath, JSON.stringify(sessionData, null, 2), 'utf-8');

    return {
      reply: aiReplyText,
      timestamp: aiMsg.timestamp,
      title: sessionData.title
    };
  }
}