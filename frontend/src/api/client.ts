////emapanel/frontend/src/api/client.ts

import axios, { type InternalAxiosRequestConfig, type AxiosError } from 'axios';

// تشخیص خودکار محیط و هدایت امن درخواست‌ها
const getBaseUrl = () => {
  if (typeof window !== 'undefined') {
    // در صورتی که روی دامین هستیم، از مسیر نسبی تحت فیلتر SSL استفاده می‌کنیم
    if (window.location.hostname === 'panel.emait.ir') {
      return '/'; 
    }
    return `http://${window.location.hostname}:4099`;
  }
  return 'http://localhost:4099';
};

export const apiClient = axios.create({
  baseURL: getBaseUrl(),
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('accessToken');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
