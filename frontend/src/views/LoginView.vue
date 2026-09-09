<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { Phone, KeyRound, ArrowLeft, Shield } from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth.store';

const router = useRouter();
const authStore = useAuthStore();

const step = ref<'PHONE' | 'OTP'>('PHONE');
const phoneNumber = ref('');
const otpCode = ref('');
const loading = ref(false);
const errorMessage = ref('');

const handleSendOtp = async () => {
  errorMessage.value = '';
  if (!/^09\d{9}$/.test(phoneNumber.value)) {
    errorMessage.value = 'شماره موبایل باید ۱۱ رقم و با 09 شروع شود.';
    return;
  }

  loading.value = true;
  try {
    await authStore.sendOtp(phoneNumber.value);
    step.value = 'OTP';
  } catch (err: any) {
    errorMessage.value = err.response?.data?.message || 'خطا در ارسال کد تایید';
  } finally {
    loading.value = false;
  }
};

const handleVerifyOtp = async () => {
  errorMessage.value = '';
  if (!/^\d{4}$/.test(otpCode.value)) {
    errorMessage.value = 'کد تایید باید ۴ رقم باشد.';
    return;
  }

  loading.value = true;
  try {
    await authStore.verifyOtp(phoneNumber.value, otpCode.value);
    router.push('/');
  } catch (err: any) {
    errorMessage.value = err.response?.data?.message || 'کد وارد شده نامعتبر است';
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <div class="min-h-screen w-full flex items-center justify-center bg-silver-200 dark:bg-[#0c121e] p-4">
    <div class="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-2xl rounded-3xl p-8 flex flex-col gap-6">
      
      <div class="flex flex-col items-center text-center gap-2">
        <div class="w-14 h-14 bg-[#0a91d5] text-white rounded-2xl flex items-center justify-center shadow-lg shadow-brand/30">
          <Shield class="w-7 h-7" />
        </div>
        <h2 class="text-xl font-black text-slate-800 dark:text-white mt-2">ورود به پنل EmaPanel</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400">سامانه پایش هوشمند گزارشات و مکالمات تلفنی</p>
      </div>

      <div v-if="errorMessage" class="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 rounded-xl text-red-600 dark:text-red-400 text-xs font-medium">
        {{ errorMessage }}
      </div>

      <form v-if="step === 'PHONE'" @submit.prevent="handleSendOtp" class="flex flex-col gap-4">
        <div class="flex flex-col gap-1.5 text-right">
          <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">شماره موبایل</label>
          <div class="relative">
            <input
              v-model="phoneNumber"
              type="text"
              maxlength="11"
              placeholder="09xxxxxxxxx"
              class="w-full px-4 py-3 pl-10 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 text-sm focus:outline-none focus:border-brand transition"
            />
            <Phone class="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          </div>
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full py-3 bg-[#0a91d5] hover:bg-brand-dark text-white rounded-xl font-bold text-sm shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <span>{{ loading ? 'در حال ارسال...' : 'دریافت کد تایید' }}</span>
          <ArrowLeft class="w-4 h-4" />
        </button>
      </form>

      <form v-else @submit.prevent="handleVerifyOtp" class="flex flex-col gap-4">
        <div class="flex flex-col gap-1.5 text-right">
          <div class="flex items-center justify-between">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">کد تایید ۴ رقمی</label>
            <button
              type="button"
              @click="step = 'PHONE'"
              class="text-[11px] text-brand hover:underline"
            >
              ویرایش شماره
            </button>
          </div>
          <div class="relative">
            <input
              v-model="otpCode"
              type="text"
              maxlength="4"
              placeholder="1234"
              class="w-full px-4 py-3 pl-10 text-center tracking-[0.5em] text-lg font-bold rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-brand transition"
            />
            <KeyRound class="w-4 h-4 text-slate-400 absolute left-3 top-4" />
          </div>
        </div>

        <div class="text-center text-xs text-slate-500 dark:text-slate-400">
          <span v-if="authStore.countdown > 0">ارسال مجدد تا {{ authStore.countdown }} ثانیه دیگر</span>
          <button
            v-else
            type="button"
            @click="handleSendOtp"
            class="text-brand font-semibold hover:underline"
          >
            ارسال مجدد کد
          </button>
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full py-3 bg-[#0a91d5] hover:bg-brand-dark text-white rounded-xl font-bold text-sm shadow-md transition disabled:opacity-50"
        >
          {{ loading ? 'در حال بررسی...' : 'ورود به پنل' }}
        </button>
      </form>

    </div>
  </div>
</template>
