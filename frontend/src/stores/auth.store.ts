//emapanel/frontend/src/stores/auth.store.ts
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { User as BaseUser } from '@/types';
import { authApi } from '@/api/auth.api';

// 🌟 گسترش تایپ کاربر با اضافه کردن فیلدهای نام و حافظه مکالمه
export type User = BaseUser & {
  name?: string;
  metadata?: any;
};

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(
    localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')!) : null
  );
  const accessToken = ref<string | null>(localStorage.getItem('accessToken'));
  const refreshToken = ref<string | null>(localStorage.getItem('refreshToken'));
  const countdown = ref<number>(0);
  let timerInterval: number | null = null;

  const isAuthenticated = computed(() => !!accessToken.value && !!user.value);
  const isAdmin = computed(() => user.value?.role === 'ADMIN');

  const startCountdown = (seconds: number = 60) => {
    countdown.value = seconds;
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = window.setInterval(() => {
      if (countdown.value > 0) {
        countdown.value--;
      } else {
        if (timerInterval) clearInterval(timerInterval);
      }
    }, 1000);
  };

const sendOtp = async (phoneNumber: string, channel: 'sms' | 'voice' = 'sms') => {
    const response = await authApi.sendOtp(phoneNumber, channel);
    startCountdown(60);
    return response.data;
  };

  const verifyOtp = async (phoneNumber: string, code: string) => {
    const response = await authApi.verifyOtp(phoneNumber, code);
    const authData = response.data.data;

    accessToken.value = authData.accessToken;
    refreshToken.value = authData.refreshToken;
    user.value = authData.user;

    localStorage.setItem('accessToken', authData.accessToken);
    localStorage.setItem('refreshToken', authData.refreshToken);
    localStorage.setItem('user', JSON.stringify(authData.user));

    return authData;
  };

  const logout = async () => {
    try {
      if (refreshToken.value) {
        await authApi.logout(refreshToken.value);
      }
    } catch {
      // Ignored
    } finally {
      accessToken.value = null;
      refreshToken.value = null;
      user.value = null;
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
  };

  return {
    user,
    accessToken,
    refreshToken,
    countdown,
    isAuthenticated,
    isAdmin,
    sendOtp,
    verifyOtp,
    logout
  };
});