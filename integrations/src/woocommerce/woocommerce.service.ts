// emapanel/integrations/src/woocommerce/woocommerce.service.ts
import { prisma } from '../utils/prisma';
import { decrypt } from '../utils/crypto';
import { WooCommerceClient, WooConfig } from './woocommerce.client';

// سیستم کش درون حافظه‌ای (TTL: 10 دقیقه) فقط مخصوص محصولات
const productCache = new Map<string, { data: any, expires: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

export class WooCommerceService {
  // 👈 اکشن get_orders به تایپ‌ها اضافه شد
  async execute(identifier: string, action: 'search' | 'get_details' | 'get_latest' | 'get_orders', params: any) {
    
    // ۱. پیدا کردن دستیار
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

    // ۴. بررسی کش (فقط برای محصولات؛ سفارشات نباید کش طولانی شوند)
    if (action !== 'get_orders') {
      const cacheKey = action === 'get_latest' 
        ? `${plugin.id}:latest_products`
        : `${plugin.id}:${action}:${params?.query || params?.productId}`;
        
      const cachedData = productCache.get(cacheKey);

      if (cachedData && cachedData.expires > Date.now()) {
        console.log(`⚡ [WOO CACHE HIT] پاسخ آنی از کش: ${cacheKey}`);
        return cachedData.data;
      }
    }

    console.log(`🔍 [WOO LIVE QUERY] در حال استعلام از سایت ${decryptedConfig.siteUrl} (اکشن: ${action}):`, params);

    // ۵. اجرای اکشن‌ها
    let result;
    if (action === 'get_latest') {
      result = await client.getLatestProducts(5);
    } else if (action === 'search') {
      result = await client.searchProducts(params.query);
    } else if (action === 'get_details') {
      result = await client.getProductDetails(params.productId);
    } else if (action === 'get_orders') {
      // 🚀 استعلام زنده سفارشات با شماره تلفن مشتری
      result = await client.getCustomerOrders(params.phone);
    } else {
      throw new Error('عملیات نامعتبر است.');
    }

    // ذخیره در کش (فقط محصولات)
    if (action !== 'get_orders') {
      const cacheKey = action === 'get_latest' 
        ? `${plugin.id}:latest_products`
        : `${plugin.id}:${action}:${params?.query || params?.productId}`;

      productCache.set(cacheKey, {
        data: result,
        expires: Date.now() + CACHE_TTL_MS,
      });
    }

    return result;
  }
}