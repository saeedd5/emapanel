import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { DashboardStats, CallLog, Pagination } from '@/types';
import { reportsApi } from '@/api/reports.api';

export const useReportsStore = defineStore('reports', () => {
  const stats = ref<DashboardStats | null>(null);
  const calls = ref<CallLog[]>([]);
  const pagination = ref<Pagination>({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const loading = ref<boolean>(false);
  const syncing = ref<boolean>(false);

  const fetchStats = async () => {
    loading.value = true;
    try {
      const res = await reportsApi.getStats();
      stats.value = res.data?.data || null;
    } catch (err) {
      console.error('Fetch stats error:', err);
    } finally {
      loading.value = false;
    }
  };

  const fetchCalls = async (params?: { page?: number; limit?: number; status?: string; search?: string }) => {
    loading.value = true;
    try {
      const res = await reportsApi.getCalls({
        page: params?.page || pagination.value?.page || 1,
        limit: params?.limit || pagination.value?.limit || 15,
        status: params?.status,
        search: params?.search
      });

      const rootData = res.data?.data;
      if (rootData && Array.isArray(rootData.items)) {
        calls.value = rootData.items;
        if (rootData.pagination) pagination.value = rootData.pagination;
      } else {
        calls.value = [];
      }
    } catch (err) {
      calls.value = [];
      console.error('Fetch calls error:', err);
    } finally {
      loading.value = false;
    }
  };

  const syncTelephony = async () => {
    syncing.value = true;
    try {
      await reportsApi.syncTelephony();
      await fetchStats();
      await fetchCalls();
    } catch (err) {
      console.error('Sync error:', err);
    } finally {
      syncing.value = false;
    }
  };

  return {
    stats,
    calls,
    pagination,
    loading,
    syncing,
    fetchStats,
    fetchCalls,
    syncTelephony
  };
});
