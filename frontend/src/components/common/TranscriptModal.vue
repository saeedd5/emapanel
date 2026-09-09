<script setup lang="ts">
import { computed } from 'vue';
import { X, Volume2, MessageSquare, Bot, User as UserIcon } from 'lucide-vue-next';
import type { CallLog, TranscriptMessage } from '@/types';

const props = defineProps<{
  call: CallLog | null;
  isOpen: boolean;
}>();

defineEmits<{
  (e: 'close'): void;
}>();

const formattedTranscript = computed<TranscriptMessage[]>(() => {
  if (!props.call?.transcript) return [];
  if (Array.isArray(props.call.transcript)) {
    return props.call.transcript;
  }
  if (typeof props.call.transcript === 'string') {
    return [{ role: 'agent', message: props.call.transcript }];
  }
  return [];
});
</script>

<template>
  <div
    v-if="isOpen && call"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all"
  >
    <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 max-h-[90vh]">
      
      <!-- Header -->
      <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
        <div class="flex items-center gap-2">
          <MessageSquare class="w-5 h-5 text-brand" />
          <h3 class="font-bold text-slate-800 dark:text-white text-base">جزییات مکالمه</h3>
        </div>
        <button
          @click="$emit('close')"
          class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Call Info Chips -->
      <div class="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
        <div>
          <span class="text-slate-400">تماس‌گیرنده:</span>
          <span class="font-semibold text-slate-700 dark:text-slate-200 mr-1">{{ call.callerNumber }}</span>
        </div>
        <div>
          <span class="text-slate-400">ایجنت:</span>
          <span class="font-semibold text-slate-700 dark:text-slate-200 mr-1">{{ call.agentName || 'سیستم' }}</span>
        </div>
        <div>
          <span class="text-slate-400">مدت مکالمه:</span>
          <span class="font-semibold text-slate-700 dark:text-slate-200 mr-1">{{ call.durationSec }} ثانیه</span>
        </div>
        <div>
          <span class="text-slate-400">وضعیت:</span>
          <span class="font-semibold text-brand mr-1">{{ call.status }}</span>
        </div>
      </div>

      <!-- Audio Player -->
      <div v-if="call.recordingUrl" class="flex flex-col gap-1.5">
        <span class="text-xs font-semibold text-slate-500 flex items-center gap-1">
          <Volume2 class="w-4 h-4 text-brand" /> فایل صوتی مکالمه:
        </span>
        <audio controls class="w-full h-10 rounded-lg">
          <source :src="call.recordingUrl" type="audio/mpeg">
        </audio>
      </div>

      <!-- Transcript Chat Bubbles -->
      <div class="flex flex-col gap-2 flex-1 overflow-hidden">
        <span class="text-xs font-semibold text-slate-500">متن پیاده‌سازی شده مکالمه:</span>
        <div class="flex-1 overflow-y-auto p-3.5 rounded-xl bg-silver-100 dark:bg-slate-800/80 border border-slate-200/50 dark:border-slate-700/50 flex flex-col gap-2.5 max-h-60">
          
          <template v-if="formattedTranscript.length > 0">
            <div
              v-for="(msg, idx) in formattedTranscript"
              :key="idx"
              :class="[
                'flex flex-col max-w-[85%] p-2.5 rounded-xl text-xs leading-relaxed',
                msg.role === 'agent'
                  ? 'self-start bg-brand/10 border border-brand/20 text-slate-800 dark:text-slate-100'
                  : 'self-end bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
              ]"
            >
              <div class="flex items-center gap-1.5 font-bold mb-1 text-[11px] opacity-75">
                <Bot v-if="msg.role === 'agent'" class="w-3.5 h-3.5 text-brand" />
                <UserIcon v-else class="w-3.5 h-3.5 text-slate-500" />
                <span>{{ msg.role === 'agent' ? (call.agentName || 'ایجنت') : 'کاربر' }}</span>
              </div>
              <p class="whitespace-pre-wrap">{{ msg.message }}</p>
            </div>
          </template>

          <div v-else class="text-center py-4 text-slate-400 text-xs">
            متنی برای این مکالمه ثبت نشده است.
          </div>

        </div>
      </div>

      <div class="flex justify-end pt-2">
        <button
          @click="$emit('close')"
          class="px-5 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition"
        >
          بستن
        </button>
      </div>

    </div>
  </div>
</template>
