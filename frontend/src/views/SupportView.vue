<script setup lang="ts">
import { ref } from 'vue';
import { Bot, Headset, LifeBuoy } from 'lucide-vue-next';
import AiSupportTab from '@/components/support/AiSupportTab.vue';
import HumanSupportTab from '@/components/support/HumanSupportTab.vue';

const activeTab = ref<'ai' | 'human'>('ai');
</script>

<template>
  <div class="flex flex-col gap-6 text-right pb-10 max-w-5xl mx-auto">
    
    <!-- هدر صفحه -->
    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white/80 dark:bg-slate-900/80 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-2xl bg-[#0a91d5]/10 text-[#0a91d5] flex items-center justify-center flex-shrink-0">
          <LifeBuoy class="w-6 h-6" />
        </div>
        <div>
          <h2 class="text-base sm:text-lg font-black text-slate-800 dark:text-white">پشتیبانی و راهنمایی</h2>
          <p class="text-xs text-slate-400 mt-0.5">پاسخ به سوالات فنی و همراهی شما در راه‌اندازی دستیارهای صوتی</p>
        </div>
      </div>

      <!-- 🌟 سوییچ انتخاب تب‌ها -->
      <div class="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 text-xs font-bold w-full sm:w-auto shadow-inner">
        <button
          type="button"
          @click="activeTab = 'ai'"
          :class="[
            'flex-1 sm:flex-none px-4 py-2 rounded-lg transition flex items-center justify-center gap-2 cursor-pointer',
            activeTab === 'ai' 
              ? 'bg-[#0a91d5] text-white shadow-sm' 
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
          ]"
        >
          <Bot class="w-4 h-4" />
          <span>پشتیبانی با هوش مصنوعی اِما</span>
        </button>

        <button
          type="button"
          @click="activeTab = 'human'"
          :class="[
            'flex-1 sm:flex-none px-4 py-2 rounded-lg transition flex items-center justify-center gap-2 cursor-pointer',
            activeTab === 'human' 
              ? 'bg-amber-500 text-white shadow-sm' 
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
          ]"
        >
          <Headset class="w-4 h-4" />
          <span>پشتیبانی انسانی</span>
        </button>
      </div>
    </div>

    <!-- بدنه تب‌های داینامیک -->
    <transition mode="out-in" enter-active-class="transition duration-150 ease-out" enter-from-class="opacity-0 translate-y-1" enter-to-class="opacity-100 translate-y-0">
      <AiSupportTab v-if="activeTab === 'ai'" />
      <HumanSupportTab v-else />
    </transition>

  </div>
</template>