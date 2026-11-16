<!-- frontend/src/components/dashboard/DashboardChatBox.vue -->
<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  Bot,
  Send,
  User,
  Loader2,
  CheckCircle2,
  Plus,
  MessageSquare,
  Clock,
  Sparkles,
  Layers,
  X,
  BookUser,
  Calendar,
  UtensilsCrossed,
  FileText,
  ShieldCheck,
  ArrowLeft,
  PhoneCall,
  ShoppingBag,
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/stores/auth.store';

interface ChatActionButton {
  label: string;
  prompt?: string;
  route?: string;
}

interface ChatTimerPayload {
  phoneNumber: string;
  assistantName: string;
  expiresAt: number;
  durationSeconds: number;
  attempt: number;
  maxAttempts: number;
}

interface ChatRichWidgetPayload {
  id: string;
  html: string;
  css: string;
}

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  time: string;
  actionButtons?: ChatActionButton[];
  timer?: ChatTimerPayload | null;
  richWidget?: ChatRichWidgetPayload | null;
}

interface ArchiveSession {
  sessionId: string;
  title: string;
  updatedAt: string;
  messageCount: number;
}

interface CommandItem {
  label: string;
  prompt: string;
  needsInput?: boolean;
}

interface CommandGroup {
  title: string;
  icon: any;
  colorClass: string;
  commands: CommandItem[];
}

const ACTIVE_CHAT_STORAGE_KEY = 'ema_dashboard_chat_id';

const router = useRouter();
const authStore = useAuthStore();

const activeSessionId = ref<string>('dashboard');
const sessions = ref<ArchiveSession[]>([]);
const messages = ref<ChatMessage[]>([]);
const messageInput = ref<string>('');

const isLoading = ref<boolean>(true);
const isCreatingSession = ref<boolean>(false);
const isAiTyping = ref<boolean>(false);
const showCommandsMenu = ref<boolean>(false);
const savedUserName = ref<string | null>(authStore.user?.name || null);
const chatContainer = ref<HTMLElement | null>(null);
const nowTick = ref<number>(Date.now());
const copiedMessageId = ref<string | null>(null);
let countdownInterval: number | null = null;

const displayName = computed(() => savedUserName.value || authStore.user?.name || null);

const QUICK_COMMANDS_POOL = [
  { label: 'تعرفه و قیمت‌ها', prompt: 'قیمت چنده؟' },
  { label: 'آمار داشبورد', prompt: 'آمار داشبورد رو بده' },
  { label: 'لیست دستیارها', prompt: 'لیست دستیارها رو نشون بده' },
  { label: 'ساخت دستیار جدید', prompt: 'می‌خوام دستیار جدید بسازم' },
  { label: '۵ تماس آخر', prompt: '۵ تماس آخر رو بگو' },
  { label: 'لیست مخاطبین', prompt: 'لیست مخاطبینم رو نشون بده' },
  { label: 'منوی رستوران', prompt: 'منوی رستوران چیه؟' },
  { label: 'لیست نوبت‌ها', prompt: 'لیست نوبت‌های ثبت‌شده رو نشون بده' },
  { label: 'پروفایل و گزارش', prompt: 'اطلاعات پروفایل من چیه؟' },
];

const randomQuickCommands = ref<Array<{ label: string; prompt: string }>>([]);

const pickRandomQuickCommands = () => {
  const shuffled = [...QUICK_COMMANDS_POOL].sort(() => Math.random() - 0.5);
  randomQuickCommands.value = shuffled.slice(0, 3);
};

const commandGroups = computed<CommandGroup[]>(() => {
  const groups: CommandGroup[] = [
    {
      title: 'پروفایل، تعرفه و تست خط',
      icon: User,
      colorClass: 'text-sky-600 bg-sky-500/10',
      commands: [
        { label: 'تست رو تلفن (۷ دقیقه اختصاصی)', prompt: 'تست رو تلفن' },
        { label: 'تعرفه و قیمت اکانت‌ها', prompt: 'قیمت چنده؟' },
        { label: 'مشاهده پروفایل من', prompt: 'اطلاعات پروفایل من چیه؟' },
        { label: 'ثبت / تغییر نام من', prompt: 'می‌خوام نام پروفایلم رو ثبت یا تغییر بدم', needsInput: true },
        { label: 'خواندن تاریخچه یک چت', prompt: 'می‌خوام تاریخچه یکی از چت‌هام رو بخونم', needsInput: true },
      ],
    },
    {
      title: 'مدیریت دستیارها',
      icon: Bot,
      colorClass: 'text-purple-600 bg-purple-500/10',
      commands: [
        { label: 'لیست دستیارها', prompt: 'لیست دستیارهای من رو نشون بده' },
        { label: 'ساخت دستیار جدید', prompt: 'می‌خوام دستیار جدید بسازم', needsInput: true },
        { label: 'ویرایش دستیار', prompt: 'می‌خوام یکی از دستیارهام رو ویرایش کنم', needsInput: true },
        { label: 'دریافت کد امبد', prompt: 'کد امبد دستیار رو بده', needsInput: true },
        { label: 'حذف دستیار', prompt: 'می‌خوام یک دستیار رو حذف کنم', needsInput: true },
      ],
    },
    {
      title: 'مخاطبین (CRM)',
      icon: BookUser,
      colorClass: 'text-emerald-600 bg-emerald-500/10',
      commands: [
        { label: 'لیست مخاطبین', prompt: 'لیست مخاطبینم رو نشون بده' },
        { label: 'افزودن مخاطب', prompt: 'می‌خوام یک مخاطب جدید ثبت کنم', needsInput: true },
        { label: 'ویرایش مخاطب', prompt: 'می‌خوام اطلاعات یک مخاطب رو ویرایش کنم', needsInput: true },
        { label: 'حذف مخاطب', prompt: 'می‌خوام یک مخاطب رو حذف کنم', needsInput: true },
      ],
    },
    {
      title: 'فروشگاه ووکامرس',
      icon: ShoppingBag,
      colorClass: 'text-violet-600 bg-violet-500/10',
      commands: [
        { label: 'وضعیت اتصال ووکامرس', prompt: 'وضعیت اتصال ووکامرس چیه؟' },
        { label: 'اتصال سایت ووکامرس', prompt: 'می‌خوام فروشگاه ووکامرس رو وصل کنم', needsInput: true },
        { label: 'قطع اتصال ووکامرس', prompt: 'اتصال ووکامرس رو قطع کن', needsInput: true },
      ],
    },
    {
      title: 'نوبت‌دهی و تقویم',
      icon: Calendar,
      colorClass: 'text-amber-600 bg-amber-500/10',
      commands: [
        { label: 'تنظیمات نوبت‌دهی', prompt: 'تنظیمات نوبت‌دهی دستیار چیه؟' },
        { label: 'ویرایش ساعت‌های کاری', prompt: 'می‌خوام تنظیمات نوبت‌دهی رو تغییر بدم', needsInput: true },
        { label: 'لیست نوبت‌ها', prompt: 'لیست نوبت‌های ثبت‌شده رو نشون بده' },
        { label: 'ثبت دستی نوبت', prompt: 'می‌خوام یک نوبت جدید ثبت کنم', needsInput: true },
        { label: 'تغییر وضعیت نوبت', prompt: 'می‌خوام وضعیت یک نوبت رو تغییر بدم', needsInput: true },
        { label: 'حذف نوبت', prompt: 'می‌خوام یک نوبت رو حذف کنم', needsInput: true },
      ],
    },
    {
      title: 'رستوران و منو',
      icon: UtensilsCrossed,
      colorClass: 'text-rose-600 bg-rose-500/10',
      commands: [
        { label: 'دریافت منوی رستوران', prompt: 'منوی رستوران چیه؟' },
        { label: 'ذخیره منوی جدید', prompt: 'می‌خوام منوی رستوران رو ذخیره کنم', needsInput: true },
        { label: 'تغییر قیمت غذا', prompt: 'می‌خوام قیمت یک غذا رو تغییر بدم', needsInput: true },
        { label: 'سفارشات و داشبورد رستوران', prompt: 'داشبورد و سفارشات رستوران رو نشون بده' },
      ],
    },
    {
      title: 'گزارشات و تماس‌ها',
      icon: FileText,
      colorClass: 'text-indigo-600 bg-indigo-500/10',
      commands: [
        { label: 'آمار داشبورد', prompt: 'آمار داشبورد رو بده' },
        { label: 'لیست تماس‌ها و فایل صوتی', prompt: 'لیست آخرین تماس‌ها و لینک ضبط مکالمه رو بده' },
        { label: 'همگام‌سازی تماس‌ها', prompt: 'تماس‌ها رو همگام‌سازی کن' },
      ],
    },
  ];

  if (authStore.isAdmin) {
    groups.push({
      title: 'دستورات ادمین',
      icon: ShieldCheck,
      colorClass: 'text-red-600 bg-red-500/10',
      commands: [
        { label: 'لیست کل دستیارها', prompt: '(ادمین) لیست کل دستیارهای سیستم رو بده' },
        { label: 'تایید دستیار', prompt: '(ادمین) می‌خوام یک دستیار رو تایید کنم', needsInput: true },
        { label: 'رد دستیار', prompt: '(ادمین) می‌خوام یک دستیار رو رد کنم', needsInput: true },
      ],
    });
  }

  return groups;
});

watch(messageInput, val => {
  if (val === '/') {
    showCommandsMenu.value = true;
  }
});

const getRemainingSeconds = (expiresAt: number) => {
  return Math.max(0, Math.floor((expiresAt - nowTick.value) / 1000));
};

const formatCountdown = (totalSec: number) => {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const copyTestPhone = async (msgId: string, phone: string) => {
  try {
    await navigator.clipboard.writeText(phone);
    copiedMessageId.value = msgId;
    window.setTimeout(() => {
      if (copiedMessageId.value === msgId) copiedMessageId.value = null;
    }, 2000);
  } catch {}
};

const scrollToBottom = () => {
  nextTick(() => {
    if (chatContainer.value) {
      chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
    }
  });
};

const syncUserNameInStore = (name: string | null) => {
  savedUserName.value = name;
  if (name && authStore.user) {
    authStore.user = { ...authStore.user, name };
    localStorage.setItem('user', JSON.stringify(authStore.user));
  }
};

const mapRawMessages = (rawMsgs: any[]): ChatMessage[] => {
  if (!Array.isArray(rawMsgs) || rawMsgs.length === 0) {
    return [
      {
        id: 'welcome',
        sender: 'ai',
        text: displayName.value
          ? `سلام ${displayName.value} عزیز! خوش برگشتید 😊 چه کاری براتون انجام بدم؟`
          : 'سلام! به پنل اِما خوش اومدید 😊 من دستیار هوشمند شما هستم. برای شروع، اسمتون چیه تا توی سیستم ثبتش کنم؟',
        time: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
        actionButtons: [],
      },
    ];
  }

  return rawMsgs.map((m: any, idx: number) => ({
    id: `${idx}_${m.timestamp || idx}`,
    sender: m.role === 'user' ? 'user' : 'ai',
    text: m.content,
    time: m.timestamp
      ? new Date(m.timestamp).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
      : '',
    actionButtons: Array.isArray(m.actionButtons)
      ? m.actionButtons
      : m.actionButton
        ? [m.actionButton]
        : [],
    timer: m.timer || null,
    richWidget: m.richWidget || null,
  }));
};

const loadSessionsList = async () => {
  try {
    const res = await apiClient.get('/api/v1/support/sessions');
    sessions.value = res.data?.data || [];
  } catch (e) {
    console.error('Error loading chat archive:', e);
  }
};

const loadDashboardChat = async () => {
  isLoading.value = true;
  try {
    const preferredId = sessionStorage.getItem(ACTIVE_CHAT_STORAGE_KEY) || '';
    const res = await apiClient.get('/api/v1/support/dashboard-session', {
      params: preferredId ? { sessionId: preferredId } : undefined,
    });
    const data = res.data?.data;

    if (data?.session?.sessionId) {
      activeSessionId.value = data.session.sessionId;
      sessionStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, data.session.sessionId);
    }

    if (data?.userName !== undefined) {
      syncUserNameInStore(data.userName);
    }

    messages.value = mapRawMessages(data?.session?.messages || []);
  } catch (e) {
    console.error('Error loading dashboard chat:', e);
  } finally {
    isLoading.value = false;
    scrollToBottom();
  }
};

const openArchivedSession = async (sessionId: string) => {
  showCommandsMenu.value = false;
  if (sessionId === activeSessionId.value && messages.value.length > 0) return;

  isLoading.value = true;
  activeSessionId.value = sessionId;
  sessionStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, sessionId);
  try {
    const res = await apiClient.get(`/api/v1/support/sessions/${sessionId}`);
    const rawMsgs = res.data?.data?.messages || [];
    messages.value = mapRawMessages(rawMsgs);
  } catch (e) {
    console.error('Error opening archived session:', e);
  } finally {
    isLoading.value = false;
    scrollToBottom();
  }
};

const createNewChat = async () => {
  showCommandsMenu.value = false;
  if (isCreatingSession.value) return;
  isCreatingSession.value = true;
  try {
    const res = await apiClient.post('/api/v1/support/sessions', {
      title: 'گفتگوی جدید',
    });
    const created = res.data?.data;
    if (created?.sessionId) {
      activeSessionId.value = created.sessionId;
      sessionStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, created.sessionId);
      messages.value = mapRawMessages(created.messages || []);
      await loadSessionsList();
      scrollToBottom();
    }
  } catch (e) {
    console.error('Error creating chat session:', e);
  } finally {
    isCreatingSession.value = false;
  }
};

const handleQuickQuestion = async (question: string) => {
  showCommandsMenu.value = false;
  if (isAiTyping.value || isLoading.value) return;
  messageInput.value = question;
  await handleSend();
};

const handleActionButton = async (btn: ChatActionButton) => {
  if (btn.prompt) {
    await handleQuickQuestion(btn.prompt);
  } else if (btn.route) {
    router.push(btn.route);
  }
};

const handleSend = async () => {
  showCommandsMenu.value = false;
  const text = messageInput.value.trim();
  if (!text || isAiTyping.value || isLoading.value) return;

  const nowTime = new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  messages.value.push({
    id: `u_${Date.now()}`,
    sender: 'user',
    text,
    time: nowTime,
    actionButtons: [],
  });

  messageInput.value = '';
  scrollToBottom();
  isAiTyping.value = true;

  try {
    const res = await apiClient.post(`/api/v1/support/sessions/${activeSessionId.value}/message`, {
      message: text,
    });

    const data = res.data?.data;
    if (data?.savedName) {
      syncUserNameInStore(data.savedName);
    } else if (data?.userName) {
      syncUserNameInStore(data.userName);
    }

    const buttons: ChatActionButton[] = Array.isArray(data?.actionButtons)
      ? data.actionButtons
      : data?.actionButton
        ? [data.actionButton]
        : [];

    messages.value.push({
      id: `a_${Date.now()}`,
      sender: 'ai',
      text: data?.reply || 'پاسخی دریافت نشد.',
      time: data?.timestamp
        ? new Date(data.timestamp).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
        : new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
      actionButtons: buttons,
      timer: data?.timer || null,
      richWidget: data?.richWidget || null,
    });

    loadSessionsList();
  } catch (e) {
    messages.value.push({
      id: `err_${Date.now()}`,
      sender: 'ai',
      text: 'خطا در ارسال پیام. لطفاً دوباره تلاش کنید.',
      time: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
      actionButtons: [],
    });
  } finally {
    isAiTyping.value = false;
    scrollToBottom();
  }
};

onMounted(async () => {
  pickRandomQuickCommands();
  countdownInterval = window.setInterval(() => {
    nowTick.value = Date.now();
  }, 1000);
  await loadDashboardChat();
  await loadSessionsList();
});

onUnmounted(() => {
  if (countdownInterval) clearInterval(countdownInterval);
});
</script>

<template>
  <div class="h-[46vh] sm:h-[40vh] min-h-[340px] bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden text-right">
    <!-- هدر اصلی باکس چت -->
    <div class="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex-shrink-0">
      <div class="flex items-center gap-2 min-w-0">
        <div class="w-7 h-7 rounded-xl bg-brand text-white flex items-center justify-center shadow-sm shadow-brand/30 flex-shrink-0">
          <Bot class="w-3.5 h-3.5" />
        </div>
        <h3 class="text-xs sm:text-sm font-black text-slate-800 dark:text-white truncate">
          دستیار هوشمند اِما
        </h3>
      </div>

      <div class="flex items-center gap-1.5 flex-shrink-0">
        <button
          type="button"
          @click="showCommandsMenu = !showCommandsMenu"
          :class="[
            'px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold flex items-center gap-1 transition cursor-pointer border',
            showCommandsMenu
              ? 'bg-brand text-white border-brand shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-brand'
          ]"
        >
          <X v-if="showCommandsMenu" class="w-3 h-3" />
          <Layers v-else class="w-3 h-3 text-brand" />
          <span>لیست دستورات</span>
        </button>

        <span
          v-if="displayName"
          class="hidden sm:flex px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold items-center gap-1 max-w-[130px] truncate"
        >
          <CheckCircle2 class="w-3 h-3 flex-shrink-0" />
          <span class="truncate">{{ displayName }}</span>
        </span>
      </div>
    </div>

    <!-- نوار ریز آرشیو چت‌های کاربر -->
    <div class="flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-900/60 overflow-x-auto flex-shrink-0">
      <span class="flex items-center gap-1 text-[10px] font-bold text-slate-400 flex-shrink-0 pl-1">
        <Clock class="w-3 h-3 text-brand" />
        <span>آرشیو:</span>
      </span>

      <button
        type="button"
        @click="createNewChat"
        :disabled="isCreatingSession"
        class="px-2 py-0.5 rounded-lg border border-dashed border-brand/50 bg-brand/5 hover:bg-brand/15 text-brand text-[10px] font-bold flex items-center gap-1 flex-shrink-0 transition cursor-pointer disabled:opacity-50"
      >
        <Loader2 v-if="isCreatingSession" class="w-2.5 h-2.5 animate-spin" />
        <Plus v-else class="w-2.5 h-2.5" />
        <span>چت جدید</span>
      </button>

      <button
        v-for="s in sessions"
        :key="s.sessionId"
        type="button"
        @click="openArchivedSession(s.sessionId)"
        :class="[
          'px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 flex-shrink-0 transition cursor-pointer border max-w-[125px] sm:max-w-[145px]',
          activeSessionId === s.sessionId
            ? 'bg-brand text-white border-brand shadow-xs'
            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:border-brand/60'
        ]"
        :title="s.title"
      >
        <MessageSquare class="w-2.5 h-2.5 flex-shrink-0 opacity-80" />
        <span class="truncate">{{ s.title }}</span>
        <span
          :class="[
            'text-[9px] px-1 rounded flex-shrink-0',
            activeSessionId === s.sessionId
              ? 'bg-white/20 text-white'
              : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
          ]"
        >
          {{ s.messageCount }}
        </span>
      </button>
    </div>

    <!-- بخش میانی: لیست پیام‌ها + پنل دستورات -->
    <div class="relative flex-1 min-h-0 flex flex-col">
      <!-- پنل دستورات -->
      <div
        v-if="showCommandsMenu"
        class="absolute inset-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3 sm:p-3.5 overflow-y-auto"
      >
        <div class="flex items-center justify-between gap-2 mb-2.5">
          <span class="text-[10px] sm:text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Sparkles class="w-3.5 h-3.5 text-brand flex-shrink-0" />
            <span>روی هر دستور بزنید تا اجرا شود:</span>
          </span>
          <button
            type="button"
            @click="showCommandsMenu = false"
            class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer flex-shrink-0"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <div
            v-for="group in commandGroups"
            :key="group.title"
            class="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex flex-col gap-1.5"
          >
            <div class="flex items-center gap-1.5 pb-1 border-b border-slate-200/60 dark:border-slate-700/60">
              <div :class="['w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0', group.colorClass]">
                <component :is="group.icon" class="w-3 h-3" />
              </div>
              <span class="text-[11px] font-black text-slate-700 dark:text-slate-200">{{ group.title }}</span>
            </div>

            <div class="flex flex-col gap-1">
              <button
                v-for="cmd in group.commands"
                :key="cmd.label"
                type="button"
                :disabled="isAiTyping || isLoading"
                @click="handleQuickQuestion(cmd.prompt)"
                class="w-full text-right px-2 py-1.5 sm:py-1 rounded-lg text-[11px] sm:text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-brand hover:text-white transition flex items-center justify-between gap-1 cursor-pointer disabled:opacity-50"
              >
                <span class="truncate">{{ cmd.label }}</span>
                <span
                  v-if="cmd.needsInput"
                  class="text-[9px] sm:text-[8px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex-shrink-0"
                >
                  فرم
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- لیست پیام‌ها -->
      <div ref="chatContainer" class="flex-1 px-3 sm:px-4 py-2.5 overflow-y-auto flex flex-col gap-2.5">
        <div v-if="isLoading" class="flex-1 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 class="w-4 h-4 animate-spin text-brand" />
          <span>در حال بارگذاری گفتگو...</span>
        </div>

        <template v-else>
          <div
            v-for="msg in messages"
            :key="msg.id"
            class="flex gap-2 max-w-[95%] sm:max-w-[88%]"
            :class="msg.sender === 'user' ? 'mr-auto flex-row-reverse' : 'ml-auto'"
          >
            <div
              class="w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0"
              :class="msg.sender === 'user'
                ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                : 'bg-brand text-white shadow-sm'"
            >
              <User v-if="msg.sender === 'user'" class="w-3.5 h-3.5" />
              <Bot v-else class="w-3.5 h-3.5" />
            </div>

            <div class="flex flex-col gap-1 min-w-0">
              <div
                class="px-3 py-2 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words"
                :class="msg.sender === 'user'
                  ? 'bg-brand text-white rounded-tl-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-tr-sm border border-slate-200/60 dark:border-slate-700/60'"
              >
                {{ msg.text }}

                <!-- 🎨 باکس/کارت‌های HTML+CSS اختصاصی (مثل کارت‌های قیمت) -->
                <div v-if="msg.richWidget" class="mt-2">
                  <component :is="'style'" v-if="msg.richWidget.css">{{ msg.richWidget.css }}</component>
                  <div v-html="msg.richWidget.html"></div>
                </div>

                <!-- ⏱ کارت تایمر زنده ۷ دقیقه‌ای تست رو تلفن -->
                <div
                  v-if="msg.timer"
                  class="mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col gap-2"
                >
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <a
                      :href="`tel:${msg.timer.phoneNumber}`"
                      class="inline-flex items-center gap-1.5 text-xs font-black text-amber-700 dark:text-amber-300 ltr"
                    >
                      <PhoneCall class="w-3.5 h-3.5 text-amber-500" />
                      <span>{{ msg.timer.phoneNumber }}</span>
                    </a>

                    <span
                      v-if="getRemainingSeconds(msg.timer.expiresAt) > 0"
                      class="px-2 py-0.5 rounded-lg bg-amber-500 text-white text-[11px] font-mono font-black flex items-center gap-1 shadow-xs"
                    >
                      <Clock class="w-3 h-3 animate-pulse" />
                      <span>{{ formatCountdown(getRemainingSeconds(msg.timer.expiresAt)) }}</span>
                    </span>
                    <span
                      v-else
                      class="px-2 py-0.5 rounded-lg bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold"
                    >
                      زمان تست به پایان رسید
                    </span>
                  </div>

                  <div class="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                    <span>دستیار: {{ msg.timer.assistantName }} (نوبت {{ msg.timer.attempt }} از {{ msg.timer.maxAttempts }})</span>
                    <button
                      type="button"
                      @click="copyTestPhone(msg.id, msg.timer.phoneNumber)"
                      class="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-amber-400/40 text-amber-700 dark:text-amber-300 font-bold cursor-pointer hover:bg-amber-500/10"
                    >
                      {{ copiedMessageId === msg.id ? 'کپی شد ✓' : 'کپی شماره' }}
                    </button>
                  </div>
                </div>

                <!-- 🔘 دکمه‌های کلیک‌پذیر (انتخاب دستیار، تایید حذف، CTA کارت‌ها...) -->
                <div
                  v-if="msg.actionButtons && msg.actionButtons.length > 0"
                  class="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap gap-1.5"
                >
                  <button
                    v-for="(btn, bIdx) in msg.actionButtons"
                    :key="`${msg.id}_btn_${bIdx}`"
                    type="button"
                    @click="handleActionButton(btn)"
                    class="px-3 py-1.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    <span>{{ btn.label }}</span>
                    <ArrowLeft class="w-3 h-3" />
                  </button>
                </div>
              </div>

              <span class="text-[9px] text-slate-400 px-1 font-mono" :class="msg.sender === 'user' ? 'text-left' : 'text-right'">
                {{ msg.time }}
              </span>
            </div>
          </div>

          <div v-if="isAiTyping" class="flex gap-2 ml-auto items-center text-[11px] text-slate-400">
            <Loader2 class="w-3.5 h-3.5 animate-spin text-brand" />
            <span>در حال پردازش...</span>
          </div>
        </template>
      </div>
    </div>

    <!-- نوار ۴ دکمه سریع (۱ طلایی ثابت + ۳ رندوم) + کادر تایپ -->
    <div class="px-2.5 sm:px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col gap-1.5 flex-shrink-0">
      <div class="flex items-center gap-1.5 overflow-x-auto">
        <!-- 🌟 آیتم طلایی ثابت همیشگی -->
        <button
          type="button"
          :disabled="isAiTyping || isLoading"
          @click="handleQuickQuestion('تست رو تلفن')"
          class="px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-white border border-amber-400 text-[10px] font-black flex items-center gap-1 flex-shrink-0 shadow-sm shadow-amber-500/25 transition cursor-pointer disabled:opacity-50"
        >
          <PhoneCall class="w-2.5 h-2.5" />
          <span>تست رو تلفن</span>
        </button>

        <!-- ۳ آیتم رندوم از دستورات -->
        <button
          v-for="q in randomQuickCommands"
          :key="q.label"
          type="button"
          :disabled="isAiTyping || isLoading"
          @click="handleQuickQuestion(q.prompt)"
          class="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-brand/10 dark:bg-slate-800 dark:hover:bg-brand/20 text-slate-600 dark:text-slate-300 hover:text-brand border border-slate-200/80 dark:border-slate-700 text-[10px] font-semibold flex-shrink-0 transition cursor-pointer disabled:opacity-50"
        >
          {{ q.label }}
        </button>

        <button
          type="button"
          @click="showCommandsMenu = !showCommandsMenu"
          class="px-2 py-1 rounded-full bg-brand/10 hover:bg-brand/20 text-brand border border-brand/30 text-[10px] font-bold flex items-center gap-1 flex-shrink-0 transition cursor-pointer"
        >
          <Layers class="w-2.5 h-2.5" />
          <span>همه دستورات</span>
        </button>
      </div>

      <form @submit.prevent="handleSend" class="flex items-center gap-1.5 sm:gap-2">
        <input
          v-model="messageInput"
          type="text"
          :disabled="isLoading"
          placeholder="دستور یا پیام خود را بنویسید (یا / برای دستورات)..."
          class="min-w-0 flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand transition"
        />
        <button
          type="submit"
          :disabled="!messageInput.trim() || isAiTyping || isLoading"
          class="px-3 sm:px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer flex-shrink-0"
        >
          <Send class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">ارسال</span>
        </button>
      </form>
    </div>
  </div>
</template>