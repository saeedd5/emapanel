// backend/src/modules/telegram/telegram-bot.worker.ts
import axios from 'axios';
import { Prisma } from '@prisma/client';
import { prisma } from '../../utils/prisma';
import { redis } from '../../utils/redis';
import { ENV } from '../../config/env';
import { AgentRunner } from '../support/agent/agent.runner';
import { TelephonyService } from '../telephony/telephony.service';
import { BillingService } from '../billing/billing.service';

const agentRunner = new AgentRunner();
const telephonyService = new TelephonyService();
const billingService = new BillingService();

let isPollingActive = false;
let currentOffset = 0;
let pollingAbortController: AbortController | null = null;
let callSyncInterval: ReturnType<typeof setInterval> | null = null;
let isCallSyncRunning = false;

const MAIN_REPLY_KEYBOARD = {
  keyboard: [
    [{ text: '📊 آمار داشبورد' }, { text: '🤖 دستیارهای من' }],
    [{ text: '📞 ۵ تماس آخر' }, { text: '👥 مخاطبین من' }],
    [{ text: '🔔 وضعیت اعلان‌ها' }, { text: '🔌 قطع اتصال' }],
  ],
  resize_keyboard: true,
};

const VERIFY_LINK_TOOL = {
  type: 'function',
  function: {
    name: 'verify_telegram_link',
    description: 'تایید هویت کاربر با تطبیق شماره موبایل ثبت‌نامی و کد ۶ رقمی ۱۰ دقیقه‌ای پنل',
    parameters: {
      type: 'object',
      properties: {
        phone_number: {
          type: 'string',
          description: 'شماره موبایل کاربر (مثلاً 09123456789)',
        },
        code: {
          type: 'string',
          description: 'کد تایید ۶ رقمی که کاربر از پنل گرفته',
        },
      },
    },
  },
};

function toEnglishDigits(input: string): string {
  return String(input || '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function normalizeIranPhone(raw?: string | null): string {
  const digits = toEnglishDigits(String(raw || '')).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0098') && digits.length >= 12) return '0' + digits.slice(4);
  if (digits.startsWith('98') && digits.length >= 11) return '0' + digits.slice(2);
  if (digits.length === 10 && digits.startsWith('9')) return '0' + digits;
  return digits;
}

function botApiUrl(method: string): string {
  return `https://api.telegram.org/bot${ENV.TELEGRAM_USER_BOT_TOKEN}/${method}`;
}

async function sendTelegramText(chatId: string | number, text: string, extra: Record<string, any> = {}) {
  const safeText = String(text || '').trim() || '...';
  const chunks: string[] = [];
  for (let i = 0; i < safeText.length; i += 3900) {
    chunks.push(safeText.slice(i, i + 3900));
  }

  for (let idx = 0; idx < chunks.length; idx++) {
    const isLast = idx === chunks.length - 1;
    await axios.post(
      botApiUrl('sendMessage'),
      {
        chat_id: chatId,
        text: chunks[idx],
        ...(isLast ? extra : {}),
      },
      { timeout: 10000 }
    );
  }
}

async function sendTyping(chatId: string | number) {
  try {
    await axios.post(
      botApiUrl('sendChatAction'),
      { chat_id: chatId, action: 'typing' },
      { timeout: 4000 }
    );
  } catch {}
}

async function verifyCodeAndLinkUser(params: {
  chatId: string;
  username?: string;
  phoneInput: string;
  codeInput: string;
}): Promise<{ ok: boolean; message: string; userName?: string | null }> {
  const failKey = `tg_auth:fails:${params.chatId}`;
  const failCount = Number((await redis.get(failKey)) || 0);
  if (failCount >= 5) {
    return {
      ok: false,
      message: 'تعداد تلاش‌های اشتباه شما زیاد بوده است. لطفاً ۱۵ دقیقه دیگر دوباره امتحان کنید.',
    };
  }

  const cleanPhone = normalizeIranPhone(params.phoneInput);
  const cleanCode = toEnglishDigits(params.codeInput).replace(/\D/g, '');

  if (!/^09\d{9}$/.test(cleanPhone)) {
    return {
      ok: false,
      message: 'فرمت شماره موبایل معتبر نیست. لطفاً شماره ۱۱ رقمی خودتان (مثل 09123456789) را بفرستید.',
    };
  }
  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      message: 'کد تایید باید ۶ رقم باشد. لطفاً کد ۶ رقمی داخل پنل را بفرستید.',
    };
  }

  const rawRecord = await redis.get(`tg_auth:code:${cleanCode}`);
  if (!rawRecord) {
    const nextFails = await redis.incr(failKey);
    if (nextFails === 1) await redis.expire(failKey, 15 * 60);
    return {
      ok: false,
      message:
        'کد وارد شده نامعتبر است یا زمان ۱۰ دقیقه‌ای آن تمام شده. لطفاً از بخش تلگرام پنل یک کد جدید بگیرید.',
    };
  }

  let parsed: { userId: string; phoneNumber: string } | null = null;
  try {
    parsed = JSON.parse(rawRecord);
  } catch {}

  if (!parsed || normalizeIranPhone(parsed.phoneNumber) !== cleanPhone) {
    const nextFails = await redis.incr(failKey);
    if (nextFails === 1) await redis.expire(failKey, 15 * 60);
    return {
      ok: false,
      message:
        'شماره موبایل واردشده با صاحب این کد مطابقت ندارد. لطفاً شماره اصلی ثبت‌نامی خود در پنل را وارد کنید.',
    };
  }

  const existingChatOwner = await prisma.user.findUnique({
    where: { telegramChatId: params.chatId },
    select: { id: true },
  });
  if (existingChatOwner && existingChatOwner.id !== parsed.userId) {
    return {
      ok: false,
      message: 'این اکانت تلگرام قبلاً به کاربر دیگری متصل شده است. ابتدا از آن حساب قطع اتصال کنید.',
    };
  }

  const updatedUser = await prisma.user.update({
    where: { id: parsed.userId },
    data: {
      telegramChatId: params.chatId,
      telegramUsername: params.username ? `@${params.username}` : null,
      telegramEnabled: true,
    },
    select: { id: true, name: true, phoneNumber: true },
  });

  await Promise.all([
    redis.del(`tg_auth:code:${cleanCode}`),
    redis.del(`tg_auth:user:${parsed.userId}`),
    redis.del(`tg_unauth_state:${params.chatId}`),
    redis.del(`tg_unauth_chat:${params.chatId}`),
    redis.del(failKey),
  ]);

  return {
    ok: true,
    userName: updatedUser.name,
    message: `هویت شما با موفقیت تایید شد و اکانت (${updatedUser.phoneNumber}) به تلگرام متصل گردید! ✅\n\nاز دکمه‌های پایین می‌تونید گزارش دستیارها و تماس‌ها را بگیرید، اعلان تماس هر دستیار را روشن کنید یا مستقیماً با من چت کنید.`,
  };
}

async function handleUnauthenticatedMessage(chatId: string, username: string | undefined, text: string) {
  await sendTyping(chatId);

  const stateKey = `tg_unauth_state:${chatId}`;
  const historyKey = `tg_unauth_chat:${chatId}`;

  let state: { phone?: string; code?: string } = {};
  let history: Array<{ role: string; content: string }> = [];

  try {
    const rawState = await redis.get(stateKey);
    if (rawState) state = JSON.parse(rawState);
    const rawHist = await redis.get(historyKey);
    if (rawHist) history = JSON.parse(rawHist);
  } catch {}

  if (text === '/start') {
    await redis.del(stateKey);
    await redis.del(historyKey);
    state = {};
    history = [];
  }

  const trimmed = text.trim();
  const normalizedDigits = toEnglishDigits(trimmed);

  const phoneMatch = normalizedDigits.match(/(?:\+98|0098|0)?9\d{9}/);
  const codeMatch = normalizedDigits.match(/\b\d{6}\b/);
  if (phoneMatch) state.phone = normalizeIranPhone(phoneMatch[0]);
  if (codeMatch) state.code = codeMatch[0];

  if (state.phone && state.code) {
    const verifyRes = await verifyCodeAndLinkUser({
      chatId,
      username,
      phoneInput: state.phone,
      codeInput: state.code,
    });
    if (verifyRes.ok) {
      await sendTelegramText(chatId, verifyRes.message, { reply_markup: MAIN_REPLY_KEYBOARD });
      return;
    }
    delete state.code;
    await redis.setex(stateKey, 900, JSON.stringify(state));
    await sendTelegramText(chatId, verifyRes.message);
    return;
  }

  history.push({ role: 'user', content: trimmed });
  const recentHist = history.slice(-8);

  const sysPrompt = `
شما دستیار هوشمند و خوش‌برخورد ربات تلگرام «اِماپنل» هستید.
این کاربر هنوز احراز هویت نشده است.
دیتای جمع‌آوری‌شده تا الان: ${JSON.stringify(state)}

ماموریت شما:
۱. با لحن صمیمی، کوتاه و حرفه‌ای به فارسی با کاربر صحبت کنید.
۲. از او بخواهید برای اتصال حسابش، وارد بخش «تلگرام» در پنل (https://panel.emait.ir/telegram) شود، دکمه دریافت کد ۱۰ دقیقه‌ای را بزند، و **شماره موبایل ثبت‌نامی + کد ۶ رقمی** را برای شما بفرستد.
۳. اگر یکی از دو مورد (مثلاً فقط شماره یا فقط کد) را فرستاد، ابزار verify_telegram_link را با همان مقدار صدا بزنید تا ذخیره شود و مودبانه مورد دوم را بپرسید.
۴. اگر هر دو را فرستاد، بلافاصله verify_telegram_link را صدا بزنید.
`.trim();

  let aiReply =
    'سلام! من دستیار هوشمند اِما هستم 😊\nبرای تایید هویت، لطفاً از بخش «تلگرام» در پنل کد ۱۰ دقیقه‌ای بگیرید و شماره موبایل + کد ۶ رقمی را برام بفرستید.';

  try {
    const res = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-4o-mini',
        messages: [{ role: 'system', content: sysPrompt }, ...recentHist],
        tools: [VERIFY_LINK_TOOL],
        tool_choice: 'auto',
        temperature: 0.4,
        max_tokens: 350,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY || ''}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );

    const msg = res.data?.choices?.[0]?.message;
    const tc = msg?.tool_calls?.[0];

    if (tc?.function?.name === 'verify_telegram_link') {
      let args: any = {};
      try {
        args = JSON.parse(tc.function.arguments || '{}');
      } catch {}

      if (args.phone_number) state.phone = normalizeIranPhone(args.phone_number);
      if (args.code) state.code = toEnglishDigits(args.code).replace(/\D/g, '');

      if (state.phone && state.code) {
        const verifyRes = await verifyCodeAndLinkUser({
          chatId,
          username,
          phoneInput: state.phone,
          codeInput: state.code,
        });
        if (verifyRes.ok) {
          await sendTelegramText(chatId, verifyRes.message, { reply_markup: MAIN_REPLY_KEYBOARD });
          return;
        }
        delete state.code;
        await redis.setex(stateKey, 900, JSON.stringify(state));
        aiReply = verifyRes.message;
      } else if (state.phone && !state.code) {
        await redis.setex(stateKey, 900, JSON.stringify(state));
        aiReply = `شماره ${state.phone} دریافت شد 👍 حالا لطفاً کد ۶ رقمی که از پنل گرفتید را بفرستید:`;
      } else if (!state.phone && state.code) {
        await redis.setex(stateKey, 900, JSON.stringify(state));
        aiReply = `کد ${state.code} دریافت شد 👍 حالا لطفاً شماره موبایل ثبت‌نامی خود در پنل (مثلاً 09123456789) را بفرستید:`;
      }
    } else if (msg?.content) {
      aiReply = msg.content;
    }
  } catch (err: any) {
    console.warn('⚠️ [TG UNAUTH LLM WARN]:', err.message);
  }

  history.push({ role: 'assistant', content: aiReply });
  await redis.setex(historyKey, 900, JSON.stringify(history.slice(-10)));
  await sendTelegramText(chatId, aiReply);
}

async function handleAuthenticatedMessage(user: any, chatId: string, text: string) {
  const trimmed = text.trim();

  if (trimmed === '/start') {
    await sendTelegramText(
      chatId,
      `سلام ${user.name || 'عزیز'}! اکانت شما (${user.phoneNumber}) به ربات متصل است ✅\nمی‌تونید از دکمه‌های زیر استفاده کنید یا هر دستوری را همین‌جا بنویسید:`,
      { reply_markup: MAIN_REPLY_KEYBOARD }
    );
    return;
  }

  if (trimmed === '🔔 وضعیت اعلان‌ها') {
    const userAssistants = await prisma.assistant.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        addons: {
          where: { addonSlug: 'telegram', status: 'ACTIVE' },
          select: { expiresAt: true },
        },
      },
    });
    const now = new Date();
    const inlineRows: any[] = [
      [
        {
          text: user.telegramEnabled ? '🔕 خاموش کردن کل اعلان‌ها' : '🔔 روشن کردن کل اعلان‌ها',
          callback_data: `tg_toggle:${user.telegramEnabled ? '0' : '1'}`,
        },
      ],
      ...userAssistants.map(ast => {
        const active = ast.addons.some(a => !a.expiresAt || a.expiresAt >= now);
        return [
          {
            text: `${active ? '✅' : '⚪'} ${ast.name} (${active ? 'فعال' : 'غیرفعال'})`,
            callback_data: `tg_ast:${ast.id}:${active ? '0' : '1'}`,
          },
        ];
      }),
    ];

    const statusText = user.telegramEnabled
      ? 'اعلان تماس‌های جدید در تلگرام: روشن ✅\nبرای روشن یا خاموش کردن ارسال صوت تماس هر دستیار روی نامش کلیک کنید:'
      : 'اعلان تماس‌های جدید در تلگرام: خاموش 🔕';

    await sendTelegramText(chatId, statusText, {
      reply_markup: { inline_keyboard: inlineRows },
    });
    return;
  }

  if (trimmed === '🔌 قطع اتصال') {
    await sendTelegramText(chatId, 'آیا مطمئن هستید می‌خواهید اتصال این تلگرام را از اکانت پنل قطع کنید؟', {
      reply_markup: {
        inline_keyboard: [
          [
            { text: 'بله، قطع شود', callback_data: 'tg_disconnect_yes' },
            { text: 'انصراف', callback_data: 'tg_disconnect_no' },
          ],
        ],
      },
    });
    return;
  }

  const buttonCommandMap: Record<string, string> = {
    '📊 آمار داشبورد': 'آمار داشبورد رو بده',
    '🤖 دستیارهای من': 'لیست دستیارهای من رو نشون بده',
    '📞 ۵ تماس آخر': '۵ تماس آخر رو بگو',
    '👥 مخاطبین من': 'لیست مخاطبینم رو نشون بده',
  };
  const promptText = buttonCommandMap[trimmed] || trimmed;

  await sendTyping(chatId);

  const sessionKey = `tg_${chatId}`;
  let session = await prisma.supportChatSession.findUnique({
    where: { userId_sessionKey: { userId: user.id, sessionKey } },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  });

  if (!session) {
    session = await prisma.supportChatSession.create({
      data: {
        sessionKey,
        userId: user.id,
        title: `تلگرام (${user.phoneNumber})`,
      },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
  }

  const userMsg = await prisma.supportChatMessage.create({
    data: {
      sessionId: session.id,
      role: 'user',
      content: promptText,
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
    userText: promptText,
    historyMessages: historyForAgent,
    pendingAction: (session.pendingAction as any) || null,
  });

  const normalizedButtons =
    turnResult.actionButtons && turnResult.actionButtons.length > 0
      ? turnResult.actionButtons
      : turnResult.actionButton
        ? [turnResult.actionButton]
        : undefined;

  await prisma.supportChatMessage.create({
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
      pendingAction: turnResult.nextPendingAction
        ? (turnResult.nextPendingAction as any)
        : Prisma.JsonNull,
    },
  });

  let finalText = turnResult.reply;
  if (turnResult.richWidget?.id === 'pricing_cards') {
    finalText +=
      '\n\n• اکانت منشی هوشمند: ۷,۵۰۰,۰۰۰ تومان / ماهانه\n• اکانت اپراتور هوشمند: ۱۴,۵۰۰,۰۰۰ تومان / ماهانه\n• خرید خط اختصاصی: ۹,۰۰۰,۰۰۰ تومان (فعال‌سازی تماس خروجی • ارسال مدارک الزامی)';
  }

  const replyExtra: Record<string, any> = {};
  if (normalizedButtons && normalizedButtons.length > 0) {
    const promptBtns = normalizedButtons.filter(b => b.prompt);
    if (promptBtns.length > 0) {
      await redis.setex(
        `tg_btns:${chatId}`,
        900,
        JSON.stringify(promptBtns.map(b => b.prompt))
      );
      replyExtra.reply_markup = {
        inline_keyboard: promptBtns.map((b, idx) => [
          { text: b.label, callback_data: `tgact:${idx}` },
        ]),
      };
    }
  }

  await sendTelegramText(chatId, finalText, replyExtra);
}

async function handleCallbackQuery(callbackQuery: any) {
  const cbId = callbackQuery.id;
  const chatId = String(callbackQuery.message?.chat?.id || '');
  const data = String(callbackQuery.data || '');

  try {
    await axios.post(
      botApiUrl('answerCallbackQuery'),
      { callback_query_id: cbId },
      { timeout: 4000 }
    );
  } catch {}

  if (!chatId) return;

  const user = await prisma.user.findUnique({
    where: { telegramChatId: chatId },
  });
  if (!user) {
    await sendTelegramText(chatId, 'اکانت شما متصل نیست. لطفاً /start بزنید و احراز هویت کنید.');
    return;
  }

  if (data.startsWith('tg_toggle:')) {
    const enable = data === 'tg_toggle:1';
    await prisma.user.update({
      where: { id: user.id },
      data: { telegramEnabled: enable },
    });
    await sendTelegramText(
      chatId,
      enable ? 'اعلان مکالمات تلگرام روشن شد 🔔' : 'اعلان مکالمات تلگرام خاموش شد 🔕',
      { reply_markup: MAIN_REPLY_KEYBOARD }
    );
    return;
  }

  if (data.startsWith('tg_ast:')) {
    const [, astId, flag] = data.split(':');
    const enable = flag === '1';
    try {
      await billingService.toggleAddonFree(user.id, astId, 'telegram', enable);
      await sendTelegramText(
        chatId,
        enable
          ? 'ارسال صوت تماس‌های این دستیار به تلگرام فعال شد ✅'
          : 'ارسال صوت تماس‌های این دستیار غیرفعال شد 🔕'
      );
    } catch (e: any) {
      await sendTelegramText(chatId, e.message || 'خطا در تغییر وضعیت دستیار.');
    }
    return;
  }

  if (data === 'tg_disconnect_yes') {
    await prisma.user.update({
      where: { id: user.id },
      data: { telegramChatId: null, telegramUsername: null },
    });
    await sendTelegramText(chatId, 'اتصال اکانت شما از این بات تلگرام با موفقیت قطع شد.', {
      reply_markup: { remove_keyboard: true },
    });
    return;
  }

  if (data === 'tg_disconnect_no') {
    await sendTelegramText(chatId, 'لغو شد؛ اتصال شما همچنان برقرار است.');
    return;
  }

  if (data.startsWith('tgact:')) {
    const idx = parseInt(data.split(':')[1] || '-1', 10);
    const rawBtns = await redis.get(`tg_btns:${chatId}`);
    if (rawBtns) {
      try {
        const prompts = JSON.parse(rawBtns);
        if (Array.isArray(prompts) && prompts[idx]) {
          await handleAuthenticatedMessage(user, chatId, String(prompts[idx]));
        }
      } catch {}
    }
  }
}

async function processUpdate(update: any) {
  if (update.callback_query) {
    await handleCallbackQuery(update.callback_query);
    return;
  }

  const msg = update.message;
  if (!msg || !msg.chat) return;
  if (msg.chat.type !== 'private') return;

  const chatId = String(msg.chat.id);
  const username = msg.from?.username;
  const text = typeof msg.text === 'string' ? msg.text : '';

  if (!text.trim()) {
    await sendTelegramText(chatId, 'لطفاً پیام خود را به صورت متنی بفرستید.');
    return;
  }

  const user = await prisma.user.findUnique({
    where: { telegramChatId: chatId },
  });

  if (!user) {
    await handleUnauthenticatedMessage(chatId, username, text);
    return;
  }

  if (!user.isActive) {
    await sendTelegramText(chatId, 'حساب کاربری شما در پنل غیرفعال است.');
    return;
  }

  await handleAuthenticatedMessage(user, chatId, text);
}

async function pollingLoop() {
  try {
    await axios.post(botApiUrl('deleteWebhook'), { drop_pending_updates: false }, { timeout: 5000 });
  } catch {}

  console.log('🤖 [TELEGRAM USER BOT] Long Polling started.');

  while (isPollingActive) {
    try {
      pollingAbortController = new AbortController();
      const res = await axios.get(botApiUrl('getUpdates'), {
        params: {
          offset: currentOffset,
          timeout: 25,
          allowed_updates: JSON.stringify(['message', 'callback_query']),
        },
        signal: pollingAbortController.signal,
        timeout: 32000,
      });

      const updates = Array.isArray(res.data?.result) ? res.data.result : [];
      for (const upd of updates) {
        currentOffset = Number(upd.update_id) + 1;
        processUpdate(upd).catch(err => {
          console.error('❌ [TELEGRAM UPDATE ERROR]:', err.message);
        });
      }
    } catch (err: any) {
      if (!isPollingActive || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
        break;
      }
      console.warn('⚠️ [TELEGRAM POLLING WARN]:', err.response?.data?.description || err.message);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}

export function startTelegramUserBotPolling() {
  if (!ENV.TELEGRAM_USER_BOT_TOKEN) {
    console.log('ℹ️ [TELEGRAM USER BOT] TELEGRAM_USER_BOT_TOKEN تنظیم نشده؛ بات کاربران خاموش است.');
    return;
  }
  if (!callSyncInterval) {
    callSyncInterval = setInterval(async () => {
      if (isCallSyncRunning) return;
      isCallSyncRunning = true;
      try {
        await telephonyService.syncTelegramEnabledUsers();
      } catch (e: any) {
        console.warn('⚠️ [TG AUTO-SYNC WARN]:', e.message);
      } finally {
        isCallSyncRunning = false;
      }
    }, 30000);
  }
  if (isPollingActive) return;
  isPollingActive = true;
  pollingLoop();
}

export function stopTelegramUserBotPolling() {
  isPollingActive = false;
  if (callSyncInterval) {
    clearInterval(callSyncInterval);
    callSyncInterval = null;
  }
  if (pollingAbortController) {
    pollingAbortController.abort();
    pollingAbortController = null;
  }
}