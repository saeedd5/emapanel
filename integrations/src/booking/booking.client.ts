//emapanel/integrations/src/booking/booking.client.ts
import axios from 'axios';
export interface BookingData {
  assistantId: string;
  customerName: string;
  customerPhone: string;
  serviceName?: string;
  date: string; // فرمت تاریخ مثلاً: "1403-06-15" یا "فردا"
  time: string; // فرمت ساعت مثلاً: "17:00"
  notes?: string;
}

export class PocketBaseClient {
  private baseUrl = 'http://127.0.0.1:8090';

  private get client() {
    return axios.create({
      baseURL: `${this.baseUrl}/api`,
      timeout: 3000,
    });
  }

  // ۱. ثبت نوبت جدید در کالکشن appointments
  async createAppointment(data: BookingData) {
    try {
      const res = await this.client.post('/collections/appointments/records', {
        assistant_id: data.assistantId,
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        service_name: data.serviceName || 'مشاوره و خدمات',
        date: data.date,
        time: data.time,
        status: 'confirmed',
        notes: data.notes || '',
      });
      return res.data;
    } catch (error: any) {
      // اگر کالکشن هنوز در پاکت‌بیس ساخته نشده باشد
      console.error('PocketBase Create Error:', error.response?.data || error.message);
      throw new Error('خطا در ثبت نوبت در سیستم رزرواسیون');
    }
  }

  // ۲. استعلام نوبت‌های رزرو شده در یک تاریخ مشخص
// استعلام نوبت‌های رزرو شده در یک تاریخ مشخص با پشتیبانی از چند شناسه
  async getBookingsByDate(assistantId: string, date: string) {
    try {
      const cleanDate = date.replace(/-/g, '/');
      const res = await this.client.get('/collections/appointments/records', {
        params: {
          filter: `assistant_id="${assistantId}" && (date="${cleanDate}" || date="${date}")`,
        },
      });
      return res.data.items || [];
    } catch (error: any) {
      return [];
    }
  }
}
