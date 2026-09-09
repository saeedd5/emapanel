const getBaseUrl = () => {
  if (typeof window !== 'undefined') {
    if (window.location.hostname === 'panel.emait.ir') {
      return '/chat-api';
    }
    return `http://${window.location.hostname}:5003/api`;
  }
  return 'http://localhost:5003/api';
};

export const chatService = {
  // ۱. ارسال پیام به هوش مصنوعی
  async sendMessage(message: string, conversationId: number | null = null) {
    const res = await fetch(`${getBaseUrl()}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, conversationId }),
    });
    return res.json();
  },

  // ۲. دریافت لیست همه گفتگوها
  async getConversations() {
    const res = await fetch(`${getBaseUrl()}/conversations`);
    return res.json();
  },

  // ۳. دریافت پیام‌های یک گفتگوی خاص
  async getMessages(conversationId: number) {
    const res = await fetch(`${getBaseUrl()}/conversations/${conversationId}`);
    return res.json();
  },

  // ۴. حذف یک گفتگو
  async deleteConversation(conversationId: number) {
    const res = await fetch(`${getBaseUrl()}/conversations/${conversationId}`, {
      method: 'DELETE',
    });
    return res.json();
  }
};
