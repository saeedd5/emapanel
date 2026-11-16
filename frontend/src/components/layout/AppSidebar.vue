<!-- frontend/src/components/layout/AppSidebar.vue -->
<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { 
  LayoutDashboard, FileText, ShieldCheck, LogOut, 
  Sun, Moon, Bot, Store, Send, ShoppingBag, BookUser, Calendar, PhoneCall, Globe, X,
  UtensilsCrossed
} from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth.store';
import { useThemeStore } from '@/stores/theme.store';
import { useUiStore } from '@/stores/ui.store';

const route = useRoute();
const authStore = useAuthStore();
const themeStore = useThemeStore();
const uiStore = useUiStore();

const menuItems = computed(() => {
  const items: Array<{
    name: string;
    path: string;
    icon: any;
    exact: boolean;
  }> = [
    { name: 'داشبورد', path: '/', icon: LayoutDashboard, exact: true },
    { name: 'گزارشات', path: '/reports', icon: FileText, exact: false },
    { name: 'دستیارها', path: '/assistants', icon: Bot, exact: false },
    { name: 'اتصال به تلفن', path: '/phone-numbers', icon: PhoneCall, exact: false },
    { name: 'افزونه ها', path: '/tools', icon: Store, exact: false },
    { name: 'تلگرام', path: '/telegram', icon: Send, exact: false },
    { name: 'اتصال به ووکامرس', path: '/woocommerce-config', icon: ShoppingBag, exact: false },
    { name: 'مخاطبین', path: '/contacts', icon: BookUser, exact: false },
    { name: 'نوبت‌دهی', path: '/booking', icon: Calendar, exact: false },
    { name: 'رستوران و سفارشات', path: '/restaurant', icon: UtensilsCrossed, exact: false }
  ];

  if (authStore.isAdmin) {
    items.push({ name: 'مدیریت ادمین', path: '/admin', icon: ShieldCheck, exact: false });
  }

  return items;
});

const isActive = (itemPath: string, exact: boolean) => {
  return exact ? route.path === itemPath : route.path.startsWith(itemPath);
};
</script>

<template>
  <div>
    <!-- لایه تاریک پس‌زمینه موبایل -->
    <div
      v-if="uiStore.isSidebarOpen"
      @click="uiStore.closeSidebar"
      class="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-300"
    ></div>

    <!-- منوی سایدبار -->
    <aside
      :class="[
        'bg-[#0a91d5] text-white flex flex-col justify-between z-50 select-none backdrop-blur-md transition-all duration-300 ease-in-out',
        'lg:fixed lg:top-[30px] lg:right-[30px] lg:h-[calc(100vh-60px)] lg:w-[260px] lg:border-[8px] lg:border-white/20 lg:dark:border-slate-800/40 lg:rounded-2xl lg:shadow-2xl lg:translate-x-0 lg:p-5',
        'fixed top-0 right-0 h-full w-[270px] shadow-2xl p-5 border-l-4 border-white/20',
        uiStore.isSidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
      ]"
    >
      <!-- بخش بالایی -->
      <div class="flex flex-col gap-6">
        <div class="flex items-center justify-between px-1">
          <div class="flex items-center justify-center w-full">
            <div class="flex flex-col items-center text-center">
              <span class="font-black text-lg tracking-wide">EMA</span>
              <span class="text-[10px] font-bold text-white/80">Voice Si Platform</span>
            </div>
          </div>

          <button
            @click="uiStore.closeSidebar"
            class="lg:hidden p-1.5 rounded-lg text-white/80 hover:bg-white/20 transition cursor-pointer"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <!-- لیست لینک‌های منو -->
        <nav class="flex flex-col gap-1.5 overflow-y-auto max-h-[58vh] pr-1">
          <router-link
            v-for="item in menuItems"
            :key="item.path"
            :to="item.path"
            @click="uiStore.closeSidebar"
            :class="[
              'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer',
              isActive(item.path, item.exact)
                ? 'bg-white text-[#0a91d5] shadow-lg font-black translate-x-[-2px]'
                : 'text-white/95 hover:bg-white/15 font-bold'
            ]"
          >
            <div class="flex items-center gap-3">
              <component :is="item.icon" class="w-4 h-4 flex-shrink-0" />
              <span>{{ item.name }}</span>
            </div>
          </router-link>
        </nav>
      </div>

      <!-- بخش پایینی -->
      <div class="flex flex-col gap-2 pt-3 border-t border-white/20">
        <button
          @click="themeStore.toggleTheme"
          class="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
        >
          <span class="flex items-center gap-2">
            <Sun v-if="themeStore.isDark" class="w-3.5 h-3.5 text-amber-300" />
            <Moon v-else class="w-3.5 h-3.5 text-white" />
            <span>حالت {{ themeStore.isDark ? 'روشن' : 'تاریک' }}</span>
          </span>
          <span class="text-[10px] font-bold opacity-80">{{ themeStore.isDark ? 'Dark' : 'Light' }}</span>
        </button>

        <a
          href="https://emait.ir"
          target="_blank"
          rel="noopener noreferrer"
          class="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-white/95 hover:bg-white/15 transition cursor-pointer"
        >
          <Globe class="w-3.5 h-3.5" />
          <span>برگشت به سایت</span>
        </a>

        <button
          @click="authStore.logout"
          class="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-white/95 hover:bg-red-500/80 transition cursor-pointer"
        >
          <LogOut class="w-3.5 h-3.5" />
          <span>خروج</span>
        </button>
      </div>
    </aside>
  </div>
</template>