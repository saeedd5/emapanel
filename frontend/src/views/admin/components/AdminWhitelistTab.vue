<!-- frontend/src/views/admin/components/AdminWhitelistTab.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { Plus, Trash2, Loader2 } from 'lucide-vue-next';
import { adminApi } from '@/api/admin.api';
import type { WhitelistItem } from '@/types';
import Skeleton from '@/components/common/Skeleton.vue';

const whitelist = ref<WhitelistItem[]>([]);
const isLoading = ref<boolean>(true);
const isSubmitting = ref<boolean>(false);
const newPhone = ref<string>('');
const newNote = ref<string>('');
const formError = ref<string>('');
const formSuccess = ref<string>('');

const isWhitelistEmpty = computed(
  () => !isLoading.value && (!whitelist.value || whitelist.value.length === 0)
);

const fetchWhitelist = async () => {
  isLoading.value = true;
  try {
    const res = await adminApi.getWhitelist();
    const data = res.data?.data;
    whitelist.value = Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error fetching whitelist:', error);
    whitelist.value = [];
  } finally {
    isLoading.value = false;
  }
};

const handleAddAdmin = async () => {
  formError.value = '';
  formSuccess.value = '';
  if (!/^09\d{9}$/.test(newPhone.value.trim())) {
    formError.value = 'شماره موبایل باید ۱۱ رقم و با 09 شروع شود.';
    return;
  }

  isSubmitting.value = true;
  try {
    await adminApi.addWhitelist({
      phoneNumber: newPhone.value.trim(),
      note: newNote.value.trim() || undefined,
    });
    formSuccess.value = 'شماره با موفقیت به لیست ادمین‌ها اضافه شد.';
    newPhone.value = '';
    newNote.value = '';
    await fetchWhitelist();
  } catch (err: any) {
    formError.value = err.response?.data?.message || 'خطا در ثبت شماره ادمین.';
  } finally {
    isSubmitting.value = false;
  }
};

const handleDeleteAdmin = async (id: string, phone: string) => {
  if (!confirm(`آیا از حذف دسترسی ادمین برای شماره ${phone} مطمئن هستید؟`)) return;
  try {
    await adminApi.deleteWhitelist(id);
    await fetchWhitelist();
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در حذف ادمین');
  }
};

onMounted(fetchWhitelist);
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-4 h-fit">
      <h3 class="font-bold text-sm text-slate-800 dark:text-white flex items-center gap-2">
        <Plus class="w-4 h-4 text-brand" /> افزودن ادمین جدید
      </h3>
      <div v-if="formError" class="p-3 bg-red-50 text-red-600 rounded-xl text-xs">{{ formError }}</div>
      <div v-if="formSuccess" class="p-3 bg-emerald-50 text-emerald-600 rounded-xl text-xs">{{ formSuccess }}</div>
      <form @submit.prevent="handleAddAdmin" class="flex flex-col gap-3">
        <div class="flex flex-col gap-1">
          <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">شماره موبایل</label>
          <input
            v-model="newPhone"
            type="text"
            maxlength="11"
            placeholder="09xxxxxxxxx"
            class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">یادداشت / سمت</label>
          <input
            v-model="newNote"
            type="text"
            placeholder="مثلاً: مدیر ارشد"
            class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand"
          />
        </div>
        <button
          type="submit"
          :disabled="isSubmitting"
          class="w-full py-2.5 mt-2 bg-brand text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
          <span>ثبت در لیست مجاز</span>
        </button>
      </form>
    </div>

    <div class="lg:col-span-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
      <table class="w-full text-right text-xs">
        <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
          <tr>
            <th class="p-4">شماره موبایل</th>
            <th class="p-4">یادداشت</th>
            <th class="p-4">تاریخ ثبت</th>
            <th class="p-4 text-left">عملیات</th>
          </tr>
        </thead>
        <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr v-for="i in 4" :key="'w-skel-' + i">
            <td class="p-4"><Skeleton width="100px" height="16px" /></td>
            <td class="p-4"><Skeleton width="120px" height="16px" /></td>
            <td class="p-4"><Skeleton width="80px" height="16px" /></td>
            <td class="p-4 text-left"><Skeleton width="30px" height="20px" className="mr-auto" /></td>
          </tr>
        </tbody>
        <tbody v-else-if="isWhitelistEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr>
            <td colspan="4" class="p-8 text-center text-slate-400 font-medium">
              هیچ شماره‌ای در لیست مجاز ثبت نشده است.
            </td>
          </tr>
        </tbody>
        <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr v-for="item in whitelist" :key="item.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
            <td class="p-4 font-bold text-slate-800 dark:text-slate-100 font-mono">{{ item.phoneNumber }}</td>
            <td class="p-4 text-slate-600 dark:text-slate-300">{{ item.note || '-' }}</td>
            <td class="p-4 text-slate-500">{{ item.createdAt ? new Date(item.createdAt).toLocaleDateString('fa-IR') : '-' }}</td>
            <td class="p-4 text-left">
              <button
                type="button"
                @click="handleDeleteAdmin(item.id, item.phoneNumber)"
                class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>