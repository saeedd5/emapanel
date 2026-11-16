//emapanel/backend/src/modules/integrations/woocommerce.client.ts
import axios from 'axios';

export interface WooConfig {
  siteUrl: string;
  connectionType?: 'plugin' | 'api_keys';
  pluginToken?: string;
  consumerKey?: string;
  consumerSecret?: string;
}

export class WooCommerceClient {
  private config: WooConfig;
  private sessionCookie: string = '';

  constructor(config: WooConfig) {
    this.config = {
      ...config,
      siteUrl: (config.siteUrl || '').trim().replace(/\/$/, ''),
    };
  }

  private isPluginMode(): boolean {
    return this.config.connectionType === 'plugin' || Boolean(this.config.pluginToken);
  }

  // 🛡️ استخراج خودکار کوکی امنیتی فایروال
  private extractCookieFromChallenge(html: string): string | null {
    if (!html || typeof html !== 'string') return null;
    const match = html.match(/_dgjsc=([a-f0-9]{32}:[0-9]{14})/);
    if (match) {
      return `_dgjsc=${match[1]}`;
    }
    return null;
  }

  // 🚀 ارسال هوشمند درخواست‌ها همراه با حل خودکار چالش فایروال
  private async request(url: string, params: any = {}): Promise<any> {
    const makeCall = async (cookieHeader?: string) => {
      const headers: any = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
      };

      if (cookieHeader || this.sessionCookie) {
        headers['Cookie'] = cookieHeader || this.sessionCookie;
      }

      if (this.isPluginMode()) {
        headers['x-ema-token'] = this.config.pluginToken || '';
        return axios.get(url, {
          params: { ...params, token: this.config.pluginToken },
          headers,
          timeout: 12000,
        });
      } else {
        const credentials = Buffer.from(`${this.config.consumerKey || ''}:${this.config.consumerSecret || ''}`).toString('base64');
        headers['Authorization'] = `Basic ${credentials}`;
        headers['Content-Type'] = 'application/json';
        return axios.get(url, {
          params,
          headers,
          timeout: 12000,
        });
      }
    };

    try {
      const response = await makeCall();
      if (typeof response.data === 'string' && response.data.includes('_dgjsc')) {
        const cookie = this.extractCookieFromChallenge(response.data);
        if (cookie) {
          console.log(`🛡️ [WAF AUTO-SOLVE] چالش فایروال کشف شد (${cookie}). دور زدن خودکار...`);
          this.sessionCookie = cookie;
          return await makeCall(cookie);
        }
      }
      return response;
    } catch (error: any) {
      const errorHtml = error.response?.data;
      if (typeof errorHtml === 'string' && errorHtml.includes('_dgjsc')) {
        const cookie = this.extractCookieFromChallenge(errorHtml);
        if (cookie) {
          console.log(`🛡️ [WAF AUTO-SOLVE] چالش فایروال در خطا کشف شد (${cookie}). دور زدن خودکار...`);
          this.sessionCookie = cookie;
          return await makeCall(cookie);
        }
      }
      throw error;
    }
  }

  // ۱. تست اتصال هوشمند
  async testConnection(): Promise<boolean> {
    try {
      if (this.isPluginMode()) {
        const res = await this.request(`${this.config.siteUrl}/wp-json/emapanel/v1/test`);
        return res.status === 200 && (res.data?.status === 'connected' || typeof res.data === 'object');
      } else {
        const res = await this.request(`${this.config.siteUrl}/wp-json/wc/v3/products`, { per_page: 1 });
        return res.status === 200 && typeof res.data === 'object';
      }
    } catch (error: any) {
      console.error('WooCommerce Test Connection Failed:', error.response?.data || error.message);
      return false;
    }
  }

  // ۲. استعلام زنده محصولات بر اساس جستجوی کاربر
  async searchProducts(query: string) {
    try {
      if (this.isPluginMode()) {
        const res = await this.request(`${this.config.siteUrl}/wp-json/emapanel/v1/search`, { q: query });
        if (Array.isArray(res.data)) {
          return res.data.slice(0, 4).map((p: any) => ({
            id: p.id,
            name: p.name,
            price: p.price,
            stock_status: p.stock_status,
            stock_quantity: p.stock_quantity || 0,
            description: p.description || '',
          }));
        }
        return [];
      } else {
        const res = await this.request(`${this.config.siteUrl}/wp-json/wc/v3/products`, {
          search: query,
          per_page: 4,
          status: 'publish',
        });
        if (!Array.isArray(res.data)) return [];
        return res.data.map((p: any) => ({
          id: p.id,
          name: p.name,
          price: p.price,
          stock_status: p.stock_status === 'instock' ? 'موجود' : 'ناموجود',
          stock_quantity: p.stock_quantity || 0,
          description: p.short_description ? p.short_description.replace(/<[^>]*>/g, '') : '',
        }));
      }
    } catch (error: any) {
      console.error('WooCommerce Search Failed:', error.message);
      throw new Error('سیستم فروشگاه در حال حاضر پاسخگو نیست.');
    }
  }

  // ۳. دریافت آخرین محصولات فروشگاه
  async getLatestProducts(limit: number = 5) {
    try {
      if (this.isPluginMode()) {
        const res = await this.request(`${this.config.siteUrl}/wp-json/emapanel/v1/search`, { per_page: limit, latest: true });
        if (Array.isArray(res.data)) {
          return res.data.slice(0, limit).map((p: any) => ({
            id: p.id,
            name: p.name,
            price: p.price,
            stock_status: p.stock_status,
          }));
        }
        return [];
      } else {
        const res = await this.request(`${this.config.siteUrl}/wp-json/wc/v3/products`, {
          per_page: limit,
          orderby: 'date',
          order: 'desc',
          status: 'publish',
        });
        if (!Array.isArray(res.data)) return [];
        return res.data.map((p: any) => ({
          id: p.id,
          name: p.name,
          price: p.price,
          stock_status: p.stock_status === 'instock' ? 'موجود' : 'ناموجود',
        }));
      }
    } catch (error: any) {
      console.error('WooCommerce Latest Products Failed:', error.message);
      return [];
    }
  }

  // ۴. دریافت جزییات یک محصول
  async getProductDetails(productId: string) {
    const items = await this.searchProducts(productId);
    if (items.length > 0) return items[0];
    throw new Error('محصول مورد نظر یافت نشد.');
  }

  // ۵. نگاشت وضعیت سفارشات ووکامرس به فارسی روان
  private translateOrderStatus(status: string): string {
    const statusMap: Record<string, string> = {
      'pending': 'در انتظار پرداخت',
      'processing': 'در حال پردازش و آماده‌سازی',
      'on-hold': 'در انتظار بررسی',
      'completed': 'تکمیل و ارسال شده',
      'cancelled': 'لغو شده',
      'refunded': 'مرجوع شده',
      'failed': 'ناموفق',
    };
    return statusMap[status] || status;
  }

  // ۶. 🌟 دریافت سفارشات مشتری بر اساس شماره تلفن
  async getCustomerOrders(phone: string) {
    try {
      if (!phone) return [];

      let cleanedPhone = phone.replace(/\D/g, '');
      if (cleanedPhone.startsWith('98')) cleanedPhone = '0' + cleanedPhone.substring(2);
      if (cleanedPhone.length === 10 && cleanedPhone.startsWith('9')) cleanedPhone = '0' + cleanedPhone;

      if (this.isPluginMode()) {
        const res = await this.request(`${this.config.siteUrl}/wp-json/emapanel/v1/orders`, { phone: cleanedPhone });
        if (Array.isArray(res.data)) return res.data;
        return [];
      } else {
        const res = await this.request(`${this.config.siteUrl}/wp-json/wc/v3/orders`, {
          search: cleanedPhone,
          per_page: 3,
          orderby: 'date',
          order: 'desc',
        });

        let rawOrders = Array.isArray(res.data) ? res.data : [];

        if (rawOrders.length === 0 && cleanedPhone.length >= 10) {
          const shortPhone = cleanedPhone.slice(-9);
          const fallbackRes = await this.request(`${this.config.siteUrl}/wp-json/wc/v3/orders`, {
            search: shortPhone,
            per_page: 3,
            orderby: 'date',
            order: 'desc',
          });
          if (Array.isArray(fallbackRes.data)) {
            rawOrders = fallbackRes.data;
          }
        }

        if (rawOrders.length === 0) return [];

        const last9Digits = cleanedPhone.slice(-9);
        const verifiedOrders = rawOrders.filter((order: any) => {
          const billingPhone = (order.billing?.phone || '').replace(/\D/g, '');
          return billingPhone.includes(last9Digits);
        });

        const targetOrders = verifiedOrders.length > 0 ? verifiedOrders : rawOrders;

        return targetOrders.slice(0, 3).map((o: any) => ({
          order_id: o.id,
          status: this.translateOrderStatus(o.status),
          total: Number(o.total).toLocaleString('fa-IR'),
          currency: 'تومان',
          date: new Date(o.date_created).toLocaleDateString('fa-IR'),
          items: (o.line_items || []).map((item: any) => `${item.name} (${item.quantity} عدد)`).join('، '),
        }));
      }
    } catch (error: any) {
      console.error('WooCommerce Orders Error:', error.message);
      throw new Error('در حال حاضر امکان استعلام سفارشات فروشگاه وجود ندارد.');
    }
  }
}