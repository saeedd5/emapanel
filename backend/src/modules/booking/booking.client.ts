//emapanel/backend/src/modules/booking/booking.client.ts
import axios from 'axios';
import { prisma } from '../../utils/prisma';

export interface AppointmentRecord {
  id: string;
  assistant_id: string;
  customer_name: string;
  customer_phone: string;
  service_name: string;
  date: string;
  time: string;
  status: 'confirmed' | 'cancelled' | 'pending' | string;
  notes?: string;
  created: string;
  updated: string;
}

export class PocketBaseAdminClient {
  private baseUrl = 'http://127.0.0.1:8090/api';

  private get client() {
    return axios.create({
      baseURL: this.baseUrl,
      timeout: 4000,
    });
  }

  // ۱. دریافت نوبت‌های مربوط به دستیارهای کاربر با پشتیبانی همزمان از UUID و DograhAgentId
  async listAppointments(assistantIds: string[], page = 1, limit = 15, search?: string) {
    try {
      if (!assistantIds || assistantIds.length === 0) {
        return { items: [], total: 0, page: 1, totalPages: 1 };
      }

      // 🧠 لود شناسه دگراه متناظر برای مچ شدن دقیق در پاکت‌بیس
      const assistants = await prisma.assistant.findMany({
        where: { id: { in: assistantIds } },
        select: { id: true, dograhAgentId: true }
      });

      const allValidIds = new Set<string>();
      for (const a of assistants) {
        if (a.id) allValidIds.add(a.id);
        if (a.dograhAgentId) allValidIds.add(a.dograhAgentId);
      }

      const idFilters = Array.from(allValidIds).map(id => `assistant_id="${id}"`).join(' || ');
      let filterQuery = `(${idFilters})`;

      if (search && search.trim() !== '') {
        const cleanSearch = search.trim();
        filterQuery += ` && (customer_name ~ "${cleanSearch}" || customer_phone ~ "${cleanSearch}" || date ~ "${cleanSearch}")`;
      }

      const res = await this.client.get('/collections/appointments/records', {
        params: {
          page,
          perPage: limit,
          sort: '-created',
          filter: filterQuery,
        },
      });

      return {
        items: res.data?.items || [],
        total: res.data?.totalItems || 0,
        page: res.data?.page || 1,
        totalPages: res.data?.totalPages || 1,
      };
    } catch (error: any) {
      console.warn('⚠️ PocketBase List Warning:', error.response?.data || error.message);
      return { items: [], total: 0, page: 1, totalPages: 1 };
    }
  }

  // ۲. ایجاد نوبت جدید دستی
  async createAppointment(data: {
    assistantId: string;
    customerName: string;
    customerPhone: string;
    date: string;
    time: string;
    serviceName?: string;
    notes?: string;
  }) {
    const res = await this.client.post('/collections/appointments/records', {
      assistant_id: data.assistantId,
      customer_name: data.customerName,
      customer_phone: data.customerPhone,
      service_name: data.serviceName || 'مشاوره و خدمات',
      date: data.date.replace(/-/g, '/'),
      time: data.time,
      status: 'confirmed',
      notes: data.notes || '',
    });
    return res.data;
  }

  // ۳. ویرایش نوبت
  async updateAppointment(id: string, data: Partial<AppointmentRecord>) {
    const res = await this.client.patch(`/collections/appointments/records/${id}`, data);
    return res.data;
  }

  // ۴. حذف نوبت
  async deleteAppointment(id: string) {
    await this.client.delete(`/collections/appointments/records/${id}`);
    return { success: true };
  }
}