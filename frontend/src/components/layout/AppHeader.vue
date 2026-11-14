<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { UserCheck, Sun, Moon, Menu } from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth.store';
import { useThemeStore } from '@/stores/theme.store';
import { useUiStore } from '@/stores/ui.store';
import { apiClient } from '@/api/client';
import UserProfileModal from '@/components/common/UserProfileModal.vue';

const authStore = useAuthStore();
const themeStore = useThemeStore();
const uiStore = useUiStore();

// کنترل وضعیت باز/بسته بودن مدال
const isProfileModalOpen = ref<boolean>(false);

// 🌟 متغیر محاسباتی کاملاً واکنشی (Reactive) برای نمایش نام در هدر
const userName = computed(() => (authStore.user as any)?.name || '');

// 🌟 استعلام زنده و بی‌صدا در زمان لود صفحه جهت جلوگیری از پریدن اسم موقع رفرش
const syncHeaderProfile = async () => {
  try {
    const res = await apiClient.get('/api/v1/auth/profile');
    if (res.data?.success && res.data?.data?.name) {
      if (authStore.user) {
        (authStore.user as any).name = res.data.data.name;
      }
    }
  } catch (e) {
    // در صورت قطعی اینترنت از دیتای کش استفاده می‌کند
  }
};

// به محض باز شدن پنل، نام جدید از سرور خوانده می‌شود
onMounted(() => {
  syncHeaderProfile();
});
</script>

<template>
  <header class="w-full flex items-center justify-between mb-6 gap-3">
    
    <!-- دکمه همبرگری موبایل + عنوان -->
    <div class="flex items-center gap-3">
      <button
        @click="uiStore.toggleSidebar"
        class="lg:hidden p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-brand hover:bg-brand/10 transition cursor-pointer"
        title="باز کردن منو"
      >
        <Menu class="w-5 h-5" />
      </button>

      <div>
        <h1 class="text-base sm:text-lg font-black text-slate-800 dark:text-white leading-tight">
         اِمــاپنـل
        </h1>
        <span class="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline-block"> مدیریت هوش تلفن اِما و تماس‌ها</span>
      </div>
    </div>

    <!-- اکشن‌های بالای هدر -->
    <div class="flex items-center gap-2.5">
      <!-- دکمه تغییر تم شب/روز -->
      <button
        @click="themeStore.toggleTheme"
        class="p-2 sm:px-3 sm:py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-brand transition flex items-center gap-1.5 cursor-pointer"
        title="تغییر تم"
      >
        <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
        <Moon v-else class="w-4 h-4 text-brand" />
        <span class="hidden md:inline">{{ themeStore.isDark ? 'روز' : 'شب' }}</span>
      </button>

      <!-- بج اطلاعات کاربر (کلیک‌خور جهت باز شدن مدال پروفایل) -->
      <div 
        @click="isProfileModalOpen = true"
        class="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-[#0a91d5] transition cursor-pointer select-none group"
        title="مشاهده و ویرایش مشخصات"
      >
        <!-- آیکون کاربری -->
        <div class="w-8 h-8 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
          <UserCheck class="w-4 h-4" />
        </div>

        <div class="flex flex-col text-right">
          <!-- شماره همراه و نقش -->
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-black text-slate-700 dark:text-slate-200 font-mono ltr text-left">
              {{ authStore.user?.phoneNumber }}
            </span>
            
            <span 
              :class="[
                'text-[9px] font-bold px-1.5 py-0.2 rounded-md',
                authStore.user?.role === 'ADMIN' 
                  ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400' 
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              ]"
            >
              {{ authStore.user?.role === 'ADMIN' ? 'مدیر سیستم' : 'کاربر' }}
            </span>
          </div>

          <!-- نام کاربر یا دکمه آبی ورود نام -->
          <div class="mt-0.5">
            <span v-if="userName" class="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate max-w-[120px] inline-block">
              {{ userName }}
            </span>
            <span v-else class="text-[10px] font-extrabold text-[#0a91d5] hover:underline flex items-center gap-0.5">
              اسمتو وارد کن +
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- مدال پروفایل کاربر (با قابلیت آپدیت آنی نام در هدر به محض ذخیره) -->
    <UserProfileModal 
      :is-open="isProfileModalOpen" 
      @close="isProfileModalOpen = false" 
    />

  </header>
</template>