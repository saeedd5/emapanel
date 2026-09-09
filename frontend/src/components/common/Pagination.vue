<script setup lang="ts">
import { ChevronRight, ChevronLeft } from 'lucide-vue-next';

const props = defineProps<{
  page: number;
  totalPages: number;
}>();

const emit = defineEmits<{
  (e: 'change', page: number): void;
}>();

const changePage = (newPage: number) => {
  if (newPage >= 1 && newPage <= props.totalPages) {
    emit('change', newPage);
  }
};
</script>

<template>
  <div class="flex items-center justify-between px-4 py-3 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md rounded-xl border border-slate-200/80 dark:border-slate-800">
    <div class="text-xs text-slate-500 dark:text-slate-400">
      صفحه {{ page }} از {{ totalPages || 1 }}
    </div>
    <div class="flex items-center gap-2">
      <button
        @click="changePage(page - 1)"
        :disabled="page <= 1"
        class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 transition"
      >
        <ChevronRight class="w-4 h-4" />
      </button>
      <button
        @click="changePage(page + 1)"
        :disabled="page >= totalPages"
        class="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 transition"
      >
        <ChevronLeft class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>
