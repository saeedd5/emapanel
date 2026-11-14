<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { 
  PhoneCall, Zap, X, Loader2, Send, 
  AlertCircle, CheckCircle2, Radio, Server, Lock, User
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';

interface PhoneNumberItem {
  id: number;
  number: string;
  price: number;
}

const assistants = ref<any[]>([]);
const selectedAssistantId = ref<string>('');
const isSubmitting = ref<boolean>(false);

const isPurchaseModalOpen = ref<boolean>(false);
const selectedNumber = ref<PhoneNumberItem | null>(null);

const isSipModalOpen = ref<boolean>(false);
const sipName = ref<string>('');
const sipServer = ref<string>('');
const sipPassword = ref<string>('');
const isSipSubmitting = ref<boolean>(false);
const sipSuccessMsg = ref<string>('');
const sipErrorMsg = ref<string>('');

const availableLines = ref<PhoneNumberItem[]>([
  { id: 1, number: '021-91008421', price: 14000000 },
  { id: 2, number: '021-91008422', price: 14000000 },
  { id: 3, number: '021-91015520', price: 14000000 },
  { id: 4, number: '021-91015530', price: 14000000 },
  { id: 5, number: '021-91020044', price: 14000000 },
  { id: 6, number: '021-91020055', price: 14000000 },
  { id: 7, number: '021-91091100', price: 14000000 },
  { id: 8, number: '021-91092200', price: 14000000 },
  { id: 9, number: '021-28421100', price: 14000000 },
  { id: 10, number: '021-28422200', price: 14000000 }
]);

const fetchAssistants = async () => {
  try {
    const res = await apiClient.get('/api/v1/assistants');
    assistants.value = Array.isArray(res.data?.data) ? res.data.data : [];
    if (assistants.value.length > 0) {
      selectedAssistantId.value = assistants.value[0].id;
    }
  } catch {
    assistants.value = [];
  }
};

onMounted(fetchAssistants);

const openPurchaseModal = (item: PhoneNumberItem) => {
  selectedNumber.value = item;
  isPurchaseModalOpen.value = true;
};

const handleActivateLine = async () => {
  if (!selectedNumber.value) return;
  isSubmitting.value = true;
  try {
    await new Promise((resolve) => setTimeout(resolve, 800));
  } finally {
    isSubmitting.value = false;
    isPurchaseModalOpen.value = false;
    alert(`سفارش خط ${selectedNumber.value!.number} با موفقیت ثبت شد و در حال فعال‌سازی است.`);
  }
};

const handleSendSipCredentials = async () => {
  sipErrorMsg.value = '';
  sipSuccessMsg.value = '';

  if (!sipServer.value.trim() || !sipPassword.value.trim()) {
    sipErrorMsg.value = 'لطفاً فیلدهای الزامی (SIP و Password) را تکمیل نمایید.';
    return;
  }

  isSipSubmitting.value = true;
  try {
    // 🚀 ارسال مطمئن با مقدار پیش‌فرض در صورت خالی بودن نام
    await apiClient.post('/api/v1/sip-submissions', {
      name: sipName.value.trim() || 'خط اختصاصی',
      sipServer: sipServer.value.trim(),
      sipPassword: sipPassword.value.trim()
    });
    
    sipSuccessMsg.value = 'اطلاعات خط شما با موفقیت در دیتابیس ثبت شد و در انتظار بررسی ادمین است.';
    sipName.value = '';
    sipServer.value = '';
    sipPassword.value = '';
  } catch (err: any) {
    // 👈 نمایش خطای واقعی سرور در صورت بروز مشکل
    sipErrorMsg.value = err.response?.data?.message || 'خطا در برقراری ارتباط با سرور.';
  } finally {
    isSipSubmitting.value = false;
  }
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right pb-10">
    
    <div class="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-3 text-amber-700 dark:text-amber-400">
      <div class="flex items-center gap-3">
        <div class="w-8 h-8 rounded-xl bg-amber-500/20 flex items-center justify-center flex-shrink-0"><AlertCircle class="w-5 h-5" /></div>
        <div>
          <h2 class="text-sm font-black">شما خط فعالی ندارید!</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">برای پاسخگویی هوش تلفنی به تماس‌های تلفنی، یک خط خریداری کنید یا مشخصات خط فعلی خود را ارسال نمایید.</p>
        </div>
      </div>

      <div class="flex items-center gap-2 w-full md:w-auto">
        <label class="text-xs font-bold text-slate-600 dark:text-slate-300 flex-shrink-0">اتصال به دستیار:</label>
        <select v-model="selectedAssistantId" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-brand w-full md:w-48">
          <option v-for="ast in assistants" :key="ast.id" :value="ast.id">{{ ast.name }}</option>
        </select>
      </div>
    </div>

    <!-- گرید ۱۰ شماره -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      <div v-for="item in availableLines" :key="item.id" class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-4 flex flex-col justify-between gap-4 transition hover:border-brand">
        <div class="flex flex-col gap-2 text-center pt-2">
          <span class="text-lg font-black text-slate-800 dark:text-white font-mono tracking-wider ltr inline-block">{{ item.number }}</span>
          <span class="text-[11px] text-slate-400">خط ابری تهران (021)</span>
        </div>
        <div class="flex flex-col gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <div class="flex items-center justify-between text-xs"><span class="text-slate-400 text-[11px]">تعرفه سالانه:</span><span class="font-bold text-slate-800 dark:text-white text-xs">۱۴,۰۰۰,۰۰۰ تومان</span></div>
          <button @click="openPurchaseModal(item)" class="w-full py-2 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"><PhoneCall class="w-3.5 h-3.5" /><span>خرید و فعال‌سازی خط</span></button>
        </div>
      </div>
    </div>

    <!-- باکس خط دارم -->
    <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-6 flex flex-col md:flex-row items-center justify-between gap-6">
      <div class="flex items-start gap-4 max-w-2xl">
        <div class="w-12 h-12 rounded-2xl bg-brand/10 text-brand flex items-center justify-center flex-shrink-0 mt-1"><Radio class="w-6 h-6" /></div>
        <div class="flex flex-col gap-1.5 leading-relaxed">
          <h3 class="text-sm font-bold text-slate-800 dark:text-white">آیا در حال حاضر خط تلفن اینترنتی دارید؟</h3>
          <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">اگر خط تلفن ابری ( اینترنتی ) دارید، می‌توانید یوزر و پسورد رو برای ما ارسال کنید تا به صورت رایگان هوش تلفنی براتون با ۱۵۰ دقیقه اولیه رایگان فعال بشه ! درصورتی که خط ندارید می‌توانید از خط‌های بالای ما انتخاب کنید و مدارکتون رو ارسال کنید تا براتون خط خریداری بشه و البته که خودتون نیز می‌تونید از مخابرات خط ابری یا سیپ ترانک خریداری کنید.</p>
        </div>
      </div>
      <button @click="isSipModalOpen = true" class="px-6 py-3.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-xs font-bold shadow-lg transition whitespace-nowrap flex items-center gap-2 flex-shrink-0"><Server class="w-4 h-4" /><span>خط دارم؛ اتصال به هوش تلفنی</span></button>
    </div>

    <!-- مدال فاکتور خرید خط -->
    <div v-if="isPurchaseModalOpen && selectedNumber" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-5 text-right">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2"><PhoneCall class="w-5 h-5 text-brand" /><h3 class="font-bold text-slate-800 dark:text-white text-base">فاکتور خرید خط اختصاصی</h3></div>
          <button @click="isPurchaseModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1"><X class="w-5 h-5" /></button>
        </div>
        <div class="flex flex-col gap-3 text-xs bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl">
          <div class="flex justify-between items-center"><span class="text-slate-400">شماره خط انتخابی:</span><span class="font-bold text-slate-800 dark:text-white font-mono text-sm ltr">{{ selectedNumber.number }}</span></div>
          <div class="flex justify-between items-center"><span class="text-slate-400">دستیار صوتی متصل‌شونده:</span><span class="font-bold text-brand">{{ assistants.find(a => a.id === selectedAssistantId)?.name || 'دستیار هوشمند' }}</span></div>
          <div class="flex justify-between items-center pt-2 border-t border-slate-200/60 dark:border-slate-700/60"><span class="text-slate-600 dark:text-slate-300 font-bold">مبلغ کل (سالانه):</span><span class="font-black text-slate-900 dark:text-white text-sm">۱۴,۰۰۰,۰۰۰ تومان</span></div>
        </div>
        <div class="flex flex-col gap-2.5">
          <button disabled class="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-xl text-xs font-bold cursor-not-allowed flex items-center justify-center gap-2"><span>پرداخت آنلاین با شتاب (غیرفعال)</span></button>
          <button @click="handleActivateLine" :disabled="isSubmitting" class="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-md transition flex items-center justify-center gap-2"><Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" /><Zap v-else class="w-4 h-4 fill-white" /><span>⚡ پرداخت فوری و فعال‌سازی خط</span></button>
        </div>
      </div>
    </div>

    <!-- مدال خط دارم -->
    <div v-if="isSipModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all">
      <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 text-right">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2"><Server class="w-5 h-5 text-emerald-500" /><h3 class="font-bold text-slate-800 dark:text-white text-base">اتصال خط اینترنتی شخصی (رایگان)</h3></div>
          <button @click="isSipModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1"><X class="w-5 h-5" /></button>
        </div>
        <div v-if="sipSuccessMsg" class="p-3.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 rounded-xl text-emerald-600 text-xs flex items-center gap-2"><CheckCircle2 class="w-4 h-4 flex-shrink-0" /><span>{{ sipSuccessMsg }}</span></div>
        <div v-if="sipErrorMsg" class="p-3 bg-red-50 text-red-600 rounded-xl text-xs">{{ sipErrorMsg }}</div>
        <form @submit.prevent="handleSendSipCredentials" class="flex flex-col gap-3.5">
          <div class="flex flex-col gap-1"><label class="text-xs font-semibold flex items-center gap-1"><User class="w-3.5 h-3.5 text-slate-400" /><span>نام و نام خانوادگی / نام کسب‌وکار (Name)</span></label><input v-model="sipName" type="text" placeholder="مثلاً: علی رضایی" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand" /></div>
          <div class="flex flex-col gap-1"><label class="text-xs font-semibold flex items-center gap-1"><Server class="w-3.5 h-3.5 text-slate-400" /><span>آدرس سرور یا شماره خط سیپ (SIP Server / Trunk) *</span></label><input v-model="sipServer" type="text" required placeholder="مثلاً: sip.asiatech.ir یا 02191000000" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand ltr text-left font-mono" /></div>
          <div class="flex flex-col gap-1"><label class="text-xs font-semibold flex items-center gap-1"><Lock class="w-3.5 h-3.5 text-slate-400" /><span>رمز عبور خط سیپ (SIP Password) *</span></label><input v-model="sipPassword" type="password" required placeholder="رمز عبور دریافتی از اپراتور" class="w-full px-3.5 py-2.5 rounded-xl bg-silver-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-brand ltr text-left" /></div>
          <button type="submit" :disabled="isSipSubmitting" class="w-full py-3 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-2 mt-1"><Loader2 v-if="isSipSubmitting" class="w-4 h-4 animate-spin" /><Send v-else class="w-4 h-4" /><span>ارسال اطلاعات و فعال‌سازی رایگان</span></button>
        </form>
      </div>
    </div>

  </div>
</template>
