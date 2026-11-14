import { apiClient } from '@/api/client';

export const aiSupportApi = {
  getSessions: () => apiClient.get('/api/v1/support/sessions'),
  createSession: (title?: string) => apiClient.post('/api/v1/support/sessions', { title }),
  getSession: (sessionId: string) => apiClient.get(`/api/v1/support/sessions/${sessionId}`),
  sendMessage: (sessionId: string, message: string) => 
    apiClient.post(`/api/v1/support/sessions/${sessionId}/message`, { message })
};