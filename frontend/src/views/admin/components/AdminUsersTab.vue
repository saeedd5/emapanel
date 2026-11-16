<!-- frontend/src/views/admin/components/AdminUsersTab.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { adminApi } from '@/api/admin.api';
import type { User, Pagination as PaginationType } from '@/types';
import Skeleton from '@/components/common/Skeleton.vue';
import Pagination from '@/components/common/Pagination.vue';

const usersList = ref<User[]>([]);
const isLoading = ref<boolean>(true);
const userPagination = ref<PaginationType>({
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
});

const isUsersEmpty = computed(
  () => !isLoading.value && (!usersList.value || usersList.value.length === 0)
);

const fetchUsers = async (page = 1) => {
  isLoading.value = true;
  try {
    const res = await adminApi.getUsers({ page, limit: userPagination.value.limit });
    const data = res.data?.data;
    usersList.value = Array.isArray(data?.users) ? data.users : Array.isArray(data) ? data : [];
    if (data && typeof data === 'object') {
      userPagination.value = {
        page: data.page || page,
        limit: userPagination.value.limit,
        total: data.total || 0,
        totalPages: data.totalPages || 1,
      };
    }
  } catch (error) {
    console.error('Error fetching users:', error);
    usersList.value = [];
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => fetchUsers(1));
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
      <table class="w-full text-right text-xs">
        <thead class="bg-silver-100/70 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
          <tr>
            <th class="p-4">شناسه کاربر</th>
            <th class="p-4">شماره موبایل</th>
            <th class="p-4">وضعیت</th>
            <th class="p-4">نقش</th>
            <th class="p-4">تاریخ ثبت‌نام</th>
          </tr>
        </thead>
        <tbody v-if="isLoading" class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr v-for="i in 5" :key="'u-skel-' + i">
            <td class="p-4"><Skeleton width="120px" height="16px" /></td>
            <td class="p-4"><Skeleton width="100px" height="16px" /></td>
            <td class="p-4"><Skeleton width="50px" height="16px" /></td>
            <td class="p-4"><Skeleton width="60px" height="16px" /></td>
            <td class="p-4"><Skeleton width="80px" height="16px" /></td>
          </tr>
        </tbody>
        <tbody v-else-if="isUsersEmpty" class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr>
            <td colspan="5" class="p-8 text-center text-slate-400 font-medium">هیچ کاربری یافت نشد.</td>
          </tr>
        </tbody>
        <tbody v-else class="divide-y divide-slate-100 dark:divide-slate-800/60">
          <tr v-for="u in usersList" :key="u.id" class="hover:bg-silver-100/50 dark:hover:bg-slate-800/40 transition">
            <td class="p-4 font-mono text-[11px] text-slate-500">{{ u.id }}</td>
            <td class="p-4 font-bold font-mono">{{ u.phoneNumber }}</td>
            <td class="p-4">
              <span :class="['px-2 py-0.5 rounded text-[10px] font-bold', u.isActive !== false ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600']">
                {{ u.isActive !== false ? 'فعال' : 'غیرفعال' }}
              </span>
            </td>
            <td class="p-4">
              <span :class="['px-2 py-0.5 rounded text-[10px] font-bold', u.role === 'ADMIN' ? 'bg-purple-500/10 text-purple-600' : 'bg-slate-200 text-slate-700']">
                {{ u.role }}
              </span>
            </td>
            <td class="p-4 text-slate-500">{{ u.createdAt ? new Date(u.createdAt).toLocaleDateString('fa-IR') : '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <Pagination :page="userPagination.page" :total-pages="userPagination.totalPages" @change="newPage => fetchUsers(newPage)" />
  </div>
</template>