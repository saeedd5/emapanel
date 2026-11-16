<!-- frontend/src/components/support/HumanSupportTab.vue: -->


<script setup lang="ts">
import { Headset, AlertTriangle, PhoneCall, Plus, ShieldAlert } from 'lucide-vue-next';
</script>

<template>
  <div class="flex flex-col items-center justify-center p-8 sm:p-12 min-h-[480px] bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm text-center gap-6">
    
    <!-- آیکون هدست اپراتور با هاله رنگی -->
    <div class="w-20 h-20 rounded-3xl bg-amber-500/10 text-amber-500 flex items-center justify-center shadow-inner">
      <Headset class="w-10 h-10" />
    </div>

    <div class="flex flex-col gap-2 max-w-lg">
      <h3 class="text-base sm:text-lg font-black text-slate-800 dark:text-white">
        مرکز ارتباط با اپراتور و کارشناس انسانی
      </h3>
      
      <!-- 🌟 متن درخواستی شما -->
      <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
        پشتیبانی و چت با اپراتور انسانی فقط برای افرادی که از هوش تلفنی روی خطوط استفاده میکنن در دسترس است.
      </p>
    </div>

    <!-- ⚠️ کادر هشدار درخواستی همراه با دکمه خرید خط -->
    <div class="w-full max-w-md p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-right">
      <div class="flex items-center gap-2.5 text-amber-700 dark:text-amber-400">
        <AlertTriangle class="w-5 h-5 flex-shrink-0" />
        <span class="text-xs font-black">خطی به نام شما نیست</span>
      </div>

      <router-link 
        to="/phone-numbers"
        class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer whitespace-nowrap"
      >
        <Plus class="w-3.5 h-3.5" />
        <span>خرید خط</span>
      </router-link>
    </div>

    <p class="text-[11px] text-slate-400 max-w-sm leading-relaxed">
      به محض تهیه خط اختصاصی و اتصال به سیستم، درگاه گفتگوی مستقیم با پشتیبان فنی به طور خودکار برای شما فعال خواهد شد.
    </p>

  </div>
</template>