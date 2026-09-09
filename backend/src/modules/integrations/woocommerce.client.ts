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
      timeout: 5000,
    });
  }

  async testConnection(): Promise<boolean> {
    try {
      const client = this.getClient();
      const response = await client.get('/products', { params: { per_page: 1 } });
      return response.status === 200;
    } catch (error: any) {
      console.error('WooCommerce Test Connection Failed:', error.response?.data || error.message);
      return false;
    }
  }
}
