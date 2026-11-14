// backend/src/modules/assistants/providers/khanoumi.provider.ts

export class KhanoumiProvider {
  static readonly slug = 'khanoumi';
  static readonly mcpServerUuid = '9a668309-adcc-485d-8d9a-2a7f98b26d8e';

  static readonly toolsDict: Record<string, string> = {
    kh_search: "- `kh_search`: جستجوی متنی محصول؛ استعلام قیمت و موجودی.",
    kh_find_cheapest: "- `kh_find_cheapest`: مرتب‌سازی بر اساس کمترین قیمت پرداختی به تومان.",
    kh_browse: "- `kh_browse`: مرور با فیلتر دقیق نوع پوست (چرب/خشک)، ضدآفتاب و روتین.",
    kh_filters: "- `kh_filters`: دریافت فیلترهای فنی یک دسته.",
    kh_categories: "- `kh_categories`: دریافت درخت دسته‌بندی‌های خانومی.",
    kh_brands: "- `kh_brands`: جستجو میان برندهای معتبر خانومی.",
    kh_deals: "- `kh_deals`: تخفیف‌های ویژه و روز 'جعبه صورتی'.",
    kh_blog_search: "- `kh_blog_search`: جستجو در مجله خانومی برای روتین‌های روز و شب.",
    kh_product: "- `kh_product`: اطلاعات کامل محصول، شیدهای رنگی و مواد مؤثره.",
    kh_reviews: "- `kh_reviews`: نظرات و تجربیات خریداران تاییدشده.",
    kh_similar: "- `kh_similar`: نمایش کالاهای مکمل روتین پوستی.",
    kh_store_info: "- `kh_store_info`: هزینه ارسال، شرایط ضمانت و اصالت کالا."
  };

  static buildNode(enabledTools?: string[]) {
    const activeTools = enabledTools?.length ? enabledTools : Object.keys(this.toolsDict);
    let promptLines = "";
    activeTools.forEach(t => { if (this.toolsDict[t]) promptLines += `${this.toolsDict[t]}\n`; });

    return {
      // 🌟 ۳. نود تخصصی خانومی: مشاوره پوستی و ابزارهای آرایشی
      node: {
        id: "node_khanoumi", 
        type: "agentNode", 
        position: { x: -260, y: 350 },
        data: {
          name: "خانمی", 
          allow_interrupt: true, 
          add_global_prompt: true, 
          extraction_enabled: false,
          tool_uuids: [this.mcpServerUuid], 
          mcp_tool_filters: { [this.mcpServerUuid]: activeTools },
          prompt: `# مشاور زیبایی و مراقبت پوست و مو خانومی:
۱. در صورت سوال درباره کرم‌ها یا شوینده‌ها، ابتدا نوع پوست (چرب، خشک، مختلط، حساس) مشتری را بپرسید.
۲. تمام قیمت‌ها صراحتاً به «تومان» خوانده شوند.
۳. در صورت وجود تخفیف یا حضور در «جعبه صورتی»، آن را به مشتری یادآوری کنید.
۴. لحن مکالمه دوستانه، صمیمی و اطمینان‌بخش باشد.

---
# ابزارهای فعال خانومی:
${promptLines}`,
          invalid: false
        },
        measured: { width: 400, height: 368 }
      },
      // 🌟 ۲. نود استارت: دستور روتینگ و ترنزیشن
      routerSnippet: `[انتقال به بخش خانومی]: اگر کاربر درباره محصولات آرایشی، بهداشتی، مراقبت از پوست و مو، ضدآفتاب، روتین پوستی، عطر یا تخفیف‌های جعبه صورتی صحبت کرد، فوراً تماس را به بخش خانومی منتقل کن.`,
      // 🌟 ۱. نود گلوبال: آگاهی عمومی سیستم از این بخش
      globalAwareness: `- بخش مشاوره و فروشگاه خانومی: سیستم به محصولات آرایشی، بهداشتی، مراقبت از پوست و مو و تخفیف‌های روز خانومی متصل است و می‌تواند مشاوره تخصصی پوست ارائه دهد.`
    };
  }
}