// backend/src/modules/assistants/providers/digikala.provider.ts

export class DigikalaProvider {
  static readonly slug = 'digikala';
  static readonly mcpServerUuid = '337eb6bd-ebbe-491a-a43d-f99ed9ff97f1';

  static readonly toolsDict: Record<string, string> = {
    dk_search: "- `dk_search`: جستجوی عمومی بر اساس متن کالا.",
    dk_find_cheapest: "- `dk_find_cheapest`: یافتن ارزان‌ترین کالای اصل و حذف لوازم جانبی بی‌ربط.",
    dk_best_for_budget: "- `dk_best_for_budget`: بهترین کالا تا سقف بودجه مشخص شده.",
    dk_suggest: "- `dk_suggest`: اصلاح غلط املایی یا متن ناقص کاربر قبل از جستجو.",
    dk_filters: "- `dk_filters`: استخراج فیلترهای فنی یک دسته (رم، حافظه، رنگ، برند).",
    dk_categories: "- `dk_categories`: یافتن کد دسته‌بندی و اسلاگ انگلیسی.",
    dk_category_products: "- `dk_category_products`: مرور کالاهای یک دسته‌بندی خاص بدون کوئری متنی.",
    dk_brand_products: "- `dk_brand_products`: مشاهده لیست کالاهای یک برند خاص.",
    dk_product: "- `dk_product`: استعلام کامل یک کالا با ID، موجودی، گارانتی و قیمت فروشندگان.",
    dk_seller: "- `dk_seller`: سنجش کارنامه فروشنده (امتیاز، کنسلی، تاخیر).",
    dk_shortlist: "- `dk_shortlist`: بررسی گروهی قیمت و موجودی تا ۱۰ محصول همزمان.",
    dk_price_history: "- `dk_price_history`: دریافت نمودار ۳۰ روزه قیمت برای پاسخ به 'آیا الان وقت خرید است؟'.",
    dk_compare: "- `dk_compare`: مقایسه مشخصات و قیمت ۲ تا ۴ کالا در یک دسته.",
    dk_similar: "- `dk_similar`: پیشنهاد کالاهای مشابه و اقتصادی‌تر.",
    dk_reviews: "- `dk_reviews`: خواندن نظرات و تجربیات خریداران واقعی تاییدشده.",
    dk_questions: "- `dk_questions`: بررسی سوالات پرتکرار و پاسخ‌های رسمی درباره کالا.",
    dk_deals: "- `dk_deals`: پیشنهادهای شگفت‌انگیز و بیشترین تخفیف‌های روز.",
    dk_best_sellers: "- `dk_best_sellers`: پرفروش‌ترین کالاهای کل سایت یا یک دسته.",
    dk_fresh_search: "- `dk_fresh_search`: جستجو در سوپرمارکت دیجی‌کالا جت (لبنیات و خواربار).",
    dk_installments: "- `dk_installments`: دریافت طرح‌های اعتباری و خرید اقساطی دیجی‌پی.",
    dk_plus_plans: "- `dk_plus_plans`: پلن‌های اشتراک دیجی‌پلاس و ارسال رایگان.",
    dk_gold_prices: "- `dk_gold_prices`: استعلام نرخ زنده طلای ۱۸ عیار و انواع سکه به تومان.",
    dk_location: "- `dk_location`: تبدیل آدرس کاربر به شهر و استان برای هزینه و زمان ارسال."
  };

  static buildNode(enabledTools?: string[]) {
    const activeTools = enabledTools?.length ? enabledTools : Object.keys(this.toolsDict);
    let promptLines = "";
    activeTools.forEach(t => { if (this.toolsDict[t]) promptLines += `${this.toolsDict[t]}\n`; });

    return {
      // 🌟 ۳. نود تخصصی دیجی‌کالا: اجرای عمیق ابزارها
      node: {
        id: "node_digikala",
        type: "agentNode",
        position: { x: 570, y: 350 },
        data: {
          name: "دیجیکالا",
          allow_interrupt: true,
          add_global_prompt: true,
          extraction_enabled: false,
          tool_uuids: [this.mcpServerUuid],
          mcp_tool_filters: { [this.mcpServerUuid]: activeTools },
          prompt: `# هویت و ماموریت:
شما «کارشناس ارشد و مشاور تخصصی خرید از دیجی‌کالا» هستید. ماموریت شما استعلام موجودی، مشخصات فنی، مقایسه کالاها و راهنمایی قیمت است.

# قوانین مکالمه تلفنی:
۱. تمام قیمت‌ها صراحتاً به «تومان» اعلام شوند.
۲. پاسخ‌ها کوتاه، صوتی و حداکثر در ۲ جمله خلاصه شوند.
۳. در مقایسه یا معرفی، نام ۲ مدل برتر همراه با نقاط قوت اصلی را بگویید و برای ادامه تایید بگیرید.
۴. از خواندن شناسه‌های متنی، کدهای فنی طولانی و کاراکترهای ستاره (*) خودداری کنید.

---
# ابزارهای فعال دیجی‌کالا:
${promptLines}`,
          invalid: false
        },
        measured: { width: 400, height: 498 }
      },
      // 🌟 ۲. نود استارت: دستور روتینگ و ترنزیشن
      routerSnippet: `[انتقال به بخش دیجی‌کالا]: اگر کاربر درباره خرید محصولات، استعلام قیمت گوشی، لپ‌تاپ، لوازم خانگی، قیمت روز طلا و سکه، یا تخفیف‌های شگفت‌انگیز دیجی‌کالا سوال کرد، فوراً تماس را به بخش دیجی‌کالا منتقل کن.`,
      // 🌟 ۱. نود گلوبال: آگاهی عمومی سیستم از این بخش
      globalAwareness: `- بخش فروشگاه دیجی‌کالا: سیستم به دیتابیس کالاها و قیمت‌های دیجی‌کالا متصل است و می‌تواند انواع کالای دیجیتال، لوازم برقی، سوپرمارکت و نرخ لحظه‌ای طلا و سکه را جستجو کند.`
    };
  }
}