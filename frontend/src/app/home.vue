<template>
  <div class="relative w-screen h-screen">
    <!-- کامپوننت سه‌بعدی چرخان -->
    <AvatarViewport 
      avatarUrl="/models/model.vrm" 
      :audioElement="audioPlayerRef" 
    />

    <!-- پلیر شناور در پایین برای تست صدا -->
    <div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-80">
      <audio 
        ref="audioPlayerRef" 
        src="/api/v1/telephony/recordings/197.wav" 
        controls 
        crossorigin="anonymous"
        class="w-full opacity-80 hover:opacity-100 transition"
      ></audio>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import AvatarViewport from '@/components/common/AvatarViewport.vue';

const audioPlayerRef = ref(null);
</script>