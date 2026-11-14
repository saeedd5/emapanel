<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import { 
  X, User, Phone, Save, Loader2, Info, 
  BrainCircuit, Sparkles, CheckCircle2 
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/stores/auth.store';

const props = defineProps<{
  isOpen: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const authStore = useAuthStore();
const nameInput = ref<string>('');
const isSaving = ref<boolean>(false);
const saveSuccess = ref<boolean>(false);
const isLoadingData = ref<boolean>(false);

// دیتای زنده لود شده از سرور
const liveProfileData = ref<any>(null);

// دریافت زنده اطلاعات پروفایل و متادیتای تماس‌ها از سرور به محض باز شدن مدال
const fetchFreshProfile = async () => {
  isLoadingData.value = true;
  try {
    const res = await apiClient.get('/api/v1/auth/profile');
    if (res.data?.success && res.data?.data) {
      liveProfileData.value = res.data.data;
      nameInput.value = res.data.data.name || '';
      // هماهنگ‌سازی استور فرانت‌اند
      if (authStore.user) {
        (authStore.user as any).name = res.data.data.name;
      }
    }
  } catch (err) {
    // در صورت خطا، از دیتای کش‌شده استور استفاده کن
    nameInput.value = (authStore.user as any)?.name || '';
  } finally {
    isLoadingData.value = false;
  }
};

watch(() => props.isOpen, (open) => {
  if (open) {
    saveSuccess.value = false;
    fetchFreshProfile();
  }
});

// استخراج حافظه مکالمه (با اولویت دیتای زنده مخاطب)
const conversationMemory = computed(() => {
  const meta: any = liveProfileData.value?.metadata || (authStore.user as any)?.metadata || {};
  return {
    permanentProfile: meta.permanent_profile || meta.permanentProfile || 'هنوز فکت یا شناسنامه ماندگاری از سوابق مکالمات ثبت نشده است.',
    lastInteraction: meta.last_interaction || meta.lastInteraction || 'سابقه مکالمه اخیری ثبت نشده است.',
    nextStep: meta.next_step || meta.nextStep || ''
  };
});

// ذخیره نام کاربر
const handleSaveName = async () => {
  if (!nameInput.value.trim()) return;
  isSaving.value = true;
  saveSuccess.value = false;

  try {
    const res = await apiClient.put('/api/v1/auth/profile', {
      name: nameInput.value.trim()
    });

    // آپدیت سریع استور سراسری
    if (authStore.user) {
      (authStore.user as any).name = nameInput.value.trim();
    }
    
    saveSuccess.value = true;
    setTimeout(() => { saveSuccess.value = false; }, 3000);
  } catch (error: any) {
    alert(error?.response?.data?.message || 'خطا در ذخیره نام.');
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <div 
    v-if="isOpen" 
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all text-right"
    @click="emit('close')"
  >
    <div 
      class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
      @click.stop
    >
      
      <!-- هدر مدال -->
      <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5">
        <div class="flex items-center gap-2.5">
          <div class="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center">
            <User class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-sm sm:text-base font-black text-slate-800 dark:text-white">اطلاعات حساب کاربری</h3>
            <p class="text-[11px] text-slate-400 mt-0.5">مشخصات هویتی و حافظه هوش تلفنی شما در سامانه</p>
          </div>
        </div>
        <button @click="emit('close')" class="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- فیلد ۱: شماره تلفن قفل‌شده -->
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between">
          <label class="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Phone class="w-3.5 h-3.5 text-slate-400" />
            <span>شماره همراه رسمی</span>
          </label>
          
          <div class="relative group cursor-pointer inline-flex items-center">
            <span class="text-[10px] text-amber-500 font-bold flex items-center gap-1 bg-amber-500/10 px-2 py-0.5 rounded-md">
              <Info class="w-3 h-3 flex-shrink-0" />
              غیرقابل تغییر
            </span>

            <div class="absolute bottom-full left-0 mb-2 hidden group-hover:block w-72 p-2.5 bg-slate-900 text-white text-[11px] rounded-xl shadow-2xl z-50 leading-relaxed border border-slate-700 pointer-events-none">
              تغییر شماره به منزله انتقال مالکیت حساب رسمی اِماتکنولوژی می‌باشد. در صورت انتقال شماره به شخص دیگر، از طریق پشتیبانی اقدام کنید.
            </div>
          </div>
        </div>

        <div class="relative">
          <input 
            type="text" 
            :value="authStore.user?.phoneNumber" 
            disabled 
            class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-xs font-bold text-slate-500 dark:text-slate-400 ltr text-left cursor-not-allowed select-none"
          />
        </div>
      </div>

      <!-- فیلد ۲: ویرایش نام کاربر -->
      <div class="flex flex-col gap-1.5">
        <label class="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between">
          <span>نام و نام خانوادگی</span>
          <span v-if="saveSuccess" class="text-[10px] text-emerald-500 font-bold flex items-center gap-1">
            <CheckCircle2 class="w-3 h-3" />
            ذخیره شد
          </span>
        </label>

        <div class="flex items-center gap-2">
          <input 
            v-model="nameInput"
            type="text" 
            placeholder="نام خود را وارد کنید..."
            class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none focus:border-brand"
            @keyup.enter="handleSaveName"
          />

          <button
            type="button"
            @click="handleSaveName"
            :disabled="isSaving || !nameInput.trim()"
            class="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-brand/20 transition cursor-pointer disabled:opacity-50"
          >
            <Loader2 v-if="isSaving" class="w-3.5 h-3.5 animate-spin" />
            <Save v-else class="w-3.5 h-3.5" />
            <span>ذخیره</span>
          </button>
        </div>
      </div>

      <!-- فیلد ۳: باکس نمایش دیتای متای مکالمات صوتی (هوش تلفنی) -->
      <div class="flex flex-col gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <BrainCircuit class="w-4 h-4 text-purple-500" />
            حافظه متای مکالمات صوتی (هوش تلفنی)
          </span>
          <span v-if="isLoadingData" class="text-[10px] text-slate-400 flex items-center gap-1">
            <Loader2 class="w-3 h-3 animate-spin" />
            در حال دریافت حافظه...
          </span>
          <span v-else class="text-[9px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 font-bold">
            ثبت خودکار در مکالمه
          </span>
        </div>

        <div class="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-700/60 flex flex-col gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <div>
            <span class="text-[10px] font-bold text-slate-400 block mb-0.5">شناسنامه ماندگار (Permanent Profile):</span>
            <p class="leading-relaxed bg-white dark:bg-slate-800 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
              {{ conversationMemory.permanentProfile }}
            </p>
          </div>

          <div>
            <span class="text-[10px] font-bold text-slate-400 block mb-0.5">خلاصه آخرین مکالمه (Last Interaction):</span>
            <p class="leading-relaxed bg-white dark:bg-slate-800 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
              {{ conversationMemory.lastInteraction }}
            </p>
          </div>
        </div>
      </div>

      <!-- فوتر مدال -->
      <div class="flex items-center justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
        <button 
          @click="emit('close')" 
          class="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 transition cursor-pointer"
        >
          بستن
        </button>
      </div>

    </div>
  </div>
</template>