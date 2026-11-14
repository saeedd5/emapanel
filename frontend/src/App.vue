
<script setup lang="ts">
import { onMounted } from 'vue';
import { useThemeStore } from '@/stores/theme.store';

const themeStore = useThemeStore();

onMounted(() => {
  if (themeStore.isDark) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
});
</script>

<template>
  <router-view />
</template>
