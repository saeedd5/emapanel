<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { 
  RefreshCw, Search, Filter, FileText, PlayCircle, X, 
  Bot, User, Volume2, ChevronRight, ChevronLeft, PhoneCall, Layers 
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import Skeleton from '@/components/common/Skeleton.vue';

interface TranscriptMessage {
  role: 'agent' | 'user' | 'system' | string;
  message: string;
}

interface CallLog {
  id: string;
  dograhCallId?: string;
  agentId?: string;
  agentName?: string;
  callerNumber: string;
  receiverNumber: string;
  status: string;
  durationSec: number;
  recordingUrl?: string;
  transcript?: TranscriptMessage[] | string;
  startedAt?: string;
  createdAt?: string;
}

interface AssistantOption {
  id: string;
  name: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// استیت‌ها
const callLogs = ref<CallLog[]>([]);
const userAssistants = ref<AssistantOption[]>([]);
const selectedAssistantId = ref<string>('');
const isLoading = ref<boolean>(true);
const isSyncing = ref<boolean>(false);

const pagination = ref<Pagination>({
  page: 1,
  limit: 15,
  total: 0,
  totalPages: 1
});

const search = ref<string>('');
const statusFilter = ref<string>('');

// مدیریت مدال مشاهده متن و صوت
const selectedCall = ref<CallLog | null>(null);
const isModalOpen = ref<boolean>(false);

// دریافت لیست دستیارها برای منوی کشویی
const fetchUserAssistants = async () => {
  try {
    const res = await apiClient.get('/api/v1/assistants');
    const data = res.data?.data;
    userAssistants.value = Array.isArray(data) ? data.map((a: any) => ({ id: a.id, name: a.name })) : [];
  } catch (err) {
    console.error('Error fetching user assistants:', err);
    userAssistants.value = [];
  }
};

// واکشی لاگ‌های تماس از دیتابیس محلی
const fetchCalls = async (page = 1) => {
  try {
    const res = await apiClient.get('/api/v1/reports/calls', {
      params: {
        page,
        limit: pagination.value.limit,
        status: statusFilter.value || undefined,
        search: search.value || undefined,
        assistantId: selectedAssistantId.value || undefined
      }
    });

    const data = res.data?.data;
    callLogs.value = Array.isArray(data?.items) ? data.items : [];
    
    if (data?.pagination) {
      pagination.value = data.pagination;
    }
  } catch (err) {
    console.error('Error fetching user calls:', err);
    callLogs.value = [];
  }
};

// 🔄 چرخه حیات لایف‌سیکل صفحه (اجرای خودکار همگام‌سازی در پس‌زمینه با افکت لود اسکلتی)
onMounted(async () => {
  isLoading.value = true; // فعال‌سازی افکت اسکلتی شیک در ابتدای باز شدن صفحه یا منو
  
  try {
    // ۱. ابتدا دریافت لیست کشویی دستیارها
    await fetchUserAssistants();
    
    // ۲. اجرای خودکار همگام‌سازی با دگراه در پس‌زمینه (کاربر متوجه تاخیر لود نمی‌شود)
    await apiClient.post('/api/v1/telephony/sync');
  } catch (err) {
    console.warn('Auto-sync on mount failed, loading cached data instead:', err);
  } finally {
    // ۳. در نهایت، واکشی دیتاهای جدید و خاموش کردن لود اسکلتی
    await fetchCalls(1);
    isLoading.value = false;
  }
});

// اعمال دی‌بانس ۴۰۰ میلی‌ثانیه‌ای برای جستجو
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
watch(search, () => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(async () => {
    isLoading.value = true;
    await fetchCalls(1);
    isLoading.value = false;
  }, 400);
});

// واکنش به تغییر فیلتر وضعیت یا دستیار صوتی
watch([statusFilter, selectedAssistantId], async () => {
  isLoading.value = true;
  await fetchCalls(1);
  isLoading.value = false;
});

// همگام‌سازی دستی با دگراه (به عنوان پشتیبان)
const handleSync = async () => {
  isSyncing.value = true;
  isLoading.value = true; // نمایش لود اسکلتی در حین همگام‌سازی دستی
  try {
    const res = await apiClient.post('/api/v1/telephony/sync');
    await fetchCalls(pagination.value.page);
    alert(res.data?.message || 'همگام‌سازی تماس‌ها با موفقیت انجام شد.');
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در همگام‌سازی تماس‌ها.');
  } finally {
    isSyncing.value = false;
    isLoading.value = false;
  }
};

const openDetailsModal = (call: CallLog) => {
  selectedCall.value = call;
  isModalOpen.value = true;
};

const formatDuration = (seconds: number) => {
  if (!seconds || seconds <= 0) return '۰ ثانیه';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) {
    return `${mins} دقیقه و ${secs} ثانیه`;
  }
  return `${secs} ثانیه`;
};

const getStatusBadge = (status: string) => {
  switch (status) {
    case 'COMPLETED':
      return { label: 'موفق', class: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' };
    case 'MISSED':
      return { label: 'از دست رفته', class: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' };
    case 'BUSY':
      return { label: 'اشغال', class: 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400' };
    case 'FAILED':
      return { label: 'ناموفق', class: 'bg-rose-500/10 text-rose-600 dark:text-rose-400' };
    default:
      return { label: status || 'نامشخص', class: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
  }
};

const parseTranscript = (transcript: any): TranscriptMessage[] => {
  if (!transcript) return [];
  if (Array.isArray(transcript)) return transcript;
  if (typeof transcript === 'string') {
    try {
      const parsed = JSON.parse(transcript);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [{ role: 'agent', message: transcript }];
    }
  }
  return [];
};
</script>
<template>
  <div class="flex flex-col gap-6 text-right">
    
    <!-- هدر صفحه گزارشات کاربر و دکمه همگام‌سازی -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center">
          <PhoneCall class="w-5 h-5" />
        </div>
        <div>
          <h2 class="text-sm font-bold text-slate-800 dark:text-white">گزارشات تماس‌های اختصاصی شما</h2>
          <p class="text-[11px] text-slate-500 mt-0.5">مشاهده لاگ مکالمات، متن پیاده‌سازی شده هوش مصنوعی و صوت تماس‌های ضبط‌شده</p>
        </div>
      </div>

      <button
        @click="handleSync"
        :disabled="isSyncing"
        class="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold flex items-center gap-2 shadow-md transition disabled:opacity-50"
      >
        <RefreshCw :class="['w-4 h-4', isSyncing ? 'animate-spin' : '']" />
        <span>همگام‌سازی تماس‌ها</span>
      </button>
    </div>

    <!-- نوار فیلتر و جستجو -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
      
      <div class="relative w-full md:w-72">
        <input
          v-model="search"
          type="text"
          placeholder="جستجوی شماره تماس یا نام ایجنت..."
          class="w-full px-4 py-2.5 pl-10 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-brand transition"
        />
        <Search class="w-4 h-4 text-slate-400 absolute left-3 top-3" />
      </div>

      <div class="flex flex-wrap items-center gap-3 w-full md:w-auto">
        <div class="flex items-center gap-2 text-xs text-slate-500">
          <Layers class="w-4 h-4 text-brand" />
          <span>دستیار:</span>
        </div>
        <select
          v-model="selectedAssistantId"
          class="px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-brand"
        >
          <option value="">همه دستیارهای من</option>
          <option v-for="ast in userAssistants" :key="ast.id" :value="ast.id">{{ ast.name }}</option>
        </select>

        <div class="flex items-center gap-2 text-xs text-slate-500 mr-2">
          <Filter class="w-4 h-4 text-brand" />
          <span>وضعیت:</span>
        </div>
        <select
          v-model="statusFilter"
          class="px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-brand"
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="COMPLETED">موفق (COMPLETED)</option>
          <option value="MISSED">از دست رفته (MISSED)</option>
          <option value="BUSY">اشغال (BUSY)</option>
          <option value="FAILED">ناموفق (FAILED)</option>
        </select>
      </div>

    </div>

    <!-- جدول گزارشات -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-right text-xs">
          <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
            <tr>
              <th class="p-4">شناسه تماس</th>
              <th class="p-4">نام دستیار شما</th>
              <th class="p-4">شماره تماس‌گیرنده</th>
              <th class="p-4">وضعیت</th>
              <th class="p-4">مدت مکالمه</th>
              <th class="p-4">تاریخ و زمان</th>
              <th class="p-4 text-left">عملیات</th>
            </tr>
          </thead>

          <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="i in 6" :key="'skel-' + i" class="animate-pulse">
              <td class="p-4"><Skeleton width="90px" height="16px" /></td>
              <td class="p-4"><Skeleton width="110px" height="16px" /></td>
              <td class="p-4"><Skeleton width="100px" height="16px" /></td>
              <td class="p-4"><Skeleton width="70px" height="16px" /></td>
              <td class="p-4"><Skeleton width="80px" height="16px" /></td>
              <td class="p-4"><Skeleton width="120px" height="16px" /></td>
              <td class="p-4 text-left"><Skeleton width="60px" height="24px" className="mr-auto" /></td>
            </tr>
          </tbody>

          <tbody v-else-if="!callLogs || callLogs.length === 0" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr>
              <td colspan="7" class="p-8 text-center text-slate-400 font-medium">
                هیچ تماس ثبت‌شده‌ای برای دستیارهای صوتی شما یافت نشد.
              </td>
            </tr>
          </tbody>

          <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr
              v-for="call in callLogs"
              :key="call.id"
              class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition"
            >
              <td class="p-4 font-mono text-[11px] text-slate-400">{{ call.dograhCallId || call.id.slice(0, 8) }}</td>
              <td class="p-4 font-bold text-slate-800 dark:text-slate-100">
                <div class="flex items-center gap-1.5">
                  <Bot class="w-3.5 h-3.5 text-brand" />
                  <span>{{ call.agentName || 'دستیار صوتی' }}</span>
                </div>
              </td>
              <td class="p-4 font-bold text-slate-700 dark:text-slate-300">{{ call.callerNumber }}</td>
              <td class="p-4">
                <span :class="['px-2.5 py-0.5 rounded-lg text-[10px] font-bold', getStatusBadge(call.status).class]">
                  {{ getStatusBadge(call.status).label }}
                </span>
              </td>
              <td class="p-4 text-slate-600 dark:text-slate-300 font-medium">{{ formatDuration(call.durationSec) }}</td>
              <td class="p-4 text-slate-500">
                {{ call.startedAt ? new Date(call.startedAt).toLocaleString('fa-IR') : (call.createdAt ? new Date(call.createdAt).toLocaleString('fa-IR') : '-') }}
              </td>
              <td class="p-4 text-left flex items-center justify-end gap-1.5">
                
                <!-- مشاهده متن مکالمه -->
                <button
                  v-if="call.transcript && (Array.isArray(call.transcript) ? call.transcript.length > 0 : true)"
                  @click="openDetailsModal(call)"
                  class="p-1.5 rounded-lg text-brand hover:bg-brand/10 transition"
                  title="مشاهده متن گفتگو (Transcript)"
                >
                  <FileText class="w-4 h-4" />
                </button>

                <!-- دکمه پخش صوت -->
                <button
                  v-if="call.recordingUrl"
                  @click="openDetailsModal(call)"
                  class="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                  title="پخش صوت مکالمه"
                >
                  <PlayCircle class="w-4 h-4" />
                </button>

              </td>
            </tr>
          </tbody>

        </table>
      </div>
    </div>

    <!-- صفحه‌بندی -->
    <div class="flex items-center justify-between px-4 py-3 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm text-xs">
      <span class="text-slate-500">
        صفحه {{ pagination.page }} از {{ pagination.totalPages || 1 }} (مجموع تماس‌ها: {{ pagination.total }})
      </span>
      <div class="flex items-center gap-2">
        <button
          @click="fetchCalls(pagination.page - 1)"
          :disabled="pagination.page <= 1"
          class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <ChevronRight class="w-4 h-4" />
        </button>
        <button
          @click="fetchCalls(pagination.page + 1)"
          :disabled="pagination.page >= pagination.totalPages"
          class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <ChevronLeft class="w-4 h-4" />
        </button>
      </div>
    </div>

    <!-- مدال جزییات مکالمه، صوت و حباب‌های چت -->
    <div
      v-if="isModalOpen && selectedCall"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all"
    >
      <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 max-h-[88vh]">
        
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2">
            <FileText class="w-5 h-5 text-brand" />
            <h3 class="font-bold text-slate-800 dark:text-white text-base">جزییات و متن مکالمه</h3>
          </div>
          <button @click="isModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
          <div>
            <span class="text-slate-400">تماس‌گیرنده:</span>
            <span class="font-bold text-slate-700 dark:text-slate-200 mr-1">{{ selectedCall.callerNumber }}</span>
          </div>
          <div>
            <span class="text-slate-400">مدت مکالمه:</span>
            <span class="font-bold text-slate-700 dark:text-slate-200 mr-1">{{ formatDuration(selectedCall.durationSec) }}</span>
          </div>
        </div>

        <!-- پخش صوت (سازگار با انواع فرمت‌های WAV و MP3) -->
        <div v-if="selectedCall.recordingUrl" class="flex flex-col gap-1.5">
          <span class="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <Volume2 class="w-4 h-4 text-brand" /> فایل صوتی مکالمه:
          </span>
          <audio controls :src="selectedCall.recordingUrl" preload="metadata" class="w-full h-10 rounded-lg"></audio>
        </div>

        <!-- حباب‌های گفتگوی دستیار و مشتری -->
        <div class="flex flex-col gap-2 flex-1 overflow-hidden">
          <span class="text-xs font-semibold text-slate-500">متن پیاده‌سازی شده مکالمه:</span>
          <div class="flex-1 overflow-y-auto p-3.5 rounded-xl bg-silver-100 dark:bg-slate-800/80 border border-slate-200/50 dark:border-slate-700/50 flex flex-col gap-2.5 max-h-64">
            
            <template v-if="parseTranscript(selectedCall.transcript).length > 0">
              <div
                v-for="(msg, idx) in parseTranscript(selectedCall.transcript)"
                :key="idx"
                :class="[
                  'flex flex-col max-w-[85%] p-2.5 rounded-xl text-xs leading-relaxed',
                  msg.role === 'agent'
                    ? 'self-start bg-brand/10 border border-brand/20 text-slate-800 dark:text-slate-100'
                    : (msg.role === 'user' 
                        ? 'self-end bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                        : 'self-center bg-slate-200 dark:bg-slate-800 text-slate-500 text-[10px]')
                ]"
              >
                <div class="flex items-center gap-1.5 font-bold mb-1 text-[11px] opacity-75">
                  <Bot v-if="msg.role === 'agent'" class="w-3.5 h-3.5 text-brand" />
                  <User v-else-if="msg.role === 'user'" class="w-3.5 h-3.5 text-slate-500" />
                  <span>{{ msg.role === 'agent' ? (selectedCall.agentName || 'دستیار هوش مصنوعی') : (msg.role === 'user' ? 'مشتری' : 'سیستم') }}</span>
                </div>
                <p class="whitespace-pre-wrap">{{ msg.message }}</p>
              </div>
            </template>

            <div v-else class="text-center py-4 text-slate-400 text-xs">
              متنی برای این مکالمه ثبت نشده است.
            </div>

          </div>
        </div>

        <div class="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
          <button @click="isModalOpen = false" class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition">بستن</button>
        </div>

      </div>
    </div>

  </div>
</template>