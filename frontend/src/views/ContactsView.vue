<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import {
  Users, Search, Plus, Trash2, Lock, X, Pencil, Bot,
  ArrowLeft, ChevronRight, ChevronLeft, Phone, UserCheck
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import Skeleton from '@/components/common/Skeleton.vue';

interface AssistantItem {
  id: string;
  name: string;
}

interface Contact {
  id: string;
  name: string | null;
  phoneNumber: string;
  assistantId: string | null;
  assistantName: string | null;
  address: string | null;
  memorySummary: string | null;
  totalCalls: number;
  lastCallAt: string;
  createdAt: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const contacts = ref<Contact[]>([]);
const assistants = ref<AssistantItem[]>([]);
const pagination = ref<Pagination>({ page: 1, limit: 15, total: 0, totalPages: 1 });
const isLoading = ref<boolean>(true);
const hasLicense = ref<boolean>(true);
const search = ref<string>('');
const selectedAssistantFilter = ref<string>('');

// مدال ثبت / ویرایش مخاطب
const isModalOpen = ref<boolean>(false);
const editingContactId = ref<string | null>(null);
const formName = ref<string>('');
const formPhone = ref<string>('');
const formAddress = ref<string>('');
const formAssistantId = ref<string>('');
const isSubmitting = ref<boolean>(false);

const fetchAssistants = async () => {
  try {
    const res = await apiClient.get('/api/v1/assistants');
    assistants.value = Array.isArray(res.data?.data) ? res.data.data : [];
  } catch {
    assistants.value = [];
  }
};

const fetchContacts = async (page = 1) => {
  isLoading.value = true;
  try {
    const res = await apiClient.get('/api/v1/contacts', {
      params: {
        page,
        limit: pagination.value.limit,
        search: search.value || undefined,
        assistantId: selectedAssistantFilter.value || undefined,
      },
    });

    const result = res.data?.data;
    hasLicense.value = result?.hasLicense ?? true;

    if (hasLicense.value) {
      contacts.value = Array.isArray(result?.items) ? result.items : [];
      if (result?.pagination) {
        pagination.value = result.pagination;
      }
    }
  } catch (err) {
    console.error('Error fetching contacts:', err);
    contacts.value = [];
  } finally {
    isLoading.value = false;
  }
};

onMounted(async () => {
  isLoading.value = true;
  try {
    await Promise.allSettled([
      apiClient.post('/api/v1/telephony/sync'),
      fetchAssistants(),
    ]);
  } finally {
    await fetchContacts(1);
    isLoading.value = false;
  }
});

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
watch(search, () => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    fetchContacts(1);
  }, 400);
});

watch(selectedAssistantFilter, () => {
  fetchContacts(1);
});

const openCreateModal = () => {
  editingContactId.value = null;
  formName.value = '';
  formPhone.value = '';
  formAddress.value = '';
  formAssistantId.value =
    selectedAssistantFilter.value && selectedAssistantFilter.value !== 'unassigned'
      ? selectedAssistantFilter.value
      : assistants.value[0]?.id || '';
  isModalOpen.value = true;
};

const openEditModal = (contact: Contact) => {
  editingContactId.value = contact.id;
  formName.value = contact.name || '';
  formPhone.value = contact.phoneNumber || '';
  formAddress.value = contact.address || '';
  formAssistantId.value = contact.assistantId || '';
  isModalOpen.value = true;
};

const handleDelete = async (contact: Contact) => {
  const confirmDelete = confirm(
    `آیا از حذف مخاطب "${contact.name || contact.phoneNumber}" مطمئن هستید؟`
  );
  if (!confirmDelete) return;

  try {
    await apiClient.delete(`/api/v1/contacts/${contact.id}`);
    alert('مخاطب با موفقیت حذف شد.');
    await fetchContacts(pagination.value.page);
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در حذف مخاطب.');
  }
};

const handleSubmitModal = async () => {
  if (!formPhone.value.trim()) {
    alert('لطفاً شماره تلفن را وارد کنید.');
    return;
  }
  if (!editingContactId.value && assistants.value.length > 0 && !formAssistantId.value) {
    alert('لطفاً دستیار مربوطه را انتخاب کنید.');
    return;
  }

  isSubmitting.value = true;
  try {
    const payload = {
      name: formName.value.trim() || null,
      phoneNumber: formPhone.value.trim(),
      address: formAddress.value.trim() || null,
      assistantId: formAssistantId.value || null,
    };

    if (editingContactId.value) {
      await apiClient.put(`/api/v1/contacts/${editingContactId.value}`, payload);
      alert('مخاطب با موفقیت ویرایش شد.');
    } else {
      await apiClient.post('/api/v1/contacts', payload);
      alert('مخاطب با موفقیت ثبت شد.');
    }

    isModalOpen.value = false;
    await fetchContacts(editingContactId.value ? pagination.value.page : 1);
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در ذخیره مخاطب.');
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right">
    <!-- هدر صفحه -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center">
          <Users class="w-5 h-5" />
        </div>
        <div>
          <h2 class="text-sm font-bold text-slate-800 dark:text-white">دفترچه تلفن</h2>
          <p class="text-[11px] text-slate-500 mt-0.5">لیست مخاطبین تمام دستیارهای شما (هر دستیار فقط مخاطبین ثبت‌شده خودش را می‌شناسد)</p>
        </div>
      </div>

      <button
        v-if="hasLicense && !isLoading"
        @click="openCreateModal"
        class="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold flex items-center gap-2 shadow-md transition"
      >
        <Plus class="w-4 h-4" />
        <span>افزودن دستی مخاطب</span>
      </button>
    </div>

    <!-- قفل لایسنس -->
    <div v-if="!hasLicense && !isLoading" class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 p-12 shadow-sm flex flex-col items-center text-center max-w-xl mx-auto mt-6 gap-5">
      <div class="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center animate-bounce">
        <Lock class="w-8 h-8" />
      </div>
      <h3 class="text-base font-bold text-slate-800 dark:text-white">افزونه مخاطبین فعال نیست!</h3>
      <router-link
        to="/assistants"
        class="px-6 py-3 rounded-xl bg-brand text-white text-xs font-bold flex items-center gap-2 shadow-md hover:bg-brand-dark transition"
      >
        <span>مشاهده فروشگاه افزونه‌ها و دستیارها</span>
        <ArrowLeft class="w-4 h-4" />
      </router-link>
    </div>

    <template v-else>
      <!-- نوار سرچ و فیلتر دستیار -->
      <div v-if="hasLicense" class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div class="relative w-full sm:w-72">
          <input
            v-model="search"
            type="text"
            placeholder="جستجوی نام یا شماره تلفن مخاطب..."
            class="w-full px-4 py-2.5 pl-10 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-brand transition"
          />
          <Search class="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto">
          <span class="text-xs font-semibold text-slate-500 whitespace-nowrap">فیلتر دستیار:</span>
          <select
            v-model="selectedAssistantFilter"
            class="w-full sm:w-52 px-3 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-brand transition"
          >
            <option value="">همه دستیارها</option>
            <option v-for="ast in assistants" :key="ast.id" :value="ast.id">{{ ast.name }}</option>
            <option value="unassigned">ثبت‌شده عمومی (قدیمی)</option>
          </select>
        </div>
      </div>

      <!-- جدول مخاطبین -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th class="p-4">نام مخاطب</th>
                <th class="p-4">دستیار مرتبط</th>
                <th class="p-4">شماره تماس</th>
                <th class="p-4">تعداد تماس</th>
                <th class="p-4">آخرین تماس</th>
                <th class="p-4 text-left">عملیات</th>
              </tr>
            </thead>

            <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="i in 5" :key="'skel-' + i" class="animate-pulse">
                <td class="p-4"><Skeleton width="110px" height="16px" /></td>
                <td class="p-4"><Skeleton width="90px" height="16px" /></td>
                <td class="p-4"><Skeleton width="110px" height="16px" /></td>
                <td class="p-4"><Skeleton width="60px" height="16px" /></td>
                <td class="p-4"><Skeleton width="120px" height="16px" /></td>
                <td class="p-4 text-left"><Skeleton width="50px" height="24px" className="mr-auto" /></td>
              </tr>
            </tbody>

            <tbody v-else-if="!contacts || contacts.length === 0" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr>
                <td colspan="6" class="p-10 text-center text-slate-400 font-medium">
                  هیچ مخاطبی یافت نشد.
                </td>
              </tr>
            </tbody>

            <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="contact in contacts" :key="contact.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
                <td class="p-4 font-bold text-slate-850 dark:text-slate-100">
                  <div class="flex items-start gap-2">
                    <div class="w-7 h-7 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0 mt-0.5">
                      <UserCheck class="w-4 h-4" />
                    </div>
                    <div class="flex flex-col gap-0.5">
                      <span>{{ contact.name || 'نامشخص (ثبت‌نشده)' }}</span>
                      <span v-if="contact.memorySummary" class="text-[10px] font-normal text-slate-400 line-clamp-1 max-w-xs">
                        {{ contact.memorySummary }}
                      </span>
                    </div>
                  </div>
                </td>
                <td class="p-4">
                  <span
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold"
                    :class="contact.assistantName ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'"
                  >
                    <Bot class="w-3.5 h-3.5" />
                    <span>{{ contact.assistantName || 'عمومی / قدیمی' }}</span>
                  </span>
                </td>
                <td class="p-4 font-mono font-bold text-slate-700 dark:text-slate-350">{{ contact.phoneNumber }}</td>
                <td class="p-4">
                  <span class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {{ contact.totalCalls }} بار
                  </span>
                </td>
                <td class="p-4 text-slate-500 font-medium">
                  <div class="flex items-center gap-1.5">
                    <Phone class="w-3.5 h-3.5 text-brand" />
                    <span>{{ new Date(contact.lastCallAt).toLocaleString('fa-IR') }}</span>
                  </div>
                </td>
                <td class="p-4 text-left">
                  <div class="flex items-center justify-end gap-1">
                    <button
                      @click="openEditModal(contact)"
                      class="p-1.5 rounded-lg text-slate-500 hover:text-brand hover:bg-brand/10 transition"
                      title="ویرایش مخاطب"
                    >
                      <Pencil class="w-4 h-4" />
                    </button>
                    <button
                      @click="handleDelete(contact)"
                      class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      title="حذف مخاطب"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- صفحه‌بندی -->
      <div v-if="contacts && contacts.length > 0" class="flex items-center justify-between px-4 py-3 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm text-xs">
        <span class="text-slate-500">
          صفحه {{ pagination.page }} از {{ pagination.totalPages }} (کل مخاطبین: {{ pagination.total }} نفر)
        </span>
        <div class="flex items-center gap-2">
          <button
            @click="fetchContacts(pagination.page - 1)"
            :disabled="pagination.page <= 1"
            class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <ChevronRight class="w-4 h-4" />
          </button>
          <button
            @click="fetchContacts(pagination.page + 1)"
            :disabled="pagination.page >= pagination.totalPages"
            class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <ChevronLeft class="w-4 h-4" />
          </button>
        </div>
      </div>
    </template>

    <!-- مدال ثبت / ویرایش مخاطب -->
    <div v-if="isModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 class="font-bold text-slate-800 dark:text-white text-sm">
            {{ editingContactId ? 'ویرایش مشخصات مخاطب' : 'ثبت دستی مخاطب جدید' }}
          </h3>
          <button @click="isModalOpen = false" class="text-slate-400 hover:text-slate-600">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="flex flex-col gap-3.5 text-right text-xs">
          <div class="flex flex-col gap-1.5" v-if="assistants.length > 0">
            <label class="font-semibold text-slate-600 dark:text-slate-300">دستیار مرتبط:</label>
            <select
              v-model="formAssistantId"
              class="w-full px-3 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand"
            >
              <option value="" v-if="editingContactId">بدون دستیار (عمومی)</option>
              <option v-for="ast in assistants" :key="ast.id" :value="ast.id">{{ ast.name }}</option>
            </select>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="font-semibold text-slate-600 dark:text-slate-300">نام و نام خانوادگی (اختیاری):</label>
            <input
              v-model="formName"
              type="text"
              placeholder="مثال: علیرضا حسینی"
              class="w-full px-3 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="font-semibold text-slate-600 dark:text-slate-300">شماره تلفن (الزامی):</label>
            <input
              v-model="formPhone"
              type="text"
              placeholder="مثال: 09123456789"
              class="w-full px-3 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-left font-mono text-xs focus:outline-none focus:border-brand"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="font-semibold text-slate-600 dark:text-slate-300">آدرس (اختیاری):</label>
            <input
              v-model="formAddress"
              type="text"
              placeholder="مثال: تهران، خیابان ولیعصر..."
              class="w-full px-3 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <button
            @click="isModalOpen = false"
            class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold transition"
          >
            انصراف
          </button>
          <button
            @click="handleSubmitModal"
            :disabled="isSubmitting"
            class="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white font-bold flex items-center gap-1 shadow-md transition disabled:opacity-50"
          >
            <span>{{ editingContactId ? 'ذخیره تغییرات' : 'ذخیره مخاطب' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>