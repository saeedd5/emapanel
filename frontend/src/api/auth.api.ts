import { apiClient } from './client';
import type { AuthResponse } from '@/types';

export const authApi = {
  sendOtp: (phoneNumber: string) => {
    return apiClient.post<{ success: boolean; message: string }>('/api/v1/auth/send-otp', {
      phoneNumber
    });
  },

  verifyOtp: (phoneNumber: string, code: string) => {
    return apiClient.post<AuthResponse>('/api/v1/auth/verify-otp', {
      phoneNumber,
      code
    });
  },

  logout: (refreshToken: string) => {
    return apiClient.post<{ success: boolean }>('/api/v1/auth/logout', {
      refreshToken
    });
  }
};
