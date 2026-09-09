<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { 
  Bot, Plus, Trash2, Edit, Eye, Loader2, X, Headphones, 
  Puzzle, ShoppingBag, Check, ExternalLink, Code, Copy, Globe, Sparkles, Mic, Play 
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import Skeleton from '@/components/common/Skeleton.vue';

interface Assistant {
  id: string;
  name: string;
  greeting: string;
  prompt: string;
  voiceType: 'MALE' | 'FEMALE';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  dograhAgentId: string | null;
  createdAt: string;
}

interface EmbedData {
  dograhAgentId: string;
  token?: string;
  scriptSnippet: string;
  iframeSnippet: string;
  directUrl: string;
}

const assistants = ref<Assistant[]>([]);
const isLoading = ref<boolean>(true);
const isSubmitting = ref<boolean>(false);
const processingId = ref<string | null>(null);

const editingId = ref<string | null>(null);
const formName = ref<string>('');
const formGreeting = ref<string>('');
const formPrompt = ref<string>('');
const formVoiceType = ref<'MALE' | 'FEMALE'>('FEMALE');
const formError = ref<string>('');
const formSuccess = ref<string>('');

const selectedAssistant = ref<Assistant | null>(null);
const isDetailModalOpen = ref<boolean>(false);

const isWooModalOpen = ref<boolean>(false);
const selectedWooAssistant = ref<Assistant | null>(null);
const isPluginLoading = ref<boolean>(false);
const isWooActive = ref<boolean>(false);
const isWooSubmitting = ref<boolean>(false);
const wooSiteUrl = ref<string>('');
const wooConsumerKey = ref<string>('');
const wooConsumerSecret = ref<string>('');
const wooError = ref<string>('');
const wooSuccess = ref<string>('');

// مدیریت مدال تست زنده بدون آی‌فریم
const isEmbedModalOpen = ref<boolean>(false);
const isEmbedLoading = ref<boolean>(false);
const selectedEmbedAssistant = ref<Assistant | null>(null);
const embedData = ref<EmbedData | null>(null);
const activeEmbedTab = ref<'SCRIPT' | 'DIRECT' | 'IFRAME'>('SCRIPT');
const copiedTab = ref<string | null>(null);
const isWidgetReady = ref<boolean>(false);

const isEditing = computed(() => editingId.value !== null);

const isListEmpty = computed<boolean>(() => {
  return !isLoading.value && (!assistants.value || assistants.value.length === 0);
});

// 🧹 پاکسازی کامل ویجت تزریق‌شده از DOM صفحه
const removeInjectedWidget = () => {
  document.getElementById('active-test-widget-script')?.remove();
  // حذف المان‌های شناور ساخته شده در صفحه
  document.querySelectorAll('[id*="dograh"], [class*="dograh"], [id*="ema-widget"], [class*="ema-"]').forEach(el => {
    // المان‌های داخل مدال را پاک نکن
    if (!el.closest('.embed-modal-content')) {
      el.remove();
    }
  });
  isWidgetReady.value = false;
};

// 💉 تزریق مستقیم اسکریپت واقعی در صفحه بدون نیاز به آی‌فریم
const injectRealScript = (token: string) => {
  removeInjectedWidget();

  const script = document.createElement('script');
  script.id = 'active-test-widget-script';
  script.src = `https://panel.emait.ir/widget.js?token=${token}&environment=production&apiEndpoint=https://voice.emait.online`;
  script.setAttribute('data-dograh-context', JSON.stringify({
    page_url: window.location.href,
    today: new Date().toISOString().slice(0, 10)
  }));
  script.async = true;

  script.onload = () => {
    isWidgetReady.value = true;
    console.log('✅ اسکریپت ویجت با موفقیت در صفحه بارگذاری و اجرا شد.');
  };

  document.body.appendChild(script);
};

// باز کردن دستیار صوتی با کلیک روی دکمه تست
const triggerWidgetOpen = () => {
  // شبیه‌سازی کلیک روی ویجت شناور لود شده
  const widgetBtn = document.querySelector('[id*="dograh"], [class*="dograh-widget"], [id*="ema-"]') as HTMLElement;
  if (widgetBtn) {
    widgetBtn.click();
  } else if ((window as any).DograhWidget?.open) {
    (window as any).DograhWidget.open();
  } else {
    alert('ویجت صوتی در گوشه پایین سمت راست صفحه فعال شده است. روی دکمه دایره‌ای کلیک کنید.');
  }
};

const fetchAssistants = async () => {
  isLoading.value = true;
  try {
    const res = await apiClient.get('/api/v1/assistants');
    const data = res.data?.data;
    assistants.value = Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Error fetching assistants:', err);
    assistants.value = [];
  } finally {
    isLoading.value = false;
  }
};

onMounted(fetchAssistants);
onUnmounted(removeInjectedWidget);

const handleSubmit = async () => {
  formError.value = '';
  formSuccess.value = '';

  if (!formName.value.trim() || !formGreeting.value.trim() || !formPrompt.value.trim()) {
    formError.value = 'لطفاً تمامی فیلدها را پر کنید.';
    return;
  }

  isSubmitting.value = true;
  try {
    const payload = {
      name: formName.value.trim(),
      greeting: formGreeting.value.trim(),
      prompt: formPrompt.value.trim(),
      voiceType: formVoiceType.value
    };

    if (isEditing.value && editingId.value) {
      await apiClient.put(`/api/v1/assistants/${editingId.value}`, payload);
      formSuccess.value = 'اطلاعات ویرایش شد و در انتظار تایید قرار گرفت.';
    } else {
      await apiClient.post('/api/v1/assistants', payload);
      formSuccess.value = 'دستیار صوتی با موفقیت ثبت شد.';
    }

    resetForm();
    await fetchAssistants();
  } catch (err: any) {
    formError.value = err.response?.data?.message || 'خطا در ذخیره اطلاعات.';
  } finally {
    isSubmitting.value = false;
  }
};

const startEdit = (item: Assistant) => {
  editingId.value = item.id;
  formName.value = item.name;
  formGreeting.value = item.greeting;
  formPrompt.value = item.prompt;
  formVoiceType.value = item.voiceType;
  formError.value = '';
  formSuccess.value = '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const resetForm = () => {
  editingId.value = null;
  formName.value = '';
  formGreeting.value = '';
  formPrompt.value = '';
  formVoiceType.value = 'FEMALE';
};

const handleDelete = async (id: string, name: string) => {
  if (!confirm(`آیا از حذف دستیار صوتی "${name}" مطمئن هستید؟`)) return;

  processingId.value = id;
  try {
    await apiClient.delete(`/api/v1/assistants/${id}`);
    await fetchAssistants();
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در حذف دستیار صوتی');
  } finally {
    processingId.value = null;
  }
};

const openDetails = (item: Assistant) => {
  selectedAssistant.value = item;
  isDetailModalOpen.value = true;
};

const openWooCommerceSettings = async (item: Assistant) => {
  selectedWooAssistant.value = item;
  isWooModalOpen.value = true;
  isPluginLoading.value = true;
  isWooActive.value = false;
  wooError.value = '';
  wooSuccess.value = '';
  wooSiteUrl.value = '';
  wooConsumerKey.value = '';
  wooConsumerSecret.value = '';

  try {
    const res = await apiClient.get(`/api/v1/integrations/assistant/${item.id}`);
    const plugins = res.data?.data;
    if (Array.isArray(plugins)) {
      const wooPlugin = plugins.find(p => p.pluginSlug === 'woocommerce');
      isWooActive.value = !!(wooPlugin && wooPlugin.isActive);
    }
  } catch (err: any) {
    console.error('Error fetching plugin status:', err);
  } finally {
    isPluginLoading.value = false;
  }
};

const handleActivateWoo = async () => {
  wooError.value = '';
  wooSuccess.value = '';

  if (!wooSiteUrl.value.trim() || !wooConsumerKey.value.trim() || !wooConsumerSecret.value.trim()) {
    wooError.value = 'لطفاً تمامی اطلاعات ووکامرس را وارد کنید.';
    return;
  }

  isWooSubmitting.value = true;
  try {
    await apiClient.post(`/api/v1/integrations/assistant/${selectedWooAssistant.value?.id}/woocommerce`, {
      siteUrl: wooSiteUrl.value.trim(),
      consumerKey: wooConsumerKey.value.trim(),
      consumerSecret: wooConsumerSecret.value.trim()
    });

    wooSuccess.value = 'اتصال با موفقیت برقرار شد!';
    isWooActive.value = true;
  } catch (err: any) {
    wooError.value = err.response?.data?.message || 'خطا در برقراری اتصال.';
  } finally {
    isWooSubmitting.value = false;
  }
};

const handleDeactivateWoo = async () => {
  if (!confirm('آیا مایل به حذف اطلاعات اتصال ووکامرس هستید؟')) return;

  isWooSubmitting.value = true;
  wooError.value = '';
  wooSuccess.value = '';

  try {
    await apiClient.delete(`/api/v1/integrations/assistant/${selectedWooAssistant.value?.id}/woocommerce`);
    wooSuccess.value = 'افزونه ووکامرس با موفقیت غیرفعال شد.';
    isWooActive.value = false;
    wooSiteUrl.value = '';
    wooConsumerKey.value = '';
    wooConsumerSecret.value = '';
  } catch (err: any) {
    wooError.value = err.response?.data?.message || 'خطا در غیرفعال‌سازی.';
  } finally {
    isWooSubmitting.value = false;
  }
};

// باز کردن مدال و تزریق اسکریپت در صفحه
const openEmbedModal = async (item: Assistant) => {
  selectedEmbedAssistant.value = item;
  isEmbedModalOpen.value = true;
  isEmbedLoading.value = true;
  embedData.value = null;
  activeEmbedTab.value = 'SCRIPT';
  copiedTab.value = null;

  try {
    const res = await apiClient.get(`/api/v1/assistants/${item.id}/embed`);
    embedData.value = res.data?.data || null;

    // استخراج توکن و اجرای مستقیم اسکریپت
    let token = embedData.value?.token || '';
    if (!token && embedData.value?.scriptSnippet) {
      const match = embedData.value.scriptSnippet.match(/token=([a-zA-Z0-9_-]+)/);
      if (match) token = match[1];
    }

    if (token) {
      injectRealScript(token);
    }
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در دریافت اطلاعات.');
    isEmbedModalOpen.value = false;
  } finally {
    isEmbedLoading.value = false;
  }
};

const closeEmbedModal = () => {
  isEmbedModalOpen.value = false;
  embedData.value = null;
  removeInjectedWidget(); // پاکسازی فوری هنگام بستن مدال
};

const copyToClipboard = async (text: string, tabKey: string) => {
  try {
    await navigator.clipboard.writeText(text);
    copiedTab.value = tabKey;
    setTimeout(() => {
      copiedTab.value = null;
    }, 2000);
  } catch (err) {
    console.error('Copy failed:', err);
  }
};
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    
    <!-- فرم ثبت/ویرایش دستیار -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-4 h-fit">
      <h3 class="font-bold text-sm text-slate-800 dark:text-white flex items-center gap-2">
        <Bot class="w-5 h-5 text-brand" />
        <span>{{ isEditing ? 'ویرایش دستیار صوتی' : 'ثبت دستیار صوتی جدید' }}</span>
      </h3>

      <div v-if="formError" class="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-400 text-xs">{{ formError }}</div>
      <div v-if="formSuccess" class="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-xl text-emerald-600 dark:text-emerald-400 text-xs">{{ formSuccess }}</div>

      <form @submit.prevent="handleSubmit" class="flex flex-col gap-3">
        <div class="flex flex-col gap-1 text-right">
          <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">نام دستیار</label>
          <input v-model="formName" type="text" placeholder="مثلاً: دستیار پشتیبانی فروش" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition" />
        </div>

        <div class="flex flex-col gap-1 text-right">
          <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">نوع صدا</label>
          <div class="flex gap-4 mt-1">
            <label class="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input v-model="formVoiceType" type="radio" value="FEMALE" class="text-brand focus:ring-brand" />
              <span>زن (Female)</span>
            </label>
            <label class="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input v-model="formVoiceType" type="radio" value="MALE" class="text-brand focus:ring-brand" />
              <span>مرد (Male)</span>
            </label>
          </div>
        </div>

        <div class="flex flex-col gap-1 text-right">
          <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">سخن شروع مکالمه (Greeting)</label>
          <input v-model="formGreeting" type="text" placeholder="مثلاً: سلام، وقت بخیر. چطور می‌تونم کمکتون کنم؟" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition" />
        </div>

        <div class="flex flex-col gap-1 text-right">
          <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">دستورالعمل اصلی (System Prompt)</label>
          <textarea v-model="formPrompt" rows="5" placeholder="وظایف و لحن بیان دستیار صوتی را بنویسید..." class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition leading-relaxed"></textarea>
        </div>

        <div class="flex gap-2 mt-2">
          <button type="submit" :disabled="isSubmitting" class="flex-1 py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2">
            <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
            <span>{{ isEditing ? 'اعمال ویرایش و ارسال برای تایید' : 'ثبت درخواست ساخت' }}</span>
          </button>
          
          <button v-if="isEditing" @click="resetForm" type="button" class="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 rounded-xl text-xs font-semibold transition">
            انصراف
          </button>
        </div>
      </form>
    </div>

    <!-- جدول دستیارها -->
    <div class="lg:col-span-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-right text-xs">
          <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
            <tr>
              <th class="p-4">نام دستیار</th>
              <th class="p-4">نوع صدا</th>
              <th class="p-4">وضعیت</th>
              <th class="p-4">شناسه </th>
              <th class="p-4 text-left">عملیات</th>
            </tr>
          </thead>

          <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="i in 5" :key="'skel-' + i" class="animate-pulse">
              <td class="p-4"><Skeleton width="110px" height="16px" /></td>
              <td class="p-4"><Skeleton width="60px" height="16px" /></td>
              <td class="p-4"><Skeleton width="80px" height="16px" /></td>
              <td class="p-4"><Skeleton width="90px" height="16px" /></td>
              <td class="p-4 text-left"><Skeleton width="130px" height="24px" className="mr-auto" /></td>
            </tr>
          </tbody>

          <tbody v-else-if="isListEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr>
              <td colspan="5" class="p-8 text-center text-slate-400 font-medium">
                هیچ دستیار صوتی ثبت نکرده‌اید. برای شروع فرم سمت راست را تکمیل کنید.
              </td>
            </tr>
          </tbody>

          <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="item in assistants" :key="item.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
              <td class="p-4 font-bold text-slate-800 dark:text-slate-100">{{ item.name }}</td>
              <td class="p-4 text-slate-600 dark:text-slate-300">
                <span class="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">
                  {{ item.voiceType === 'MALE' ? 'مرد' : 'زن' }}
                </span>
              </td>
              <td class="p-4">
                <span :class="[
                  'px-2.5 py-0.5 rounded-lg text-[10px] font-bold',
                  item.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-600' :
                  item.status === 'REJECTED' ? 'bg-rose-500/10 text-rose-600' :
                  'bg-amber-500/10 text-amber-600'
                ]">
                  {{ item.status === 'APPROVED' ? 'فعال / تایید شده' : item.status === 'REJECTED' ? 'رد شده' : 'در حال بررسی' }}
                </span>
              </td>
              <td class="p-4 font-mono text-[11px] text-slate-400">{{ item.dograhAgentId || '-' }}</td>
              <td class="p-4 text-left flex items-center justify-end gap-1.5">
                
                <!-- دکمه دریافت کدهای اسکریپت و تست زنده -->
                <button
                  v-if="item.status === 'APPROVED'"
                  @click="openEmbedModal(item)"
                  class="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                  title="تست آنلاین دستیار و دریافت اسکریپت"
                >
                  <Code class="w-4 h-4" />
                </button>

                <!-- دکمه افزونه‌ها -->
                <button @click="openWooCommerceSettings(item)" class="p-1.5 rounded-lg text-brand hover:bg-brand/10 transition" title="افزونه‌ها و اتصالات">
                  <Puzzle class="w-4 h-4" />
                </button>

                <!-- دکمه مشاهده جزییات -->
                <button @click="openDetails(item)" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition" title="جزییات کامل">
                  <Eye class="w-4 h-4" />
                </button>

                <!-- دکمه ویرایش -->
                <button
                  @click="startEdit(item)"
                  class="p-1.5 rounded-lg text-brand hover:bg-brand/10 transition"
                  title="ویرایش دستیار صوتی"
                >
                  <Edit class="w-4 h-4" />
                </button>

                <!-- دکمه حذف -->
                <button @click="handleDelete(item.id, item.name)" :disabled="processingId === item.id" class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition" title="حذف دستیار">
                  <Loader2 v-if="processingId === item.id" class="w-4 h-4 animate-spin" />
                  <Trash2 v-else class="w-4 h-4" />
                </button>

              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- مدال تست زنده با اسکریپت واقعی و بدون هیچ‌گونه آی‌فریم -->
    <div v-if="isEmbedModalOpen && selectedEmbedAssistant" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all">
      <div class="embed-modal-content w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 text-right">
        
        <!-- هدر مدال -->
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2">
            <Sparkles class="w-5 h-5 text-brand" />
            <h3 class="font-bold text-slate-800 dark:text-white text-base">تست آنلاین و کدهای اسکریپت: {{ selectedEmbedAssistant.name }}</h3>
          </div>
          <button @click="closeEmbedModal" class="text-slate-400 hover:text-slate-600 p-1">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div v-if="isEmbedLoading" class="py-12 flex flex-col items-center justify-center gap-3">
          <Loader2 class="w-8 h-8 text-brand animate-spin" />
          <span class="text-xs text-slate-500">در حال دریافت کدهای اختصاصی...</span>
        </div>

        <template v-else-if="embedData">
          
          <!-- 🎙️ بخش تست زنده دستیار (اجرا شده با اسکریپت واقعی - بدون آی‌فریم) -->
          <div class="p-4 bg-gradient-to-r from-blue-500/10 via-brand/10 to-indigo-500/10 border border-brand/20 rounded-2xl flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="relative flex h-3 w-3">
                  <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span class="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                </span>
                <span class="text-xs font-bold text-slate-800 dark:text-white">اسکریپت دکمه شناور در این صفحه فعال شد</span>
              </div>
              <span class="text-[10px] text-slate-500 font-mono">Real JS Engine</span>
            </div>

            <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              دکمه صوتی شناور اختصاصی در **گوشه پایین سمت راست صفحه** آماده مکالمه است. برای شروع صحبت می‌توانید روی همان دکمه دایره‌ای کلیک کنید یا دکمه زیر را بزنید:
            </p>

            <button
              @click="triggerWidgetOpen"
              class="w-full py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition transform active:scale-95"
            >
              <Mic class="w-4 h-4 animate-pulse" />
              <span>شروع گفتگو و تست صوتی دستیار</span>
            </button>
          </div>

          <!-- بخش ۳ تب کدهای اسکریپت برای کپی -->
          <div class="flex flex-col gap-3 mt-1">
            
            <div class="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold">
              <button
                @click="activeEmbedTab = 'SCRIPT'"
                :class="['flex-1 py-2 rounded-lg transition', activeEmbedTab === 'SCRIPT' ? 'bg-white dark:bg-slate-900 text-brand shadow-sm font-bold' : 'text-slate-600 dark:text-slate-400']"
              >
                کد اسکریپت (دکمه شناور)
              </button>
              <button
                @click="activeEmbedTab = 'DIRECT'"
                :class="['flex-1 py-2 rounded-lg transition', activeEmbedTab === 'DIRECT' ? 'bg-white dark:bg-slate-900 text-brand shadow-sm font-bold' : 'text-slate-600 dark:text-slate-400']"
              >
                لینک مستقیم مکالمه
              </button>
              <button
                @click="activeEmbedTab = 'IFRAME'"
                :class="['flex-1 py-2 rounded-lg transition', activeEmbedTab === 'IFRAME' ? 'bg-white dark:bg-slate-900 text-brand shadow-sm font-bold' : 'text-slate-600 dark:text-slate-400']"
              >
                کد آی‌فریم
              </button>
            </div>

            <!-- تب ۱: اسکریپت اصلی -->
            <div v-if="activeEmbedTab === 'SCRIPT'" class="flex flex-col gap-2">
              <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                این قطعه کد را قبل از بسته شدن تگ <code class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-brand font-mono">&lt;/body&gt;</code> در هر سایتی (وردپرس، شپیفای، HTML) قرار دهید:
              </p>
              <div class="relative group mt-1">
                <pre class="p-4 bg-slate-950 text-slate-100 rounded-xl text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap ltr text-left border border-slate-800">{{ embedData.scriptSnippet }}</pre>
              </div>
              <button
                @click="copyToClipboard(embedData.scriptSnippet, 'script')"
                class="w-full py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition"
              >
                <Check v-if="copiedTab === 'script'" class="w-4 h-4" />
                <Copy v-else class="w-4 h-4" />
                <span>{{ copiedTab === 'script' ? 'کد اسکریپت با موفقیت کپی شد!' : 'کپی کردن کد اسکریپت' }}</span>
              </button>
            </div>

            <!-- تب ۲: لینک مستقیم -->
            <div v-else-if="activeEmbedTab === 'DIRECT'" class="flex flex-col gap-2">
              <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                این لینک اختصاصی را برای مشتریان در واتساپ، تلگرام یا پیامک ارسال کنید:
              </p>
              <div class="flex items-center gap-2 mt-1">
                <input
                  :value="embedData.directUrl"
                  readonly
                  class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white ltr text-left focus:outline-none"
                />
                <button
                  @click="copyToClipboard(embedData.directUrl, 'direct')"
                  class="px-4 py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition"
                >
                  <Check v-if="copiedTab === 'direct'" class="w-4 h-4" />
                  <Copy v-else class="w-4 h-4" />
                  <span>{{ copiedTab === 'direct' ? 'کپی شد' : 'کپی' }}</span>
                </button>
                <a
                  :href="embedData.directUrl"
                  target="_blank"
                  class="p-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 rounded-xl transition"
                  title="تست در تب جدید"
                >
                  <ExternalLink class="w-4 h-4" />
                </a>
              </div>
            </div>

            <!-- تب ۳: آی فریم -->
            <div v-else-if="activeEmbedTab === 'IFRAME'" class="flex flex-col gap-2">
              <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                این کد را درون صفحات وب‌سایت یا لندینگ پیج خود قرار دهید تا کادر مستقیم مکالمه تعبیه شود:
              </p>
              <div class="relative group mt-1">
                <pre class="p-4 bg-slate-950 text-slate-100 rounded-xl text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap ltr text-left border border-slate-800">{{ embedData.iframeSnippet }}</pre>
              </div>
              <button
                @click="copyToClipboard(embedData.iframeSnippet, 'iframe')"
                class="w-full py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition"
              >
                <Check v-if="copiedTab === 'iframe'" class="w-4 h-4" />
                <Copy v-else class="w-4 h-4" />
                <span>{{ copiedTab === 'iframe' ? 'کد آی‌فریم با موفقیت کپی شد!' : 'کپی کردن کد آی‌فریم' }}</span>
              </button>
            </div>
          </div>
        </template>

        <div class="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
          <button @click="closeEmbedModal" class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition">بستن</button>
        </div>
      </div>
    </div>

    <!-- مدال جزییات کامل -->
    <div v-if="isDetailModalOpen && selectedAssistant" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 max-h-[85vh]">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2">
            <Headphones class="w-5 h-5 text-brand" />
            <h3 class="font-bold text-slate-800 dark:text-white text-base">جزییات دستیار صوتی</h3>
          </div>
          <button @click="isDetailModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-xl">
          <div>
            <span class="text-slate-400">نام دستیار:</span>
            <span class="font-bold text-slate-800 dark:text-slate-200 mr-1">{{ selectedAssistant.name }}</span>
          </div>
          <div>
            <span class="text-slate-400">نوع صدا:</span>
            <span class="font-bold text-slate-800 dark:text-slate-200 mr-1">{{ selectedAssistant.voiceType === 'MALE' ? 'مرد' : 'زن' }}</span>
          </div>
          <div>
            <span class="text-slate-400">وضعیت فعلی:</span>
            <span class="font-bold text-brand mr-1">{{ selectedAssistant.status }}</span>
          </div>
          <div>
            <span class="text-slate-400">شناسه اختصاصی:</span>
            <span class="font-mono text-slate-700 dark:text-slate-300 mr-1">{{ selectedAssistant.dograhAgentId || '-' }}</span>
          </div>
        </div>

        <div class="flex flex-col gap-1.5 text-right">
          <span class="text-xs font-bold text-slate-500">سخن شروع مکالمه (Greeting):</span>
          <div class="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs text-slate-700 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700">
            {{ selectedAssistant.greeting }}
          </div>
        </div>

        <div class="flex flex-col gap-1.5 text-right flex-1 overflow-hidden">
          <span class="text-xs font-bold text-slate-500">پرامپت اصلی سیستم (System Prompt):</span>
          <div class="flex-1 overflow-y-auto p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs text-slate-700 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700 whitespace-pre-wrap max-h-48 leading-relaxed">
            {{ selectedAssistant.prompt }}
          </div>
        </div>

        <div class="flex justify-end pt-2">
          <button @click="isDetailModalOpen = false" class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition">بستن</button>
        </div>
      </div>
    </div>

    <!-- مدال تنظیمات افزونه ووکامرس -->
    <div v-if="isWooModalOpen && selectedWooAssistant" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all">
      <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 text-right">
        
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2">
            <ShoppingBag class="w-5 h-5 text-brand" />
            <h3 class="font-bold text-slate-800 dark:text-white text-base">تنظیمات افزونه ووکامرس</h3>
          </div>
          <button @click="isWooModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="text-xs text-slate-500 dark:text-slate-400 flex gap-1">
          <span>دستیار صوتی:</span>
          <span class="font-bold text-slate-800 dark:text-slate-200">{{ selectedWooAssistant.name }}</span>
        </div>

        <div v-if="wooError" class="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-400 text-xs">{{ wooError }}</div>
        <div v-if="wooSuccess" class="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-xl text-emerald-600 dark:text-emerald-400 text-xs">{{ wooSuccess }}</div>

        <div v-if="isPluginLoading" class="py-12 flex flex-col items-center justify-center gap-3">
          <Loader2 class="w-8 h-8 text-brand animate-spin" />
          <span class="text-xs text-slate-500">در حال استعلام وضعیت افزونه...</span>
        </div>

        <template v-else>
          <div v-if="isWooActive" class="flex flex-col gap-5 py-4">
            <div class="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 rounded-2xl flex items-start gap-3">
              <div class="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center flex-shrink-0">
                <Check class="w-5 h-5" />
              </div>
              <div class="flex flex-col gap-0.5 text-right">
                <h4 class="text-xs font-bold text-emerald-800 dark:text-emerald-400">اتصال ووکامرس فعال است</h4>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">این دستیار در حین مکالمه می‌تواند موجودی محصولات و قیمت‌ها را استعلام کند.</p>
              </div>
            </div>

            <button
              @click="handleDeactivateWoo"
              :disabled="isWooSubmitting"
              class="w-full py-2.5 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Loader2 v-if="isWooSubmitting" class="w-4 h-4 animate-spin" />
              <Trash2 v-else class="w-4 h-4" />
              <span>غیرفعال‌سازی و حذف افزونه ووکامرس</span>
            </button>
          </div>

          <form v-else @submit.prevent="handleActivateWoo" class="flex flex-col gap-3.5">
            <div class="p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800 rounded-xl text-[11px] text-slate-500 leading-relaxed text-right">
              با فعال‌سازی افزونه ووکامرس، دستیار هوش مصنوعی شما قادر خواهد بود به فروشگاه شما متصل شده و جزییات کالاها و خریدها را بررسی کند.
            </div>

            <div class="flex flex-col gap-1 text-right">
              <label class="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <span>آدرس کامل سایت ووکامرسی (با پروتکل https)</span>
                <ExternalLink class="w-3 h-3 text-slate-400" />
              </label>
              <input v-model="wooSiteUrl" type="url" placeholder="https://yourstore.com" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition ltr text-left" />
            </div>

            <div class="flex flex-col gap-1 text-right">
              <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">Consumer Key (ck_...)</label>
              <input v-model="wooConsumerKey" type="text" placeholder="ck_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition ltr text-left" />
            </div>

            <div class="flex flex-col gap-1 text-right">
              <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">Consumer Secret (cs_...)</label>
              <input v-model="wooConsumerSecret" type="text" placeholder="cs_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition ltr text-left" />
            </div>

            <button
              type="submit"
              :disabled="isWooSubmitting"
              class="w-full py-2.5 mt-2 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Loader2 v-if="isWooSubmitting" class="w-4 h-4 animate-spin" />
              <Check v-else class="w-4 h-4" />
              <span>تست اتصال و فعال‌سازی افزونه</span>
            </button>
          </form>
        </template>

        <div class="flex justify-end pt-2">
          <button @click="isWooModalOpen = false" class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition">بستن صفحه تنظیمات</button>
        </div>
      </div>
    </div>

  </div>
</template>
