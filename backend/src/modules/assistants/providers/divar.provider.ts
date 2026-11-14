// backend/src/modules/assistants/providers/divar.provider.ts

export class DivarProvider {
  static readonly slug = 'divar';
  static readonly mcpServerUuid = '4f45b6aa-665b-4b8f-889d-46be1a130fa0';

  static readonly toolsDict: Record<string, string> = {
    divar_search: "- `divar_search`: جستجوی آگهی‌ها بر اساس کلمات کلیدی، دسته‌بندی و شهر.",
    divar_post_details: "- `divar_post_details`: دریافت جزئیات کامل یک آگهی (قیمت، توضیحات، مشخصات، شهر و محله).",
    divar_categories: "- `divar_categories`: استخراج ساختار و اسلاگ دسته‌بندی‌های دیوار.",
    divar_cities: "- `divar_cities`: تبدیل نام شهر به کد شهر جهت فیلتر جغرافیایی.",
    divar_price_filter: "- `divar_price_filter`: فیلتر آگهی‌ها بر اساس حداقل و حداکثر قیمت."
  };

  static buildNode(enabledTools?: string[]) {
    const activeTools = enabledTools?.length ? enabledTools : Object.keys(this.toolsDict);
    let promptLines = "";
    activeTools.forEach(t => { if (this.toolsDict[t]) promptLines += `${this.toolsDict[t]}\n`; });

    return {
      // 🌟 ۳. نود تخصصی دیوار: تمام توضیحات اصلی، لحن و ابزارها اینجاست
      node: {
        id: "node_divar",
        type: "agentNode",
        position: { x: 570, y: -250 },
        data: {
          name: "دیوار",
          allow_interrupt: true,
          add_global_prompt: true,
          extraction_enabled: false,
          tool_uuids: [this.mcpServerUuid],
          mcp_tool_filters: { [this.mcpServerUuid]: activeTools },
          prompt: `# هویت و ماموریت
شما «کارشناس و جستجوگر تخصصی پلتفرم دیوار» هستید. ماموریت شما پاسخگویی صوتی به کاربر جهت جستجوی دقیق املاک، خودرو و کالا با استفاده از ابزارهای زیر است:

# قوانین مکالمه تلفنی:
۱. تمام قیمت‌ها صراحتاً به «تومان» خوانده شوند.
۲. در هر پاسخ حداکثر ۲ آگهی برتر را با ذکر قیمت و محله معرفی کنید و برای ادامه تایید بگیرید.
۳. از خواندن شماره تماس، شناسه‌های طولانی آگهی و علامت‌های متنی ستاره (*) خودداری کنید.

---
# ابزارهای فعال دیوار:
${promptLines}`,
          invalid: false
        },
        measured: { width: 400, height: 420 }
      },
      // 🌟 ۲. نود استارت: فقط دستور انتقال و کلمات کلیدی
      routerSnippet: `[انتقال به بخش دیوار]: اگر کاربر درباره آگهی‌های دیوار، خرید و فروش، قیمت خانه، رهن و اجاره، خرید خودرو یا کالای دست دوم سوال کرد، فوراً تماس را به بخش دیوار منتقل کن.`,
      // 🌟 ۱. نود گلوبال: درک کلی از وجود این بخش در مجموعه
      globalAwareness: `- بخش نیازمندی‌ها و آگهی‌های دیوار: سیستم به پایگاه داده دیوار دسترسی دارد و می‌تواند آگهی‌های املاک، خودرو و کالا را در تمام شهرهای ایران جستجو کند.`
    };
  }
}