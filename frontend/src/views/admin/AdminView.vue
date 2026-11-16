<!-- frontend/src/views/admin/AdminView.vue -->
<script setup lang="ts">
import { ref } from 'vue';
import { ShieldCheck, Users, Bot, Activity, MessageSquare } from 'lucide-vue-next';
import AdminWhitelistTab from './components/AdminWhitelistTab.vue';
import AdminUsersTab from './components/AdminUsersTab.vue';
import AdminAssistantsTab from './components/AdminAssistantsTab.vue';
import AdminMonitoringTab from './components/AdminMonitoringTab.vue';
import AdminChatsTab from './components/AdminChatsTab.vue';

type AdminTab = 'WHITELIST' | 'USERS' | 'ASSISTANTS' | 'MONITORING' | 'CHATS';

const activeTab = ref<AdminTab>('WHITELIST');
</script>

<template>
  <div class="flex flex-col gap-6 text-right pb-10">
    <!-- نوار تب‌های مدیریت -->
    <div class="flex flex-wrap items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
      <button
        type="button"
        @click="activeTab = 'WHITELIST'"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer',
          activeTab === 'WHITELIST'
            ? 'bg-brand text-white shadow-md'
            : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <ShieldCheck class="w-4 h-4" />
        <span>لیست سفید ادمین</span>
      </button>

      <button
        type="button"
        @click="activeTab = 'USERS'"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer',
          activeTab === 'USERS'
            ? 'bg-brand text-white shadow-md'
            : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <Users class="w-4 h-4" />
        <span>کاربران سیستم</span>
      </button>

      <button
        type="button"
        @click="activeTab = 'ASSISTANTS'"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer',
          activeTab === 'ASSISTANTS'
            ? 'bg-brand text-white shadow-md'
            : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <Bot class="w-4 h-4" />
        <span>درخواست‌های دستیار</span>
      </button>

      <button
        type="button"
        @click="activeTab = 'MONITORING'"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer',
          activeTab === 'MONITORING'
            ? 'bg-brand text-white shadow-md'
            : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <Activity class="w-4 h-4" />
        <span>مانیتورینگ و سرنخ‌ها</span>
      </button>

      <button
        type="button"
        @click="activeTab = 'CHATS'"
        :class="[
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer',
          activeTab === 'CHATS'
            ? 'bg-brand text-white shadow-md'
            : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'
        ]"
      >
        <MessageSquare class="w-4 h-4" />
        <span>چت‌های کاربران</span>
      </button>
    </div>

    <!-- محتوای تب انتخاب‌شده -->
    <AdminWhitelistTab v-if="activeTab === 'WHITELIST'" />
    <AdminUsersTab v-else-if="activeTab === 'USERS'" />
    <AdminAssistantsTab v-else-if="activeTab === 'ASSISTANTS'" />
    <AdminMonitoringTab v-else-if="activeTab === 'MONITORING'" />
    <AdminChatsTab v-else-if="activeTab === 'CHATS'" />
  </div>
</template>