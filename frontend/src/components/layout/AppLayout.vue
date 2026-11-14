<!-- //frontend/src/componnents/layout/AppLayout.vue: -->
<script setup lang="ts">
import AppSidebar from './AppSidebar.vue';
import AppHeader from './AppHeader.vue';
</script>

<template>
  <div class="min-h-screen bg-silver-200 dark:bg-[#0c121e] flex text-slate-800 dark:text-slate-100 transition-colors overflow-x-hidden">
    
    <!-- سایدبار ریسپانسیو با لایه کشویی و Overlay -->
    <AppSidebar />

    <!-- بخش محتوای اصلی: در دسکتاپ مارجین راست دارد، در موبایل بدون مارجین و فول‌عرض است -->
    <main class="flex-1 w-full lg:mr-[310px] lg:max-w-[calc(100vw-330px)] min-h-screen p-4 sm:p-6 lg:p-8 flex flex-col transition-all duration-300">
      <AppHeader />
      <div class="flex-1 w-full">
        <router-view />
      </div>
    </main>

  </div>
</template>
