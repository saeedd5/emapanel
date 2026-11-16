<!-- frontend/src/views/admin/components/AdminMonitoringTab.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { Download, Server, Copy, Briefcase, Check } from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import Skeleton from '@/components/common/Skeleton.vue';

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

const partnerList = ref<PartnerSubmission[]>([]);
const sipList = ref<SipSubmission[]>([]);
const monitoringStats = ref<MonitoringStats>({ pdfDownloads: 0, partnerCount: 0, sipCount: 0 });
const isLoading = ref<boolean>(true);
const copiedId = ref<string | null>(null);

const isPartnersEmpty = computed(
  () => !isLoading.value && (!partnerList.value || partnerList.value.length === 0)
);
const isSipEmpty = computed(
  () => !isLoading.value && (!sipList.value || sipList.value.length === 0)
);

const fetchMonitoringData = async () => {
  isLoading.value = true;
  try {
    const [statsRes, partnersRes, sipRes] = await Promise.all([
      apiClient.get('/api/v1/admin/monitoring/stats'),
      apiClient.get('/api/v1/admin/monitoring/partners'),
      apiClient.get('/api/v1/admin/monitoring/sip-lines'),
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

const copyPassword = async (pass: string, id: string) => {
  try {
    await navigator.clipboard.writeText(pass);
    copiedId.value = id;
    setTimeout(() => {
      copiedId.value = null;
    }, 2000);
  } catch {}
};

onMounted(fetchMonitoringData);
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- ۳ کارت آماری -->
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

    <!-- جدول پارتنرشیپ -->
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
              <td colspan="5" class="p-8 text-center text-slate-400 font-medium">هنوز درخواستی برای پارتنرشیپ ثبت نشده است.</td>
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

    <!-- جدول SIP -->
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
              <td colspan="5" class="p-8 text-center text-slate-400 font-medium">هیچ اطلاعات خطی توسط کاربران ثبت نشده است.</td>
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
                  <button type="button" @click="copyPassword(s.sipPassword, s.id)" class="text-slate-400 hover:text-brand cursor-pointer" title="کپی پسورد">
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
</template>