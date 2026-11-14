const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export interface AppUser {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  promt_assitant: string | null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || 'ارتباط با سرور برقرار نشد.');
  }
  return payload as T;
}

export const api = {
  me: () => request<{ user: AppUser }>('/auth/me'),
  sendOtp: (phone: string) =>
    request<{ success: boolean; message: string; hasName: boolean; userName: string | null }>('/auth/send-otp', {
      method: 'POST', body: JSON.stringify({ phone }),
    }),
  verifyOtp: (phone: string, code: string, name?: string, session_id?: string) =>
    request<{ success: boolean; user: AppUser }>('/auth/verify-otp', {
      method: 'POST', body: JSON.stringify({ phone, code, name, session_id }),
    }),
  syncUser: (data: Partial<AppUser> & { prompt?: string }) =>
    request<{ success: boolean; message: string; user: AppUser }>('/user/sync', {
      method: 'POST', body: JSON.stringify(data),
    }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
};
