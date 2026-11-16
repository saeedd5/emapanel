////emapanel/frontend/src/api/auth.api.ts

import { apiClient } from './client';
import type { AuthResponse } from '@/types';

export type OtpChannel = 'sms' | 'voice';

export const authApi = {
  sendOtp: (phoneNumber: string, channel: OtpChannel = 'sms') => {
    return apiClient.post<{ success: boolean; message: string; channel?: OtpChannel }>(
      '/api/v1/auth/send-otp',
      {
        phoneNumber,
        channel,
      }
    );
  },

  verifyOtp: (phoneNumber: string, code: string) => {
    return apiClient.post<AuthResponse>('/api/v1/auth/verify-otp', {
      phoneNumber,
      code,
    });
  },

  logout: (refreshToken: string) => {
    return apiClient.post<{ success: boolean }>('/api/v1/auth/logout', {
      refreshToken,
    });
  },
};