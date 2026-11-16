//emapanel/frontend/src/api/admin.api.ts
import { apiClient } from './client';
import type { ApiResponse, WhitelistItem, UsersData } from '@/types';

export const adminApi = {
  getWhitelist: () => {
    return apiClient.get<ApiResponse<WhitelistItem[]>>('/api/v1/admin/whitelist');
  },

  addWhitelist: (data: { phoneNumber: string; note?: string }) => {
    return apiClient.post<ApiResponse<WhitelistItem>>('/api/v1/admin/whitelist', data);
  },

  deleteWhitelist: (id: string) => {
    return apiClient.delete<ApiResponse<{ message: string }>>(`/api/v1/admin/whitelist/${id}`);
  },

  getUsers: (params: { page?: number; limit?: number }) => {
    return apiClient.get<ApiResponse<UsersData>>('/api/v1/admin/users', { params });
  }
};
