<!-- frontend/src/components/support/AiSupportTab.vue: -->
<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue';
import { 
  Bot, Send, Plus, ArrowRight, MessageSquare, 
  Clock, Sparkles, User, Loader2, Calendar
} from 'lucide-vue-next';
import { aiSupportApi } from './ai/ai.api';

interface SupportSession {
  sessionId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessagePreview: string;
}

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  time: string;
}

// وضعیت فعلی: نمایش لیست باکس‌ها (null) یا باز بودن یک چت خاص
const activeSessionId = ref<string | null>(null);
const activeSessionTitle = ref<string>('');

const sessions = ref<SupportSession[]>([]);
const messages = ref<ChatMessage[]>([]);
const messageInput = ref<string>('');

const isLoadingSessions = ref<boolean>(true);
const isLoadingChat = ref<boolean>(false);
const isAiTyping = ref<boolean>(false);
const isCreatingSession = ref<boolean>(false);
const chatContainer = ref<HTMLElement | null>(null);

const scrollToBottom = () => {
  nextTick(() => {
    if (chatContainer.value) {
      chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
    }
  });
};

// دریافت تمام باکس‌های پشتیبانی کاربر
const loadSessions = async () => {
  isLoadingSessions.value = true;
  try {
    const res = await aiSupportApi.getSessions();
    sessions.value = res.data?.data || [];
  } catch (e) {
    console.error('Error loading sessions:', e);
  } finally {
    isLoadingSessions.value = false;
  }
};

// کلیک روی "+ پشتیبانی جدید"
const handleCreateNewSession = async () => {
  isCreatingSession.value = true;
  try {
    const res = await aiSupportApi.createSession('پشتیبانی جدید');
    const newSession = res.data?.data;
    if (newSession?.sessionId) {
      await openChatSession(newSession.sessionId, newSession.title);
    }
  } catch (e) {
    alert('خطا در ایجاد پشتیبانی جدید.');
  } finally {
    isCreatingSession.value = false;
  }
};

// باز کردن یک چت خاص
const openChatSession = async (sessionId: string, title: string) => {
  activeSessionId.value = sessionId;
  activeSessionTitle.value = title;
  isLoadingChat.value = true;
  messages.value = [];

  try {
    const res = await aiSupportApi.getSession(sessionId);
    const rawMsgs = res.data?.data?.messages || [];
    
    if (rawMsgs.length > 0) {
      messages.value = rawMsgs.map((m: any, idx: number) => ({
        id: idx.toString(),
        sender: m.role === 'user' ? 'user' : 'ai',
        text: m.content,
        time: m.timestamp ? new Date(m.timestamp).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : ''
      }));
    } else {
      // پیام پیش‌فرض برای چت تازه ایجاد شده
      messages.value = [{
        id: 'welcome',
        sender: 'ai',
        text: 'سلام! چطور می‌توانم در این پشتیبانی به شما کمک کنم؟ سوال خود را بفرمایید.',
        time: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
      }];
    }
  } catch (e) {
    alert('خطا در بارگذاری پیام‌های این چت.');
  } finally {
    isLoadingChat.value = false;
    scrollToBottom();
  }
};

// بازگشت به لیست باکس‌ها
const backToSessionsList = () => {
  activeSessionId.value = null;
  loadSessions();
};

// ارسال پیام در چت جاری (با سابقه همان فایل)
const handleSend = async () => {
  const text = messageInput.value.trim();
  if (!text || isAiTyping.value || !activeSessionId.value) return;

  const nowTime = new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  messages.value.push({
    id: Date.now().toString(),
    sender: 'user',
    text,
    time: nowTime
  });

  messageInput.value = '';
  scrollToBottom();
  isAiTyping.value = true;

  try {
    const res = await aiSupportApi.sendMessage(activeSessionId.value, text);
    const reply = res.data?.data?.reply;
    if (res.data?.data?.title) {
      activeSessionTitle.value = res.data.data.title;
    }

    messages.value.push({
      id: (Date.now() + 1).toString(),
      sender: 'ai',
      text: reply,
      time: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
    });
  } catch (e) {
    messages.value.push({
      id: (Date.now() + 1).toString(),
      sender: 'ai',
      text: 'خطا در ارتباط با سرور. لطفاً دوباره ارسال کنید.',
      time: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
    });
  } finally {
    isAiTyping.value = false;
    scrollToBottom();
  }
};

const formatDate = (dateStr: string) => {
  try {
    return new Date(dateStr).toLocaleDateString('fa-IR', { month: 'long', day: 'numeric' });
  } catch { return ''; }
};

onMounted(loadSessions);
</script>

<template>
  <div class="w-full text-right">
    
    <!-- ========================================== -->
    <!-- 🎴 حالت ۱: نمایش باکس‌های پشتیبانی (Grid View) -->
    <!-- ========================================== -->
    <div v-if="!activeSessionId" class="flex flex-col gap-5">
      
      <div class="flex items-center justify-between px-1">
        <div>
          <h3 class="text-sm font-black text-slate-800 dark:text-white">پشتیبانی‌های هوشمند شما</h3>
          <p class="text-xs text-slate-400 mt-0.5">تمام چت‌های قبلی شما برای همیشه ذخیره و قابل دسترس هستند.</p>
        </div>
      </div>

      <!-- لودینگ باکس‌ها -->
      <div v-if="isLoadingSessions" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div v-for="i in 3" :key="i" class="h-44 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 animate-pulse"></div>
      </div>

      <!-- گرید باکس‌ها -->
      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        
        <!-- ➕ باکس ۱: ایجاد پشتیبانی جدید -->
        <button
          type="button"
          @click="handleCreateNewSession"
          :disabled="isCreatingSession"
          class="h-44 rounded-2xl border-2 border-dashed border-[#0a91d5]/40 hover:border-[#0a91d5] bg-[#0a91d5]/5 hover:bg-[#0a91d5]/10 transition flex flex-col items-center justify-center gap-3 p-5 text-center cursor-pointer group shadow-sm select-none"
        >
          <div class="w-12 h-12 rounded-2xl bg-[#0a91d5] text-white flex items-center justify-center shadow-lg shadow-[#0a91d5]/30 group-hover:scale-110 transition-transform">
            <Loader2 v-if="isCreatingSession" class="w-6 h-6 animate-spin" />
            <Plus v-else class="w-6 h-6" />
          </div>
          <div class="flex flex-col">
            <span class="text-sm font-black text-[#0a91d5]">پشتیبانی جدید</span>
            <span class="text-[11px] text-slate-400 mt-0.5">شروع گفتگوی جدید با هوش مصنوعی</span>
          </div>
        </button>

        <!-- 💬 سایر باکس‌های ذخیره‌شده کاربر -->
        <div
          v-for="session in sessions"
          :key="session.sessionId"
          @click="openChatSession(session.sessionId, session.title)"
          class="h-44 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm hover:border-[#0a91d5] hover:shadow-md hover:shadow-[#0a91d5]/5 transition flex flex-col justify-between cursor-pointer group"
        >
          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <div class="w-7 h-7 rounded-lg bg-blue-500/10 text-[#0a91d5] flex items-center justify-center">
                  <MessageSquare class="w-3.5 h-3.5" />
                </div>
                <h4 class="text-xs sm:text-sm font-bold text-slate-800 dark:text-white truncate max-w-[150px]">
                  {{ session.title }}
                </h4>
              </div>
              <span class="text-[10px] font-bold text-[#0a91d5] bg-[#0a91d5]/10 px-2 py-0.5 rounded-md">
                {{ session.messageCount }} پیام
              </span>
            </div>

            <p class="text-xs text-slate-400 line-clamp-2 leading-relaxed mt-1">
              {{ session.lastMessagePreview }}
            </p>
          </div>

          <div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400">
            <span class="flex items-center gap-1">
              <Calendar class="w-3 h-3" />
              <span>{{ formatDate(session.updatedAt) }}</span>
            </span>
            <span class="text-[#0a91d5] font-bold group-hover:translate-x-[-2px] transition-transform">مشاهده چت ←</span>
          </div>
        </div>

      </div>

    </div>

    <!-- ========================================== -->
    <!-- 💬 حالت ۲: صفحه چت فعال همان جلسه (Chat View) -->
    <!-- ========================================== -->
    <div v-else class="flex flex-col h-[600px] bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
      
      <!-- هدر چت با دکمه بازگشت به لیست باکس‌ها -->
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
        <div class="flex items-center gap-3">
          <button 
            type="button"
            @click="backToSessionsList" 
            class="p-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-200 transition shadow-sm border border-slate-200/80 dark:border-slate-700 cursor-pointer flex items-center gap-1 text-xs font-bold"
            title="بازگشت به همه تیکت‌ها"
          >
            <ArrowRight class="w-4 h-4" />
            <span class="hidden sm:inline">همه پشتیبانی‌ها</span>
          </button>

          <div>
            <h3 class="text-xs sm:text-sm font-black text-slate-800 dark:text-white truncate max-w-[200px] sm:max-w-md">
              {{ activeSessionTitle }}
            </h3>
            <span class="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">جلسه چت اختصاصی فعال</span>
          </div>
        </div>

        <span class="text-[10px] font-mono text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
          gpt-4o-mini
        </span>
      </div>

      <!-- محتوای پیام‌ها -->
      <div ref="chatContainer" class="flex-1 p-5 overflow-y-auto flex flex-col gap-4">
        
        <div v-if="isLoadingChat" class="py-20 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
          <Loader2 class="w-6 h-6 text-[#0a91d5] animate-spin" />
          <span>در حال خواندن فایل چت...</span>
        </div>

        <template v-else>
          <div 
            v-for="msg in messages" 
            :key="msg.id" 
            class="flex gap-3 max-w-[85%]"
            :class="msg.sender === 'user' ? 'mr-auto flex-row-reverse' : 'ml-auto'"
          >
            <div 
              class="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-xs font-bold"
              :class="msg.sender === 'user' ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200' : 'bg-[#0a91d5] text-white shadow-sm shadow-[#0a91d5]/30'"
            >
              <User v-if="msg.sender === 'user'" class="w-4 h-4" />
              <Bot v-else class="w-4 h-4" />
            </div>

            <div class="flex flex-col gap-1">
              <div 
                class="p-3.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap"
                :class="msg.sender === 'user' 
                  ? 'bg-[#0a91d5] text-white rounded-tl-sm' 
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-tr-sm border border-slate-200/60 dark:border-slate-700/60'"
              >
                {{ msg.text }}
              </div>
              <span class="text-[9px] text-slate-400 px-1 font-mono" :class="msg.sender === 'user' ? 'text-left' : 'text-right'">
                {{ msg.time }}
              </span>
            </div>
          </div>

          <div v-if="isAiTyping" class="flex gap-3 ml-auto max-w-[85%] items-center text-xs text-slate-400">
            <div class="w-8 h-8 rounded-xl bg-[#0a91d5]/10 text-[#0a91d5] flex items-center justify-center">
              <Loader2 class="w-4 h-4 animate-spin" />
            </div>
            <span class="bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-xl text-[11px]">پشتیبان اِما در حال پاسخگویی...</span>
          </div>
        </template>
      </div>

      <!-- فیلد ورودی پیام -->
      <div class="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
        <form @submit.prevent="handleSend" class="flex items-center gap-2">
          <input 
            v-model="messageInput"
            type="text" 
            placeholder="پیام خود را بنویسید..." 
            class="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-[#0a91d5] transition font-medium"
          />
          <button 
            type="submit" 
            :disabled="!messageInput.trim() || isAiTyping"
            class="px-5 py-2.5 rounded-xl bg-[#0a91d5] hover:bg-[#087db8] text-white text-xs font-bold flex items-center gap-1.5 transition shadow-md shadow-[#0a91d5]/20 disabled:opacity-50 cursor-pointer"
          >
            <Send class="w-3.5 h-3.5" />
            <span>ارسال</span>
          </button>
        </form>
      </div>

    </div>

  </div>
</template>