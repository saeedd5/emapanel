<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue';
import { ShoppingBag, Calendar, BookUser, Store, Zap, CheckCircle2, Lock, Loader2, X } from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import { useBillingStore } from '@/stores/billing.store';
import type { Addon, Subscription, InvoiceData } from '@/types';

const billingStore = useBillingStore();

const addons = ref<Addon[]>([]);
const assistants = ref<any[]>([]);
const selectedAssistantId = ref<string>('');
const subscriptions = ref<Subscription[]>([]);
const isLoading = ref<boolean>(true);

// استیت‌های خرید و پرداخت
const activeAddon = ref<Addon | null>(null);
const invoice = ref<InvoiceData | null>(null);
const isPurchaseModalOpen = ref<boolean>(false);
const isSubmitting = ref<boolean>(false);

const getAddonIcon = (iconName: string) => {
  if (iconName === 'ShoppingBag') return ShoppingBag;
  if (iconName === 'Calendar') return Calendar;
  return BookUser;
};

// دریافت لیست کاتالوگ افزونه‌ها
const loadMarketplace = async () => {
  isLoading.value = true;
  try {
    const addonsRes = await apiClient.get('/api/v1/billing/addons');
    addons.value = Array.isArray(addonsRes.data?.data) ? addonsRes.data.data : [];

    const assistantsRes = await apiClient.get('/api/v1/assistants');
    assistants.value = Array.isArray(assistantsRes.data?.data) ? assistantsRes.data.data : [];

    if (assistants.value.length > 0) {
      selectedAssistantId.value = assistants.value[0].id;
    }
  } catch (err) {
    console.error(err);
  } finally {
    isLoading.value = false;
  }
};

// دریافت وضعیت اشتراک‌های دستیار انتخاب شده
const fetchSubscriptions = async () => {
  if (!selectedAssistantId.value) return;
  try {
    const res = await apiClient.get(`/api/v1/billing/subscriptions/${selectedAssistantId.value}`);
    subscriptions.value = Array.isArray(res.data?.data) ? res.data.data : [];
  } catch {
    subscriptions.value = [];
  }
};

onMounted(async () => {
  await loadMarketplace();
  await fetchSubscriptions();
});

watch(selectedAssistantId, fetchSubscriptions);

// پیدا کردن اشتراک فعال برای یک افزونه خاص
const getSubscriptionForAddon = (slug: string) => {
  return subscriptions.value.find(s => s.addonSlug === slug && !s.isExpired);
};

// مرحله ۱: ایجاد فاکتور خرید
const initiatePurchase = async (addon: Addon) => {
  if (!selectedAssistantId.value) {
    alert('لطفاً ابتدا یک دستیار صوتی انتخاب کنید.');
    return;
  }
  activeAddon.value = addon;
  isSubmitting.value = true;
  try {
    const res = await apiClient.post('/api/v1/billing/purchase', {
      assistantId: selectedAssistantId.value,
      addonSlug: addon.slug,
      isMock: true
    });
    invoice.value = res.data?.data || null;
    isPurchaseModalOpen.value = true;
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در ایجاد فاکتور خرید.');
  } finally {
    isSubmitting.value = false;
  }
};

// مرحله ۲: شبیه‌ساز پرداخت موفق تستی
const handleSimulatePayment = async () => {
  if (!invoice.value?.invoiceId) return;
  isSubmitting.value = true;
  try {
    await apiClient.post('/api/v1/billing/simulate-success', {
      invoiceId: invoice.value.invoiceId
    });
    alert('پرداخت آزمایشی موفقیت‌آمیز بود! افزونه فعال شد.');
    isPurchaseModalOpen.value = false;
    
    // رفرش داده‌ها و قفل‌گشایی سایدبار
    await fetchSubscriptions();
    await billingStore.fetchGlobalSubscriptions();
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در شبیه‌سازی پرداخت.');
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right">
    
    <!-- بخش بالایی: هدر و انتخاب دستیار -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center">
          <Store class="w-5 h-5" />
        </div>
        <div>
          <h2 class="text-base font-bold text-slate-800 dark:text-white">ابزارها و فروشگاه افزونه‌ها</h2>
          <p class="text-xs text-slate-500 mt-0.5">افزایش قابلیت‌های هوش مصنوعی با فعال‌سازی افزونه‌های تخصصی</p>
        </div>
      </div>

      <!-- انتخاب دستیار صوتی هدف -->
      <div class="flex items-center gap-3 w-full md:w-auto">
        <label class="text-xs font-bold text-slate-600 dark:text-slate-300 flex-shrink-0">انتخاب دستیار صوتی هدف:</label>
        <select
          v-model="selectedAssistantId"
          class="px-4 py-2 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-brand w-full md:w-60"
        >
          <option v-for="ast in assistants" :key="ast.id" :value="ast.id">{{ ast.name }}</option>
        </select>
      </div>
    </div>

    <!-- بدنه مارکت‌پلیس -->
    <div v-if="isLoading" class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div v-for="i in 3" :key="i" class="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col gap-4 animate-pulse">
        <div class="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-800"></div>
        <div class="h-6 bg-slate-200 dark:bg-slate-800 rounded w-2/3"></div>
        <div class="h-12 bg-slate-200 dark:bg-slate-800 rounded"></div>
        <div class="h-10 bg-slate-200 dark:bg-slate-800 rounded mt-4"></div>
      </div>
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div
        v-for="addon in addons"
        :key="addon.id"
        class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-5 relative overflow-hidden"
      >
        <div class="flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <div class="w-12 h-12 rounded-xl bg-brand/10 text-brand flex items-center justify-center">
              <component :is="getAddonIcon(addon.icon)" class="w-6 h-6" />
            </div>
            
            <span
              v-if="getSubscriptionForAddon(addon.slug)"
              class="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 text-[10px] font-bold flex items-center gap-1"
            >
              <span>اشتراک فعال</span>
            </span>
            <span
              v-else
              class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-bold flex items-center gap-1"
            >
              <span>غیرفعال</span>
            </span>
          </div>

          <h3 class="font-bold text-sm text-slate-800 dark:text-white mt-1">{{ addon.title }}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{{ addon.description }}</p>
        </div>

        <div class="flex flex-col gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div class="flex justify-between items-center text-xs">
            <span class="text-slate-400">قیمت لایسنس سالانه:</span>
            <span class="font-bold text-slate-800 dark:text-white">{{ addon.priceYearly.toLocaleString('fa-IR') }} تومان</span>
          </div>

          <template v-if="getSubscriptionForAddon(addon.slug)">
            <div class="p-2.5 bg-emerald-500/5 border border-emerald-500/20 text-emerald-600 rounded-xl text-[10px] text-center">
              اعتبار تا: {{ new Date(getSubscriptionForAddon(addon.slug)!.expiresAt).toLocaleDateString('fa-IR') }}
            </div>
          </template>

          <button
            v-else
            @click="initiatePurchase(addon)"
            :disabled="isSubmitting"
            class="w-full py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
            <span>خرید اشتراک سالانه</span>
          </button>
        </div>
      </div>
    </div>

    <!-- مدال پیش‌فاکتور -->
    <div v-if="isPurchaseModalOpen && invoice && activeAddon" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-5">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2">
            <Store class="w-5 h-5 text-brand" />
            <h3 class="font-bold text-slate-800 dark:text-white text-base">پیش‌فاکتور خرید لایسنس</h3>
          </div>
          <button @click="isPurchaseModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="flex flex-col gap-3.5 text-xs bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl">
          <div class="flex justify-between">
            <span class="text-slate-400">افزونه انتخابی:</span>
            <span class="font-bold text-slate-800 dark:text-white">{{ activeAddon.title }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-400">مبلغ کل فاکتور:</span>
            <span class="font-bold text-slate-800 dark:text-white">{{ activeAddon.priceYearly.toLocaleString('fa-IR') }} تومان</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-400">دستیار صوتی هدف:</span>
            <span class="font-bold text-brand">{{ assistants.find(a => a.id === selectedAssistantId)?.name }}</span>
          </div>
        </div>

        <div class="flex flex-col gap-2.5">
          <button disabled class="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-xl text-xs font-bold cursor-not-allowed flex items-center justify-center gap-2">
            <span>پرداخت آنلاین با درگاه شتاب (غیرفعال)</span>
          </button>

          <button
            @click="handleSimulatePayment"
            :disabled="isSubmitting"
            class="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <span>⚡ تست پرداخت فوری (شبیه‌ساز تست لایسنس)</span>
          </button>
        </div>
      </div>
    </div>

  </div>
</template>
