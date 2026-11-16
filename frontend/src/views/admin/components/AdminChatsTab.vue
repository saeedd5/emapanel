<!-- frontend/src/views/admin/components/AdminChatsTab.vue -->
<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import {
  MessageSquare,
  Search,
  RefreshCw,
  User,
  Bot,
  Loader2,
  PhoneCall,
  Clock,
  Users,
  Trash2,
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';

interface ChatUserItem {
  id: string;
  name: string | null;
  phoneNumber: string;
  sessionCount: number;
  lastChatAt: string | null;
}

interface AdminSessionSummary {
  id: string;
  sessionKey: string;
  title: string;
  user: {
    id: string;
    name: string | null;
    phoneNumber: string;
  };
  messageCount: number;
  lastMessage: string;
  updatedAt: string;
}

interface AdminSessionMessage {
  id: string;
  role: string;
  content: string;
  timestamp: string;
}

interface AdminSessionDetail {
  id: string;
  title: string;
  user: {
    id: string;
    name: string | null;
    phoneNumber: string;
  };
  messages: AdminSessionMessage[];
}

const chatUsers = ref<ChatUserItem[]>([]);
const selectedUserId = ref<string>('');
const userSearch = ref<string>('');

const sessions = ref<AdminSessionSummary[]>([]);
const selectedDetail = ref<AdminSessionDetail | null>(null);
const selectedId = ref<string | null>(null);
const search = ref<string>('');

const isLoadingUsers = ref<boolean>(true);
const isLoadingList = ref<boolean>(true);
const isLoadingDetail = ref<boolean>(false);
const deletingId = ref<string | null>(null);

const filteredUsers = computed(() => {
  const q = userSearch.value.trim().toLowerCase();
  if (!q) return chatUsers.value;
  return chatUsers.value.filter(
    u =>
      (u.name || '').toLowerCase().includes(q) ||
      u.phoneNumber.toLowerCase().includes(q)
  );
});

const fetchChatUsers = async () => {
  isLoadingUsers.value = true;
  try {
    const res = await apiClient.get('/api/v1/support/admin/users');
    chatUsers.value = res.data?.data || [];
  } catch (e) {
    console.error('Error loading chat users:', e);
  } finally {
    isLoadingUsers.value = false;
  }
};

const fetchSessions = async () => {
  isLoadingList.value = true;
  try {
    const res = await apiClient.get('/api/v1/support/admin/sessions', {
      params: {
        limit: 50,
        search: search.value.trim() || undefined,
        userId: selectedUserId.value || undefined,
      },
    });
    sessions.value = res.data?.data?.items || [];
  } catch (e) {
    console.error('Error loading admin chat sessions:', e);
  } finally {
    isLoadingList.value = false;
  }
};

const selectUserFilter = async (userId: string) => {
  if (selectedUserId.value === userId) return;
  selectedUserId.value = userId;
  selectedId.value = null;
  selectedDetail.value = null;
  await fetchSessions();
};

const openSession = async (id: string) => {
  selectedId.value = id;
  isLoadingDetail.value = true;
  try {
    const res = await apiClient.get(`/api/v1/support/admin/sessions/${id}`);
    selectedDetail.value = res.data?.data || null;
  } catch (e) {
    console.error('Error loading session detail:', e);
  } finally {
    isLoadingDetail.value = false;
  }
};

const deleteSession = async (id: string, title?: string) => {
  if (!confirm(`آیا از حذف چت «${title || 'انتخاب‌شده'}» مطمئن هستید؟`)) return;
  deletingId.value = id;
  try {
    await apiClient.delete(`/api/v1/support/admin/sessions/${id}`);
    sessions.value = sessions.value.filter(s => s.id !== id);
    if (selectedId.value === id) {
      selectedId.value = null;
      selectedDetail.value = null;
    }
    await fetchChatUsers();
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در حذف چت.');
  } finally {
    deletingId.value = null;
  }
};

const refreshAll = async () => {
  await Promise.all([fetchChatUsers(), fetchSessions()]);
};

const formatDateTime = (dt: string) => {
  try {
    return new Date(dt).toLocaleString('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

onMounted(refreshAll);
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- نوار جستجو و بروزرسانی -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/80 dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
      <div class="flex items-center gap-2">
        <MessageSquare class="w-4 h-4 text-brand" />
        <span class="text-xs sm:text-sm font-black text-slate-800 dark:text-white">
          چت‌های کاربران ({{ sessions.length }})
        </span>
      </div>

      <form @submit.prevent="fetchSessions" class="flex items-center gap-2">
        <div class="relative flex-1 sm:w-64">
          <Search class="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            v-model="search"
            type="text"
            placeholder="جستجو در عنوان یا متن پیام..."
            class="w-full pr-8 pl-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand"
          />
        </div>
        <button
          type="button"
          @click="refreshAll"
          class="px-3 py-2 rounded-xl bg-brand text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-brand-dark transition"
        >
          <RefreshCw :class="['w-3.5 h-3.5', isLoadingList || isLoadingUsers ? 'animate-spin' : '']" />
          <span>بروزرسانی</span>
        </button>
      </form>
    </div>

    <!-- نمایش ۳ ستونی: کاربران | چت‌های کاربر | پیام‌ها -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[60vh]">
      <!-- ستون ۱: لیست کاربران برای فیلتر -->
      <div class="lg:col-span-3 bg-white/80 dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col max-h-[68vh]">
        <div class="px-3.5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-2">
          <div class="flex items-center justify-between text-xs font-black text-slate-700 dark:text-slate-200">
            <span class="flex items-center gap-1.5">
              <Users class="w-3.5 h-3.5 text-brand" />
              <span>فیلتر کاربر</span>
            </span>
            <span class="text-[10px] text-slate-400">{{ chatUsers.length }} کاربر</span>
          </div>
          <input
            v-model="userSearch"
            type="text"
            placeholder="نام یا شماره کاربر..."
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] focus:outline-none focus:border-brand"
          />
        </div>

        <div v-if="isLoadingUsers" class="flex-1 flex items-center justify-center py-10 text-xs text-slate-400 gap-2">
          <Loader2 class="w-4 h-4 animate-spin text-brand" />
        </div>

        <div v-else class="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          <button
            type="button"
            @click="selectUserFilter('')"
            :class="[
              'w-full text-right px-3.5 py-2.5 text-xs font-bold transition flex items-center justify-between cursor-pointer',
              selectedUserId === ''
                ? 'bg-brand/10 text-brand border-r-4 border-brand'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
            ]"
          >
            <span>همه کاربران</span>
          </button>

          <button
            v-for="u in filteredUsers"
            :key="u.id"
            type="button"
            @click="selectUserFilter(u.id)"
            :class="[
              'w-full text-right px-3.5 py-2.5 transition flex items-center justify-between gap-2 cursor-pointer',
              selectedUserId === u.id
                ? 'bg-brand/10 border-r-4 border-brand'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
            ]"
          >
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-bold text-slate-800 dark:text-white truncate">
                {{ u.name || 'بدون نام' }}
              </span>
              <span class="text-[10px] font-mono text-slate-400 ltr text-right">
                {{ u.phoneNumber }}
              </span>
            </div>
            <span class="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold flex-shrink-0">
              {{ u.sessionCount }} چت
            </span>
          </button>
        </div>
      </div>

      <!-- ستون ۲: لیست چت‌های کاربر -->
      <div class="lg:col-span-4 bg-white/80 dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col max-h-[68vh]">
        <div class="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-black text-slate-700 dark:text-slate-200">
          لیست گفتگوها
        </div>

        <div v-if="isLoadingList" class="flex-1 flex items-center justify-center py-12 text-xs text-slate-400 gap-2">
          <Loader2 class="w-4 h-4 animate-spin text-brand" />
          <span>در حال بارگذاری...</span>
        </div>

        <div v-else-if="sessions.length === 0" class="flex-1 flex items-center justify-center py-12 text-xs text-slate-400">
          هیچ گفتگویی یافت نشد.
        </div>

        <div v-else class="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          <div
            v-for="s in sessions"
            :key="s.id"
            @click="openSession(s.id)"
            :class="[
              'w-full text-right p-3.5 transition flex flex-col gap-1.5 cursor-pointer',
              selectedId === s.id
                ? 'bg-brand/10 border-r-4 border-brand'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
            ]"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-xs font-black text-slate-800 dark:text-white truncate">
                  {{ s.user.name || 'بدون نام' }}
                </span>
                <span class="text-[10px] font-mono text-slate-500 ltr">
                  ({{ s.user.phoneNumber }})
                </span>
              </div>

              <div class="flex items-center gap-1.5 flex-shrink-0">
                <span class="text-[10px] px-2 py-0.5 rounded-md bg-brand/10 text-brand font-bold">
                  {{ s.messageCount }} پیام
                </span>
                <button
                  type="button"
                  :disabled="deletingId === s.id"
                  @click.stop="deleteSession(s.id, s.title)"
                  class="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                  title="حذف چت"
                >
                  <Loader2 v-if="deletingId === s.id" class="w-3.5 h-3.5 animate-spin" />
                  <Trash2 v-else class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div class="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
              {{ s.title }}
            </div>

            <div class="flex items-center justify-between text-[10px] text-slate-400">
              <span class="truncate max-w-[68%]">{{ s.lastMessage }}</span>
              <span class="flex items-center gap-1 flex-shrink-0">
                <Clock class="w-3 h-3" />
                {{ formatDateTime(s.updatedAt) }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- ستون ۳: نمایش پیام‌های چت -->
      <div class="lg:col-span-5 bg-white/80 dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col max-h-[68vh]">
        <div v-if="!selectedId" class="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-slate-400 gap-2">
          <MessageSquare class="w-8 h-8 opacity-30" />
          <span>یک گفتگو را انتخاب کنید تا پیام‌ها نمایش داده شوند.</span>
        </div>

        <div v-else-if="isLoadingDetail" class="flex-1 flex items-center justify-center py-12 text-xs text-slate-400 gap-2">
          <Loader2 class="w-4 h-4 animate-spin text-brand" />
          <span>در حال خواندن پیام‌ها...</span>
        </div>

        <template v-else-if="selectedDetail">
          <div class="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <h3 class="text-xs sm:text-sm font-black text-slate-800 dark:text-white truncate">
                {{ selectedDetail.user.name || 'کاربر بدون نام' }} — {{ selectedDetail.title }}
              </h3>
              <span class="text-[11px] font-mono text-slate-500 flex items-center gap-1 mt-0.5">
                <PhoneCall class="w-3 h-3 text-brand" />
                {{ selectedDetail.user.phoneNumber }}
              </span>
            </div>

            <button
              type="button"
              :disabled="deletingId === selectedDetail.id"
              @click="deleteSession(selectedDetail.id, selectedDetail.title)"
              class="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-600 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer flex-shrink-0"
            >
              <Loader2 v-if="deletingId === selectedDetail.id" class="w-3.5 h-3.5 animate-spin" />
              <Trash2 v-else class="w-3.5 h-3.5" />
              <span>حذف چت</span>
            </button>
          </div>

          <div class="flex-1 p-4 overflow-y-auto flex flex-col gap-3">
            <div
              v-for="msg in selectedDetail.messages"
              :key="msg.id"
              class="flex gap-2.5 max-w-[90%]"
              :class="msg.role === 'user' ? 'mr-auto flex-row-reverse' : 'ml-auto'"
            >
              <div
                class="w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0"
                :class="msg.role === 'user'
                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  : 'bg-brand text-white'"
              >
                <User v-if="msg.role === 'user'" class="w-3.5 h-3.5" />
                <Bot v-else class="w-3.5 h-3.5" />
              </div>

              <div class="flex flex-col gap-0.5 min-w-0">
                <div
                  class="px-3 py-2 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words"
                  :class="msg.role === 'user'
                    ? 'bg-brand text-white rounded-tl-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-tr-sm'"
                >
                  {{ msg.content }}
                </div>
                <span class="text-[9px] text-slate-400 px-1 font-mono" :class="msg.role === 'user' ? 'text-left' : 'text-right'">
                  {{ formatDateTime(msg.timestamp) }}
                </span>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>