<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { 
  ShoppingBag, Loader2, Check, ExternalLink, Download, 
  Bot, BookOpen, Globe, Key, ShieldCheck 
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';

const isLoading = ref<boolean>(true);
const isSubmitting = ref<boolean>(false);
const assistants = ref<any[]>([]);
const selectedAssistantId = ref<string>('');

// نوع اتصال: افزونه یا کلیدهای REST API
const connectionType = ref<'plugin' | 'api_keys'>('plugin');

const siteUrl = ref('');
const connectedSiteUrl = ref(''); // 👈 آدرس وب‌سایت متصل‌شده فعلی
const pluginToken = ref('');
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
  errorMsg.value = '';
  statusMsg.value = '';

  try {
    const res = await apiClient.get(`/api/v1/assistant-plugins/assistant/${selectedAssistantId.value}`);
    const plugins = res.data?.data;
    const woo = Array.isArray(plugins) ? plugins.find(p => p.pluginSlug === 'woocommerce') : null;
    
    isActive.value = !!(woo && woo.isActive);
    
    // دریافت آدرس سایتی که قبلاً متصل شده
    if (woo?.config?.siteUrl || woo?.siteUrl) {
      connectedSiteUrl.value = woo.config?.siteUrl || woo.siteUrl;
      siteUrl.value = connectedSiteUrl.value;
    } else {
      connectedSiteUrl.value = '';
    }
  } catch {
    isActive.value = false;
    connectedSiteUrl.value = '';
  } finally {
    isLoading.value = false;
  }
};

// تغییر دستیار از طریق دکمه‌ها
const handleSelectAssistant = async (id: string) => {
  selectedAssistantId.value = id;
  await checkStatus();
};

onMounted(loadConfig);

const handleSave = async () => {
  errorMsg.value = '';
  statusMsg.value = '';

  if (!siteUrl.value.trim()) {
    errorMsg.value = 'آدرس وب‌سایت الزامی است.';
    return;
  }

  if (connectionType.value === 'plugin' && !pluginToken.value.trim()) {
    errorMsg.value = 'لطفاً توکن اختصاصی افزونه را وارد کنید.';
    return;
  }

  if (connectionType.value === 'api_keys' && (!consumerKey.value.trim() || !consumerSecret.value.trim())) {
    errorMsg.value = 'کلیدهای Consumer Key و Consumer Secret الزامی هستند.';
    return;
  }

  isSubmitting.value = true;
  try {
    const payload: any = {
      siteUrl: siteUrl.value.trim(),
      connectionType: connectionType.value
    };

    if (connectionType.value === 'plugin') {
      payload.pluginToken = pluginToken.value.trim();
    } else {
      payload.consumerKey = consumerKey.value.trim();
      payload.consumerSecret = consumerSecret.value.trim();
    }

    await apiClient.post(`/api/v1/assistant-plugins/assistant/${selectedAssistantId.value}/woocommerce`, payload);
    statusMsg.value = 'اتصال با موفقیت برقرار شد!';
    connectedSiteUrl.value = siteUrl.value.trim();
    isActive.value = true;
  } catch (err: any) {
    errorMsg.value = err.response?.data?.message || 'خطا در برقراری اتصال به فروشگاه.';
  } finally {
    isSubmitting.value = false;
  }
};

const handleDisable = async () => {
  if (!confirm('آیا مایل به قطع اتصال فروشگاه هستید؟')) return;
  isSubmitting.value = true;
  try {
    await apiClient.delete(`/api/v1/assistant-plugins/assistant/${selectedAssistantId.value}/woocommerce`);
    statusMsg.value = 'اتصال با موفقیت قطع شد.';
    isActive.value = false;
    connectedSiteUrl.value = '';
    siteUrl.value = '';
    pluginToken.value = '';
    consumerKey.value = '';
    consumerSecret.value = '';
  } catch {
    errorMsg.value = 'خطا در غیرفعال‌سازی.';
  } finally {
    isSubmitting.value = false;
  }
};

const openTutorial = (type: 'plugin' | 'api_keys') => {
  // لینک یا باز کردن مقاله آموزشی
  alert(type === 'plugin' ? 'آموزش اتصال با افزونه به زودی قرار خواهد گرفت.' : 'آموزش اتصال با REST API به زودی قرار خواهد گرفت.');
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right max-w-xl mx-auto pb-10">
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-5">
      
      <!-- هدر صفحه -->
      <div class="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div class="w-10 h-10 rounded-xl bg-[#0a91d5]/10 text-[#0a91d5] flex items-center justify-center">
          <ShoppingBag class="w-5 h-5" />
        </div>
        <div>
          <h2 class="text-sm sm:text-base font-black text-slate-800 dark:text-white">تنظیمات اتصال به فروشگاه ووکامرس</h2>
          <p class="text-[11px] text-slate-500 mt-0.5">پاسخگویی به قیمت لحظه‌ای و موجودی انبار محصولات وردپرس در تماس تلفنی</p>
        </div>
      </div>

      <!-- 🌟 ۱. انتخاب دستیار صوتی به صورت دکمه‌های شیک و سوییچی -->
      <div class="flex flex-col gap-2 text-right">
        <label class="text-xs font-bold text-slate-500">انتخاب دستیار صوتی هدف:</label>
        <div v-if="assistants.length > 0" class="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            v-for="ast in assistants"
            :key="ast.id"
            type="button"
            @click="handleSelectAssistant(ast.id)"
            :class="[
              'px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 flex-shrink-0 cursor-pointer shadow-sm',
              selectedAssistantId === ast.id 
                ? 'bg-[#0a91d5] text-white shadow-[#0a91d5]/20' 
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700/80 border border-slate-200/60 dark:border-slate-700'
            ]"
          >
            <Bot class="w-3.5 h-3.5" />
            <span>{{ ast.name }}</span>
          </button>
        </div>
        <div v-else class="text-xs text-slate-400">دستیاری یافت نشد.</div>
      </div>

      <!-- پیام‌های خطا و موفقیت -->
      <div v-if="errorMsg" class="p-3 bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400 rounded-xl text-xs font-bold">{{ errorMsg }}</div>
      <div v-if="statusMsg" class="p-3 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400 rounded-xl text-xs font-bold">{{ statusMsg }}</div>

      <!-- وضعیت لودینگ -->
      <div v-if="isLoading" class="py-12 flex flex-col items-center justify-center gap-3">
        <Loader2 class="w-7 h-7 text-[#0a91d5] animate-spin" />
        <span class="text-xs text-slate-400">در حال دریافت وضعیت اتصال...</span>
      </div>

      <template v-else>
        
        <!-- 🌟 ۲. وضعیت: فروشگاه متصل است + نمایش مستقیم آدرس سایت -->
        <div v-if="isActive" class="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <Check class="w-4 h-4 text-emerald-600" />
              <span class="font-bold text-xs sm:text-sm">فروشگاه با موفقیت به این دستیار متصل است.</span>
            </div>
            <button 
              type="button"
              @click="handleDisable" 
              :disabled="isSubmitting" 
              class="text-xs font-bold text-rose-500 hover:underline cursor-pointer"
            >
              قطع اتصال
            </button>
          </div>

          <!-- نمایش آدرس سایت متصل‌شده -->
          <div class="flex items-center justify-between pt-2.5 border-t border-emerald-500/20 text-xs">
            <span class="text-slate-500 dark:text-slate-400 font-medium">وب‌سایت فعال:</span>
            <a 
              :href="connectedSiteUrl || siteUrl" 
              target="_blank" 
              class="font-mono font-bold text-[#0a91d5] hover:underline flex items-center gap-1 ltr text-left"
            >
              <span>{{ connectedSiteUrl || siteUrl }}</span>
              <ExternalLink class="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <!-- ۳. فرم برقراری اتصال -->
        <form v-else @submit.prevent="handleSave" class="flex flex-col gap-4">
          
          <!-- 🌟 نوار انتخاب تب‌ها با عناوین درخواستی جدید -->
          <div class="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold">
            <!-- تب اول -->
            <button
              type="button"
              @click="connectionType = 'plugin'"
              :class="[
                'flex-1 py-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer', 
                connectionType === 'plugin' 
                  ? 'bg-white dark:bg-slate-900 text-[#0a91d5] shadow-sm' 
                  : 'text-slate-500 hover:text-slate-800'
              ]"
            >
              <span>اتصال به سایت با افزونه</span>
            </button>

            <!-- تب دوم -->
            <button
              type="button"
              @click="connectionType = 'api_keys'"
              :class="[
                'flex-1 py-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer', 
                connectionType === 'api_keys' 
                  ? 'bg-white dark:bg-slate-900 text-[#0a91d5] shadow-sm' 
                  : 'text-slate-500 hover:text-slate-800'
              ]"
            >
              <span>اتصال به سایت با کلید ووکامرس</span>
            </button>
          </div>

          <!-- 🌟 روش اول: اتصال به سایت با افزونه -->
          <template v-if="connectionType === 'plugin'">
            
            <!-- دکمه آموزش اتصال با افزونه (در ابتدای محتوا) -->
            <button
              type="button"
              @click="openTutorial('plugin')"
              class="w-full py-2 px-3 bg-[#0a91d5]/10 hover:bg-[#0a91d5]/20 text-[#0a91d5] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition border border-[#0a91d5]/20 cursor-pointer"
            >
              <BookOpen class="w-3.5 h-3.5" />
              <span>آموزش اتصال با افزونه</span>
            </button>

            <!-- دانلود افزونه -->
            <div class="p-3 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40 rounded-xl text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed flex flex-col gap-2">
              <p>سازگار با انواع فایروال‌ها (کلودفلر، آروان، درک‌کلود و سرورهای داخلی)</p>
              <div class="flex items-center justify-between pt-1 border-t border-blue-200/40">
                <span class="font-bold">۱. دانلود و نصب در پیشخوان وردپرس:</span>
                <a
                  href="/emapanel-connector.zip"
                  download
                  class="px-2.5 py-1 bg-[#0a91d5] text-white rounded-lg font-bold text-[10px] hover:bg-[#087db8] transition flex items-center gap-1 shadow-sm"
                >
                  <Download class="w-3 h-3" />
                  <span>دانلود افزونه (Zip)</span>
                </a>
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">۲. آدرس کامل وب‌سایت وردپرسی (https)</label>
              <input v-model="siteUrl" type="url" placeholder="https://yourstore.com" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0a91d5] transition ltr text-left" />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">۳. توکن اختصاصی (نمایش داده شده در منوی اِماپنل وردپرس)</label>
              <input v-model="pluginToken" type="text" placeholder="مثال: ema_4f89a91..." class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0a91d5] transition ltr text-left" />
            </div>
          </template>

          <!-- 🌟 روش دوم: اتصال به سایت با کلید ووکامرس (REST API) -->
          <template v-else>
            
            <!-- دکمه آموزش اتصال با کلید- rest api (در ابتدای محتوا) -->
            <button
              type="button"
              @click="openTutorial('api_keys')"
              class="w-full py-2 px-3 bg-[#0a91d5]/10 hover:bg-[#0a91d5]/20 text-[#0a91d5] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition border border-[#0a91d5]/20 cursor-pointer"
            >
              <BookOpen class="w-3.5 h-3.5" />
              <span>آموزش اتصال با کلید- rest api</span>
            </button>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">آدرس کامل وب‌سایت</label>
              <input v-model="siteUrl" type="url" placeholder="https://yourstore.com" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0a91d5] transition ltr text-left" />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">Consumer Key (ck_...)</label>
              <input v-model="consumerKey" type="text" placeholder="ck_xxxxxxxx" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0a91d5] transition ltr text-left" />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">Consumer Secret (cs_...)</label>
              <input v-model="consumerSecret" type="text" placeholder="cs_xxxxxxxx" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0a91d5] transition ltr text-left" />
            </div>
          </template>

          <button 
            type="submit" 
            :disabled="isSubmitting" 
            class="w-full py-2.5 mt-2 bg-[#0a91d5] hover:bg-[#087db8] text-white rounded-xl text-xs font-bold shadow-md shadow-[#0a91d5]/20 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
            <Check v-else class="w-4 h-4" />
            <span>تست اتصال و فعال‌سازی فروشگاه</span>
          </button>
        </form>
      </template>

    </div>
  </div>
</template>