<script setup lang="ts">
interface Props {
  className?: string;
  width?: string;
  height?: string;
  rounded?: string;
}

withDefaults(defineProps<Props>(), {
  className: '',
  width: '100%',
  height: '20px',
  rounded: 'rounded-lg'
});
</script>

<template>
  <div
    :class="[
      'animate-pulse bg-slate-300/70 dark:bg-slate-700/60',
      rounded,
      className
    ]"
    :style="{ width, height }"
  ></div>
</template>
