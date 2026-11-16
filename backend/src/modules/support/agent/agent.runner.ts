// backend/src/modules/support/agent/agent.runner.ts
import axios from 'axios';
import { prisma } from '../../../utils/prisma';
import { findActionById, getVisibleActions } from './action.catalog';
import {
  ActionDefinition,
  AgentContext,
  ChatActionButton,
  ChatRichWidgetPayload,
  ChatTimerPayload,
  PendingActionState,
} from './action.types';
import { matchRichWidgetByKeywords } from './rich-widgets.config';

const SELECT_ACTION_TOOL = {
  type: 'function',
  function: {
    name: 'select_action',
    description:
      'انتخاب ابزار مناسب از کاتالوگ کارها. اگر پیام کاربر به هر کدام از کارهای کاتالوگ مربوط است، حتی اگر پارامتری نداده باشد همین ابزار را صدا بزن.',
    parameters: {
      type: 'object',
      properties: {
        action_id: {
          type: 'string',
          description: 'شناسه دقیق کار از کاتالوگ',
        },
        params: {
          type: 'object',
          additionalProperties: true,
          description: 'فقط پارامترهایی که کاربر صریحاً گفته (در غیر این صورت خالی بگذار).',
        },
        confirmed: {
          type: 'boolean',
          description: 'اگر کاربر صریحاً حذف را تایید کرده true بگذار.',
        },
      },
      required: ['action_id'],
    },
  },
};

const SUBMIT_PENDING_DATA_TOOL = {
  type: 'function',
  function: {
    name: 'submit_pending_data',
    description: 'استخراج دیتای ارسالی کاربر برای کار در حال انتظار، یا تشخیص تغییر موضوع/لغو.',
    parameters: {
      type: 'object',
      properties: {
        unrelated_or_cancel: {
          type: 'boolean',
          description:
            'اگر کاربر جواب فرم را نداد و حرف یا سوال دیگری زد یا منصرف شد true بگذار.',
        },
        switch_action_id: {
          type: 'string',
          description: 'اگر کاربر دستور جدیدی از کاتالوگ داد، شناسه کار جدید.',
        },
        params: {
          type: 'object',
          additionalProperties: true,
          description: 'فیلدهای استخراج‌شده از پیام کاربر برای کار فعلی.',
        },
      },
    },
  },
};

const CANCEL_WORDS = new Set(['لغو', 'انصراف', 'بیخیال', 'بی‌خیال', 'کنسل', 'cancel']);
const CONFIRM_YES_WORDS = new Set(['بله', 'آره', 'اره', 'تایید', 'اوکی', 'باشه', 'مطمئنم', 'yes']);
const CONFIRM_NO_WORDS = new Set(['خیر', 'نه', 'لغو', 'انصراف', 'no']);

function isMissingValue(val: any): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === 'string' && val.trim() === '') return true;
  if (Array.isArray(val) && val.length === 0) return true;
  return false;
}

function toEnglishDigits(input: string): string {
  return String(input || '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export interface AgentTurnOutput {
  reply: string;
  nextPendingAction: PendingActionState | null;
  savedName: string | null;
  actionButton?: ChatActionButton;
  actionButtons?: ChatActionButton[];
  timer?: ChatTimerPayload;
  richWidget?: ChatRichWidgetPayload;
}

export class AgentRunner {
  private async callOpenAI(payload: any) {
    const res = await axios.post('https://api.openai.com/v1/chat/completions', payload, {
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY || ''}`,
        'Content-Type': 'application/json',
      },
      timeout: 25000,
    });
    return res.data?.choices?.[0]?.message;
  }

  private buildCompactCatalogText(userRole: 'USER' | 'ADMIN'): string {
    return getVisibleActions(userRole)
      .map(a => `- ${a.id}: ${a.summary}${a.paramHints ? ` [${a.paramHints}]` : ''}`)
      .join('\n');
  }

  private buildMissingDataPrompt(action: ActionDefinition, missingKeys: string[]): string {
    if (action.customMissingPrompt && missingKeys.length === action.requiredFields.length) {
      return action.customMissingPrompt.replace(/\n*\(برای انصراف بنویسید «لغو»\)/g, '').trim();
    }
    const missingDefs = action.requiredFields.filter(f => missingKeys.includes(f.key));
    const lines = missingDefs.map(
      (f, idx) => `${idx + 1}. ${f.label}${f.example ? ` (مثال: ${f.example})` : ''}`
    );
    return `${action.predefinedIntro}\n${lines.join('\n')}`;
  }

  private async resolveAssistantParam(
    userId: string,
    params: Record<string, any>,
    requiredAddon?: 'restaurant' | 'booking'
  ): Promise<{
    resolved: boolean;
    promptText?: string;
    actionButtons?: ChatActionButton[];
    abortWithoutPending?: boolean;
  }> {
    const allAssistants = await prisma.assistant.findMany({
      where: { userId },
      include: { addons: true },
      orderBy: { createdAt: 'desc' },
    });

    if (allAssistants.length === 0) {
      return {
        resolved: false,
        abortWithoutPending: true,
        promptText: 'شما هنوز هیچ دستیاری ندارید! برو یه دستیار بساز تا بتونی از این بخش استفاده کنی.',
        actionButtons: [
          {
            label: 'ساخت دستیار جدید',
            prompt: 'می‌خوام دستیار جدید بسازم',
          },
        ],
      };
    }

    const now = new Date();
    const candidates = requiredAddon
      ? allAssistants.filter(ast =>
          ast.addons.some(
            ad =>
              ad.addonSlug === requiredAddon &&
              ad.status === 'ACTIVE' &&
              (!ad.expiresAt || ad.expiresAt >= now)
          )
        )
      : allAssistants;

    if (requiredAddon && candidates.length === 0) {
      const addonTitle = requiredAddon === 'restaurant' ? 'رستوران' : 'نوبت‌دهی';
      return {
        resolved: false,
        abortWithoutPending: true,
        promptText: `هیچ‌کدام از دستیارهای شما افزونه «${addonTitle}» را فعال ندارند. ابتدا از بخش افزونه‌ها این قابلیت را فعال کنید.`,
        actionButtons: [
          {
            label: 'رفتن به بخش افزونه‌ها',
            route: '/tools',
          },
        ],
      };
    }

    const rawCandidate = String(
      params.assistantId || params.assistantName || params.assistant || ''
    ).trim();

    if (rawCandidate) {
      const normalizedNum = toEnglishDigits(rawCandidate);
      if (/^\d+$/.test(normalizedNum)) {
        const idx = parseInt(normalizedNum, 10) - 1;
        if (candidates[idx]) {
          params.assistantId = candidates[idx].id;
          params._assistantName = candidates[idx].name;
          return { resolved: true };
        }
      }

      const matched = candidates.find(
        a =>
          a.id === rawCandidate ||
          a.name.toLowerCase() === rawCandidate.toLowerCase() ||
          a.name.toLowerCase().includes(rawCandidate.toLowerCase())
      );
      if (matched) {
        params.assistantId = matched.id;
        params._assistantName = matched.name;
        return { resolved: true };
      }
    }

    if (candidates.length === 1) {
      params.assistantId = candidates[0].id;
      params._assistantName = candidates[0].name;
      return { resolved: true };
    }

    const addonNote = requiredAddon
      ? ` (دارای افزونه ${requiredAddon === 'restaurant' ? 'رستوران' : 'نوبت‌دهی'})`
      : '';

    return {
      resolved: false,
      promptText: `شما چند دستیار${addonNote} دارید؛ روی دستیار مورد نظر کلیک کنید:`,
      actionButtons: candidates.map(a => ({
        label: a.name,
        prompt: a.name,
      })),
    };
  }

  private async summarizeResultInPersian(
    userText: string,
    actionId: string,
    resultData: any
  ): Promise<string> {
    try {
      const msg = await this.callOpenAI({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'تو دستیار مدیریت پنل اِما هستی (خودت دستیار صوتیِ ساخته‌شده نیستی!). نتیجه اجرای کار را خیلی صمیمی، گرم، روان و واضح به فارسی به کاربر گزارش بده. مثلاً اگر دستیار جدید ساخته شد تبریک بگو که دستیار «...» با موفقیت ساخته شد و آماده است. هیچ دیتایی از خودت اضافه نکن و مبالغ را به تومان بنویس.',
          },
          {
            role: 'user',
            content: `درخواست کاربر: ${userText}\nابزار اجراشده: ${actionId}\nخروجی سیستم:\n${JSON.stringify(resultData)}`,
          },
        ],
        temperature: 0.55,
        max_tokens: 700,
      });
      return msg?.content || 'با موفقیت انجام شد!';
    } catch {
      return 'با موفقیت انجام شد!';
    }
  }

  async runTurn(params: {
    ctx: AgentContext;
    userText: string;
    historyMessages: Array<{ role: string; content: string }>;
    pendingAction: PendingActionState | null;
  }): Promise<AgentTurnOutput> {
    const { ctx, userText, historyMessages } = params;
    let pendingAction = params.pendingAction;
    const trimmed = userText.trim();
    const lowerTrimmed = trimmed.toLowerCase();

    if (pendingAction && CANCEL_WORDS.has(lowerTrimmed)) {
      return {
        reply: 'باشه، لغو شد. هر کاری داشتی بهم بگو 😊',
        nextPendingAction: null,
        savedName: null,
      };
    }

    if (pendingAction?.awaitingConfirmation) {
      if (CONFIRM_NO_WORDS.has(lowerTrimmed)) {
        return {
          reply: 'لغو شد و هیچ موردی حذف نشد.',
          nextPendingAction: null,
          savedName: null,
        };
      }
      if (CONFIRM_YES_WORDS.has(lowerTrimmed)) {
        const action = findActionById(pendingAction.actionId, ctx.userRole);
        if (!action) {
          return { reply: 'عملیات یافت نشد.', nextPendingAction: null, savedName: null };
        }
        try {
          const execRes = await action.execute(pendingAction.params, ctx);
          const reply =
            execRes.replyText ||
            (await this.summarizeResultInPersian(trimmed, action.id, execRes.data));
          return {
            reply,
            nextPendingAction: null,
            savedName: execRes.savedName ?? null,
            actionButton: execRes.actionButton,
            actionButtons: execRes.actionButtons,
            timer: execRes.timer,
            richWidget: execRes.richWidget,
          };
        } catch (err: any) {
          return {
            reply: `متاسفانه خطا پیش اومد: ${err.message || 'انجام عملیات ناموفق بود.'}`,
            nextPendingAction: null,
            savedName: null,
          };
        }
      }
      // اگر به جای بله/خیر چیز دیگری نوشت، تاییدیه قبلی خودکار لغو و پیام جدید پردازش شود
      pendingAction = null;
    }

    // ⚡ ۱. بررسی سریع ویجت‌های کلمه‌کلیدی (مثل «قیمت چنده؟» / «هزینه محصولات») حتی اگر فرم قبلی باز بوده
    const directWidget = matchRichWidgetByKeywords(trimmed);
    if (directWidget) {
      return {
        reply: directWidget.rule.replyText,
        nextPendingAction: null,
        savedName: null,
        richWidget: directWidget.widget,
        actionButtons: directWidget.rule.actionButtons,
      };
    }

    const recentHistory = historyMessages.slice(-8).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));

    let selectedAction: ActionDefinition | null = null;
    let mergedParams: Record<string, any> = {};
    let confirmed = false;

    if (trimmed === 'تست رو تلفن' || trimmed === 'تست روی تلفن') {
      selectedAction = findActionById('phone.test', ctx.userRole);
      mergedParams = {};
      pendingAction = null;
    }

    // ۲. اگر فرم در انتظار داریم: اگر جواب فرم داد تکمیل کن؛ اگر حرف دیگری زد فرم را لغو و پیام جدید را پردازش کن
    if (!selectedAction && pendingAction) {
      const currentDef = findActionById(pendingAction.actionId, ctx.userRole);
      if (!currentDef) {
        pendingAction = null;
      } else {
        const fieldsDesc = currentDef.requiredFields
          .map(f => `- ${f.key}: ${f.label}`)
          .join('\n');

        const sysPrompt = `
کاربر در حال تکمیل اطلاعات برای عملیات «${currentDef.id}» (${currentDef.summary}) است.
دیتای جمع‌آوری‌شده تا الان: ${JSON.stringify(pendingAction.params)}
فیلدهای مورد نیاز این کار:
${fieldsDesc || currentDef.paramHints || 'فیلدهای متنی مرتبط'}

قوانین:
- اگر کاربر دیتای مرتبط با همین کار را فرستاد (مثل نام دستیار، پرامپت، آدرس سایت، شماره و...) در params استخراج کن و submit_pending_data را صدا بزن.
- اگر کاربر جواب فرم را نداد و حرف، سلام یا سوال کاملاً غیرمرتبط زد، unrelated_or_cancel=true بگذار.
- اگر دستور جدیدی از کاتالوگ داد، switch_action_id را پر کن.
`.trim();

        const msg = await this.callOpenAI({
          model: 'gpt-4o-mini',
          messages: [{ role: 'system', content: sysPrompt }, ...recentHistory],
          tools: [SUBMIT_PENDING_DATA_TOOL],
          tool_choice: 'auto',
          temperature: 0.25,
          max_tokens: 500,
        });

        const tc = msg?.tool_calls?.[0];
        if (!tc) {
          // اگر پاسخ آزاد داد یعنی کاربر چیز دیگری پرسیده -> فرم قبلی خودکار لغو می‌شود
          pendingAction = null;
        } else {
          let parsed: any = {};
          try {
            parsed = JSON.parse(tc.function.arguments || '{}');
          } catch {}

          if (parsed.unrelated_or_cancel) {
            pendingAction = null;
          } else if (parsed.switch_action_id) {
            selectedAction = findActionById(parsed.switch_action_id, ctx.userRole);
            mergedParams = parsed.params || {};
            pendingAction = null;
          } else {
            selectedAction = currentDef;
            mergedParams = { ...pendingAction.params, ...(parsed.params || {}) };
          }
        }
      }
    }

    // ۳. روتر اصلی انتخاب ابزار یا گفتگوی آزاد و گرم
    if (!selectedAction) {
      const nameHint = ctx.userName
        ? `نام کاربر: «${ctx.userName}» (در گفتگو می‌توانی صمیمی با نام صدایش کنی).`
        : 'نام کاربر هنوز ثبت نشده؛ اگر اسمش را گفت ابزار profile.update را با name صدا بزن.';

      const routerPrompt = `
شما دستیار هوشمند، صمیمی، خوش‌برخورد و باهوش پنل «اِما (EmaPanel)» هستید.
اطلاعات پلن‌ها برای راهنمایی اگر کاربر پرسید: اکانت منشی ماهانه ۷,۵۰۰,۰۰۰ تومان، اکانت اپراتور ماهانه ۱۴,۵۰۰,۰۰۰ تومان، و خرید خط اختصاصی ۹,۰۰۰,۰۰۰ تومان (برای فعال شدن تماس خروجی؛ بدون خرید خط تماس خروجی نداریم و ارسال مدارک الزامی است).
${nameHint}

قوانین مهم:
۱. لحن شما باید گرم، طبیعی، محترمانه و کاملاً غیرخشک باشد.
۲. هر وقت پیام کاربر به هر یک از کارهای کاتالوگ زیر مربوط است (حتی اگر پارامتری نداده باشد)، حتماً select_action را با params: {} صدا بزن.
۳. برای پرسیدن فرم یا نام دستیار خودت سوال نساز؛ select_action را صدا بزن تا سیستم دکمه‌ها یا فرم آماده را بفرستد.
۴. اگر کاربر درباره قیمت، هزینه یا تعرفه‌ها پرسید حتماً widget.pricing_cards را صدا بزن.
۵. اگر کاربر فقط سلام، احوال‌پرسی یا گفتگوی آزاد دارد، گرم و صمیمی جواب بده.

کاتالوگ کارهای پنل:
${this.buildCompactCatalogText(ctx.userRole)}
`.trim();

      const msg = await this.callOpenAI({
        model: 'gpt-4o-mini',
        messages: [{ role: 'system', content: routerPrompt }, ...recentHistory],
        tools: [SELECT_ACTION_TOOL],
        tool_choice: 'auto',
        temperature: 0.45,
        max_tokens: 550,
      });

      const tc = msg?.tool_calls?.[0];
      if (!tc) {
        return {
          reply: msg?.content || 'جانم، در خدمتم! چه کاری می‌تونم براتون انجام بدم؟',
          nextPendingAction: null,
          savedName: null,
        };
      }

      let parsed: any = {};
      try {
        parsed = JSON.parse(tc.function.arguments || '{}');
      } catch {}

      selectedAction = findActionById(parsed.action_id, ctx.userRole);
      if (!selectedAction) {
        return {
          reply: 'این عملیات در دسترس نیست یا مجوز آن را ندارید.',
          nextPendingAction: null,
          savedName: null,
        };
      }
      mergedParams = parsed.params || {};
      confirmed = Boolean(parsed.confirmed);
    }

    // ۴. انتخاب دستیار با دکمه‌های آماده کلیک
    if (selectedAction.needsAssistant) {
      const astRes = await this.resolveAssistantParam(
        ctx.userId,
        mergedParams,
        selectedAction.requiredAddon
      );
      if (!astRes.resolved) {
        return {
          reply: astRes.promptText!,
          nextPendingAction: astRes.abortWithoutPending
            ? null
            : {
                actionId: selectedAction.id,
                params: mergedParams,
                updatedAt: new Date().toISOString(),
              },
          savedName: null,
          actionButtons: astRes.actionButtons,
        };
      }
    }

    // ۵. دریافت دیتای ناقص (بدون متن «برای انصراف بنویسید لغو»)
    const missingKeys = selectedAction.requiredFields
      .filter(f => isMissingValue(mergedParams[f.key]))
      .map(f => f.key);

    if (missingKeys.length > 0) {
      return {
        reply: this.buildMissingDataPrompt(selectedAction, missingKeys),
        nextPendingAction: {
          actionId: selectedAction.id,
          params: mergedParams,
          updatedAt: new Date().toISOString(),
        },
        savedName: null,
      };
    }

    if (selectedAction.hasMissingCustomCheck) {
      const customPrompt = selectedAction.hasMissingCustomCheck(mergedParams);
      if (customPrompt) {
        return {
          reply: customPrompt,
          nextPendingAction: {
            actionId: selectedAction.id,
            params: mergedParams,
            updatedAt: new Date().toISOString(),
          },
          savedName: null,
        };
      }
    }

    // ۶. تاییدیه حذف با دکمه‌های بله / خیر
    if (selectedAction.requiresConfirmation && !confirmed) {
      const targetLabel = selectedAction.getConfirmLabel
        ? selectedAction.getConfirmLabel(mergedParams)
        : 'مورد انتخاب‌شده';
      return {
        reply: `آیا از حذف ${targetLabel} مطمئن هستید؟`,
        nextPendingAction: {
          actionId: selectedAction.id,
          params: mergedParams,
          awaitingConfirmation: true,
          confirmLabel: targetLabel,
          updatedAt: new Date().toISOString(),
        },
        savedName: null,
        actionButtons: [
          { label: 'بله، حذف شود', prompt: 'بله' },
          { label: 'خیر، انصراف', prompt: 'خیر' },
        ],
      };
    }

    // ۷. اجرای سرویس
    try {
      const execRes = await selectedAction.execute(mergedParams, ctx);
      const reply =
        execRes.replyText ||
        (await this.summarizeResultInPersian(trimmed, selectedAction.id, execRes.data));
      return {
        reply,
        nextPendingAction: null,
        savedName: execRes.savedName ?? null,
        actionButton: execRes.actionButton,
        actionButtons: execRes.actionButtons,
        timer: execRes.timer,
        richWidget: execRes.richWidget,
      };
    } catch (err: any) {
      return {
        reply: `مشکلی پیش اومد: ${err.message || 'خطای نامشخص'}`,
        nextPendingAction: null,
        savedName: null,
      };
    }
  }
}