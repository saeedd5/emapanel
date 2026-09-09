<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { 
  ShieldCheck, Plus, Trash2, Users, Loader2, Bot, Check, X, 
  Eye, Activity, Download, Server, PhoneCall, Copy, Briefcase, FileText 
} from 'lucide-vue-next';
import { adminApi } from '@/api/admin.api';
import { apiClient } from '@/api/client';
import type { WhitelistItem, User, Pagination as PaginationType } from '@/types';
import Skeleton from '@/components/common/Skeleton.vue';
import Pagination from '@/components/common/Pagination.vue';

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

interface PartnerSubmission {
  id: string;
  name: string;
  job: string;
  phone: string;
  note?: string;
  createdAt: string;
}

interface SipSubmission {
  id: string;
  name: string;
  userPhone?: string;
  sipServer: string;
  sipPassword: string;
  createdAt: string;
}

interface MonitoringStats {
  pdfDownloads: number;
  partnerCount: number;
  sipCount: number;
}

// تب‌های ۴ گانه ادمین
const activeTab = ref<'WHITELIST' | 'USERS' | 'ASSISTANTS' | 'MONITORING'>('WHITELIST');

const whitelist = ref<WhitelistItem[]>([]);
const usersList = ref<User[]>([]);
const assistantsList = ref<AssistantItem[]>([]);
const partnerList = ref<PartnerSubmission[]>([]);
const sipList = ref<SipSubmission[]>([]);
const monitoringStats = ref<MonitoringStats>({ pdfDownloads: 0, partnerCount: 0, sipCount: 0 });

const isLoading = ref<boolean>(true);
const isSubmitting = ref<boolean>(false);
const processingId = ref<string | null>(null);
const copiedId = ref<string | null>(null);

const selectedAssistant = ref<AssistantItem | null>(null);
const isPromptModalOpen = ref<boolean>(false);

const userPagination = ref<PaginationType>({
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1
});

const newPhone = ref<string>('');
const newNote = ref<string>('');
const formError = ref<string>('');
const formSuccess = ref<string>('');

// محاسبات ایزوله برای جلوگیری از باگ VDOM
const isWhitelistEmpty = computed(() => !isLoading.value && (!whitelist.value || whitelist.value.length === 0));
const isUsersEmpty = computed(() => !isLoading.value && (!usersList.value || usersList.value.length === 0));
const isAssistantsEmpty = computed(() => !isLoading.value && (!assistantsList.value || assistantsList.value.length === 0));
const isPartnersEmpty = computed(() => !isLoading.value && (!partnerList.value || partnerList.value.length === 0));
const isSipEmpty = computed(() => !isLoading.value && (!sipList.value || sipList.value.length === 0));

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

const fetchUsers = async (page = 1) => {
  isLoading.value = true;
  try {
    const res = await adminApi.getUsers({ page, limit: userPagination.value.limit });
    const data = res.data?.data;
    usersList.value = Array.isArray(data?.users) ? data.users : (Array.isArray(data) ? data : []);
    if (data && typeof data === 'object') {
      userPagination.value = {
        page: data.page || page,
        limit: userPagination.value.limit,
        total: data.total || 0,
        totalPages: data.totalPages || 1
      };
    }
  } catch (error) {
    console.error('Error fetching users:', error);
    usersList.value = [];
  } finally {
    isLoading.value = false;
  }
};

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

// واکشی دیتای اختصاصی مانیتورینگ (آمار، فرم‌های پارتنر و خطوط SIP)
const fetchMonitoringData = async () => {
  isLoading.value = true;
  try {
    const [statsRes, partnersRes, sipRes] = await Promise.all([
      apiClient.get('/api/v1/admin/monitoring/stats'),
      apiClient.get('/api/v1/admin/monitoring/partners'),
      apiClient.get('/api/v1/admin/monitoring/sip-lines')
    ]);

    monitoringStats.value = statsRes.data?.data || { pdfDownloads: 0, partnerCount: 0, sipCount: 0 };
    partnerList.value = Array.isArray(partnersRes.data?.data) ? partnersRes.data.data : [];
    sipList.value = Array.isArray(sipRes.data?.data) ? sipRes.data.data : [];
  } catch (error) {
    console.error('Error fetching monitoring data:', error);
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  fetchWhitelist();
});

const handleTabChange = (tab: 'WHITELIST' | 'USERS' | 'ASSISTANTS' | 'MONITORING') => {
  activeTab.value = tab;
  formError.value = '';
  formSuccess.value = '';
  if (tab === 'WHITELIST') {
    fetchWhitelist();
  } else if (tab === 'USERS') {
    fetchUsers(1);
  } else if (tab === 'ASSISTANTS') {
    fetchAssistants();
  } else if (tab === 'MONITORING') {
    fetchMonitoringData();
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
      note: newNote.value.trim() || undefined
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

const copyPassword = async (pass: string, id: string) => {
  try {
    await navigator.clipboard.writeText(pass);
    copiedId.value = id;
    setTimeout(() => {
      copiedId.value = null;
    }, 2000);
  } catch (e) {}
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right pb-10">
    
    <!-- نوار تب‌های ۴ گانه ادمین -->
    <div class="flex flex-wrap items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
      <button
        @click="handleTabChange('WHITELIST')"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition',
          activeTab === 'WHITELIST' ? 'bg-brand text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <ShieldCheck class="w-4 h-4" />
        <span>لیست سفید ادمین</span>
      </button>

      <button
        @click="handleTabChange('USERS')"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition',
          activeTab === 'USERS' ? 'bg-brand text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <Users class="w-4 h-4" />
        <span>کاربران سیستم</span>
      </button>

      <button
        @click="handleTabChange('ASSISTANTS')"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition',
          activeTab === 'ASSISTANTS' ? 'bg-brand text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <Bot class="w-4 h-4" />
        <span>درخواست‌های دستیار</span>
      </button>

      <!-- تب جدید: مانیتورینگ -->
      <button
        @click="handleTabChange('MONITORING')"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition',
          activeTab === 'MONITORING' ? 'bg-brand text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <Activity class="w-4 h-4" />
        <span>مانیتورینگ و سرنخ‌ها</span>
      </button>
    </div>

    <!-- تب اول: Whitelist -->
    <div v-if="activeTab === 'WHITELIST'" class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-4 h-fit">
        <h3 class="font-bold text-sm text-slate-800 dark:text-white flex items-center gap-2">
          <Plus class="w-4 h-4 text-brand" /> افزودن ادمین جدید
        </h3>
        <div v-if="formError" class="p-3 bg-red-50 text-red-600 rounded-xl text-xs">{{ formError }}</div>
        <div v-if="formSuccess" class="p-3 bg-emerald-50 text-emerald-600 rounded-xl text-xs">{{ formSuccess }}</div>
        <form @submit.prevent="handleAddAdmin" class="flex flex-col gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">شماره موبایل</label>
            <input v-model="newPhone" type="text" maxlength="11" placeholder="09xxxxxxxxx" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 text-xs focus:outline-none focus:border-brand" />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">یادداشت / سمت</label>
            <input v-model="newNote" type="text" placeholder="مثلاً: مدیر ارشد" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 text-xs focus:outline-none focus:border-brand" />
          </div>
          <button type="submit" :disabled="isSubmitting" class="w-full py-2.5 mt-2 bg-brand text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2">
            <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
            <span>ثبت در لیست مجاز</span>
          </button>
        </form>
      </div>

      <div class="lg:col-span-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <table class="w-full text-right text-xs">
          <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
            <tr><th class="p-4">شماره موبایل</th><th class="p-4">یادداشت</th><th class="p-4">تاریخ ثبت</th><th class="p-4 text-left">عملیات</th></tr>
          </thead>
          <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="i in 4" :key="'w-skel-' + i"><td class="p-4"><Skeleton width="100px" height="16px" /></td><td class="p-4"><Skeleton width="120px" height="16px" /></td><td class="p-4"><Skeleton width="80px" height="16px" /></td><td class="p-4 text-left"><Skeleton width="30px" height="20px" className="mr-auto" /></td></tr>
          </tbody>
          <tbody v-else-if="isWhitelistEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr><td colspan="4" class="p-8 text-center text-slate-400 font-medium">هیچ شماره‌ای در لیست مجاز ثبت نشده است.</td></tr>
          </tbody>
          <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="item in whitelist" :key="item.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
              <td class="p-4 font-bold text-slate-800 dark:text-slate-100 font-mono">{{ item.phoneNumber }}</td>
              <td class="p-4 text-slate-600 dark:text-slate-300">{{ item.note || '-' }}</td>
              <td class="p-4 text-slate-500">{{ item.createdAt ? new Date(item.createdAt).toLocaleDateString('fa-IR') : '-' }}</td>
              <td class="p-4 text-left"><button @click="handleDeleteAdmin(item.id, item.phoneNumber)" class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"><Trash2 class="w-4 h-4" /></button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- تب دوم: Users -->
    <div v-else-if="activeTab === 'USERS'" class="flex flex-col gap-4">
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <table class="w-full text-right text-xs">
          <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
            <tr><th class="p-4">شناسه کاربر</th><th class="p-4">شماره موبایل</th><th class="p-4">وضعیت</th><th class="p-4">نقش</th><th class="p-4">تاریخ ثبت‌نام</th></tr>
          </thead>
          <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="i in 5" :key="'u-skel-' + i"><td class="p-4"><Skeleton width="120px" height="16px" /></td><td class="p-4"><Skeleton width="100px" height="16px" /></td><td class="p-4"><Skeleton width="50px" height="16px" /></td><td class="p-4"><Skeleton width="60px" height="16px" /></td><td class="p-4"><Skeleton width="80px" height="16px" /></td></tr>
          </tbody>
          <tbody v-else-if="isUsersEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr><td colspan="5" class="p-8 text-center text-slate-400 font-medium">هیچ کاربری یافت نشد.</td></tr>
          </tbody>
          <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="u in usersList" :key="u.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
              <td class="p-4 font-mono text-[11px] text-slate-500">{{ u.id }}</td>
              <td class="p-4 font-bold font-mono">{{ u.phoneNumber }}</td>
              <td class="p-4"><span :class="['px-2 py-0.5 rounded text-[10px] font-bold', u.isActive !== false ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600']">{{ u.isActive !== false ? 'فعال' : 'غیرفعال' }}</span></td>
              <td class="p-4"><span :class="['px-2 py-0.5 rounded text-[10px] font-bold', u.role === 'ADMIN' ? 'bg-purple-500/10 text-purple-600' : 'bg-slate-200 text-slate-700']">{{ u.role }}</span></td>
              <td class="p-4 text-slate-500">{{ u.createdAt ? new Date(u.createdAt).toLocaleDateString('fa-IR') : '-' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Pagination :page="userPagination.page" :total-pages="userPagination.totalPages" @change="(newPage) => fetchUsers(newPage)" />
    </div>

    <!-- تب سوم: Assistants -->
    <div v-else-if="activeTab === 'ASSISTANTS'" class="flex flex-col gap-4">
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <table class="w-full text-right text-xs">
          <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
            <tr><th class="p-4">نام دستیار</th><th class="p-4">شماره کاربر</th><th class="p-4">صدا</th><th class="p-4">وضعیت</th><th class="p-4">شناسه</th><th class="p-4 text-left">عملیات</th></tr>
          </thead>
          <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="i in 5" :key="'ast-skel-' + i"><td class="p-4"><Skeleton width="110px" height="16px" /></td><td class="p-4"><Skeleton width="100px" height="16px" /></td><td class="p-4"><Skeleton width="50px" height="16px" /></td><td class="p-4"><Skeleton width="70px" height="16px" /></td><td class="p-4"><Skeleton width="80px" height="16px" /></td><td class="p-4 text-left"><Skeleton width="100px" height="24px" className="mr-auto" /></td></tr>
          </tbody>
          <tbody v-else-if="isAssistantsEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr><td colspan="6" class="p-8 text-center text-slate-400 font-medium">هیچ درخواست دستیاری ثبت نشده است.</td></tr>
          </tbody>
          <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
            <tr v-for="item in assistantsList" :key="item.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
              <td class="p-4 font-bold text-slate-800 dark:text-slate-100">{{ item.name }}</td>
              <td class="p-4 font-mono">{{ item.user?.phoneNumber || '-' }}</td>
              <td class="p-4">{{ item.voiceType === 'MALE' ? 'مرد' : 'زن' }}</td>
              <td class="p-4"><span :class="['px-2 py-0.5 rounded text-[10px] font-bold', item.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-600' : item.status === 'REJECTED' ? 'bg-rose-500/10 text-rose-600' : 'bg-amber-500/10 text-amber-600']">{{ item.status === 'APPROVED' ? 'تایید شده' : item.status === 'REJECTED' ? 'رد شده' : 'در انتظار' }}</span></td>
              <td class="p-4 font-mono text-slate-400">{{ item.dograhAgentId || '-' }}</td>
              <td class="p-4 text-left flex items-center justify-end gap-1.5">
                <button @click="openPromptModal(item)" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Eye class="w-4 h-4" /></button>
                <template v-if="item.status === 'PENDING'">
                  <button @click="handleApproveAssistant(item.id)" :disabled="processingId !== null" class="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"><Loader2 v-if="processingId === item.id" class="w-4 h-4 animate-spin" /><Check v-else class="w-4 h-4" /></button>
                  <button @click="handleRejectAssistant(item.id)" :disabled="processingId !== null" class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"><X class="w-4 h-4" /></button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- تب چهارم جدید: مانیتورینگ، دانلود PDF و سرنخ‌ها -->
    <div v-else-if="activeTab === 'MONITORING'" class="flex flex-col gap-6">
      
      <!-- ۳ کارت آماری سریع مانیتورینگ -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">تعداد کل دانلود کاتالوگ PDF</span>
            <Skeleton v-if="isLoading" width="50px" height="24px" />
            <span v-else class="text-2xl font-black text-slate-800 dark:text-white">
              {{ monitoringStats.pdfDownloads.toLocaleString('fa-IR') }}
            </span>
          </div>
          <div class="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center">
            <Download class="w-5 h-5" />
          </div>
        </div>

        <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">درخواست‌های پارتنرشیپ ثبت‌شده</span>
            <Skeleton v-if="isLoading" width="50px" height="24px" />
            <span v-else class="text-2xl font-black text-slate-800 dark:text-white">
              {{ monitoringStats.partnerCount.toLocaleString('fa-IR') }}
            </span>
          </div>
          <div class="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
            <Briefcase class="w-5 h-5" />
          </div>
        </div>

        <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div class="flex flex-col gap-1">
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">خطوط SIP ارسالی کاربران</span>
            <Skeleton v-if="isLoading" width="50px" height="24px" />
            <span v-else class="text-2xl font-black text-slate-800 dark:text-white">
              {{ monitoringStats.sipCount.toLocaleString('fa-IR') }}
            </span>
          </div>
          <div class="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <Server class="w-5 h-5" />
          </div>
        </div>

      </div>

      <!-- جدول ۱: درخواست‌های نمایندگی و پارتنرشیپ -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <Briefcase class="w-4 h-4 text-purple-500" />
          <h3 class="font-bold text-xs text-slate-800 dark:text-white">لیست درخواست‌های پارتنرشیپ و همکاری در فروش</h3>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th class="p-4">نام و نام خانوادگی</th>
                <th class="p-4">شغل / حوزه فعالیت</th>
                <th class="p-4">شماره موبایل</th>
                <th class="p-4">توضیحات و پتانسیل فروش</th>
                <th class="p-4">تاریخ ثبت</th>
              </tr>
            </thead>

            <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="i in 3" :key="'p-skel-' + i">
                <td class="p-4"><Skeleton width="100px" height="16px" /></td>
                <td class="p-4"><Skeleton width="110px" height="16px" /></td>
                <td class="p-4"><Skeleton width="100px" height="16px" /></td>
                <td class="p-4"><Skeleton width="180px" height="16px" /></td>
                <td class="p-4"><Skeleton width="80px" height="16px" /></td>
              </tr>
            </tbody>

            <tbody v-else-if="isPartnersEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr>
                <td colspan="5" class="p-8 text-center text-slate-400 font-medium">
                  هنوز درخواستی برای پارتنرشیپ ثبت نشده است.
                </td>
              </tr>
            </tbody>

            <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="p in partnerList" :key="p.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
                <td class="p-4 font-bold text-slate-800 dark:text-slate-100">{{ p.name }}</td>
                <td class="p-4 text-slate-600 dark:text-slate-300">{{ p.job }}</td>
                <td class="p-4 font-mono font-bold text-brand">{{ p.phone }}</td>
                <td class="p-4 text-slate-500 max-w-xs truncate">{{ p.note || '-' }}</td>
                <td class="p-4 text-slate-400">{{ new Date(p.createdAt).toLocaleDateString('fa-IR') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- جدول ۲: اطلاعات خطوط تلفن شخصی و ترانک‌های SIP کاربران -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <Server class="w-4 h-4 text-emerald-500" />
          <h3 class="font-bold text-xs text-slate-800 dark:text-white">اطلاعات ترانک‌های SIP و خطوط اختصاصی کاربران</h3>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th class="p-4">نام شخص / شرکت</th>
                <th class="p-4">شماره کاربر</th>
                <th class="p-4">آدرس سرور سیپ (SIP Server)</th>
                <th class="p-4">رمز عبور خط</th>
                <th class="p-4">تاریخ ارسال</th>
              </tr>
            </thead>

            <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="i in 3" :key="'s-skel-' + i">
                <td class="p-4"><Skeleton width="110px" height="16px" /></td>
                <td class="p-4"><Skeleton width="100px" height="16px" /></td>
                <td class="p-4"><Skeleton width="140px" height="16px" /></td>
                <td class="p-4"><Skeleton width="110px" height="16px" /></td>
                <td class="p-4"><Skeleton width="80px" height="16px" /></td>
              </tr>
            </tbody>

            <tbody v-else-if="isSipEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr>
                <td colspan="5" class="p-8 text-center text-slate-400 font-medium">
                  هیچ اطلاعات خطی توسط کاربران ثبت نشده است.
                </td>
              </tr>
            </tbody>

            <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr v-for="s in sipList" :key="s.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
                <td class="p-4 font-bold text-slate-800 dark:text-slate-100">{{ s.name }}</td>
                <td class="p-4 font-mono font-bold">{{ s.userPhone || '-' }}</td>
                <td class="p-4 font-mono text-brand">{{ s.sipServer }}</td>
                <td class="p-4">
                  <div class="flex items-center gap-2">
                    <span class="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded">{{ s.sipPassword }}</span>
                    <button @click="copyPassword(s.sipPassword, s.id)" class="text-slate-400 hover:text-brand" title="کپی پسورد">
                      <Check v-if="copiedId === s.id" class="w-3.5 h-3.5 text-emerald-500" />
                      <Copy v-else class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
                <td class="p-4 text-slate-400">{{ new Date(s.createdAt).toLocaleDateString('fa-IR') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

    </div>

    <!-- مدال پرامپت دستیار -->
    <div v-if="isPromptModalOpen && selectedAssistant" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 max-h-[85vh]">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 class="font-bold text-slate-800 dark:text-white text-base">پرامپت: {{ selectedAssistant.name }}</h3>
          <button @click="isPromptModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1"><X class="w-5 h-5" /></button>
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
          <button @click="isPromptModalOpen = false" class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">بستن</button>
        </div>
      </div>
    </div>

  </div>
</template>
