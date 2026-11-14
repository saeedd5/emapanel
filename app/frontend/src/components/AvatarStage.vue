<template>
  <div class="stage-3d-fullscreen">
    <canvas ref="canvasRef" class="hologram-canvas"></canvas>

    <button
      class="eye-reset-btn"
      type="button"
      title="تنظیم مجدد به نمای چهره"
      @click.stop="resetCam"
      @mousedown.stop
    >
      <span>👁</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
// @ts-ignore
import { Space3D } from '../avatar/space3d.js';
import { audioTap } from '../services/audioTap';

const props = defineProps<{
  status?: 'idle' | 'connecting' | 'connected' | 'failed';
}>();

const canvasRef = ref<HTMLCanvasElement | null>(null);
let spaceEngine: any = null;
let animId: number;
let startTime = performance.now();

const currentTheme = ref<'cyan' | 'orange' | 'green' | 'red'>('cyan');
let themeTimer: any = null;

watch(() => props.status, (newStatus) => {
  clearTimeout(themeTimer);
  if (newStatus === 'connecting') {
    currentTheme.value = 'orange';
    // روشن کردن میکروفون شنود داخلی مرورگر
    audioTap.init();
  } else if (newStatus === 'connected') {
    currentTheme.value = 'green';
    audioTap.init();
    themeTimer = setTimeout(() => {
      currentTheme.value = 'cyan';
    }, 3500);
  } else if (newStatus === 'failed') {
    currentTheme.value = 'red';
    themeTimer = setTimeout(() => {
      currentTheme.value = 'cyan';
    }, 4000);
  } else {
    currentTheme.value = 'cyan';
  }
}, { immediate: true });

function renderLoop(now: number) {
  if (!spaceEngine || !canvasRef.value) return;
  const canvas = canvasRef.value;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const elapsed = now - startTime;
  const isConnected = props.status === 'connected';

  // --- دریافت داده‌های واقعی از استریم صدای Dograh ---
  const audioData = audioTap.getMetrics();
  
  // فقط در صورت برقراری اتصال دهان باز می‌شود
  const mouthOpen = isConnected ? audioData.mouth : 0;
  const speakEnergy = isConnected ? audioData.energy : 0;
  const isActuallySpeaking = isConnected && audioData.speaking;

  // هماهنگی چشمان با دوربین
  const eyeX = Math.max(-0.85, Math.min(0.85, Math.sin(spaceEngine.yaw) * 1.5));
  const eyeY = Math.max(-0.45, Math.min(0.45, -spaceEngine.pitch * 1.5));

  const avatarState = {
    t: elapsed,
    glow: isConnected ? 1.4 : 1.0,
    energy: speakEnergy,
    speaking: isActuallySpeaking,
    mouth: mouthOpen,
    lookX: eyeX,
    lookY: eyeY,
    theme: currentTheme.value,
  };

  spaceEngine.render(ctx, canvas.width, canvas.height, now, avatarState);
  animId = requestAnimationFrame(renderLoop);
}

function resetCam() {
  if (!spaceEngine) return;
  spaceEngine.moveToPreset({ yaw: 0.0, pitch: 0.08, distance: 2.40, targetY: 0.70 });
}

function resize() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
}

onMounted(() => {
  if (!canvasRef.value) return;
  resize();
  window.addEventListener('resize', resize);
  spaceEngine = new Space3D(canvasRef.value);
  animId = requestAnimationFrame(renderLoop);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(animId);
  window.removeEventListener('resize', resize);
  clearTimeout(themeTimer);
});
</script>

<style scoped>
.eye-reset-btn {
  position: fixed;
  bottom: 24px;
  left: 24px;
  z-index: 99999;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(4, 20, 45, 0.85);
  border: 1px solid rgba(0, 214, 245, 0.4);
  color: #7ee7ff;
  font-size: 20px;
  display: grid;
  place-items: center;
  cursor: pointer;
  backdrop-filter: blur(10px);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
  transition: all 0.25s ease;
}
.eye-reset-btn:hover {
  transform: scale(1.12);
  border-color: #00d6f5;
  color: #fff;
  box-shadow: 0 0 25px rgba(0, 214, 245, 0.6);
}
</style>
