<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { Phone, KeyRound, ArrowLeft, Shield, MessageSquare, PhoneCall } from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth.store';

const router = useRouter();
const authStore = useAuthStore();

const step = ref<'PHONE' | 'OTP'>('PHONE');
const phoneNumber = ref('');
const otpCode = ref('');
const deliveryChannel = ref<'sms' | 'voice'>('sms');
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
    await authStore.sendOtp(phoneNumber.value, deliveryChannel.value);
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

        <!-- انتخاب روش دریافت کد تایید -->
        <div class="flex flex-col gap-1.5 text-right">
          <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">روش دریافت کد تایید</label>
          <div class="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              @click="deliveryChannel = 'sms'"
              class="p-3 rounded-xl border text-right transition flex items-center gap-2.5 cursor-pointer"
              :class="
                deliveryChannel === 'sms'
                  ? 'border-[#0a91d5] bg-[#0a91d5]/10 text-[#0a91d5] dark:text-sky-400'
                  : 'border-slate-200 dark:border-slate-700 bg-silver-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              "
            >
              <MessageSquare class="w-4 h-4 flex-shrink-0" />
              <div class="flex flex-col">
                <span class="text-xs font-bold">پیامک (SMS)</span>
                <span class="text-[10px] opacity-75">ارسال آنی کد</span>
              </div>
            </button>

            <button
              type="button"
              @click="deliveryChannel = 'voice'"
              class="p-3 rounded-xl border text-right transition flex items-center gap-2.5 cursor-pointer"
              :class="
                deliveryChannel === 'voice'
                  ? 'border-[#0a91d5] bg-[#0a91d5]/10 text-[#0a91d5] dark:text-sky-400'
                  : 'border-slate-200 dark:border-slate-700 bg-silver-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              "
            >
              <PhoneCall class="w-4 h-4 flex-shrink-0" />
              <div class="flex flex-col">
                <span class="text-xs font-bold">تماس صوتی</span>
                <span class="text-[10px] opacity-75">تماس دستیار هوشمند</span>
              </div>
            </button>
          </div>
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full py-3 bg-[#0a91d5] hover:bg-brand-dark text-white rounded-xl font-bold text-sm shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <span>
            {{
              loading
                ? 'در حال ارسال...'
                : deliveryChannel === 'voice'
                ? 'درخواست تماس صوتی'
                : 'دریافت کد تایید پیامکی'
            }}
          </span>
          <ArrowLeft class="w-4 h-4" />
        </button>
      </form>

      <form v-else @submit.prevent="handleVerifyOtp" class="flex flex-col gap-4">
        <div class="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/40 text-xs text-sky-700 dark:text-sky-300 text-right">
          {{
            deliveryChannel === 'voice'
              ? `دستیار هوشمند هم‌اکنون با شماره ${phoneNumber} تماس می‌گیرد و کد ۴ رقمی را برایتان می‌خواند.`
              : `کد تایید ۴ رقمی به شماره ${phoneNumber} پیامک شد.`
          }}
        </div>

        <div class="flex flex-col gap-1.5 text-right">
          <div class="flex items-center justify-between">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">کد تایید ۴ رقمی</label>
            <button
              type="button"
              @click="step = 'PHONE'"
              class="text-[11px] text-brand hover:underline"
            >
              ویرایش شماره / تغییر روش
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
            {{ deliveryChannel === 'voice' ? 'برقراری مجدد تماس' : 'ارسال مجدد پیامک' }}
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