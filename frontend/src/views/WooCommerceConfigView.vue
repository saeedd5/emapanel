<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ShoppingBag, Loader2, Check, ExternalLink, RefreshCw } from 'lucide-vue-next';
import { apiClient } from '@/api/client';

const isLoading = ref<boolean>(true);
const isSubmitting = ref<boolean>(false);
const assistants = ref<any[]>([]);
const selectedAssistantId = ref<string>('');

const siteUrl = ref('');
const consumerKey = ref('');
const consumerSecret = ref('');
const statusMsg = ref('');
const errorMsg = ref('');
const isActive = ref(false);

const loadConfig = async () => {
  isLoading.value = true;
  try {
    const res = await apiClient.get('/api/v1/assistants');
    assistants.value = Array.isArray(res.data?.data) ? res.data.data : [];
    if (assistants.value.length > 0) {
      selectedAssistantId.value = assistants.value[0].id;
      await checkStatus();
    }
  } catch {
    assistants.value = [];
  } finally {
    isLoading.value = false;
  }
};




const checkStatus = async () => {
  if (!selectedAssistantId.value) return;
  isLoading.value = true;
  try {
    const res = await apiClient.get(`/api/v1/assistant-plugins/assistant/${selectedAssistantId.value}`);
    const plugins = res.data?.data;
    const woo = Array.isArray(plugins) ? plugins.find(p => p.pluginSlug === 'woocommerce') : null;
    isActive.value = !!(woo && woo.isActive);
  } catch {
    isActive.value = false;
  } finally {
    isLoading.value = false;
  }
};

onMounted(loadConfig);

const handleSave = async () => {
  errorMsg.value = '';
  statusMsg.value = '';
  if (!siteUrl.value.trim() || !consumerKey.value.trim() || !consumerSecret.value.trim()) {
    errorMsg.value = 'تمامی فیلدها الزامی هستند.';
    return;
  }

  isSubmitting.value = true;
  try {
    await apiClient.post(`/api/v1/assistant-plugins/assistant/${selectedAssistantId.value}/woocommerce`, {
      siteUrl: siteUrl.value.trim(),
      consumerKey: consumerKey.value.trim(),
      consumerSecret: consumerSecret.value.trim()
    });
    statusMsg.value = 'اتصال با موفقیت برقرار شد!';
    isActive.value = true;
  } catch (err: any) {
    errorMsg.value = err.response?.data?.message || 'خطا در تست اتصال به ووکامرس.';
  } finally {
    isSubmitting.value = false;
  }
};

const handleDisable = async () => {
  if (!confirm('آیا مایل به حذف اطلاعات اتصال هستید؟')) return;
  isSubmitting.value = true;
  try {
    await apiClient.delete(`/api/v1/assistant-plugins/assistant/${selectedAssistantId.value}/woocommerce`);
    statusMsg.value = 'افزونه با موفقیت غیرفعال شد.';
    isActive.value = false;
    siteUrl.value = '';
    consumerKey.value = '';
    consumerSecret.value = '';
  } catch {
    errorMsg.value = 'خطا در غیرفعال‌سازی.';
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right max-w-xl mx-auto">
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-4">
      <div class="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div class="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center">
          <ShoppingBag class="w-5 h-5" />
        </div>
        <div>
          <h2 class="text-sm font-bold text-slate-800 dark:text-white">تنظیمات اتصال به فروشگاه ووکامرس</h2>
          <p class="text-[11px] text-slate-500 mt-0.5">اتصال مستقیم دستیار صوتی به وب‌سایت جهت پاسخگویی به قیمت و موجودی</p>
        </div>
      </div>

      <!-- انتخاب دستیار صوتی مجاز -->
      <div class="flex flex-col gap-1 text-right mt-2">
        <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">دستیار صوتی هدف:</label>
        <select v-model="selectedAssistantId" @change="checkStatus" class="px-4 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-brand transition">
          <option v-for="ast in assistants" :key="ast.id" :value="ast.id">{{ ast.name }}</option>
        </select>
      </div>

      <div v-if="errorMsg" class="p-3 bg-red-50 text-red-600 rounded-xl text-xs">{{ errorMsg }}</div>
      <div v-if="statusMsg" class="p-3 bg-emerald-50 text-emerald-600 rounded-xl text-xs">{{ statusMsg }}</div>

      <div v-if="isLoading" class="py-12 flex flex-col items-center justify-center gap-3">
        <Loader2 class="w-7 h-7 text-brand animate-spin" />
        <span class="text-xs text-slate-400">در حال دریافت وضعیت...</span>
      </div>

      <template v-else>
        <div v-if="isActive" class="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-600 flex items-center justify-between">
          <span>افزونه بر روی این دستیار فعال و متصل است.</span>
          <button @click="handleDisable" :disabled="isSubmitting" class="text-xs font-bold text-rose-500 hover:underline">غیرفعال‌سازی</button>
        </div>

        <form v-else @submit.prevent="handleSave" class="flex flex-col gap-3.5">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <span>آدرس کامل سایت وردپرسی (https)</span>
              <ExternalLink class="w-3 h-3 text-slate-400" />
            </label>
            <input v-model="siteUrl" type="url" placeholder="https://example.com" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 text-xs focus:outline-none focus:border-brand transition ltr text-left" />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-xs font-semibold text-slate-500">Consumer Key (ck_...)</label>
            <input v-model="consumerKey" type="text" placeholder="ck_..." class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 text-xs focus:outline-none focus:border-brand transition ltr text-left" />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-xs font-semibold text-slate-500">Consumer Secret (cs_...)</label>
            <input v-model="consumerSecret" type="text" placeholder="cs_..." class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 text-xs focus:outline-none focus:border-brand transition ltr text-left" />
          </div>

          <button type="submit" :disabled="isSubmitting" class="w-full py-2.5 mt-2 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2">
            <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
            <span>تست اتصال و ذخیره‌سازی اطلاعات</span>
          </button>
        </form>
      </template>

    </div>
  </div>
</template>
