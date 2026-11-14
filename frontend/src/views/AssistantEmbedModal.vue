<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Sparkles, X, Loader2, Mic, Check, Copy } from 'lucide-vue-next';
import { apiClient } from '@/api/client';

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

const props = defineProps<{
  assistant: Assistant;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const isEmbedLoading = ref<boolean>(true);
const embedData = ref<EmbedData | null>(null);
const isCopied = ref<boolean>(false);
const isWidgetReady = ref<boolean>(false);

// 🧹 پاکسازی کامل ویجت تزریق‌شده از DOM صفحه
const removeInjectedWidget = () => {
  document.getElementById('active-test-widget-script')?.remove();
  document.querySelectorAll('[id*="dograh"], [class*="dograh"], [id*="ema-widget"], [class*="ema-"]').forEach(el => {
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
  const widgetBtn = document.querySelector('[id*="dograh"], [class*="dograh-widget"], [id*="ema-"]') as HTMLElement;
  if (widgetBtn) {
    widgetBtn.click();
  } else if ((window as any).DograhWidget?.open) {
    (window as any).DograhWidget.open();
  } else {
    alert('ویجت صوتی در گوشه پایین سمت راست صفحه فعال شده است. روی دکمه دایره‌ای کلیک کنید.');
  }
};

const copyScript = async () => {
  if (!embedData.value?.scriptSnippet) return;
  try {
    await navigator.clipboard.writeText(embedData.value.scriptSnippet);
    isCopied.value = true;
    setTimeout(() => {
      isCopied.value = false;
    }, 2000);
  } catch (err) {
    console.error('Copy failed:', err);
  }
};

const loadEmbedData = async () => {
  isEmbedLoading.value = true;
  embedData.value = null;
  isCopied.value = false;

  try {
    const res = await apiClient.get(`/api/v1/assistants/${props.assistant.id}/embed`);
    embedData.value = res.data?.data || null;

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
    emit('close');
  } finally {
    isEmbedLoading.value = false;
  }
};

onMounted(loadEmbedData);
onUnmounted(removeInjectedWidget);
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all">
    <div class="embed-modal-content w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 text-right">
      
      <!-- هدر مدال -->
      <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
        <div class="flex items-center gap-2">
          <Sparkles class="w-5 h-5 text-brand" />
          <h3 class="font-bold text-slate-800 dark:text-white text-base">تست آنلاین و دریافت کُد: {{ assistant.name }}</h3>
        </div>
        <button @click="emit('close')" class="text-slate-400 hover:text-slate-600 p-1">
          <X class="w-5 h-5" />
        </button>
      </div>

      <div v-if="isEmbedLoading" class="py-12 flex flex-col items-center justify-center gap-3">
        <Loader2 class="w-8 h-8 text-brand animate-spin" />
        <span class="text-xs text-slate-500">در حال دریافت کدهای اختصاصی...</span>
      </div>

      <template v-else-if="embedData">
        
        <!-- 🎙️ بخش تست زنده دستیار (بدون آی‌فریم) -->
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

        <!-- 📜 بخش کد اسکریپت (دکمه شناور) -->
        <div class="flex flex-col gap-2 mt-1">
          <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            این قطعه کد را قبل از بسته شدن تگ <code class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-brand font-mono">&lt;/body&gt;</code> در هر سایتی (وردپرس، شپیفای، HTML) قرار دهید:
          </p>
          
          <div class="relative group mt-1">
            <pre class="p-4 bg-slate-950 text-slate-100 rounded-xl text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap ltr text-left border border-slate-800">{{ embedData.scriptSnippet }}</pre>
          </div>

          <button
            @click="copyScript"
            class="w-full py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition"
          >
            <Check v-if="isCopied" class="w-4 h-4" />
            <Copy v-else class="w-4 h-4" />
            <span>{{ isCopied ? 'کد اسکریپت با موفقیت کپی شد!' : 'کپی کردن کد اسکریپت' }}</span>
          </button>
        </div>
      </template>

      <div class="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
        <button @click="emit('close')" class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition">بستن</button>
      </div>
    </div>
  </div>
</template>