<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { 
  PhoneCall, Clock, CheckCircle2, Bot, BatteryCharging, 
  ShoppingBag, BookUser, Calendar, RefreshCw, 
  Sparkles, Radio, Plus, ArrowLeft, Phone, X, Download, 
  Send, Briefcase, FileText, AlertCircle, Loader2 
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/stores/auth.store';
import { useBillingStore } from '@/stores/billing.store';
import Skeleton from '@/components/common/Skeleton.vue';

interface DashboardStats {
  totalCalls: number;
  todayCalls: number;
  successfulCalls: number;
  totalDurationMinutes: number;
  successRate: string;
  minutesBalance?: number;
}

const authStore = useAuthStore();
const billingStore = useBillingStore();

const isLoading = ref<boolean>(true);
const isSyncing = ref<boolean>(false);
const stats = ref<DashboardStats>({
  totalCalls: 0,
  todayCalls: 0,
  successfulCalls: 0,
  totalDurationMinutes: 0,
  successRate: '0%',
  minutesBalance: 150.0
});
const assistantCount = ref<number>(0);
const minutesBalance = ref<number>(150);

const isPartnerModalOpen = ref<boolean>(false);
const isPartnerSubmitting = ref<boolean>(false);
const partnerSuccess = ref<boolean>(false);
const partnerName = ref<string>('');
const partnerJob = ref<string>('');
const partnerPhone = ref<string>('');
const partnerNote = ref<string>('');

const quotaPercentage = computed(() => {
  const current = minutesBalance.value;
  if (current <= 0) return 0;
  if (current >= 150) return 100;
  return Math.round((current / 150) * 100);
});

const fetchDashboardData = async () => {
  isLoading.value = true;
  try {
    const [statsRes, assistantsRes] = await Promise.all([
      apiClient.get('/api/v1/reports/dashboard-stats'),
      apiClient.get('/api/v1/assistants'),
      billingStore.fetchGlobalSubscriptions()
    ]);

    if (statsRes.data?.data) {
      stats.value = statsRes.data.data;
      if (statsRes.data.data.minutesBalance !== undefined) {
        minutesBalance.value = Math.max(0, Number(statsRes.data.data.minutesBalance.toFixed(1)));
      }
    }

    const astData = assistantsRes.data?.data;
    assistantCount.value = Array.isArray(astData) ? astData.length : 0;
  } catch (err) {
    console.error('Error fetching dashboard data:', err);
  } finally {
    isLoading.value = false;
  }
};

onMounted(async () => {
  try {
    await apiClient.post('/api/v1/telephony/sync');
  } catch (e) {}
  await fetchDashboardData();
});

const handleManualSync = async () => {
  isSyncing.value = true;
  try {
    await apiClient.post('/api/v1/telephony/sync');
    await fetchDashboardData();
  } catch (err: any) {
    alert('خطا در به‌روزرسانی.');
  } finally {
    isSyncing.value = false;
  }
};

// ثبت فرم پارتنرشیپ به صورت امن و async
const handlePartnerSubmit = async () => {
  if (!partnerName.value.trim() || !partnerPhone.value.trim()) {
    alert('لطفاً نام و شماره موبایل خود را وارد کنید.');
    return;
  }

  isPartnerSubmitting.value = true;
  try {
    await apiClient.post('/api/v1/partner-requests', {
      name: partnerName.value.trim(),
      job: partnerJob.value.trim(),
      phone: partnerPhone.value.trim(),
      note: partnerNote.value.trim()
    });
    await apiClient.post('/api/v1/monitoring/track-pdf-download');
  } catch (e) {
    // در صورت آفلاین بودن بک‌اند ارور نمایش داده نشود
  } finally {
    isPartnerSubmitting.value = false;
    partnerSuccess.value = true;
    triggerPdfDownload();
  }
};

const triggerPdfDownload = () => {
  const link = document.createElement('a');
  link.href = '/partnership-catalog.pdf';
  link.download = 'کاتالوگ_نمایندگی_اماپنل.pdf';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const closePartnerModal = () => {
  isPartnerModalOpen.value = false;
  partnerSuccess.value = false;
};
</script>

<template>
  <div class="flex flex-col gap-5 text-right pb-6">
    
    <div class="flex items-center justify-between px-1">
      <div>
        <h2 class="text-base font-bold text-slate-800 dark:text-white">نمای کلی داشبورد</h2>
        <p class="text-xs text-slate-500">پایش لحظه‌ای مکالمات و زیرساخت هوش مصنوعی</p>
      </div>

      <button
        @click="handleManualSync"
        :disabled="isSyncing"
        class="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-2 shadow-sm hover:border-brand transition disabled:opacity-50"
      >
        <RefreshCw :class="['w-3.5 h-3.5 text-brand', isSyncing ? 'animate-spin' : '']" />
        <span>به‌روزرسانی تماس‌ها</span>
      </button>
    </div>

    <!-- ردیف ۴ کارت کلیدی -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-slate-500 dark:text-slate-400">باقیمانده شارژ مکالمه</span>
          <div class="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <BatteryCharging class="w-4 h-4" />
          </div>
        </div>
        <div v-if="isLoading" class="my-2"><Skeleton width="100px" height="24px" /></div>
        <div v-else class="my-1">
          <div class="flex items-baseline gap-1.5">
            <span class="text-2xl font-black text-slate-800 dark:text-white">{{ minutesBalance }}</span>
            <span class="text-xs font-bold text-slate-400">دقیقه</span>
          </div>
          <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full mt-2 overflow-hidden">
            <div class="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all duration-500" :style="{ width: `${quotaPercentage}%` }"></div>
          </div>
        </div>
        <div class="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-slate-800/60">
          <span class="text-slate-400">از ۱۵۰ دقیقه اولیه</span>
          <router-link to="/tools" class="text-brand font-bold hover:underline">خرید شارژ +</router-link>
        </div>
      </div>

      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-slate-500 dark:text-slate-400">کل تماس‌های دریافتی</span>
          <div class="w-9 h-9 rounded-xl bg-brand/10 text-brand flex items-center justify-center"><PhoneCall class="w-4 h-4" /></div>
        </div>
        <div v-if="isLoading" class="my-2"><Skeleton width="80px" height="24px" /></div>
        <div v-else class="my-1 flex items-baseline gap-1.5"><span class="text-2xl font-black text-slate-800 dark:text-white">{{ stats.totalCalls }}</span><span class="text-xs font-bold text-slate-400">تماس</span></div>
        <div class="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-slate-800/60"><span class="text-slate-400">تماس‌های امروز:</span><span class="px-2 py-0.5 rounded-md bg-brand/10 text-brand font-bold">{{ stats.todayCalls }} تماس</span></div>
      </div>

      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-slate-500 dark:text-slate-400">نرخ مکالمات موفق</span>
          <div class="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center"><CheckCircle2 class="w-4 h-4" /></div>
        </div>
        <div v-if="isLoading" class="my-2"><Skeleton width="70px" height="24px" /></div>
        <div v-else class="my-1 flex items-baseline gap-1.5"><span class="text-2xl font-black text-slate-800 dark:text-white">{{ stats.successRate }}</span><span class="text-xs font-bold text-emerald-500">پاسخ‌دهی</span></div>
        <div class="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-slate-800/60"><span class="text-slate-400">موفق:</span><span class="font-bold text-emerald-600 dark:text-emerald-400">{{ stats.successfulCalls }} مکالمه</span></div>
      </div>

      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-slate-500 dark:text-slate-400">دستیارهای صوتی شما</span>
          <div class="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center"><Bot class="w-4 h-4" /></div>
        </div>
        <div v-if="isLoading" class="my-2"><Skeleton width="60px" height="24px" /></div>
        <div v-else class="my-1 flex items-baseline gap-1.5"><span class="text-2xl font-black text-slate-800 dark:text-white">{{ assistantCount }}</span><span class="text-xs font-bold text-slate-400">ربات فعال</span></div>
        <div class="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-slate-800/60"><span class="text-slate-400">کل تایم مکالمه:</span><span class="font-bold text-purple-600 dark:text-purple-400">{{ stats.totalDurationMinutes }} دقیقه</span></div>
      </div>
    </div>

    <!-- مانیتورینگ کامپکت افزونه‌ها -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md px-4 py-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
      <div class="flex items-center gap-2"><div class="w-2 h-2 rounded-full bg-brand animate-ping"></div><span class="text-xs font-bold text-slate-700 dark:text-slate-200">وضعیت اتصالات و ابزارها:</span></div>
      <div class="flex flex-wrap items-center gap-2.5">
        <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
          <ShoppingBag class="w-3 h-3 text-brand" /><span class="text-slate-600 dark:text-slate-300">ووکامرس</span>
          <span :class="['w-1.5 h-1.5 rounded-full mr-0.5', billingStore.hasWooCommerce ? 'bg-emerald-500' : 'bg-slate-400']"></span>
        </div>
        <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
          <Calendar class="w-3 h-3 text-amber-500" /><span class="text-slate-600 dark:text-slate-300">نوبت‌دهی</span>
          <span :class="['w-1.5 h-1.5 rounded-full mr-0.5', billingStore.hasBooking ? 'bg-emerald-500' : 'bg-slate-400']"></span>
        </div>
        <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
          <BookUser class="w-3 h-3 text-purple-500" /><span class="text-slate-600 dark:text-slate-300">مخاطبین</span>
          <span :class="['w-1.5 h-1.5 rounded-full mr-0.5', billingStore.hasContacts ? 'bg-emerald-500' : 'bg-slate-400']"></span>
        </div>
      </div>
      <router-link to="/tools" class="text-xs text-brand hover:underline font-semibold flex items-center gap-1"><span>فروشگاه ابزارها</span><ArrowLeft class="w-3 h-3" /></router-link>
    </div>

    <!-- دو باکس فشرده پایین -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 flex flex-col justify-between gap-4">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-center gap-2.5"><div class="w-8 h-8 rounded-xl bg-brand/10 text-brand flex items-center justify-center"><Sparkles class="w-4 h-4" /></div><div><h3 class="font-bold text-xs text-slate-800 dark:text-white">همکاری در فروش و نمایندگی</h3><p class="text-[10px] text-slate-400">کسب درآمد مستمر از معرفی دستیار صوتی به کسب‌وکارها</p></div></div>
          <span class="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 text-[10px] font-bold">تا ۴۰٪ پورسانت</span>
        </div>
        <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">با معرفی پلتفرم هوش مصنوعی به شرکت‌ها، فروشگاه‌ها و پزشکان، سود مادام‌العمر دریافت کنید. تسویه منظم هفتگی و پنل اختصاصی همکاران.</p>
        <div class="flex items-center justify-between pt-1">
          <button @click="isPartnerModalOpen = true" class="px-4 py-2 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold flex items-center gap-1.5"><span>دریافت پنل نمایندگی</span><ArrowLeft class="w-3.5 h-3.5" /></button>
          <span class="text-[10px] text-slate-400">دانلود آنی کاتالوگ شرایط</span>
        </div>
      </div>

      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 flex flex-col justify-between gap-4">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-center gap-2.5"><div class="w-8 h-8 rounded-xl bg-brand/10 text-brand flex items-center justify-center"><Radio class="w-4 h-4" /></div><div><h3 class="font-bold text-xs text-slate-800 dark:text-white">خطوط تلفنی ابری و ترانک‌ها</h3><p class="text-[10px] text-slate-400">پاسخگویی به تماس‌های ورودی تلفنی با هوش مصنوعی</p></div></div>
        </div>
        <div class="flex items-center justify-center gap-2.5 py-1 text-center">
          <div class="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center flex-shrink-0"><PhoneCall class="w-3.5 h-3.5" /></div>
          <span class="text-xs font-bold text-slate-700 dark:text-slate-200">خطی فعال نیست!</span>
          <span class="text-[11px] text-slate-400">جهت اتصال خط شخصی یا خرید شماره اینترنتی اقدام کنید.</span>
        </div>
        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <router-link to="/phone-numbers" class="py-2 px-3 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5"><Plus class="w-3.5 h-3.5" /><span>خرید خط تلفن</span></router-link>
          <router-link to="/phone-numbers" class="py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5"><Radio class="w-3.5 h-3.5 text-brand" /><span>اتصال به هوش</span></router-link>
        </div>
      </div>
    </div>

    <!-- مدال پارتنرشیپ -->
    <div v-if="isPartnerModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 text-right">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2"><Sparkles class="w-5 h-5 text-brand" /><h3 class="font-bold text-slate-800 dark:text-white text-base">درخواست پنل نمایندگی</h3></div>
          <button @click="closePartnerModal" class="text-slate-400 hover:text-slate-600 p-1"><X class="w-5 h-5" /></button>
        </div>
        <div v-if="partnerSuccess" class="py-4 flex flex-col items-center justify-center text-center gap-3">
          <div class="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><CheckCircle2 class="w-6 h-6" /></div>
          <h4 class="text-sm font-bold text-slate-800 dark:text-white">درخواست شما ثبت شد!</h4>
          <p class="text-xs text-slate-500 max-w-xs leading-relaxed">دانلود کاتالوگ به صورت خودکار آغاز شد. کارشناسان ما به زودی با شما تماس خواهند گرفت.</p>
          <button @click="triggerPdfDownload" class="mt-2 px-4 py-2.5 bg-brand text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md"><Download class="w-4 h-4" /><span>دانلود مجدد کاتالوگ (PDF)</span></button>
        </div>
        <form v-else @submit.prevent="handlePartnerSubmit" class="flex flex-col gap-3">
          <div class="flex flex-col gap-1"><label class="text-xs font-semibold">نام و نام خانوادگی *</label><input v-model="partnerName" type="text" required placeholder="مثلاً: محمد کریمی" class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand" /></div>
          <div class="flex flex-col gap-1"><label class="text-xs font-semibold">شغل و حوزه فعالیت *</label><input v-model="partnerJob" type="text" required placeholder="مثلاً: طراح وب‌سایت" class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand" /></div>
          <div class="flex flex-col gap-1"><label class="text-xs font-semibold">شماره موبایل *</label><input v-model="partnerPhone" type="text" required maxlength="11" placeholder="09xxxxxxxxx" class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand ltr text-left" /></div>
          <div class="flex flex-col gap-1"><label class="text-xs font-semibold">توضیحات</label><textarea v-model="partnerNote" rows="2" placeholder="توضیحات اختیاری..." class="w-full px-3 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand"></textarea></div>
          <button type="submit" :disabled="isPartnerSubmitting" class="w-full py-2.5 mt-1 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2"><Loader2 v-if="isPartnerSubmitting" class="w-4 h-4 animate-spin" /><Send v-else class="w-4 h-4" /><span>ارسال درخواست و دانلود کاتالوگ</span></button>
        </form>
      </div>
    </div>

  </div>
</template>
