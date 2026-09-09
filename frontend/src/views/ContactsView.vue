<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { 
  Users, Search, Plus, Trash2, ShieldAlert, Lock, 
  ArrowLeft, ChevronRight, ChevronLeft, Phone, Calendar, UserCheck 
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import Skeleton from '@/components/common/Skeleton.vue';

interface Contact {
  id: string;
  name: string | null;
  phoneNumber: string;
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

// استیت‌ها
const contacts = ref<Contact[]>([]);
const pagination = ref<Pagination>({ page: 1, limit: 15, total: 0, totalPages: 1 });
const isLoading = ref<boolean>(true);
const hasLicense = ref<boolean>(true);
const search = ref<string>('');

// استیت‌های مدال ثبت مخاطب جدید
const isModalOpen = ref<boolean>(false);
const newContactName = ref<string>('');
const newContactPhone = ref<string>('');
const isSubmitting = ref<boolean>(false);

// ۱. دریافت مخاطبین از بک‌اند اِماپنل
const fetchContacts = async (page = 1) => {
  isLoading.value = true;
  try {
    const res = await apiClient.get('/api/v1/contacts', {
      params: {
        page,
        limit: pagination.value.limit,
        search: search.value || undefined
      }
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

// 🔄 چرخه حیات لایف‌سیکل صفحه مخاطبین (سنکرون خودکار تماس‌های جدید در بدو ورود)
onMounted(async () => {
  isLoading.value = true; // فعال‌سازی لود اسکلتی شیک
  
  try {
    // ۱. ابتدا اجرای خودکار سنکرون با دگراه در پس‌زمینه برای شمارش تماس‌های جدید
    await apiClient.post('/api/v1/telephony/sync');
  } catch (syncErr) {
    console.warn('Auto-sync on contacts mount failed, using cached instead:', syncErr);
  } finally {
    // ۲. دریافت مخاطبین به‌روزشده از دیتابیس با شمارنده‌های صحیح و خاموش کردن اسکلت
    await fetchContacts(1);
    isLoading.value = false;
  }
});

// سرچ دی‌بانس شده (۴۰۰ میلی ثانیه)
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
watch(search, () => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    fetchContacts(1);
  }, 400);
});

// ۲. حذف مخاطب با تایید کاربر
const handleDelete = async (contact: Contact) => {
  const confirmDelete = confirm(`آیا از حذف مخاطب "${contact.name || contact.phoneNumber}" مطمئن هستید؟`);
  if (!confirmDelete) return;

  try {
    await apiClient.delete(`/api/v1/contacts/${contact.id}`);
    alert('مخاطب با موفقیت حذف شد.');
    await fetchContacts(pagination.value.page);
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در حذف مخاطب.');
  }
};

// ۳. ثبت دستی مخاطب جدید
const handleCreate = async () => {
  if (!newContactPhone.value.trim()) {
    alert('لطفاً شماره تلفن را وارد کنید.');
    return;
  }
  isSubmitting.value = true;
  try {
    await apiClient.post('/api/v1/contacts', {
      name: newContactName.value.trim() || null,
      phoneNumber: newContactPhone.value.trim()
    });
    alert('مخاطب با موفقیت ثبت/آپدیت شد.');
    isModalOpen.value = false;
    newContactName.value = '';
    newContactPhone.value = '';
    await fetchContacts(1);
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در ثبت مخاطب.');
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
          <h2 class="text-sm font-bold text-slate-800 dark:text-white">دفترچه تلفن هوشمند (CRM)</h2>
          <p class="text-[11px] text-slate-500 mt-0.5">لیست مخاطبینی که حین مکالمه صوتی توسط هوش مصنوعی شناسایی و ذخیره شده‌اند</p>
        </div>
      </div>

      <button
        v-if="hasLicense && !isLoading"
        @click="isModalOpen = true"
        class="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold flex items-center gap-2 shadow-md transition"
      >
        <Plus class="w-4 h-4" />
        <span>افزودن دستی مخاطب</span>
      </button>
    </div>

    <!-- ۱. اگر کاربر لایسنس فعال ندارد (صفحه شیک قفل لایسنس) -->
    <div v-if="!hasLicense && !isLoading" class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 p-12 shadow-sm flex flex-col items-center text-center max-w-xl mx-auto mt-6 gap-5">
      <div class="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center animate-bounce">
        <Lock class="w-8 h-8" />
      </div>
      <h3 class="text-base font-bold text-slate-800 dark:text-white">افزونه مخاطبین فعال نیست!</h3>
      <p class="text-xs text-slate-500 leading-relaxed">
        برای دسترسی به دفترچه تلفن هوشمند و ثبت خودکار نام تماس‌گیرنده‌ها حین مکالمه، ابتدا باید لایسنس افزونه **«دفترچه تلفن صوتی (CRM)»** را برای حداقل یکی از دستیارهای صوتی خود خریداری یا فعال نمایید.
      </p>
      <router-link
        to="/assistants"
        class="px-6 py-3 rounded-xl bg-brand text-white text-xs font-bold flex items-center gap-2 shadow-md hover:bg-brand-dark transition"
      >
        <span>مشاهده فروشگاه افزونه‌ها و دستیارها</span>
        <ArrowLeft class="w-4 h-4" />
      </router-link>
    </div>

    <!-- ۲. صفحه اصلی مدیریت مخاطبین در صورت فعال بودن لایسنس -->
    <template v-else>
      <!-- نوار سرچ -->
      <div v-if="hasLicense" class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
        <div class="relative w-full md:w-72">
          <input
            v-model="search"
            type="text"
            placeholder="جستجوی نام یا شماره تلفن مخاطب..."
            class="w-full px-4 py-2.5 pl-10 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-brand transition"
          />
          <Search class="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        </div>
      </div>

      <!-- جدول مخاطبین -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th class="p-4">نام مخاطب</th>
                <th class="p-4">شماره همراه ایران</th>
                <th class="p-4">تعداد دفعات تماس</th>
                <th class="p-4">آخرین تماس ثبت‌شده</th>
                <th class="p-4">تاریخ اولین ثبت</th>
                <th class="p-4 text-left">عملیات</th>
              </tr>
            </thead>

            <!-- لودینگ اسکلتی -->
            <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="i in 5" :key="'skel-' + i" class="animate-pulse">
                <td class="p-4"><Skeleton width="100px" height="16px" /></td>
                <td class="p-4"><Skeleton width="120px" height="16px" /></td>
                <td class="p-4"><Skeleton width="60px" height="16px" /></td>
                <td class="p-4"><Skeleton width="130px" height="16px" /></td>
                <td class="p-4"><Skeleton width="130px" height="16px" /></td>
                <td class="p-4 text-left"><Skeleton width="30px" height="24px" className="mr-auto" /></td>
              </tr>
            </tbody>

            <!-- در صورت خالی بودن لیست -->
            <tbody v-else-if="!contacts || contacts.length === 0" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr>
                <td colspan="6" class="p-10 text-center text-slate-400 font-medium">
                  هیچ مخاطبی در دفترچه تلفن شما یافت نشد. تماس‌های ورودی هوش مصنوعی به صورت خودکار مخاطبین را ذخیره می‌کنند.
                </td>
              </tr>
            </tbody>

            <!-- رندر دیتای واقعی -->
            <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="contact in contacts" :key="contact.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
                <td class="p-4 font-bold text-slate-850 dark:text-slate-100">
                  <div class="flex items-center gap-2">
                    <div class="w-7 h-7 rounded-lg bg-brand/10 text-brand flex items-center justify-center">
                      <UserCheck class="w-4 h-4" />
                    </div>
                    <span>{{ contact.name || 'نامشخص (نیاز به اعلام مشتری)' }}</span>
                  </div>
                </td>
                <td class="p-4 font-mono font-bold text-slate-700 dark:text-slate-350">{{ contact.phoneNumber }}</td>
                <td class="p-4">
                  <span class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {{ contact.totalCalls }} بار تماس
                  </span>
                </td>
                <td class="p-4 text-slate-500 font-medium flex items-center gap-1.5 mt-2">
                  <Phone class="w-3.5 h-3.5 text-brand" />
                  <span>{{ new Date(contact.lastCallAt).toLocaleString('fa-IR') }}</span>
                </td>
                <td class="p-4 text-slate-400">
                  {{ new Date(contact.createdAt).toLocaleDateString('fa-IR') }}
                </td>
                <td class="p-4 text-left">
                  <button
                    @click="handleDelete(contact)"
                    class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                    title="حذف مخاطب"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- صفحه‌بندی -->
      <div v-if="contacts && contacts.length > 0" class="flex items-center justify-between px-4 py-3 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm text-xs">
        <span class="text-slate-500">
          صفحه {{ pagination.page }} از {{ pagination.totalPages }} (کل مخاطبین CRM شما: {{ pagination.total }} نفر)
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

    <!-- مدال پاپ‌آپ ثبت دستی مخاطب جدید -->
    <div v-if="isModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4">
        
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 class="font-bold text-slate-800 dark:text-white text-sm">ثبت دستی مخاطب جدید در CRM</h3>
          <button @click="isModalOpen = false" class="text-slate-400 hover:text-slate-600">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="flex flex-col gap-3.5 text-right text-xs">
          <div class="flex flex-col gap-1.5">
            <label class="font-semibold text-slate-600 dark:text-slate-300">نام و نام خانوادگی مخاطب (اختیاری):</label>
            <input
              v-model="newContactName"
              type="text"
              placeholder="مثال: علیرضا حسینی"
              class="w-full px-3 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="font-semibold text-slate-600 dark:text-slate-300">شماره تلفن همراه (الزامی):</label>
            <input
              v-model="newContactPhone"
              type="text"
              placeholder="مثال: 09123456789"
              class="w-full px-3 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-left font-mono text-xs focus:outline-none focus:border-brand"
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
            @click="handleCreate"
            :disabled="isSubmitting"
            class="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white font-bold flex items-center gap-1 shadow-md transition disabled:opacity-50"
          >
            <span>ذخیره مخاطب</span>
          </button>
        </div>

      </div>
    </div>

  </div>
</template>