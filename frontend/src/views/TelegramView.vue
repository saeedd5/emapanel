<!-- frontend/src/views/TelegramView.vue -->
<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import {
  Send,
  ShieldCheck,
  Clock,
  Loader2,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Bell,
  LogOut,
  Bot,
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';

interface TelegramAssistantItem {
  id: string;
  name: string;
  telegramActive: boolean;
}

const isLoading = ref<boolean>(true);
const isGenerating = ref<boolean>(false);
const isToggling = ref<boolean>(false);
const isDisconnecting = ref<boolean>(false);
const togglingAstId = ref<string | null>(null);

const isConnected = ref<boolean>(false);
const telegramUsername = ref<string | null>(null);
const telegramEnabled = ref<boolean>(true);
const phoneNumber = ref<string>('');
const botUsername = ref<string>('');
const botConfigured = ref<boolean>(true);
const assistants = ref<TelegramAssistantItem[]>([]);

const activeCode = ref<string | null>(null);
const expiresAt = ref<number | null>(null);
const nowTick = ref<number>(Date.now());
const copiedCode = ref<boolean>(false);
const copiedPhone = ref<boolean>(false);
const errorMsg = ref<string>('');

let tickTimer: number | null = null;
let pollTimer: number | null = null;

const remainingSeconds = computed(() => {
  if (!expiresAt.value) return 0;
  return Math.max(0, Math.floor((expiresAt.value - nowTick.value) / 1000));
});

const formattedCountdown = computed(() => {
  const m = Math.floor(remainingSeconds.value / 60);
  const s = remainingSeconds.value % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
});

const botUrl = computed(() =>
  botUsername.value ? `https://t.me/${botUsername.value.replace(/^@/, '')}` : ''
);

const fetchStatus = async (silent = false) => {
  if (!silent) isLoading.value = true;
  try {
    const res = await apiClient.get('/api/v1/telegram/status');
    const d = res.data?.data;
    if (!d) return;
    isConnected.value = Boolean(d.isConnected);
    telegramUsername.value = d.telegramUsername || null;
    telegramEnabled.value = d.telegramEnabled ?? true;
    phoneNumber.value = d.phoneNumber || '';
    botUsername.value = d.botUsername || '';
    botConfigured.value = d.botConfigured !== false;
    activeCode.value = d.activeCode || null;
    expiresAt.value = d.expiresAt || null;
    assistants.value = Array.isArray(d.assistants) ? d.assistants : [];
  } catch (e: any) {
    if (!silent) errorMsg.value = e.response?.data?.message || 'خطا در دریافت وضعیت تلگرام.';
  } finally {
    if (!silent) isLoading.value = false;
  }
};

const handleGenerateCode = async () => {
  errorMsg.value = '';
  isGenerating.value = true;
  try {
    const res = await apiClient.post('/api/v1/telegram/auth-code');
    const d = res.data?.data;
    activeCode.value = d.code;
    expiresAt.value = d.expiresAt;
    phoneNumber.value = d.phoneNumber || phoneNumber.value;
    botUsername.value = d.botUsername || botUsername.value;
  } catch (e: any) {
    errorMsg.value = e.response?.data?.message || 'خطا در ساخت کد احراز هویت.';
  } finally {
    isGenerating.value = false;
  }
};

const handleToggleNotifications = async () => {
  isToggling.value = true;
  try {
    const nextVal = !telegramEnabled.value;
    await apiClient.post('/api/v1/telegram/toggle', { enabled: nextVal });
    telegramEnabled.value = nextVal;
  } catch (e: any) {
    alert(e.response?.data?.message || 'خطا در تغییر وضعیت اعلان‌ها.');
  } finally {
    isToggling.value = false;
  }
};

const handleToggleAssistant = async (ast: TelegramAssistantItem) => {
  togglingAstId.value = ast.id;
  try {
    await apiClient.post(`/api/v1/telegram/assistant/${ast.id}/toggle`, {
      enable: !ast.telegramActive,
    });
    ast.telegramActive = !ast.telegramActive;
  } catch (e: any) {
    alert(e.response?.data?.message || 'خطا در تغییر وضعیت دستیار.');
  } finally {
    togglingAstId.value = null;
  }
};

const handleDisconnect = async () => {
  if (!confirm('آیا مطمئن هستید که می‌خواهید اتصال بات تلگرام را قطع کنید؟')) return;
  isDisconnecting.value = true;
  try {
    await apiClient.post('/api/v1/telegram/disconnect');
    await fetchStatus();
  } catch (e: any) {
    alert(e.response?.data?.message || 'خطا در قطع اتصال.');
  } finally {
    isDisconnecting.value = false;
  }
};

const copyText = async (txt: string, kind: 'code' | 'phone') => {
  try {
    await navigator.clipboard.writeText(txt);
    if (kind === 'code') {
      copiedCode.value = true;
      setTimeout(() => (copiedCode.value = false), 2000);
    } else {
      copiedPhone.value = true;
      setTimeout(() => (copiedPhone.value = false), 2000);
    }
  } catch {}
};

onMounted(async () => {
  await fetchStatus();
  tickTimer = window.setInterval(() => {
    nowTick.value = Date.now();
    if (activeCode.value && expiresAt.value && expiresAt.value <= nowTick.value) {
      activeCode.value = null;
      expiresAt.value = null;
    }
  }, 1000);

  pollTimer = window.setInterval(() => {
    if (!isConnected.value && activeCode.value) {
      fetchStatus(true);
    }
  }, 5000);
});

onUnmounted(() => {
  if (tickTimer) clearInterval(tickTimer);
  if (pollTimer) clearInterval(pollTimer);
});
</script>

<template>
  <div class="flex flex-col gap-6 text-right pb-10 max-w-3xl mx-auto">
    <div class="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="w-11 h-11 rounded-2xl bg-brand/10 text-brand flex items-center justify-center">
          <Send class="w-5 h-5" />
        </div>
        <div>
          <h2 class="text-sm sm:text-base font-black text-slate-800 dark:text-white">اتصال به ربات هوشمند تلگرام</h2>
          <p class="text-xs text-slate-400 mt-0.5">دریافت فایل صوتی مکالمات و مدیریت دستیارها مستقیم در تلگرام</p>
        </div>
      </div>

      <span
        v-if="isConnected"
        class="px-3 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1.5"
      >
        <CheckCircle2 class="w-4 h-4" />
        <span>متصل</span>
      </span>
      <span
        v-else
        class="px-3 py-1 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold"
      >
        متصل نیست
      </span>
    </div>

    <div v-if="isLoading" class="bg-white/85 dark:bg-slate-900/85 p-12 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-400">
      <Loader2 class="w-5 h-5 animate-spin text-brand" />
      <span>در حال دریافت وضعیت اتصال...</span>
    </div>

    <template v-else>
      <div v-if="!botConfigured" class="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 font-bold">
        ربات تلگرام کاربران هنوز در تنظیمات سرور (`TELEGRAM_USER_BOT_TOKEN`) پیکربندی نشده است.
      </div>

      <div v-if="errorMsg" class="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 font-bold">
        {{ errorMsg }}
      </div>

      <div v-if="isConnected" class="bg-white/85 dark:bg-slate-900/85 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div class="flex flex-col gap-1">
            <span class="text-xs text-slate-400">اکانت تلگرام متصل‌شده:</span>
            <div class="flex items-center gap-2">
              <span class="text-sm font-black text-slate-800 dark:text-white ltr">
                {{ telegramUsername || 'کاربر تاییدشده تلگرام' }}
              </span>
              <span class="text-xs font-mono text-slate-500">({{ phoneNumber }})</span>
            </div>
          </div>

          <a
            v-if="botUrl"
            :href="botUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm"
          >
            <span>باز کردن ربات تلگرام</span>
            <ExternalLink class="w-3.5 h-3.5" />
          </a>
        </div>

        <div class="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
          <div class="flex items-center gap-2.5">
            <Bell class="w-4 h-4 text-brand" />
            <div>
              <div class="text-xs font-bold text-slate-800 dark:text-white">ارسال فایل صوتی تماس‌ها</div>
              <div class="text-[11px] text-slate-400">سوییچ کلی دریافت صوت مکالمات در تلگرام</div>
            </div>
          </div>

          <button
            type="button"
            @click="handleToggleNotifications"
            :disabled="isToggling"
            :class="[
              'px-4 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer',
              telegramEnabled
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
            ]"
          >
            {{ telegramEnabled ? 'روشن' : 'خاموش' }}
          </button>
        </div>

        <!-- انتخاب دستیارها برای ارسال فایل صوتی -->
        <div class="flex flex-col gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div class="text-xs font-black text-slate-700 dark:text-slate-200">
            دستیارهایی که فایل صوتی تماسشان ارسال شود:
          </div>

          <div v-if="assistants.length === 0" class="text-xs text-slate-400">
            هنوز دستیاری نساخته‌اید.
          </div>

          <div
            v-for="ast in assistants"
            :key="ast.id"
            class="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70"
          >
            <div class="flex items-center gap-2">
              <Bot class="w-4 h-4 text-brand" />
              <span class="text-xs font-bold text-slate-800 dark:text-slate-100">{{ ast.name }}</span>
            </div>
            <button
              type="button"
              :disabled="togglingAstId === ast.id"
              @click="handleToggleAssistant(ast)"
              :class="[
                'px-3.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer disabled:opacity-50',
                ast.telegramActive
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              ]"
            >
              <Loader2 v-if="togglingAstId === ast.id" class="w-3.5 h-3.5 animate-spin" />
              <span v-else>{{ ast.telegramActive ? 'فعال' : 'غیرفعال' }}</span>
            </button>
          </div>
        </div>

        <div class="flex justify-end pt-2">
          <button
            type="button"
            @click="handleDisconnect"
            :disabled="isDisconnecting"
            class="px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-600 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Loader2 v-if="isDisconnecting" class="w-3.5 h-3.5 animate-spin" />
            <LogOut v-else class="w-3.5 h-3.5" />
            <span>قطع اتصال تلگرام</span>
          </button>
        </div>
      </div>

      <div v-else class="bg-white/85 dark:bg-slate-900/85 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <ShieldCheck class="w-5 h-5 text-brand" />
            <div>
              <h3 class="text-sm font-black text-slate-800 dark:text-white">احراز هویت امن در ربات تلگرام</h3>
              <p class="text-xs text-slate-400 mt-0.5">کد ۱۰ دقیقه‌ای بسازید و همراه شماره موبایلتان به ربات ارسال کنید</p>
            </div>
          </div>

          <button
            type="button"
            @click="handleGenerateCode"
            :disabled="isGenerating"
            class="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
          >
            <Loader2 v-if="isGenerating" class="w-4 h-4 animate-spin" />
            <RefreshCw v-else class="w-4 h-4" />
            <span>{{ activeCode ? 'دریافت کد جدید' : 'احراز هویت در ربات تلگرام' }}</span>
          </button>
        </div>

        <div
          v-if="activeCode && remainingSeconds > 0"
          class="p-5 rounded-2xl bg-brand/5 border border-brand/30 flex flex-col gap-4"
        >
          <div class="flex items-center justify-between flex-wrap gap-2">
            <span class="text-xs font-bold text-slate-700 dark:text-slate-200">
              اطلاعات زیر را به ربات تلگرام بفرستید:
            </span>
            <span class="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs font-mono font-bold flex items-center gap-1">
              <Clock class="w-3.5 h-3.5" />
              <span>اعتبار: {{ formattedCountdown }}</span>
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="p-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
              <div>
                <div class="text-[10px] text-slate-400">۱. شماره تلفن شما</div>
                <div class="text-sm font-mono font-black text-slate-800 dark:text-white ltr mt-0.5">{{ phoneNumber }}</div>
              </div>
              <button type="button" @click="copyText(phoneNumber, 'phone')" class="p-2 rounded-lg text-slate-400 hover:text-brand cursor-pointer">
                <Check v-if="copiedPhone" class="w-4 h-4 text-emerald-500" />
                <Copy v-else class="w-4 h-4" />
              </button>
            </div>

            <div class="p-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
              <div>
                <div class="text-[10px] text-slate-400">۲. کد تایید ۱۰ دقیقه‌ای</div>
                <div class="text-lg font-mono font-black text-brand tracking-widest ltr mt-0.5">{{ activeCode }}</div>
              </div>
              <button type="button" @click="copyText(activeCode, 'code')" class="p-2 rounded-lg text-slate-400 hover:text-brand cursor-pointer">
                <Check v-if="copiedCode" class="w-4 h-4 text-emerald-500" />
                <Copy v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-brand/15">
            <p class="text-[11px] text-slate-500 leading-relaxed">
              وارد ربات تلگرام شوید، Start را بزنید و شماره موبایل + کد ۶ رقمی بالا را برای ربات بنویسید. به محض تایید، این صفحه خودکار سبز می‌شود.
            </p>
            <a
              v-if="botUrl"
              :href="botUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 flex-shrink-0 shadow-sm"
            >
              <span>ورود به بات @{{ botUsername }}</span>
              <ExternalLink class="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>