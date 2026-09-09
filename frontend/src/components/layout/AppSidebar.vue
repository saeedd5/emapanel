<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { 
  LayoutDashboard, FileText, ShieldCheck, LogOut, 
  Sun, Moon, Bot, Store, ShoppingBag, BookUser, Calendar, PhoneCall, Globe, X 
} from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth.store';
import { useThemeStore } from '@/stores/theme.store';
import { useBillingStore } from '@/stores/billing.store';
import { useUiStore } from '@/stores/ui.store';

const route = useRoute();
const authStore = useAuthStore();
const themeStore = useThemeStore();
const billingStore = useBillingStore();
const uiStore = useUiStore();

onMounted(() => {
  if (authStore.isAuthenticated) {
    billingStore.fetchGlobalSubscriptions();
  }
});

const menuItems = computed(() => {
  const items = [
    { name: 'داشبورد', path: '/', icon: LayoutDashboard, exact: true },
    { name: 'گزارشات', path: '/reports', icon: FileText, exact: false },
    { name: 'دستیارها', path: '/assistants', icon: Bot, exact: false },
    { name: 'اتصال به تلفن', path: '/phone-numbers', icon: PhoneCall, exact: false },
    { name: 'ابزارها', path: '/tools', icon: Store, exact: false }
  ];

  if (billingStore.hasWooCommerce) {
    items.push({ name: 'اتصال به ووکامرس', path: '/woocommerce-config', icon: ShoppingBag, exact: false });
  }
  if (billingStore.hasContacts) {
    items.push({ name: 'مخاطبین', path: '/contacts', icon: BookUser, exact: false });
  }
  if (billingStore.hasBooking) {
    items.push({ name: 'نوبت‌دهی', path: '/booking', icon: Calendar, exact: false });
  }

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
    <!-- لایه تاریک پس‌زمینه در موبایل هنگام باز بودن منو -->
    <div
      v-if="uiStore.isSidebarOpen"
      @click="uiStore.closeSidebar"
      class="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-300"
    ></div>

    <!-- منوی سایدبار: در دسکتاپ شناور و در موبایل منوی کشویی سمت راست -->
    <aside
      :class="[
        'bg-[#0a91d5] text-white flex flex-col justify-between z-50 select-none backdrop-blur-md transition-all duration-300 ease-in-out',
        // استایل دسکتاپ: شناور با کادر ۸ پیکسلی و فاصله ۳۰ پیکسل
        'lg:fixed lg:top-[30px] lg:right-[30px] lg:h-[calc(100vh-60px)] lg:w-[260px] lg:border-[8px] lg:border-white/20 lg:dark:border-slate-800/40 lg:rounded-2xl lg:shadow-2xl lg:translate-x-0 lg:p-5',
        // استایل موبایل: پنل کشویی تمام‌ارتفاع از لبه راست
        'fixed top-0 right-0 h-full w-[270px] shadow-2xl p-5 border-l-4 border-white/20',
        uiStore.isSidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
      ]"
    >
      <!-- بخش بالایی: لوگو، دکمه بستن در موبایل و آیتم‌های منو -->
      <div class="flex flex-col gap-6">
        <div class="flex items-center justify-between px-1">
<div class="flex items-center justify-center w-full">
  <div class="flex flex-col items-center text-center">
    <span class="font-bold text-base tracking-wide">Ema Ai</span>
    <span class="text-[10px] text-white/70">Voice Ai Platform</span>
  </div>
</div>

          <!-- دکمه بستن منو (صرفاً در موبایل) -->
          <button
            @click="uiStore.closeSidebar"
            class="lg:hidden p-1.5 rounded-lg text-white/80 hover:bg-white/20 transition"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <nav class="flex flex-col gap-1.5 overflow-y-auto max-h-[55vh] pr-1">
          <router-link
            v-for="item in menuItems"
            :key="item.path"
            :to="item.path"
            @click="uiStore.closeSidebar"
            :class="[
              'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all duration-200',
              isActive(item.path, item.exact)
                ? 'bg-white text-[#0a91d5] shadow-lg font-bold translate-x-[-2px]'
                : 'text-white/90 hover:bg-white/15'
            ]"
          >
            <component :is="item.icon" class="w-4 h-4 flex-shrink-0" />
            <span>{{ item.name }}</span>
          </router-link>
        </nav>
      </div>

      <!-- بخش پایینی سایدبار -->
      <div class="flex flex-col gap-2 pt-3 border-t border-white/20">
        <button
          @click="themeStore.toggleTheme"
          class="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition"
        >
          <span class="flex items-center gap-2">
            <Sun v-if="themeStore.isDark" class="w-3.5 h-3.5 text-amber-300" />
            <Moon v-else class="w-3.5 h-3.5 text-white" />
            <span>حالت {{ themeStore.isDark ? 'روشن' : 'تاریک' }}</span>
          </span>
          <span class="text-[10px] opacity-75">{{ themeStore.isDark ? 'Dark' : 'Light' }}</span>
        </button>

        <a
          href="https://emait.ir"
          target="_blank"
          rel="noopener noreferrer"
          class="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-white/90 hover:bg-white/15 transition"
        >
          <Globe class="w-3.5 h-3.5" />
          <span>برگشت به سایت</span>
        </a>

        <button
          @click="authStore.logout"
          class="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-white/90 hover:bg-red-500/80 transition"
        >
          <LogOut class="w-3.5 h-3.5" />
          <span>خروج</span>
        </button>
      </div>
    </aside>
  </div>
</template>
