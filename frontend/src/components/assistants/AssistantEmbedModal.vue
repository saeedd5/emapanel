<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { Sparkles, X, Loader2, Check, Copy } from 'lucide-vue-next';
import { apiClient } from '@/api/client';

interface Assistant {
  id: string;
  name: string;
}

interface EmbedData {
  dograhAgentId: string;
  scriptSnippet: string;
  iframeSnippet?: string;
  directUrl?: string;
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

const previewHtml = computed(() => {
  if (!embedData.value?.scriptSnippet) return '';
  const closeScript = '<' + '/script>';
  return `
    <!DOCTYPE html>
    <html lang="fa" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>پیش‌نمایش</title>
        <script id="init-anchor">${closeScript}
        <style>
          html, body {
            margin: 0; padding: 0; width: 100%; height: 100%;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
            box-sizing: border-box; position: relative; overflow: hidden;
          }
          .mock-container { padding: 16px; }
          .mock-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; border-bottom: 1px solid #cbd5e1; }
          .mock-logo { font-weight: 800; color: #0a91d5; font-size: 13px; }
          .mock-hero { margin-top: 24px; text-align: center; }
          .mock-hero h1 { font-size: 15px; color: #0f172a; margin-bottom: 4px; }
          .mock-hero p { font-size: 11px; color: #64748b; max-width: 260px; margin: 0 auto; }
          #ema-widget, .ema-voice-widget, [id*="ema-"] {
            position: fixed !important; bottom: 16px !important; right: 16px !important;
            z-index: 9999999 !important; display: block !important;
          }
        </style>
      </head>
      <body>
        <div class="mock-container">
          <div class="mock-header">
            <div class="mock-logo">فروشگاه شما (محیط تست دمو)</div>
            <div style="font-size: 10px; color:#64748b;">پیش‌نمایش زنده</div>
          </div>
          <div class="mock-hero">
            <h1>دستیار صوتی فعال است</h1>
            <p>دکمه شناور در گوشه پایین سمت راست کادر تست ظاهر می‌شود. روی آن کلیک کنید تا مکالمه شروع شود.</p>
          </div>
        </div>

        ${embedData.value.scriptSnippet}

        <script>
          window.dispatchEvent(new Event('DOMContentLoaded'));
          window.dispatchEvent(new Event('load'));
        ${closeScript}
      </body>
    </html>
  `;
});

onMounted(async () => {
  try {
    const res = await apiClient.get(`/api/v1/assistants/${props.assistant.id}/embed`);
    embedData.value = res.data?.data || null;
  } catch (err: any) {
    alert('خطا در دریافت اطلاعات اسکریپت.');
    emit('close');
  } finally {
    isEmbedLoading.value = false;
  }
});

const copyScript = async () => {
  if (!embedData.value?.scriptSnippet) return;
  try {
    await navigator.clipboard.writeText(embedData.value.scriptSnippet);
    isCopied.value = true;
    setTimeout(() => { isCopied.value = false; }, 2000);
  } catch (err) {}
};
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all">
    <div class="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 text-right max-h-[92vh] overflow-y-auto">
      
      <!-- هدر مدال -->
      <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
        <div class="flex items-center gap-2">
          <Sparkles class="w-5 h-5 text-brand" />
          <h3 class="font-bold text-slate-800 dark:text-white text-base">پیش‌نمایش زنده و کُد اسکریپت: {{ assistant.name }}</h3>
        </div>
        <button @click="$emit('close')" class="text-slate-400 hover:text-slate-600 p-1">
          <X class="w-5 h-5" />
        </button>
      </div>

      <div v-if="isEmbedLoading" class="py-16 flex flex-col items-center justify-center gap-3">
        <Loader2 class="w-8 h-8 text-brand animate-spin" />
        <span class="text-xs text-slate-500">در حال اجرای اسکریپت و ساخت محیط تست...</span>
      </div>

      <template v-else-if="embedData">
        <!-- باکس پیش‌نمایش تستی دکمه شناور -->
        <div class="flex flex-col gap-2 p-3 bg-slate-950/5 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <div class="flex items-center justify-between mb-1 px-1">
            <span class="text-xs font-bold text-slate-800 dark:text-white">باکس تست دکمه شناور:</span>
            <span class="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-[10px] font-bold">اسکریپت فعال شد</span>
          </div>
          <div class="w-full h-80 rounded-xl overflow-hidden bg-slate-100 border border-slate-300 dark:border-slate-700 shadow-inner relative">
            <iframe :srcdoc="previewHtml" allow="microphone; camera; autoplay" class="w-full h-full border-0 absolute inset-0"></iframe>
          </div>
        </div>

        <!-- باکس نمایش و کپی کد اسکریپت -->
        <div class="flex flex-col gap-2 mt-1">
          <span class="text-xs font-semibold text-slate-600 dark:text-slate-400">کد جاوااسکریپت دکمه شناور (جهت قرار دادن در انتهای تگ body سایت):</span>
          <div class="relative group">
            <pre class="p-3.5 bg-slate-950 text-slate-100 rounded-xl text-[11px] font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap ltr text-left border border-slate-800">{{ embedData.scriptSnippet }}</pre>
            <button 
              @click="copyScript" 
              class="absolute top-2.5 right-2.5 px-3 py-1.5 bg-brand hover:bg-brand-dark text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md transition"
            >
              <Check v-if="isCopied" class="w-3.5 h-3.5" />
              <Copy v-else class="w-3.5 h-3.5" />
              <span>{{ isCopied ? 'کپی شد!' : 'کپی کد اسکریپت' }}</span>
            </button>
          </div>
        </div>
      </template>

      <div class="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
        <button @click="$emit('close')" class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition">بستن</button>
      </div>
    </div>
  </div>
</template>