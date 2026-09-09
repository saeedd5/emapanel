import { prisma } from '../utils/prisma';
import { decrypt } from '../utils/crypto';
import { WooCommerceClient, WooConfig } from './woocommerce.client';

// سیستم کش درون حافظه‌ای (TTL: 10 دقیقه) برای سرعت برق‌آسا در تماس‌ها
const productCache = new Map<string, { data: any, expires: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

export class WooCommerceService {
  async execute(identifier: string, action: 'search' | 'get_details', params: any) {
    
    // ۱. پیدا کردن دستیار (پشتیبانی هم از UUID و هم از آیدی ۷ دگراه)
    const assistant = await prisma.assistant.findFirst({
      where: {
        OR: [
          { id: identifier },
          { dograhAgentId: identifier }
        ]
      }
    });

    if (!assistant) {
      throw new Error(`دستیار با شناسه ${identifier} یافت نشد.`);
    }

    // ۲. پیدا کردن کانفیگ ووکامرس
    const plugin = await prisma.assistantPlugin.findUnique({
      where: {
        assistantId_pluginSlug: { assistantId: assistant.id, pluginSlug: 'woocommerce' },
      },
    });

    if (!plugin || !plugin.isActive) {
      throw new Error('افزونه ووکامرس برای این دستیار فعال نیست.');
    }

    // ۳. رمزگشایی اطلاعات اتصال
    const decryptedConfig = JSON.parse(decrypt(plugin.encryptedConfig)) as WooConfig;
    const client = new WooCommerceClient(decryptedConfig);

    // ۴. بررسی کش
    const cacheKey = `${plugin.id}:${action}:${params?.query || params?.productId}`;
    const cachedData = productCache.get(cacheKey);

    if (cachedData && cachedData.expires > Date.now()) {
      console.log(`⚡ [WOO CACHE HIT] پاسخ آنی از کش برای محصول: ${cacheKey}`);
      return cachedData.data;
    }

    console.log(`🔍 [WOO LIVE QUERY] در حال استعلام زنده از سایت ${decryptedConfig.siteUrl} برای:`, params);

    // ۵. استعلام زنده از سایت ووکامرس
    let result;
    if (action === 'search') {
      result = await client.searchProducts(params.query);
    } else if (action === 'get_details') {
      result = await client.getProductDetails(params.productId);
    } else {
      throw new Error('عملیات نامعتبر است.');
    }

    // ذخیره در کش
    productCache.set(cacheKey, {
      data: result,
      expires: Date.now() + CACHE_TTL_MS,
    });

    return result;
  }
}
