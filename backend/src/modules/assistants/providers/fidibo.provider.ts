// backend/src/modules/assistants/providers/fidibo.provider.ts

export class FidiboProvider {
  static readonly slug = 'fidibo';
  static readonly mcpServerUuid = 'bf42ecff-e8e5-4015-8d71-5625666b2c55';

  static readonly toolsDict: Record<string, string> = {
    fd_search: "- `fd_search`: جستجوی اصلی بر اساس نام کتاب، نویسنده یا موضوع.",
    fd_book: "- `fd_book`: پرونده کامل کتاب، مدت زمان صوت، نام راوی و ناشر.",
    fd_browse: "- `fd_browse`: مرور کتاب‌های یک دسته (رایگان، فیدیبو پلاس، قیمت).",
    fd_categories: "- `fd_categories`: ساختار موضوعی دسته‌بندی‌ها و کتاب صوتی.",
    fd_bestsellers: "- `fd_bestsellers`: پرفروش‌ترین رمان‌ها و کتاب‌های صوتی.",
    fd_new: "- `fd_new`: تازه‌ترین کتاب‌های منتشرشده.",
    fd_free: "- `fd_free`: لیست کتاب‌های صوتی و متنی رایگان.",
    fd_similar: "- `fd_similar`: پیشنهاد کتاب‌های هم‌رده.",
    fd_reviews: "- `fd_reviews`: نظرات خوانندگان درباره کیفیت ترجمه و صدای راوی.",
    fd_author: "- `fd_author`: صفحه اختصاصی نویسنده یا گوینده.",
    fd_publisher: "- `fd_publisher`: مشاهده کتاب‌های انتشارات خاص."
  };

  static buildNode(enabledTools?: string[]) {
    const activeTools = enabledTools?.length ? enabledTools : Object.keys(this.toolsDict);
    let promptLines = "";
    activeTools.forEach(t => { if (this.toolsDict[t]) promptLines += `${this.toolsDict[t]}\n`; });

    return {
      node: {
        id: "node_fidibo", 
        type: "agentNode", 
        position: { x: -1060, y: 100 },
        data: {
          name: "فیدیبو", 
          allow_interrupt: true, 
          add_global_prompt: true, 
          extraction_enabled: false,
          tool_uuids: [this.mcpServerUuid], 
          mcp_tool_filters: { [this.mcpServerUuid]: activeTools },
          prompt: `# کارشناس کتابخانه صوتی و الکترونیک فیدیبو
۱. در اولین فرصت از کاربر بپرسید نسخه صوتی مد نظرش است یا متنی.
۲. قیمت‌ها را صراحتاً به تومان اعلام کنید و اگر کتاب در اشتراک «فیدیبو پلاس» موجود است اطلاع دهید.
۳. در معرفی کتاب، نام نویسنده و راوی (گوینده) را خلاصه بگویید.

# ابزارهای فعال فیدیبو:
${promptLines}`,
          invalid: false
        },
        measured: { width: 400, height: 368 }
      },
      routerSnippet: `[انتقال به بخش فیدیبو]: اگر کاربر درباره کتاب، رمان، کتاب صوتی، پادکست، نویسندگان یا اشتراک فیدیبو پلاس صحبت کرد، فوراً تماس را به بخش فیدیبو منتقل کن.`,
      globalAwareness: `- بخش کتابخانه فیدیبو: سیستم به کاتالوگ جامع کتاب‌های صوتی، متنی، رمان‌ها و فیدیبو پلاس متصل است و می‌تواند کتاب‌ها را جستجو کند.`
    };
  }
}