<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { 
  PhoneOff, PhoneCall, Sparkles, ArrowRight, 
  ShieldCheck, Sun, Moon 
} from 'lucide-vue-next';

declare global {
  interface Window {
    DograhWidget?: {
      start: () => void;
      end: () => void;
      endChat?: () => void;
      onStatusChange: (cb: (status: 'idle' | 'connecting' | 'connected' | 'failed') => void) => void;
      setContext: (ctx: Record<string, any>) => void;
    };
  }
}

// خواندن تم از تنظیمات سیستم کاربر
const isDarkMode = ref<boolean>(true);

type CallStatus = 'idle' | 'connecting' | 'connected' | 'failed';
const callStatus = ref<CallStatus>('idle');
const callDurationSeconds = ref<number>(0);
let timerInterval: number | null = null;

const formattedTimer = computed(() => {
  const m = Math.floor(callDurationSeconds.value / 60).toString().padStart(2, '0');
  const s = (callDurationSeconds.value % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
});

const startTimer = () => {
  callDurationSeconds.value = 0;
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = window.setInterval(() => {
    callDurationSeconds.value++;
  }, 1000);
};

const stopTimer = () => {
  if (timerInterval) clearInterval(timerInterval);
  callDurationSeconds.value = 0;
};

// پاکسازی ریشه‌ای ردپای سشن‌های چت ذخیره‌شده در مرورگر
const purgeChatSessions = () => {
  try {
    Object.keys(localStorage).forEach(key => {
      if (key.toLowerCase().includes('dograh') || key.toLowerCase().includes('chat')) {
        localStorage.removeItem(key);
      }
    });
    Object.keys(sessionStorage).forEach(key => {
      if (key.toLowerCase().includes('dograh') || key.toLowerCase().includes('chat')) {
        sessionStorage.removeItem(key);
      }
    });
  } catch (e) {}

  // بستن قطعی چت در حافظه ویجت
  try {
    window.DograhWidget?.endChat?.();
  } catch (e) {}

  // حذف هرگونه کادر یا پاپ‌آپ ناخواسته چت از بدنه صفحه
  document.querySelectorAll('[id*="chat"], [class*="chat"], #dograh-inline-container').forEach(el => {
    el.remove();
  });
};

const setupListeners = () => {
  if (!window.DograhWidget) return;

  purgeChatSessions();

  window.DograhWidget.setContext({
    page_url: window.location.href,
    today: new Date().toISOString().slice(0, 10),
  });

  window.DograhWidget.onStatusChange((status: CallStatus) => {
    callStatus.value = status;
    if (status === 'connected') {
      startTimer();
    } else {
      stopTimer();
    }
  });
};

onMounted(() => {
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    isDarkMode.value = true;
  } else {
    isDarkMode.value = false;
  }

  // پاکسازی قبل از لود مجدد
  purgeChatSessions();

  const SCRIPT_ID = 'dograh-widget';
  const oldScript = document.getElementById(SCRIPT_ID);
  if (oldScript) {
    oldScript.remove();
  }

  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.src = 'https://voice.emait.online/embed/dograh-widget.js?token=emb_m_8vBPE48hsF7bUqPODQBQJim_WLwW-0Kkvf-3bLtvg&environment=production&apiEndpoint=https://voice.emait.online';
  script.setAttribute('data-dograh-context', JSON.stringify({
    page_url: window.location.href,
    today: new Date().toISOString().slice(0, 10)
  }));
  script.async = true;
  script.onload = setupListeners;
  document.head.appendChild(script);

  const checkInterval = setInterval(() => {
    if (window.DograhWidget) {
      setupListeners();
      clearInterval(checkInterval);
    }
  }, 300);
});

onUnmounted(() => {
  stopTimer();
  try {
    if (callStatus.value === 'connected' || callStatus.value === 'connecting') {
      window.DograhWidget?.end();
    }
    purgeChatSessions();
  } catch (e) {}
});

// اکشن کلیک برای برقراری مستقیم مکالمه صوتی
const toggleVoiceCall = () => {
  if (!window.DograhWidget) {
    alert('در حال اتصال به سرور صوتی... لطفاً یک لحظه بعد تلاش کنید.');
    return;
  }

  if (callStatus.value === 'connected' || callStatus.value === 'connecting') {
    window.DograhWidget.end();
  } else {
    callStatus.value = 'connecting';
    window.DograhWidget.start();
  }
};
</script>

<template>
  <div 
    :class="[
      'h-screen w-screen flex flex-col justify-between items-center overflow-hidden select-none font-[\'Vazirmatn\'] transition-colors duration-500 relative',
      isDarkMode ? 'bg-[#09080e] text-slate-100' : 'bg-[#f4f3fa] text-slate-800'
    ]"
    dir="rtl"
  >
    
    <!-- هدر بالای صفحه -->
    <header class="w-full px-5 md:px-10 py-4 flex items-center justify-between z-30 relative">
      <router-link
        to="/"
        :class="[
          'flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold transition border backdrop-blur-md',
          isDarkMode ? 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10' : 'bg-white border-slate-200 text-slate-700 hover:text-brand shadow-sm'
        ]"
      >
        <ArrowRight class="w-4 h-4" />
        <span class="hidden sm:inline">بازگشت به پنل</span>
      </router-link>

      <div 
        :class="[
          'flex items-center gap-2 px-4 py-1.5 rounded-full border backdrop-blur-md text-xs font-bold shadow-sm',
          isDarkMode ? 'bg-white/5 border-white/10 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
        ]"
      >
        <Sparkles class="w-3.5 h-3.5 text-[#79e3ee] animate-pulse" />
        <span>Ema Voice AI Assistant</span>
      </div>

      <button
        @click="isDarkMode = !isDarkMode"
        :class="[
          'p-2.5 rounded-2xl border transition backdrop-blur-md',
          isDarkMode ? 'bg-white/5 border-white/10 text-amber-400 hover:bg-white/10' : 'bg-white border-slate-200 text-brand hover:bg-slate-50 shadow-sm'
        ]"
        :title="isDarkMode ? 'حالت روز' : 'حالت شب'"
      >
        <Sun v-if="isDarkMode" class="w-4 h-4" />
        <Moon v-else class="w-4 h-4" />
      </button>
    </header>

    <!-- بخش میانی: گوی انیمیشنی سه‌بعدی و شیشه‌ای (Glassmorphic 3D Orb) -->
    <main class="flex-1 flex flex-col items-center justify-center relative z-10 my-auto">
      
      <div 
        :class="[
          'ai-visualizer-container',
          callStatus === 'connected' ? 'is-live' : '',
          callStatus === 'connecting' ? 'is-connecting' : ''
        ]"
      >
        <div class="ai">
          <div class="container">
            <div class="c c4"></div>
            <div class="c c1"></div>
            <div class="c c2"></div>
            <div class="c c3"></div>
            <div class="rings"></div>
          </div>
          <div class="glass"></div>
        </div>
      </div>

      <!-- وضعیت متنی و تایمر زنده مکالمه -->
      <div class="flex flex-col items-center gap-2 text-center mt-12 z-20">
        <span 
          v-if="callStatus === 'connected'" 
          class="font-mono text-3xl font-black text-[#79e3ee] tracking-widest drop-shadow-[0_0_12px_rgba(121,227,238,0.6)]"
        >
          {{ formattedTimer }}
        </span>

        <span 
          :class="[
            'text-xs md:text-sm font-bold tracking-wide transition-colors',
            callStatus === 'connected' ? 'text-[#79e3ee]' : 
            callStatus === 'connecting' ? 'text-amber-400 animate-pulse' : 
            isDarkMode ? 'text-slate-400' : 'text-slate-500'
          ]"
        >
          {{ callStatus === 'connected' ? 'مکالمه زنده با هوش مصنوعی برقرار است' : callStatus === 'connecting' ? 'در حال اتصال به دستیار صوتی...' : 'برای شروع گفتگو روی دکمه زیر کلیک کنید' }}
        </span>
      </div>

    </main>

    <!-- بخش پایینی: دکمه تماس صوتی -->
    <footer class="w-full max-w-sm flex flex-col items-center gap-4 z-20 pb-8 px-4">
      <button
        @click="toggleVoiceCall"
        :class="[
          'w-full py-4 rounded-3xl font-bold text-sm flex items-center justify-center gap-3 shadow-2xl transition-all duration-300 transform active:scale-95 border',
          callStatus === 'connected'
            ? 'bg-rose-500/90 hover:bg-rose-600 border-rose-400/50 text-white shadow-rose-500/30'
            : callStatus === 'connecting'
            ? 'bg-amber-500/90 border-amber-400/50 text-white shadow-amber-500/30'
            : 'bg-gradient-to-r from-[#6d67c8] via-[#0a91d5] to-[#79e3ee] hover:opacity-95 border-white/20 text-white shadow-[#6d67c8]/40'
        ]"
      >
        <PhoneOff v-if="callStatus === 'connected'" class="w-5 h-5" />
        <PhoneCall v-else class="w-5 h-5" />
        <span>{{ callStatus === 'connected' ? 'پایان دادن به مکالمه صوتی' : 'شروع مکالمه با دستیار صوتی' }}</span>
      </button>

      <div :class="['flex items-center gap-1.5 text-[11px]', isDarkMode ? 'text-slate-500' : 'text-slate-400']">
        <ShieldCheck class="w-3.5 h-3.5 text-emerald-500" />
        <span>پروتکل صوتی امن WebRTC</span>
      </div>
    </footer>

  </div>
</template>

<style scoped>
/* انیمیشن‌های سه‌بعدی و شیشه‌ای گوی */
@property --a { syntax: "<angle>"; inherits: true; initial-value: 0deg; }
@property --l { syntax: "<number>"; inherits: true; initial-value: 0; }
@property --x { syntax: "<length>"; inherits: false; initial-value: 0px; }
@property --y { syntax: "<length>"; inherits: false; initial-value: 0px; }
@property --o { syntax: "<number>"; inherits: false; initial-value: 0; }
@property --value { syntax: "<angle>"; inherits: true; initial-value: 0deg; }
@property --width-ratio { syntax: "<number>"; inherits: true; initial-value: 0; }
@property --scale { syntax: "<number>"; inherits: true; initial-value: 0; }

.ai-visualizer-container {
  display: flex;
  justify-content: center;
  align-items: center;
  transition: transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.ai-visualizer-container.is-live {
  transform: scale(1.15);
  filter: drop-shadow(0 0 45px rgba(121, 227, 238, 0.5));
}

.ai-visualizer-container.is-connecting {
  transform: scale(1.05);
  filter: drop-shadow(0 0 30px rgba(245, 158, 11, 0.4));
}

.ai {
  --s: min(46vmin, 260px);
  --p: calc(var(--s) / 4);
  width: var(--s);
  aspect-ratio: 1;
  --bg-color: rgba(123, 123, 244, 0.08);
  background: radial-gradient(60% 75% at center, var(--bg-color) 50%, transparent 50%),
              radial-gradient(75% 60% at center, var(--bg-color) 50%, transparent 50%);
  padding: var(--p);
  display: grid;
  place-items: center;
  position: relative;
  border-radius: 50%;
  transform: scale(1.35);
}

@keyframes ai-pulse {
  from { --a: 360deg; --l: 0.35; --o: 1; }
  30% { --l: 1.5; }
  70% { --o: 0.4; --l: 0.05; }
  98% { --o: 0.7; }
  to { --a: 0deg; --l: 0.35; --o: 1; }
}

.container {
  overflow: hidden;
  background: #b6a9f8;
  width: 100%;
  border-radius: 50%;
  aspect-ratio: 1;
  position: relative;
  display: grid;
  place-items: center;
}

.c {
  opacity: 0.9;
  position: absolute;
  width: 10vmin;
  aspect-ratio: 1;
  border-radius: 50%;
  --count: 4;
  --radius: 6vmin;
  --offset-per-item: calc(360deg / var(--count));
  --current-angle-offset: calc(var(--offset-per-item) * var(--i) + var(--a));
  translate: calc(cos(var(--current-angle-offset)) * var(--radius) + var(--x, 0px))
             calc(sin(var(--current-angle-offset)) * var(--radius) * -1);
  scale: calc(0.6 + var(--l));
  animation: ai-pulse 5.5s cubic-bezier(0.45, -0.35, 0.16, 1.5) infinite;
  transition: opacity 0.3s linear;
  opacity: var(--o, 1);
}

.c:nth-child(1) { --i: 0; }
.c:nth-child(2) { --i: 1; }
.c:nth-child(3) { --i: 2; }
.c:nth-child(4) { --i: 3; }

.c1 {
  background: radial-gradient(50% 50% at center, #c979ee, #74bcd6);
  --x: 1vmin;
  width: 16vmin;
  animation-timing-function: cubic-bezier(0.12, 0.32, 0.68, 0.24);
}

.c2 {
  background: radial-gradient(50% 50% at center, #ef788c, #e7e7fb);
  width: 15vmin;
}

.c3 {
  background: radial-gradient(50% 50% at center, #eb7fc6, transparent);
  width: 5vmin;
  opacity: 0.6;
  --x: -1vmin;
}

.c4 {
  background: #6d67c8;
  animation-timing-function: cubic-bezier(0.39, -0.03, 0.75, 0.47);
}

.glass {
  overflow: hidden;
  position: absolute;
  --w: 0.5vmin;
  inset: calc(var(--p) - var(--w));
  border-radius: 50%;
  backdrop-filter: blur(1.3vmin);
  -webkit-backdrop-filter: blur(1.3vmin);
  box-shadow: 0 0 8vmin rgba(0, 0, 0, 0.4);
  background: radial-gradient(10vmin at 70% 30%, rgba(255, 255, 255, 0.7), transparent);
}

.glass::after {
  content: "";
  position: absolute;
  inset: 0;
  --c: rgba(255, 255, 255, 0.04);
  --lw: 0.0625rem;
  --g: 0.1875rem;
  background: repeating-linear-gradient(
    var(--c), var(--c), var(--lw),
    transparent var(--lw),
    transparent calc(var(--lw) + var(--g))
  );
  border-radius: inherit;
  border: 1vmin rgba(255, 255, 255, 0.15) solid;
}

.rings {
  aspect-ratio: 1;
  border-radius: 50%;
  position: absolute;
  inset: 0;
  perspective: 11rem;
  opacity: 0.85;
}

.rings::before,
.rings::after {
  content: "";
  position: absolute;
  inset: 0;
  background: rgba(255, 0, 0, 1);
  border-radius: 50%;
  --width-ratio: 1;
  border: calc(1vmin * var(--width-ratio)) solid transparent;
  mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
  -webkit-mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  -webkit-mask-composite: destination-out;
  background: linear-gradient(white, #2196f3, #e91e63, #9c27b0, #ffeb3b) border-box;
  animation: ring 8s ease-in-out infinite;
  --start: 180deg;
  --value: var(--start);
  --scale: 1;
  transform: rotateY(var(--value)) rotateX(var(--value)) rotateZ(var(--value)) scale(var(--scale));
}

.rings::before { --start: 180deg; }
.rings::after { --start: 90deg; }

@keyframes ring {
  from { --value: var(--start); --scale: 1; }
  50% { --scale: 1.2; --width-ratio: 1.5; }
  70% { --scale: 1; --value: calc(var(--start) + 180deg); --width-ratio: 1; }
  80% { --scale: 1.2; --width-ratio: 1.5; }
  to { --value: calc(var(--start) + 360deg); --scale: 1; --width-ratio: 1; }
}
</style>
