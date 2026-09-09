import axios from 'axios';

export interface WooConfig {
  siteUrl: string;
  consumerKey: string;
  consumerSecret: string;
}

export class WooCommerceClient {
  private config: WooConfig;

  constructor(config: WooConfig) {
    this.config = {
      ...config,
      siteUrl: config.siteUrl.replace(/\/$/, ''),
    };
  }

  private getClient() {
    const credentials = Buffer.from(`${this.config.consumerKey}:${this.config.consumerSecret}`).toString('base64');
    return axios.create({
      baseURL: `${this.config.siteUrl}/wp-json/wc/v3`,
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/json',
      },
      // ⚠️ حیاتی: محدودیت زمان ۴.۵ ثانیه تا دگراه تایم‌اوت نشود
      timeout: 4500, 
    });
  }

  async testConnection(): Promise<boolean> {
    try {
      const client = this.getClient();
      const response = await client.get('/products', { params: { per_page: 1 } });
      return response.status === 200;
    } catch (error: any) {
      console.error('WooCommerce Connection Failed:', error.response?.data || error.message);
      return false;
    }
  }

  async searchProducts(query: string) {
    try {
      const client = this.getClient();
      const response = await client.get('/products', {
        params: { search: query, per_page: 3, status: 'publish' },
      });

      return response.data.map((p: any) => ({
        id: p.id,
        name: p.name,
        price: p.price,
        stock_status: p.stock_status === 'instock' ? 'موجود' : 'ناموجود',
        stock_quantity: p.stock_quantity || 0,
      }));
    } catch (error: any) {
      console.error('WooCommerce Search Failed:', error.message);
      throw new Error('سیستم فروشگاه در حال حاضر با کندی مواجه است، لطفا لحظاتی دیگر بررسی بفرمایید.');
    }
  }

  async getProductDetails(productId: string) {
    try {
      const client = this.getClient();
      const response = await client.get(`/products/${productId}`);
      const p = response.data;
      
      return {
        id: p.id,
        name: p.name,
        price: p.price,
        stock_status: p.stock_status === 'instock' ? 'موجود' : 'ناموجود',
        stock_quantity: p.stock_quantity || 0,
        description: p.short_description ? p.short_description.replace(/<[^>]*>/g, '') : '',
      };
    } catch (error: any) {
      console.error('WooCommerce Fetch Product Failed:', error.message);
      throw new Error('سیستم فروشگاه در حال حاضر پاسخگو نیست.');
    }
  }
}
