import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { pool, initDB } from './db.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5003;

// Middleware
app.use(cors({ origin: '*' }));
app.use(express.json());

// مقداردهی Google Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
  model: 'gemini-1.5-flash',
  systemInstruction: 'شما یک دستیار هوش مصنوعی هوشمند، مودب و مسلط به زبان فارسی هستید که به کاربران پاسخ‌های دقیق و کاربردی ارائه می‌دهید.'
});

// تست اتصال و سلامت سرور
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'EMA AI Chat API is running.' });
});

// ۱. ارسال پیام و دریافت پاسخ هوش مصنوعی (ارسال به چت جدید یا ادامه چت قبل)
app.post('/api/chat', async (req, res) => {
  const { message, conversationId } = req.body;

  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'متن پیام نمی‌تواند خالی باشد.' });
  }

  const client = await pool.connect();

  try {
    let currentConversationId = conversationId;

    // اگر conversationId ارسال نشده باشد، یک مکالمه جدید می‌سازیم
    if (!currentConversationId) {
      // عنوان مکالمه برابر با ۱۰ کلمه اول پیام کاربر
      const title = message.trim().split(' ').slice(0, 10).join(' ') || 'گفتگوی جدید';
      const convResult = await client.query(
        'INSERT INTO conversations (title) VALUES ($1) RETURNING id',
        [title]
      );
      currentConversationId = convResult.rows[0].id;
    }

    // ذخیره پیام کاربر در دیتابیس
    await client.query(
      'INSERT INTO messages (conversation_id, role, content) VALUES ($1, $2, $3)',
      [currentConversationId, 'user', message]
    );

    // دریافت تاریخچه پیام‌های این گفتگو جهت حفظ کانتکست در جمینای
    const historyResult = await client.query(
      'SELECT role, content FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC',
      [currentConversationId]
    );

    // آماده‌سازی تاریخچه برای SDK Gemini
    // توجه: آخرین پیام در متد sendMessage ارسال می‌شود
    const formattedHistory = historyResult.rows.slice(0, -1).map(row => ({
      role: row.role === 'user' ? 'user' : 'model',
      parts: [{ text: row.content }],
    }));

    // شروع چت با تاریخچه قبلی
    const chat = model.startChat({
      history: formattedHistory,
    });

    // ارسال پیام به جمینای
    const result = await chat.sendMessage(message);
    const aiResponse = result.response.text();

    // ذخیره پاسخ هوش مصنوعی در دیتابیس
    await client.query(
      'INSERT INTO messages (conversation_id, role, content) VALUES ($1, $2, $3)',
      [currentConversationId, 'model', aiResponse]
    );

    // به‌روزرسانی زمان تغییر مکالمه
    await client.query(
      'UPDATE conversations SET updated_at = NOW() WHERE id = $1',
      [currentConversationId]
    );

    res.json({
      success: true,
      conversationId: currentConversationId,
      reply: aiResponse,
    });

  } catch (error) {
    console.error('Error in /api/chat:', error);
    res.status(500).json({
      error: 'خطا در پردازش هوش مصنوعی.',
      details: error.message
    });
  } finally {
    client.release();
  }
});

// ۲. دریافت لیست تمام مکالمات
app.get('/api/conversations', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC'
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ error: 'خطا در دریافت لیست مکالمات' });
  }
});

// ۳. دریافت پیام‌های یک مکالمه خاص
app.get('/api/conversations/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const convResult = await pool.query('SELECT * FROM conversations WHERE id = $1', [id]);
    if (convResult.rows.length === 0) {
      return res.status(404).json({ error: 'مکالمه یافت نشد.' });
    }

    const messagesResult = await pool.query(
      'SELECT id, role, content, created_at FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC',
      [id]
    );

    res.json({
      success: true,
      conversation: convResult.rows[0],
      messages: messagesResult.rows,
    });
  } catch (error) {
    console.error('Error fetching conversation messages:', error);
    res.status(500).json({ error: 'خطا در دریافت پیام‌ها' });
  }
});

// ۴. حذف یک مکالمه
app.delete('/api/conversations/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM conversations WHERE id = $1', [id]);
    res.json({ success: true, message: 'مکالمه با موفقیت حذف شد.' });
  } catch (error) {
    console.error('Error deleting conversation:', error);
    res.status(500).json({ error: 'خطا در حذف مکالمه' });
  }
});

// اجرای سرور
async function startServer() {
  await initDB();
  app.listen(PORT, () => {
    console.log(`🚀 سرور چت هوش مصنوعی روی پورت ${PORT} اجرا شد: http://localhost:${PORT}`);
  });
}

startServer();