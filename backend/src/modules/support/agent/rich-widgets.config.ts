// backend/src/modules/support/agent/rich-widgets.config.ts
import { ChatActionButton, ChatRichWidgetPayload } from './action.types';

export interface CustomWidgetRule {
  id: string;
  summary: string;
  keywords: string[];
  replyText: string;
  html: string;
  css: string;
  actionButtons?: ChatActionButton[];
}

function normalizeTextForMatch(text: string): string {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[؟?!.،,:\-ـ]/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * ✨ بخش کاملاً منعطف برای تعریف کارت‌ها و باکس‌های HTML/CSS اختصاصی
 * هر زمان نیاز بود فقط یک آیتم به این آرایه اضافه کنید.
 */
export const CUSTOM_WIDGET_RULES: CustomWidgetRule[] = [
  {
    id: 'pricing_cards',
    summary:
      'نمایش تعرفه، قیمت‌ها، هزینه اکانت منشی ماهانه (۷.۵ میلیون)، اکانت اپراتور (۱۴.۵ میلیون) و خرید خط اختصاصی (۹ میلیون با تماس خروجی و نیاز به مدارک)',
    keywords: [
      'قیمت چنده',
      'قیمت ها',
      'قیمتها',
      'هزینه محصولات',
      'هزینه چنده',
      'تعرفه',
      'اکانت منشی',
      'اکانت اپراتور',
      'خرید خط چنده',
      'قیمت خط',
      'چنده قیمت',
      'هزینه اشتراک',
    ],
    replyText: 'تعرفه اکانت‌ها و سرویس خط اختصاصی اِما به این صورت است:',
    html: `
      <div class="ema-pricing-wrap" dir="rtl">
        <div class="ema-plan-card">
          <div class="ema-plan-head">
            <span class="ema-plan-title">اکانت منشی هوشمند</span>
            <span class="ema-plan-badge">ماهانه</span>
          </div>
          <div class="ema-plan-price">۷,۵۰۰,۰۰۰ <small>تومان / ماه</small></div>
          <p class="ema-plan-desc">پاسخگویی هوشمند تماس‌های ورودی، ثبت مخاطب، نوبت‌دهی و منوی فروشگاه بدون محدودیت دقیقه.</p>
        </div>

        <div class="ema-plan-card ema-plan-featured">
          <div class="ema-plan-head">
            <span class="ema-plan-title">اکانت اپراتور هوشمند</span>
            <span class="ema-plan-badge ema-badge-gold">پیشرفته</span>
          </div>
          <div class="ema-plan-price">۱۴,۵۰۰,۰۰۰ <small>تومان / ماه</small></div>
          <p class="ema-plan-desc">اپراتور کامل سازمانی با مدیریت پیشرفته دستیارها، اتصالات تخصصی و گزارش‌دهی کامل.</p>
        </div>

        <div class="ema-plan-card ema-plan-line">
          <div class="ema-plan-head">
            <span class="ema-plan-title">سرویس خرید خط اختصاصی</span>
            <span class="ema-plan-badge ema-badge-blue">تماس خروجی</span>
          </div>
          <div class="ema-plan-price">۹,۰۰۰,۰۰۰ <small>تومان</small></div>
          <p class="ema-plan-desc">
            با خرید خط اختصاصی، <strong>تماس خروجی</strong> شما فعال می‌شود (بدون خط، تماس خروجی فعال نیست).
            <span class="ema-doc-req">⚠️ ارسال مدارک هویتی الزامی است.</span>
          </p>
        </div>
      </div>
    `,
    css: `
      .ema-pricing-wrap {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
        gap: 8px;
        margin-top: 8px;
      }
      .ema-plan-card {
        background: rgba(255, 255, 255, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 12px;
        padding: 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        color: #1e293b;
      }
      .dark .ema-plan-card {
        background: rgba(15, 23, 42, 0.85);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .ema-plan-featured {
        border: 1.5px solid #0a91d5;
        box-shadow: 0 4px 12px rgba(10, 145, 213, 0.12);
      }
      .ema-plan-line {
        border: 1px dashed rgba(245, 158, 11, 0.7);
      }
      .ema-plan-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
      }
      .ema-plan-title {
        font-size: 11px;
        font-weight: 800;
      }
      .ema-plan-badge {
        font-size: 9px;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 999px;
        background: rgba(10, 145, 213, 0.12);
        color: #0a91d5;
        white-space: nowrap;
      }
      .ema-badge-gold {
        background: rgba(245, 158, 11, 0.16);
        color: #d97706;
      }
      .ema-badge-blue {
        background: rgba(16, 185, 129, 0.15);
        color: #059669;
      }
      .ema-plan-price {
        font-size: 14px;
        font-weight: 900;
        color: #0a91d5;
      }
      .ema-plan-price small {
        font-size: 10px;
        font-weight: 600;
        opacity: 0.75;
      }
      .ema-plan-desc {
        font-size: 10px;
        line-height: 1.55;
        opacity: 0.85;
        margin: 0;
      }
      .ema-doc-req {
        display: block;
        margin-top: 4px;
        color: #d97706;
        font-weight: 700;
      }
    `,
    actionButtons: [
      { label: 'تست رایگان رو تلفن', prompt: 'تست رو تلفن' },
      { label: 'خرید / اتصال خط', route: '/phone-numbers' },
      { label: 'ساخت دستیار جدید', prompt: 'می‌خوام دستیار جدید بسازم' },
    ],
  },
];

export function matchRichWidgetByKeywords(userText: string): {
  rule: CustomWidgetRule;
  widget: ChatRichWidgetPayload;
} | null {
  const normalized = normalizeTextForMatch(userText);
  if (!normalized) return null;

  for (const rule of CUSTOM_WIDGET_RULES) {
    const hit = rule.keywords.some(kw => normalized.includes(normalizeTextForMatch(kw)));
    if (hit) {
      return {
        rule,
        widget: { id: rule.id, html: rule.html, css: rule.css },
      };
    }
  }
  return null;
}