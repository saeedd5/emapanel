cat << 'EOF' > /root/emapanel/frontend/src/components/assistants/AssistantDocumentUploader.vue
<script setup lang="ts">
import { ref } from 'vue';
import { 
  FileText, UploadCloud, Trash2, AlertCircle, 
  BookOpen, Layers, FileCheck, X 
} from 'lucide-vue-next';

const props = defineProps<{
  currentDocName?: string | null;
  currentDocSize?: number | null;
  currentDocMode?: string | null;
  file: File | null;
  retrievalMode: 'full_document' | 'chunked';
}>();

const emit = defineEmits<{
  (e: 'update:file', val: File | null): void;
  (e: 'update:retrievalMode', val: 'full_document' | 'chunked'): void;
  (e: 'deleteCurrentDoc'): void;
}>();

const fileInput = ref<HTMLInputElement | null>(null);
const fileError = ref<string>('');

const onFileChange = (e: Event) => {
  fileError.value = '';
  const target = e.target as HTMLInputElement;
  if (!target.files || target.files.length === 0) return;

  const selected = target.files[0];

  if (selected.size > 5 * 1024 * 1024) {
    fileError.value = 'حجم فایل بیش از سقف مجاز (۵ مگابایت) است.';
    target.value = '';
    emit('update:file', null);
    return;
  }

  const isTxt = selected.type === 'text/plain' || selected.name.endsWith('.txt');
  const isPdf = selected.type === 'application/pdf' || selected.name.endsWith('.pdf');

  if (!isTxt && !isPdf) {
    fileError.value = 'فقط فایل‌های متنی (txt) و فایل PDF مجاز هستند.';
    target.value = '';
    emit('update:file', null);
    return;
  }

  emit('update:file', selected);
};

const removeSelectedFile = () => {
  if (fileInput.value) fileInput.value.value = '';
  emit('update:file', null);
};

const formatBytes = (bytes?: number | null) => {
  if (!bytes) return '0 بایت';
  const k = 1024;
  const sizes = ['بایت', 'کیلوبایت', 'مگابایت'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};
</script>

<template>
  <div class="flex flex-col gap-2.5 p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-700">
    <div class="flex items-center justify-between">
      <label class="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
        <BookOpen class="w-4 h-4 text-indigo-500" />
        <span>پایگاه دانش دستیار (آپلود سند / کاتالوگ / منو)</span>
      </label>
      <span class="text-[10px] text-slate-400">اختیاری - سقف ۵ مگ</span>
    </div>

    <div v-if="fileError" class="p-2 bg-red-50 text-red-600 rounded-lg text-[11px] flex items-center gap-1.5">
      <AlertCircle class="w-3.5 h-3.5 flex-shrink-0" />
      <span>{{ fileError }}</span>
    </div>

    <!-- نمایش فایلی که قبلاً برای این دستیار ثبت شده بود -->
    <div v-if="currentDocName && !file" class="p-2.5 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-800/40 rounded-xl flex items-center justify-between">
      <div class="flex items-center gap-2 truncate">
        <FileCheck class="w-4 h-4 text-indigo-600 flex-shrink-0" />
        <span class="text-xs font-bold text-slate-800 dark:text-white truncate max-w-[170px]">{{ currentDocName }}</span>
        <span class="text-[10px] text-slate-400 font-mono">({{ formatBytes(currentDocSize) }})</span>
      </div>
      <button 
        type="button" 
        @click="emit('deleteCurrentDoc')" 
        class="text-rose-500 hover:text-rose-700 p-1 rounded transition" 
        title="حذف سند فعلی"
      >
        <Trash2 class="w-3.5 h-3.5" />
      </button>
    </div>

    <!-- باکس انتخاب یا درگ فایل جدید -->
    <div v-if="!file" class="flex flex-col gap-1.5">
      <div 
        @click="fileInput?.click()"
        class="border border-dashed border-slate-300 dark:border-slate-600 hover:border-indigo-500 rounded-xl p-3 text-center cursor-pointer transition bg-white dark:bg-slate-900 flex items-center justify-center gap-2"
      >
        <input 
          ref="fileInput" 
          type="file" 
          accept=".txt,.pdf,text/plain,application/pdf" 
          @change="onFileChange" 
          class="hidden" 
        />
        <UploadCloud class="w-4 h-4 text-slate-400" />
        <span class="text-[11px] font-medium text-slate-600 dark:text-slate-300">
          {{ currentDocName ? 'انتخاب فایل جدید برای جایگزینی' : 'کلیک کنید یا فایل را بکشید (txt یا pdf)' }}
        </span>
      </div>
    </div>

    <!-- فایل جدیدی که کاربر همین الان انتخاب کرده -->
    <div v-else class="p-2 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 rounded-lg flex items-center justify-between text-xs">
      <div class="flex items-center gap-1.5 truncate">
        <FileText class="w-4 h-4 text-emerald-600 flex-shrink-0" />
        <span class="font-bold text-slate-800 dark:text-slate-200 truncate">{{ file.name }}</span>
        <span class="text-[10px] text-slate-400 font-mono">({{ formatBytes(file.size) }})</span>
      </div>
      <button type="button" @click="removeSelectedFile" class="text-slate-400 hover:text-rose-500 p-1">
        <X class="w-3.5 h-3.5" />
      </button>
    </div>

    <!-- پیام پیشنهاد برتری فایل txt -->
    <div class="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg text-[10px] text-amber-700 dark:text-amber-300 leading-relaxed flex items-start gap-1.5">
      <AlertCircle class="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
      <span><strong>پیشنهاد:</strong> فایل متنی (.txt) دقت و سرعت پاسخگویی صوتی فوق‌العاده بالاتری نسبت به PDF دارد.</span>
    </div>

    <!-- دو حالت خواندن سند در داگراه -->
    <div class="flex flex-col gap-1.5 pt-1">
      <span class="text-[11px] font-semibold text-slate-600 dark:text-slate-300">روش استخراج اطلاعات توسط داگراه:</span>
      
      <div class="grid grid-cols-2 gap-2">
        <label 
          :class="[
            'p-2 rounded-lg border cursor-pointer transition flex flex-col gap-0.5 text-right',
            retrievalMode === 'full_document' ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-400 text-indigo-700 dark:text-indigo-300 font-bold' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600'
          ]"
        >
          <div class="flex items-center justify-between text-[11px]">
            <span>سند کامل (Full)</span>
            <input type="radio" value="full_document" :checked="retrievalMode === 'full_document'" @change="emit('update:retrievalMode', 'full_document')" />
          </div>
          <span class="text-[9px] text-slate-400 font-normal">کل متن در هر پاسخ (مناسب منو و قیمت)</span>
        </label>

        <label 
          :class="[
            'p-2 rounded-lg border cursor-pointer transition flex flex-col gap-0.5 text-right',
            retrievalMode === 'chunked' ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-400 text-indigo-700 dark:text-indigo-300 font-bold' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600'
          ]"
        >
          <div class="flex items-center justify-between text-[11px]">
            <span>تکه‌ای (Chunked)</span>
            <input type="radio" value="chunked" :checked="retrievalMode === 'chunked'" @change="emit('update:retrievalMode', 'chunked')" />
          </div>
          <span class="text-[9px] text-slate-400 font-normal">جستجوی بخش‌های مرتبط (مناسب راهنما)</span>
        </label>
      </div>
    </div>
  </div>
</template>
EOF