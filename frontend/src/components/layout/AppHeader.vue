<script setup lang="ts">
import { UserCheck, Sun, Moon, Menu } from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth.store';
import { useThemeStore } from '@/stores/theme.store';
import { useUiStore } from '@/stores/ui.store';

const authStore = useAuthStore();
const themeStore = useThemeStore();
const uiStore = useUiStore();
</script>

<template>
  <header class="w-full flex items-center justify-between mb-6 gap-3">
    
    <!-- دکمه همبرگری باز کردن منو در موبایل + عنوان -->
    <div class="flex items-center gap-3">
      <button
        @click="uiStore.toggleSidebar"
        class="lg:hidden p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-brand hover:bg-brand/10 transition"
        title="باز کردن منو"
      >
        <Menu class="w-5 h-5" />
      </button>

      <div>
        <h1 class="text-base sm:text-lg font-black text-slate-800 dark:text-white leading-tight">
          پنل هوشمند EmaPanel
        </h1>
        <span class="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline-block">سامانه مدیریت دستیارهای صوتی و تماس‌ها</span>
      </div>
    </div>

    <!-- اکشن‌های بالای هدر -->
    <div class="flex items-center gap-2.5">
      <!-- دکمه دارک/لایت هدر -->
      <button
        @click="themeStore.toggleTheme"
        class="p-2 sm:px-3 sm:py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-brand transition flex items-center gap-1.5"
        title="تغییر تم"
      >
        <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
        <Moon v-else class="w-4 h-4 text-brand" />
        <span class="hidden md:inline">{{ themeStore.isDark ? 'روز' : 'شب' }}</span>
      </button>

      <!-- بج شماره کاربر -->
      <div class="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div class="w-6 h-6 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0">
          <UserCheck class="w-3.5 h-3.5" />
        </div>
        <div class="flex flex-col text-right">
          <span class="text-xs font-bold text-slate-700 dark:text-slate-200 font-mono">{{ authStore.user?.phoneNumber }}</span>
          <span class="text-[9px] text-slate-400 leading-none hidden sm:inline">{{ authStore.user?.role === 'ADMIN' ? 'مدیر سیستم' : 'کاربر' }}</span>
        </div>
      </div>
    </div>

  </header>
</template>
