<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { 
  Bot, Trash2, Edit, Eye, Loader2, X, Headphones, 
  Code, Wand2, Utensils, Stethoscope, Scale, 
  ShoppingBag, ArrowUpRight, BookOpen
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import Skeleton from '@/components/common/Skeleton.vue';
import AssistantEmbedModal from '@/components/assistants/AssistantEmbedModal.vue';
//import AssistantDocumentUploader from '@/components/assistants/AssistantDocumentUploader.vue';
import { assistantPresets, type AssistantPreset } from '@/data/assistantPresets';

interface Assistant {
  id: string;
  name: string;
  greeting: string;
  prompt: string;
  voiceType: 'MALE' | 'FEMALE';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  dograhAgentId: string | null;
  createdAt: string;
  documentUuid?: string | null;
  documentName?: string | null;
  documentSize?: number | null;
  documentMode?: 'full_document' | 'chunked' | null;
}

const assistants = ref<Assistant[]>([]);
const isLoading = ref<boolean>(true);
const isSubmitting = ref<boolean>(false);
const processingId = ref<string | null>(null);

// فیلدهای فرم
const editingId = ref<string | null>(null);
const formName = ref<string>('');
const formGreeting = ref<string>('');
const formPrompt = ref<string>('');
const formVoiceType = ref<'MALE' | 'FEMALE'>('FEMALE');
const formError = ref<string>('');
const formSuccess = ref<string>('');

// فیلدهای سند و فایل انتخابی در فرم
const formFile = ref<File | null>(null);
const formRetrievalMode = ref<'full_document' | 'chunked'>('full_document');
const currentDocName = ref<string | null>(null);
const currentDocSize = ref<number | null>(null);
const currentDocMode = ref<string | null>(null);

const selectedAssistant = ref<Assistant | null>(null);
const isDetailModalOpen = ref<boolean>(false);

// مدال تست زنده
const isEmbedModalOpen = ref<boolean>(false);
const selectedEmbedAssistant = ref<Assistant | null>(null);

const isEditing = computed(() => editingId.value !== null);
const isListEmpty = computed(() => !isLoading.value && (!assistants.value || assistants.value.length === 0));

const getPresetIcon = (id: string) => {
  switch (id) {
    case 'restaurant': return Utensils;
    case 'dental': return Stethoscope;
    case 'lawyer': return Scale;
    case 'shop': return ShoppingBag;
    default: return Bot;
  }
};

const applyPreset = (preset: AssistantPreset) => {
  formName.value = preset.name;
  formGreeting.value = preset.greeting;
  formPrompt.value = preset.prompt;
  formVoiceType.value = preset.voiceType;
  formError.value = '';
  formSuccess.value = `قالب آماده «${preset.title}» اعمال شد.`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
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

// ثبت یا ویرایش دستیار به همراه ارسال مستقیم فایل
const handleSubmit = async () => {
  formError.value = '';
  formSuccess.value = '';

  if (!formName.value.trim() || !formGreeting.value.trim() || !formPrompt.value.trim()) {
    formError.value = 'لطفاً تمامی فیلدهای متنی را پر کنید.';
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

    let targetAssistantId = editingId.value;

    if (isEditing.value && targetAssistantId) {
      await apiClient.put(`/api/v1/assistants/${targetAssistantId}`, payload);
      formSuccess.value = 'اطلاعات دستیار با موفقیت بروزرسانی شد.';
    } else {
      const res = await apiClient.post('/api/v1/assistants', payload);
      targetAssistantId = res.data?.data?.id || res.data?.id;
      formSuccess.value = 'دستیار صوتی جدید با موفقیت ساخته شد.';
    }

    // اگر کاربر فایلی را برای پیوست انتخاب کرده بود، بلافاصله آپلود و متصل کن
    if (formFile.value && targetAssistantId) {
      const formData = new FormData();
      formData.append('file', formFile.value);
      formData.append('retrievalMode', formRetrievalMode.value);

      await apiClient.post(`/api/v1/assistants/${targetAssistantId}/document`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      formSuccess.value += ' (فایل پایگاه دانش نیز متصل شد)';
    }

    resetForm();
    await fetchAssistants();
  } catch (err: any) {
    formError.value = err.response?.data?.message || 'خطا در ذخیره اطلاعات دستیار.';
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
  
  // لود دیتای فایل قبلی در فرم
  currentDocName.value = item.documentName || null;
  currentDocSize.value = item.documentSize || null;
  currentDocMode.value = item.documentMode || 'full_document';
  formRetrievalMode.value = (item.documentMode === 'chunked' ? 'chunked' : 'full_document');
  formFile.value = null;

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
  formFile.value = null;
  currentDocName.value = null;
  currentDocSize.value = null;
  currentDocMode.value = null;
  formRetrievalMode.value = 'full_document';
};

const handleDeleteExistingDoc = async () => {
  if (!editingId.value) return;
  if (!confirm('آیا از حذف این فایل مطمئن هستید؟')) return;

  try {
    await apiClient.delete(`/api/v1/assistants/${editingId.value}/document`);
    currentDocName.value = null;
    currentDocSize.value = null;
    currentDocMode.value = null;
    formSuccess.value = 'فایل قبلی با موفقیت حذف شد.';
    await fetchAssistants();
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در حذف فایل.');
  }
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

const openEmbedModal = (item: Assistant) => {
  selectedEmbedAssistant.value = item;
  isEmbedModalOpen.value = true;
};

const closeEmbedModal = () => {
  isEmbedModalOpen.value = false;
  selectedEmbedAssistant.value = null;
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right pb-10">
    
    <!-- ۱. فرم و جدول دستیارها -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      
      <!-- ستون ۱: فرم ثبت / ویرایش دستیار صوتی به همراه فیلد آپلود سند -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-4 h-fit">
        
        <div class="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <h3 class="font-bold text-sm text-slate-800 dark:text-white flex items-center gap-2">
            <Bot class="w-5 h-5 text-brand" />
            <span>{{ isEditing ? 'ویرایش دستیار صوتی' : 'ساخت دستیار صوتی جدید' }}</span>
          </h3>
          <span class="text-[11px] text-slate-400 font-medium">سریع و هوشمند</span>
        </div>

        <div v-if="formError" class="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 rounded-xl text-red-600 text-xs">{{ formError }}</div>
        <div v-if="formSuccess" class="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 rounded-xl text-emerald-600 text-xs">{{ formSuccess }}</div>

        <form @submit.prevent="handleSubmit" class="flex flex-col gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">نام دستیار</label>
            <input v-model="formName" type="text" placeholder="مثلاً: دستیار منشی کافه" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition" />
          </div>

          <div class="flex flex-col gap-1">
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

          <div class="flex flex-col gap-1">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">سخن شروع مکالمه (Greeting)</label>
            <input v-model="formGreeting" type="text" placeholder="مثلاً: سلام وقت بخیر، چطور کمکتون کنم؟" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition" />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">دستورالعمل اصلی (System Prompt)</label>
            <textarea v-model="formPrompt" rows="5" placeholder="وظایف و رفتار دستیار را اینجا بنویسید..." class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-brand transition leading-relaxed"></textarea>
          </div>

          <!-- 📂 کامپوننت ماژولار پایگاه دانش و آپلود فایل دقیقاً درون فرم -->
         <!-- <AssistantDocumentUploader
            :current-doc-name="currentDocName"
            :current-doc-size="currentDocSize"
            :current-doc-mode="currentDocMode"
            :file="formFile"
            :retrieval-mode="formRetrievalMode"
            @update:file="val => formFile = val"
            @update:retrieval-mode="val => formRetrievalMode = val"
            @delete-current-doc="handleDeleteExistingDoc"
          /> -->

          <div class="flex gap-2 mt-2">
            <button type="submit" :disabled="isSubmitting" class="flex-1 py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2">
              <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
              <span>{{ isEditing ? 'اعمال ویرایش و ذخیره' : 'ثبت و ساخت دستیار' }}</span>
            </button>
            
            <button v-if="isEditing" @click="resetForm" type="button" class="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 rounded-xl text-xs font-semibold transition">
              انصراف
            </button>
          </div>
        </form>

      </div>

      <!-- ستون ۲: جدول نمایش دستیارها -->
      <div class="lg:col-span-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th class="p-4">نام دستیار</th>
                <th class="p-4">سند مرجع</th>
                <th class="p-4">صدا</th>
                <th class="p-4">وضعیت</th>
                <th class="p-4 text-left">عملیات</th>
              </tr>
            </thead>

            <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="i in 5" :key="'skel-' + i" class="animate-pulse">
                <td class="p-4"><Skeleton width="110px" height="16px" /></td>
                <td class="p-4"><Skeleton width="90px" height="16px" /></td>
                <td class="p-4"><Skeleton width="60px" height="16px" /></td>
                <td class="p-4"><Skeleton width="80px" height="16px" /></td>
                <td class="p-4 text-left"><Skeleton width="130px" height="24px" className="mr-auto" /></td>
              </tr>
            </tbody>

            <tbody v-else-if="isListEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr>
                <td colspan="5" class="p-8 text-center text-slate-400 font-medium">
                  هنوز دستیار صوتی نساخته‌اید. از قالب‌های آماده زیر یکی را انتخاب کنید.
                </td>
              </tr>
            </tbody>

            <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="item in assistants" :key="item.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
                <td class="p-4 font-bold text-slate-800 dark:text-slate-100">{{ item.name }}</td>
                
                <!-- نمایش وضعیت سند پیوست‌شده -->
                <td class="p-4">
                  <span v-if="item.documentName" class="px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-600 text-[10px] font-bold flex items-center gap-1 w-fit">
                    <BookOpen class="w-3 h-3" />
                    <span class="truncate max-w-[110px]">{{ item.documentName }}</span>
                  </span>
                  <span v-else class="text-[10px] text-slate-400">-</span>
                </td>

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
                    {{ item.status === 'APPROVED' ? 'فعال' : item.status === 'REJECTED' ? 'رد شده' : 'بررسی' }}
                  </span>
                </td>
                
                <td class="p-4 text-left flex items-center justify-end gap-1.5">
                  <button
                    v-if="item.status === 'APPROVED'"
                    @click="openEmbedModal(item)"
                    class="px-2.5 py-1.5 rounded-lg text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 font-bold text-[11px] flex items-center gap-1.5 transition shadow-sm"
                    title="تست آنلاین دستیار و دریافت اسکریپت"
                  >
                    <Code class="w-3.5 h-3.5" />
                    <span>تست / کُد</span>
                  </button>

                  <button @click="openDetails(item)" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition" title="جزییات کامل">
                    <Eye class="w-4 h-4" />
                  </button>

                  <button
                    @click="startEdit(item)"
                    class="p-1.5 rounded-lg text-brand hover:bg-brand/10 transition"
                    title="ویرایش دستیار صوتی"
                  >
                    <Edit class="w-4 h-4" />
                  </button>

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

    </div>

    <!-- ۲. بخش قالب‌های پرامپت آماده -->
    <div class="flex flex-col gap-4 mt-2">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-2xl bg-brand/10 text-brand flex items-center justify-center">
            <Wand2 class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-800 dark:text-white">قالب‌های پرامپت آماده هوش تلفنی</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">با یک کلیک قالب کسب‌وکار خود را انتخاب کنید تا فرم بالا به صورت هوشمند پر شود</p>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          v-for="preset in assistantPresets"
          :key="preset.id"
          @click="applyPreset(preset)"
          class="group bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between gap-5 cursor-pointer transition-all duration-300 hover:border-brand hover:shadow-lg hover:-translate-y-1 relative overflow-hidden"
        >
          <div class="flex items-start justify-between">
            <div class="w-14 h-14 rounded-2xl bg-brand/10 text-brand flex items-center justify-center transition-transform duration-300 group-hover:scale-110">
              <component :is="getPresetIcon(preset.id)" class="w-7 h-7" />
            </div>
            <span class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 group-hover:bg-brand/10 group-hover:text-brand transition">
              {{ preset.badge }}
            </span>
          </div>

          <div class="flex flex-col gap-1 text-right">
            <h4 class="text-xs font-black text-slate-800 dark:text-white group-hover:text-brand transition">
              {{ preset.title }}
            </h4>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
              {{ preset.greeting }}
            </p>
          </div>

          <div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs font-bold text-brand">
            <span>بارگذاری در فرم ساخت</span>
            <ArrowUpRight class="w-4 h-4 transition-transform group-hover:translate-x-[-2px] group-hover:translate-y-[-2px]" />
          </div>
        </div>
      </div>
    </div>

    <!-- مدال تست زنده و اسکریپت‌ها -->
    <AssistantEmbedModal
      v-if="isEmbedModalOpen && selectedEmbedAssistant"
      :assistant="selectedEmbedAssistant"
      @close="closeEmbedModal"
    />

    <!-- مدال جزییات کامل دستیار صوتی -->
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
            <span class="text-slate-400">سند پایگاه دانش:</span>
            <span class="font-bold text-indigo-600 mr-1">{{ selectedAssistant.documentName || 'ندارد' }}</span>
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

  </div>
</template>