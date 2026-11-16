////emapanel/frontend/src/api/reports.api.ts

import { apiClient } from './client';
import type { ApiResponse, DashboardStats, CallsData } from '@/types';

export const reportsApi = {
  getStats: () => {
    return apiClient.get<ApiResponse<DashboardStats>>('/api/v1/reports/dashboard-stats');
  },

  getCalls: (params: { page?: number; limit?: number; status?: string; search?: string }) => {
    return apiClient.get<ApiResponse<CallsData>>('/api/v1/reports/calls', { params });
  },

  syncTelephony: () => {
    return apiClient.post<ApiResponse<null>>('/api/v1/telephony/sync');
  }
};
