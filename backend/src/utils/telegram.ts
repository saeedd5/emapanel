import axios from 'axios';

export class TelegramService {
  private botToken = process.env.TELEGRAM_BOT_TOKEN || '';
  private channelId = process.env.TELEGRAM_CHANNEL_ID || process.env.TELEGRAM_ADMIN_CHAT_ID || '';

  // ارسال مستقیم پیام به کانال تلگرام
  async sendMessage(messageHtml: string) {
    if (!this.botToken || !this.channelId) {
      return;
    }

    try {
      const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
      await axios.post(url, {
        chat_id: this.channelId, // آیدی کانال تلگرام (مثال: @EmaAlerts یا -1001234567890)
        text: messageHtml,
        parse_mode: 'HTML'
      }, { timeout: 5000 });
      console.log('📢 [TELEGRAM] پیام هشدار با موفقیت در کانال تلگرام منتشر شد.');
    } catch (err: any) {
      console.warn('⚠️ [TELEGRAM WARNING]: خطا در ارسال به کانال تلگرام:', err.response?.data?.description || err.message);
    }
  }

  // ۱. نوتیفیکیشن ثبت‌نام کاربر جدید در کانال
  async sendNewUserAlert(phoneNumber: string, userId: string) {
    const dateStr = new Date().toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' });
    const message = `
🎉 <b>کاربر جدید در اِماپنل ثبت‌نام کرد!</b>

📱 <b>شماره موبایل:</b> <code>${phoneNumber}</code>
🆔 <b>شناسه کاربر:</b> <code>${userId}</code>
⏰ <b>زمان ثبت‌نام:</b> ${dateStr}
🎁 <b>شارژ هدیه اولیه:</b> ۱۵۰ دقیقه مکالمه
`.trim();
    this.sendMessage(message);
  }

  // ۲. نوتیفیکیشن ساخت دستیار جدید در کانال
  // ۲. نوتیفیکیشن ساخت دستیار جدید (در انتظار تایید ادمین)
  async sendNewAssistantAlert(data: { id: string; name: string; voiceType: string; userPhone: string; greeting: string }) {
    const dateStr = new Date().toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' });
    
    // تمیز کردن کاراکترهای خاص جهت جلوگیری از خطای تلگرام
    const cleanName = (data.name || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const cleanGreeting = (data.greeting || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const message = `
🤖 <b>درخواست ساخت دستیار جدید (در انتظار تایید)</b>

🏷 <b>نام دستیار:</b> ${cleanName}
👤 <b>کاربر سازنده:</b> <code>${data.userPhone}</code>
🎙 <b>نوع صدا:</b> ${data.voiceType === 'FEMALE' ? 'خانم' : 'آقا'}
💬 <b>سخن شروع:</b> <i>${cleanGreeting}</i>
🆔 <b>شناسه:</b> <code>${data.id}</code>
⏰ <b>زمان ثبت:</b> ${dateStr}

⚡ <i>جهت تایید یا رد دستیار وارد پنل ادمین شوید:</i>
👉 https://panel.emait.ir/admin
`.trim();

    this.sendMessage(message);
  }
   }

export const telegramService = new TelegramService();