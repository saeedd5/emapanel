<!-- frontend/src/views/admin/components/AdminAssistantsTab.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { Loader2, Check, X, Eye } from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import Skeleton from '@/components/common/Skeleton.vue';

interface AssistantItem {
  id: string;
  name: string;
  greeting: string;
  prompt: string;
  voiceType: 'MALE' | 'FEMALE';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  dograhAgentId: string | null;
  createdAt: string;
  user: {
    phoneNumber: string;
  };
}

const assistantsList = ref<AssistantItem[]>([]);
const isLoading = ref<boolean>(true);
const processingId = ref<string | null>(null);
const selectedAssistant = ref<AssistantItem | null>(null);
const isPromptModalOpen = ref<boolean>(false);

const isAssistantsEmpty = computed(
  () => !isLoading.value && (!assistantsList.value || assistantsList.value.length === 0)
);

const fetchAssistants = async () => {
  isLoading.value = true;
  try {
    const res = await apiClient.get('/api/v1/assistants/admin/all');
    const data = res.data?.data;
    assistantsList.value = Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error fetching assistants:', error);
    assistantsList.value = [];
  } finally {
    isLoading.value = false;
  }
};

const handleApproveAssistant = async (id: string) => {
  if (!confirm('آیا با تایید و فعال‌سازی این دستیار موافقید؟')) return;
  processingId.value = id;
  try {
    await apiClient.post(`/api/v1/assistants/admin/${id}/approve`);
    await fetchAssistants();
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در تایید دستیار.');
  } finally {
    processingId.value = null;
  }
};

const handleRejectAssistant = async (id: string) => {
  if (!confirm('آیا با رد این درخواست موافقید؟')) return;
  processingId.value = id;
  try {
    await apiClient.post(`/api/v1/assistants/admin/${id}/reject`);
    await fetchAssistants();
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در رد درخواست دستیار.');
  } finally {
    processingId.value = null;
  }
};

const openPromptModal = (item: AssistantItem) => {
  selectedAssistant.value = item;
  isPromptModalOpen.value = true;
};

onMounted(fetchAssistants);
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
      <table class="w-full text-right text-xs">
        <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
          <tr>
            <th class="p-4">نام دستیار</th>
            <th class="p-4">شماره کاربر</th>
            <th class="p-4">صدا</th>
            <th class="p-4">وضعیت</th>
            <th class="p-4">شناسه</th>
            <th class="p-4 text-left">عملیات</th>
          </tr>
        </thead>
        <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr v-for="i in 5" :key="'ast-skel-' + i">
            <td class="p-4"><Skeleton width="110px" height="16px" /></td>
            <td class="p-4"><Skeleton width="100px" height="16px" /></td>
            <td class="p-4"><Skeleton width="50px" height="16px" /></td>
            <td class="p-4"><Skeleton width="70px" height="16px" /></td>
            <td class="p-4"><Skeleton width="80px" height="16px" /></td>
            <td class="p-4 text-left"><Skeleton width="100px" height="24px" className="mr-auto" /></td>
          </tr>
        </tbody>
        <tbody v-else-if="isAssistantsEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr>
            <td colspan="6" class="p-8 text-center text-slate-400 font-medium">هیچ درخواست دستیاری ثبت نشده است.</td>
          </tr>
        </tbody>
        <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr v-for="item in assistantsList" :key="item.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
            <td class="p-4 font-bold text-slate-800 dark:text-slate-100">{{ item.name }}</td>
            <td class="p-4 font-mono">{{ item.user?.phoneNumber || '-' }}</td>
            <td class="p-4">{{ item.voiceType === 'MALE' ? 'مرد' : 'زن' }}</td>
            <td class="p-4">
              <span :class="['px-2 py-0.5 rounded text-[10px] font-bold', item.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-600' : item.status === 'REJECTED' ? 'bg-rose-500/10 text-rose-600' : 'bg-amber-500/10 text-amber-600']">
                {{ item.status === 'APPROVED' ? 'تایید شده' : item.status === 'REJECTED' ? 'رد شده' : 'در انتظار' }}
              </span>
            </td>
            <td class="p-4 font-mono text-slate-400">{{ item.dograhAgentId || '-' }}</td>
            <td class="p-4 text-left flex items-center justify-end gap-1.5">
              <button type="button" @click="openPromptModal(item)" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <Eye class="w-4 h-4" />
              </button>
              <template v-if="item.status === 'PENDING'">
                <button type="button" @click="handleApproveAssistant(item.id)" :disabled="processingId !== null" class="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 cursor-pointer">
                  <Loader2 v-if="processingId === item.id" class="w-4 h-4 animate-spin" />
                  <Check v-else class="w-4 h-4" />
                </button>
                <button type="button" @click="handleRejectAssistant(item.id)" :disabled="processingId !== null" class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer">
                  <X class="w-4 h-4" />
                </button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- مدال پرامپت دستیار -->
    <div v-if="isPromptModalOpen && selectedAssistant" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 max-h-[85vh]">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 class="font-bold text-slate-800 dark:text-white text-base">پرامپت: {{ selectedAssistant.name }}</h3>
          <button type="button" @click="isPromptModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
            <X class="w-5 h-5" />
          </button>
        </div>
        <div class="flex flex-col gap-1 text-right">
          <span class="text-xs font-bold text-slate-500">سخن شروع:</span>
          <div class="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs">{{ selectedAssistant.greeting }}</div>
        </div>
        <div class="flex flex-col gap-1 text-right flex-1 overflow-hidden">
          <span class="text-xs font-bold text-slate-500">پرامپت اصلی:</span>
          <div class="flex-1 overflow-y-auto p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs whitespace-pre-wrap max-h-60 leading-relaxed">{{ selectedAssistant.prompt }}</div>
        </div>
        <div class="flex justify-end pt-2">
          <button type="button" @click="isPromptModalOpen = false" class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer">بستن</button>
        </div>
      </div>
    </div>
  </div>
</template>