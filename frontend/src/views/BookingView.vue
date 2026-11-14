<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue';
import { 
  Calendar, Clock, CheckCircle2, XCircle, AlertCircle, Plus, 
  Search, Filter, Trash2, User, Bot, ChevronRight, 
  ChevronLeft, ArrowLeft, Lock, RefreshCw, X, ShoppingBag, 
  Save, Settings, CalendarDays, Check 
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import Skeleton from '@/components/common/Skeleton.vue';

interface Appointment {
  id: string;
  assistantId: string;
  assistantName: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  date: string;
  time: string;
  status: 'confirmed' | 'pending' | 'cancelled' | string;
  notes?: string;
  createdAt: string;
}

interface AssistantOption {
  id: string;
  name: string;
  dograhAgentId?: string;
}

interface BookingConfig {
  serviceName: string;
  defaultSlots: string[];
  workingDays: string[];
  slotDurationMinutes: number;
  autoConfirm: boolean;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// 🌟 تابع کمکی طلایی: تبدیل تمام فرمت‌ها به استاندارد YYYY/MM/DD با اعداد انگلیسی
const normalizeShamsiDate = (dateStr: string): string => {
  if (!dateStr) return '';
  // تبدیل اعداد فارسی به انگلیسی
  let en = dateStr.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString());
  // تبدیل خط تیره به اسلش
  en = en.replace(/-/g, '/').trim();
  const parts = en.split('/');
  if (parts.length === 3) {
    const y = parts[0];
    const m = parts[1].padStart(2, '0');
    const d = parts[2].padStart(2, '0');
    return `${y}/${m}/${d}`;
  }
  return en;
};

// استیت‌های عمومی
const userAssistants = ref<AssistantOption[]>([]);
const selectedAssistantId = ref<string>('');
const appointments = ref<Appointment[]>([]);
const hasLicense = ref<boolean>(true);
const licenseExpiresAt = ref<string | null>(null);
const isLoading = ref<boolean>(true);
const isSavingConfig = ref<boolean>(false);

// استیت‌های باکس ۲ (تنظیمات ساعت کاری)
const bookingConfig = ref<BookingConfig>({
  serviceName: 'مشاوره و خدمات تخصصی',
  defaultSlots: ['10:00', '11:30', '14:00', '16:30', '18:00'],
  workingDays: ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه'],
  slotDurationMinutes: 45,
  autoConfirm: true
});
const newSlotInput = ref<string>('');
const allWeekDays = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];

// فیلترها و سرچ جدول
const search = ref<string>('');
const statusFilter = ref<string>('');
const selectedDateFilter = ref<string>('');
const pagination = ref<Pagination>({ page: 1, limit: 15, total: 0, totalPages: 1 });

// استیت مدال ثبت دستی نوبت
const isModalOpen = ref<boolean>(false);
const isSubmitting = ref<boolean>(false);
const newBooking = ref({
  customerName: '',
  customerPhone: '',
  serviceName: 'مشاوره و خدمات',
  date: '',
  time: '',
  notes: ''
});

const currentAssistant = computed(() => {
  return userAssistants.value.find(a => a.id === selectedAssistantId.value) || null;
});

// ۱. دریافت لیست دستیارهای کاربر
const fetchUserAssistants = async () => {
  try {
    const res = await apiClient.get('/api/v1/assistants');
    const data = res.data?.data;
    userAssistants.value = Array.isArray(data) ? data.map((a: any) => ({ id: a.id, name: a.name, dograhAgentId: a.dograhAgentId })) : [];
    if (userAssistants.value.length > 0 && !selectedAssistantId.value) {
      selectedAssistantId.value = userAssistants.value[0].id;
    }
  } catch (err) {
    userAssistants.value = [];
  }
};

// ۲. واکشی تنظیمات ساعت کاری و لایسنس
const fetchAssistantConfig = async () => {
  if (!selectedAssistantId.value) return;
  try {
    const res = await apiClient.get(`/api/v1/booking/config/${selectedAssistantId.value}`);
    const data = res.data?.data;
    hasLicense.value = data?.hasLicense ?? false;
    licenseExpiresAt.value = data?.expiresAt || null;
    if (data?.config) {
      bookingConfig.value = {
        serviceName: data.config.serviceName || 'مشاوره و خدمات تخصصی',
        defaultSlots: Array.isArray(data.config.defaultSlots) ? data.config.defaultSlots : ['10:00', '11:30', '14:00', '16:30', '18:00'],
        workingDays: Array.isArray(data.config.workingDays) ? data.config.workingDays : ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه'],
        slotDurationMinutes: data.config.slotDurationMinutes || 45,
        autoConfirm: data.config.autoConfirm ?? true
      };
    }
  } catch (err) {
    hasLicense.value = false;
  }
};

// ۳. واکشی نوبت‌های تقویم و جدول از پاکت‌بیس
const fetchAppointments = async (page = 1) => {
  if (!selectedAssistantId.value) return;
  isLoading.value = true;
  try {
    // 💡 ارسال تاریخ استاندارد با فرمت نرمال به بک‌اند
    const cleanDateParam = selectedDateFilter.value ? normalizeShamsiDate(selectedDateFilter.value) : undefined;

    const res = await apiClient.get(`/api/v1/booking/assistant/${selectedAssistantId.value}`, {
      params: {
        page,
        limit: pagination.value.limit,
        search: search.value || undefined,
        status: statusFilter.value || undefined,
        date: cleanDateParam
      }
    });

    const result = res.data?.data;
    hasLicense.value = result?.hasLicense ?? true;
    if (hasLicense.value) {
      appointments.value = Array.isArray(result?.items) ? result.items : [];
      if (result?.pagination) {
        pagination.value = result.pagination;
      }
    } else {
      appointments.value = [];
    }
  } catch (err) {
    appointments.value = [];
  } finally {
    isLoading.value = false;
  }
};

const loadAllData = async () => {
  await fetchAssistantConfig();
  await fetchAppointments(1);
};

onMounted(async () => {
  await fetchUserAssistants();
  await loadAllData();
});

watch(selectedAssistantId, async () => {
  selectedDateFilter.value = '';
  await loadAllData();
});

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
watch(search, () => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    fetchAppointments(1);
  }, 400);
});

watch([statusFilter, selectedDateFilter], () => {
  fetchAppointments(1);
});

// ذخیره کانفیگ ساعت کاری
const handleSaveConfig = async () => {
  if (!selectedAssistantId.value) return;
  isSavingConfig.value = true;
  try {
    await apiClient.put(`/api/v1/booking/config/${selectedAssistantId.value}`, bookingConfig.value);
    alert('ساعت‌های کاری و اسلات‌های خالی با موفقیت ذخیره شد و روی ربات صوتی اعمال گردید.');
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در ذخیره ساعت‌های کاری.');
  } finally {
    isSavingConfig.value = false;
  }
};

const addTimeSlot = () => {
  const slot = newSlotInput.value.trim();
  if (slot && !bookingConfig.value.defaultSlots.includes(slot)) {
    bookingConfig.value.defaultSlots.push(slot);
    bookingConfig.value.defaultSlots.sort();
    newSlotInput.value = '';
  }
};

const removeTimeSlot = (index: number) => {
  bookingConfig.value.defaultSlots.splice(index, 1);
};

const toggleWorkingDay = (day: string) => {
  const idx = bookingConfig.value.workingDays.indexOf(day);
  if (idx > -1) {
    bookingConfig.value.workingDays.splice(idx, 1);
  } else {
    bookingConfig.value.workingDays.push(day);
  }
};

const handleStatusChange = async (appointment: Appointment, newStatus: string) => {
  try {
    await apiClient.patch(`/api/v1/booking/appointments/${appointment.id}/status`, { status: newStatus });
    appointment.status = newStatus;
  } catch (err) {
    alert('خطا در تغییر وضعیت نوبت.');
  }
};

const handleDelete = async (appointment: Appointment) => {
  if (!confirm(`آیا از حذف نوبت «${appointment.customerName}» مطمئن هستید؟`)) return;
  try {
    await apiClient.delete(`/api/v1/booking/appointments/${appointment.id}`);
    alert('نوبت با موفقیت حذف شد.');
    await fetchAppointments(pagination.value.page);
  } catch (err) {
    alert('خطا در حذف نوبت.');
  }
};

const handleCreateBooking = async () => {
  if (!newBooking.value.date || !newBooking.value.time) {
    alert('لطفاً تاریخ و ساعت نوبت را وارد کنید.');
    return;
  }

  isSubmitting.value = true;
  try {
    await apiClient.post('/api/v1/booking/appointments', {
      ...newBooking.value,
      date: normalizeShamsiDate(newBooking.value.date),
      assistantId: selectedAssistantId.value
    });
    alert('نوبت جدید با موفقیت ثبت شد.');
    isModalOpen.value = false;
    newBooking.value = {
      customerName: '',
      customerPhone: '',
      serviceName: bookingConfig.value.serviceName,
      date: '',
      time: '',
      notes: ''
    };
    await fetchAppointments(1);
  } catch (err: any) {
    alert('خطا در ثبت نوبت.');
  } finally {
    isSubmitting.value = false;
  }
};

// 🌟 ۳. ساخت تقویم شمسی ۳۰ روزه استاندارد با پدینگ دو رقمی
const calendarDays = computed(() => {
  const days = [];
  const today = new Date();

  // فرمت‌دهنده استاندارد با تضمین ماه و روز ۲ رقمی (2-digit)
  const dFormatter = new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  for (let i = -2; i < 28; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    
    // تاریخ استاندارد مانند 1403/07/05
    const dateStr = normalizeShamsiDate(dFormatter.format(d));
    const dayName = d.toLocaleDateString('fa-IR', { weekday: 'short' });
    const dayNum = d.toLocaleDateString('fa-IR-u-nu-latn', { day: 'numeric' });
    const isToday = i === 0;
    
    // مقایسه دقیق با استفاده از تاریخ نرمال‌شده
    const count = appointments.value.filter(a => {
      if (!a.date) return false;
      return normalizeShamsiDate(a.date) === dateStr;
    }).length;

    days.push({
      fullDate: dateStr,
      dayName,
      dayNum,
      isToday,
      count
    });
  }
  return days;
});

const getDayCardClass = (day: any) => {
  if (selectedDateFilter.value === day.fullDate) {
    return 'bg-purple-600 text-white border-purple-600 shadow-md scale-105';
  }
  if (day.isToday) {
    return 'bg-purple-50 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800 text-purple-600 dark:text-purple-300';
  }
  return 'bg-slate-50 dark:bg-slate-800/60 border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-purple-300';
};

const getWeekdayBtnClass = (day: string) => {
  return bookingConfig.value.workingDays.includes(day)
    ? 'bg-purple-600 text-white shadow-sm'
    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700';
};

const getStatusBadge = (status: string) => {
  switch (status) {
    case 'confirmed':
      return { label: 'تایید شده', class: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' };
    case 'pending':
      return { label: 'در انتظار', class: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' };
    case 'cancelled':
      return { label: 'لغو شده', class: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' };
    default:
      return { label: status || 'نامشخص', class: 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700' };
  }
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right pb-12">
    
    <!-- هدر صفحه -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
          <Calendar class="w-5 h-5" />
        </div>
        <div>
          <h2 class="text-sm font-bold text-slate-800 dark:text-white">سامانه رزرواسیون و تقویم نوبت‌دهی صوتی</h2>
          <p class="text-[11px] text-slate-500 mt-0.5">مدیریت ساعت‌های کاری، اتصال دستیارها و تقویم نوبت‌های رزرو شده</p>
        </div>
      </div>

      <div class="flex items-center gap-2.5">
        <button
          @click="loadAllData"
          class="p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-300 transition"
          title="تازه‌سازی لیست"
        >
          <RefreshCw class="w-4 h-4" />
        </button>

        <button
          v-if="hasLicense && !isLoading"
          @click="isModalOpen = true"
          class="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-2 shadow-md transition"
        >
          <Plus class="w-4 h-4" />
          <span>افزودن نوبت دستی</span>
        </button>
      </div>
    </div>

    <!-- 🌟 ردیف دو باکس اصلی بالا: باکس ۱ (اتصال دستیار) + باکس ۲ (تنظیم ساعت‌های کاری) -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      
      <!-- 📦 باکس اول: اتصال دستیار و وضعیت لایسنس افزونه -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-4">
        
        <div class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-center gap-2">
            <Bot class="w-4 h-4 text-purple-500" />
            <h3 class="text-xs font-bold text-slate-800 dark:text-white">۱. انتخاب دستیار و لایسنس</h3>
          </div>
          <span :class="['px-2 py-0.5 rounded-md text-[10px] font-bold', hasLicense ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500']">
            {{ hasLicense ? 'لایسنس فعال' : 'فاقد لایسنس' }}
          </span>
        </div>

        <div class="flex flex-col gap-3">
          <div class="flex flex-col gap-1.5">
            <label class="text-[11px] font-bold text-slate-600 dark:text-slate-300">دستیار صوتی متصل:</label>
            <select
              v-model="selectedAssistantId"
              class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
            >
              <option v-for="ast in userAssistants" :key="ast.id" :value="ast.id">{{ ast.name }}</option>
            </select>
          </div>

          <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex flex-col gap-1.5 text-xs">
            <div class="flex items-center justify-between text-slate-500">
              <span>شناسه :</span>
              <span class="font-mono font-bold text-slate-700 dark:text-slate-200">{{ currentAssistant?.dograhAgentId || '-' }}</span>
            </div>
            <div class="flex items-center justify-between text-slate-500">
              <span>انقضای اشتراک:</span>
              <span class="font-medium text-slate-700 dark:text-slate-200">
                {{ licenseExpiresAt ? new Date(licenseExpiresAt).toLocaleDateString('fa-IR') : 'فاقد اشتراک' }}
              </span>
            </div>
          </div>
        </div>

        <router-link
          v-if="!hasLicense"
          to="/tools"
          class="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition mt-2"
        >
          <ShoppingBag class="w-4 h-4" />
          <span>خرید لایسنس برای {{ currentAssistant?.name }}</span>
        </router-link>

        <div v-else class="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 bg-emerald-500/5 p-2.5 rounded-xl">
          <Check class="w-4 h-4" />
          <span>رزرو صوتی برای این دستیار فعال و در حال پردازش است.</span>
        </div>

      </div>

      <!-- 📦 باکس دوم: تنظیم ساعت‌ها و روزهای کاری -->
      <div class="lg:col-span-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-4">
        
        <div class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-center gap-2">
            <Settings class="w-4 h-4 text-purple-500" />
            <h3 class="text-xs font-bold text-slate-800 dark:text-white">۲. تنظیم روزها و ساعت‌های کاری خالی (Availability)</h3>
          </div>
          <span class="text-[10px] text-slate-400">هوش تلفنی بر این اساس نوبت خالی می‌دهد</span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          
          <!-- روزهای کاری هفته -->
          <div class="flex flex-col gap-2">
            <label class="font-bold text-slate-600 dark:text-slate-300">روزهای کاری هفته:</label>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="day in allWeekDays"
                :key="day"
                type="button"
                @click="toggleWorkingDay(day)"
                :class="['px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all', getWeekdayBtnClass(day)]"
              >
                {{ day }}
              </button>
            </div>
          </div>

          <!-- عنوان خدمت -->
          <div class="flex flex-col gap-1.5">
            <label class="font-bold text-slate-600 dark:text-slate-300">عنوان خدمت پیش‌فرض:</label>
            <input
              v-model="bookingConfig.serviceName"
              type="text"
              placeholder="مثال: مشاوره تخصصی طراحی"
              class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-purple-500"
            />
          </div>

          <!-- اسلات‌های تایم خالی -->
          <div class="md:col-span-2 flex flex-col gap-2">
            <label class="font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between">
              <span>ساعت‌های نوبت‌دهی در هر روز:</span>
              <span class="text-[10px] text-slate-400 font-normal">ساعت را بنویسید و دکمه + را بزنید</span>
            </label>

            <!-- چیپ‌های ساعت کاری -->
            <div class="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 min-h-[48px]">
              <div
                v-for="(slot, idx) in bookingConfig.defaultSlots"
                :key="idx"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400 text-xs font-mono font-bold"
              >
                <span>{{ slot }}</span>
                <button type="button" @click="removeTimeSlot(idx)" class="hover:text-rose-500">
                  <X class="w-3 h-3" />
                </button>
              </div>

              <!-- اینپوت افزودن ساعت جدید -->
              <div class="inline-flex items-center gap-1">
                <input
                  v-model="newSlotInput"
                  @keyup.enter="addTimeSlot"
                  type="text"
                  placeholder="مثال: 19:30"
                  class="w-20 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-center focus:outline-none focus:border-purple-500"
                />
                <button
                  type="button"
                  @click="addTimeSlot"
                  class="p-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white"
                >
                  <Plus class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

        </div>

        <div class="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            @click="handleSaveConfig"
            :disabled="isSavingConfig"
            class="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-2 shadow-md transition disabled:opacity-50"
          >
            <Save class="w-4 h-4" />
            <span>{{ isSavingConfig ? 'در حال ذخیره...' : 'ذخیره تنظیمات ساعت کاری' }}</span>
          </button>
        </div>

      </div>

    </div>

    <!-- 🔒 در صورت عدم وجود لایسنس برای دستیار انتخاب‌شده -->
    <div v-if="!hasLicense && !isLoading" class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 p-10 text-center flex flex-col items-center max-w-lg mx-auto gap-4">
      <div class="w-14 h-14 rounded-2xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
        <Lock class="w-7 h-7" />
      </div>
      <h3 class="font-bold text-sm text-slate-800 dark:text-white">افزونه برای «{{ currentAssistant?.name }}» فعال نیست</h3>
      <p class="text-xs text-slate-500 leading-relaxed">
        برای مشاهده تقویم و نوبت‌های ثبت‌شده، ابتدا لایسنس افزونه رزرو را برای این دستیار فعال نمایید.
      </p>
    </div>

    <template v-else>
      
      <!-- 📅 تقویم تعاملی ۳۰ روزه شمسی -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white">
            <CalendarDays class="w-4 h-4 text-purple-500" />
            <span>تقویم نوبت‌ها (روی هر روز کلیک کنید تا نوبت‌های آن فیلتر شود):</span>
          </div>

          <button
            v-if="selectedDateFilter"
            @click="selectedDateFilter = ''"
            class="text-[11px] text-purple-600 font-bold hover:underline flex items-center gap-1"
          >
            <X class="w-3.5 h-3.5" />
            <span>نمایش همه تاریخ‌ها</span>
          </button>
        </div>

        <!-- نوار اسکرول روزهای شمسی -->
        <div class="flex items-center gap-2 overflow-x-auto pb-2 pt-1 scrollbar-thin">
          <button
            v-for="(day, idx) in calendarDays"
            :key="idx"
            type="button"
            @click="selectedDateFilter = selectedDateFilter === day.fullDate ? '' : day.fullDate"
            :class="['flex flex-col items-center justify-center min-w-[58px] p-2.5 rounded-xl border transition-all relative', getDayCardClass(day)]"
          >
            <span class="text-[10px] opacity-75">{{ day.dayName }}</span>
            <span class="text-sm font-bold font-mono my-0.5">{{ day.dayNum }}</span>
            
            <!-- نقطه نشانگر وجود نوبت در این روز -->
            <div v-if="day.count > 0" class="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5"></div>
            <div v-else class="w-1.5 h-1.5"></div>
          </button>
        </div>
      </div>

      <!-- نوار سرچ و فیلتر وضعیت جدول نوبت‌ها -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        
        <div class="relative w-full md:w-72">
          <input
            v-model="search"
            type="text"
            placeholder="جستجوی نام یا شماره مشتری..."
            class="w-full px-4 py-2.5 pl-10 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 transition"
          />
          <Search class="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        </div>

        <div class="flex items-center gap-3 w-full md:w-auto">
          <div class="flex items-center gap-2 text-xs text-slate-500">
            <Filter class="w-4 h-4 text-purple-500" />
            <span>وضعیت:</span>
          </div>
          <select
            v-model="statusFilter"
            class="px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="confirmed">تایید شده (Confirmed)</option>
            <option value="pending">در انتظار (Pending)</option>
            <option value="cancelled">لغو شده (Cancelled)</option>
          </select>
        </div>

      </div>

      <!-- جدول نوبت‌های اختصاصی -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th class="p-4">نام مشتری</th>
                <th class="p-4">شماره همراه</th>
                <th class="p-4">نوع خدمت</th>
                <th class="p-4">تاریخ نوبت</th>
                <th class="p-4">ساعت نوبت</th>
                <th class="p-4">وضعیت</th>
                <th class="p-4 text-left">عملیات</th>
              </tr>
            </thead>

            <!-- لودینگ اسکلتی -->
            <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="i in 5" :key="'skel-bk-' + i" class="animate-pulse">
                <td class="p-4"><Skeleton width="100px" height="16px" /></td>
                <td class="p-4"><Skeleton width="110px" height="16px" /></td>
                <td class="p-4"><Skeleton width="90px" height="16px" /></td>
                <td class="p-4"><Skeleton width="80px" height="16px" /></td>
                <td class="p-4"><Skeleton width="60px" height="16px" /></td>
                <td class="p-4"><Skeleton width="70px" height="16px" /></td>
                <td class="p-4 text-left"><Skeleton width="60px" height="24px" className="mr-auto" /></td>
              </tr>
            </tbody>

            <!-- خالی بودن لیست -->
            <tbody v-else-if="!appointments || appointments.length === 0" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr>
                <td colspan="7" class="p-10 text-center text-slate-400 font-medium">
                  هیچ نوبتی برای دستیار «{{ currentAssistant?.name }}» در این تاریخ یافت نشد.
                </td>
              </tr>
            </tbody>

            <!-- رندر دیتای واقعی نوبت‌ها -->
            <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="appt in appointments" :key="appt.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
                <td class="p-4 font-bold text-slate-800 dark:text-slate-100">
                  <div class="flex items-center gap-2">
                    <div class="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-500 flex items-center justify-center">
                      <User class="w-4 h-4" />
                    </div>
                    <span>{{ appt.customerName }}</span>
                  </div>
                </td>
                <td class="p-4 font-mono font-bold text-slate-700 dark:text-slate-300">{{ appt.customerPhone }}</td>
                <td class="p-4 text-slate-600 dark:text-slate-300 font-medium">{{ appt.serviceName }}</td>
                <td class="p-4 font-bold text-purple-600 dark:text-purple-400">
                  <div class="flex items-center gap-1">
                    <Calendar class="w-3.5 h-3.5" />
                    <span>{{ appt.date }}</span>
                  </div>
                </td>
                <td class="p-4 font-bold text-slate-700 dark:text-slate-200">
                  <div class="flex items-center gap-1">
                    <Clock class="w-3.5 h-3.5 text-slate-400" />
                    <span>{{ appt.time }}</span>
                  </div>
                </td>
                <td class="p-4">
                  <span :class="['px-2.5 py-0.5 rounded-lg text-[10px] font-bold border', getStatusBadge(appt.status).class]">
                    {{ getStatusBadge(appt.status).label }}
                  </span>
                </td>
                <td class="p-4 text-left flex items-center justify-end gap-1.5">
                  <button
                    v-if="appt.status !== 'confirmed'"
                    @click="handleStatusChange(appt, 'confirmed')"
                    class="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                    title="تایید نوبت"
                  >
                    <CheckCircle2 class="w-4 h-4" />
                  </button>

                  <button
                    v-if="appt.status !== 'cancelled'"
                    @click="handleStatusChange(appt, 'cancelled')"
                    class="p-1.5 rounded-lg text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition"
                    title="لغو نوبت"
                  >
                    <XCircle class="w-4 h-4" />
                  </button>

                  <button
                    @click="handleDelete(appt)"
                    class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                    title="حذف نوبت"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </td>
              </tr>
            </tbody>

          </table>
        </div>
      </div>

      <!-- صفحه‌بندی -->
      <div v-if="appointments && appointments.length > 0" class="flex items-center justify-between px-4 py-3 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm text-xs">
        <span class="text-slate-500">
          صفحه {{ pagination.page }} از {{ pagination.totalPages }} (مجموع نوبت‌ها: {{ pagination.total }})
        </span>
        <div class="flex items-center gap-2">
          <button
            @click="fetchAppointments(pagination.page - 1)"
            :disabled="pagination.page <= 1"
            class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <ChevronRight class="w-4 h-4" />
          </button>
          <button
            @click="fetchAppointments(pagination.page + 1)"
            :disabled="pagination.page >= pagination.totalPages"
            class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <ChevronLeft class="w-4 h-4" />
          </button>
        </div>
      </div>

    </template>

    <!-- مدال ثبت دستی نوبت -->
    <div v-if="isModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4">
        
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2">
            <Calendar class="w-5 h-5 text-purple-600" />
            <h3 class="font-bold text-slate-800 dark:text-white text-sm">ثبت نوبت دستی برای «{{ currentAssistant?.name }}»</h3>
          </div>
          <button @click="isModalOpen = false" class="text-slate-400 hover:text-slate-600">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="flex flex-col gap-3 text-right text-xs">
          
          <div class="grid grid-cols-2 gap-2">
            <div class="flex flex-col gap-1.5">
              <label class="font-semibold text-slate-600 dark:text-slate-300">نام مشتری:</label>
              <input
                v-model="newBooking.customerName"
                type="text"
                placeholder="مثال: علی رضایی"
                class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-purple-600"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label class="font-semibold text-slate-600 dark:text-slate-300">شماره همراه:</label>
              <input
                v-model="newBooking.customerPhone"
                type="text"
                placeholder="0912..."
                class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs focus:outline-none focus:border-purple-600"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div class="flex flex-col gap-1.5">
              <label class="font-semibold text-slate-600 dark:text-slate-300">تاریخ نوبت:</label>
              <input
                v-model="newBooking.date"
                type="text"
                placeholder="مثال: ۱۴۰۵/۰۶/۱۵"
                class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-purple-600"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label class="font-semibold text-slate-600 dark:text-slate-300">ساعت نوبت:</label>
              <input
                v-model="newBooking.time"
                type="text"
                placeholder="مثال: ۱۷:۰۰"
                class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-purple-600"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="font-semibold text-slate-600 dark:text-slate-300">یادداشت / توضیحات:</label>
            <input
              v-model="newBooking.notes"
              type="text"
              placeholder="توضیحات اختیاری..."
              class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-purple-600"
            />
          </div>

        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <button
            @click="isModalOpen = false"
            class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold transition"
          >
            انصراف
          </button>
          <button
            @click="handleCreateBooking"
            :disabled="isSubmitting"
            class="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold flex items-center gap-1 shadow-md transition disabled:opacity-50"
          >
            <span>ثبت نوبت</span>
          </button>
        </div>

      </div>
    </div>

  </div>
</template>