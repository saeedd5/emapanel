<template>
  <div class="relative w-screen h-screen overflow-hidden bg-[#0f172a] select-none">
    
    <!-- محیط 3D -->
    <div ref="containerRef" class="w-full h-full"></div>

    <!-- رابط کاربری ویجت صوتی (مبتنی بر استیت‌های Dograh) -->
    <div class="absolute bottom-12 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-4">
      
      <!-- وضعیت تماس -->
      <div class="px-5 py-2 rounded-full text-sm font-bold backdrop-blur-xl border shadow-lg transition-all"
           :class="statusBadgeClass">
        {{ translatedStatus }}
      </div>

      <!-- دکمه کنترل تماس -->
      <button 
        @click="toggleCall" 
        :disabled="isLoading || callStatus === 'connecting'"
        class="relative overflow-hidden px-10 py-4 rounded-full font-bold text-lg shadow-2xl transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
        :class="isLive ? 'bg-rose-600 hover:bg-rose-500 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'"
      >
        <span v-if="isLoading">در حال بارگذاری...</span>
        <span v-else-if="callStatus === 'connecting'">در حال برقراری ارتباط... ⏳</span>
        <span v-else-if="isLive">پایان مکالمه 🛑</span>
        <span v-else>شروع گفتگو با دستیار 🎙️</span>
      </button>

    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRM, VRMUtils } from '@pixiv/three-vrm';

// پروپ‌ها
const props = withDefaults(
  defineProps<{ avatarUrl?: string }>(),
  { avatarUrl: '/models/model.vrm' }
);

// استیت‌های UI و Dograh
const containerRef = ref<HTMLDivElement | null>(null);
const isLoading = ref<boolean>(true);
const callStatus = ref<string>('idle'); // idle, connecting, connected, failed

// متغیرهای سه‌بعدی
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let renderer: THREE.WebGLRenderer;
let clock: THREE.Clock;
let currentVRM: VRM | null = null;
let animationFrameId: number;

// متغیرهای صوتی و لب‌خوانی
let audioContext: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let audioDataArray: Uint8Array | null = null;
let blinkTimer = 0;
let nextBlinkTime = 3.0;
let smoothedMouthOpen = 0;

// Computed Properties برای UI
const isLive = computed(() => callStatus.value === 'connected' || callStatus.value === 'connecting');

const translatedStatus = computed(() => {
  switch (callStatus.value) {
    case 'connecting': return 'در حال اتصال به سرور...';
    case 'connected': return '🟢 متصل شد - صحبت کنید';
    case 'failed': return '🔴 خطا در برقراری تماس';
    default: return 'آماده به کار';
  }
});

const statusBadgeClass = computed(() => {
  if (callStatus.value === 'connected') return 'bg-green-500/20 text-green-400 border-green-500/30';
  if (callStatus.value === 'connecting') return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
  if (callStatus.value === 'failed') return 'bg-rose-500/20 text-rose-400 border-rose-500/30';
  return 'bg-slate-800/80 text-slate-300 border-slate-700';
});


// ------------------------------------------------------------------
// ۱. راه‌اندازی صحنه ۳ بعدی (دوربین کاملاً قفل و ثابت)
// ------------------------------------------------------------------
const init3DWorld = () => {
  if (!containerRef.value) return;
  const width = window.innerWidth;
  const height = window.innerHeight;

  clock = new THREE.Clock();
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f172a);

  // دوربین کاملاً ثابت روبروی آواتار
  camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 20.0);
  camera.position.set(0.0, 1.25, 3.2);
  camera.lookAt(0.0, 1.1, 0.0);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  containerRef.value.appendChild(renderer.domElement);

  // نورپردازی
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
  scene.add(ambientLight);
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
  dirLight.position.set(1.0, 2.0, 2.0);
  scene.add(dirLight);

  loadAvatar(props.avatarUrl);
  startLoop();

  window.addEventListener('resize', onWindowResize);
};

// ------------------------------------------------------------------
// ۲. لود آواتار و ژست ایستاده کاملاً طبیعی
// ------------------------------------------------------------------
const loadAvatar = (url: string) => {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));

  loader.load(url, (gltf) => {
      const vrm = gltf.userData.vrm as VRM;
      currentVRM = vrm;

      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.removeUnnecessaryJoints(gltf.scene);
      vrm.scene.rotation.y = Math.PI;
      scene.add(vrm.scene);

      if (vrm.humanoid) {
        const leftArm = vrm.humanoid.getRawBoneNode('leftUpperArm');
        if (leftArm) leftArm.rotation.set(0, 0, 1.25);
        
        const rightArm = vrm.humanoid.getRawBoneNode('rightUpperArm');
        if (rightArm) rightArm.rotation.set(0, 0, -1.25);

        const leftShoulder = vrm.humanoid.getRawBoneNode('leftShoulder');
        if (leftShoulder) leftShoulder.rotation.z = 0.1;
        
        const rightShoulder = vrm.humanoid.getRawBoneNode('rightShoulder');
        if (rightShoulder) rightShoulder.rotation.z = -0.1;
      }
      isLoading.value = false;
    }
  );
};

// ------------------------------------------------------------------
// ۳. ادغام با اسکریپت Dograh
// ------------------------------------------------------------------
const loadDograhWidget = () => {
  // جلوگیری از لود مجدد
  if (document.getElementById('dograh-widget')) {
    setupDograhListeners();
    return;
  }

  const script = document.createElement('script');
  script.id = 'dograh-widget';
  script.src = 'https://voice.emait.online/embed/dograh-widget.js?token=emb_ZLTuURJtS3SZB209w4ibIBRBIy5jmvrKNa5iOSdkt7A&environment=production&apiEndpoint=https://voice.emait.online';
  
  script.setAttribute('data-dograh-context', JSON.stringify({
    page_url: window.location.href,
    today: new Date().toISOString().slice(0, 10)
  }));
  
  script.async = true;
  script.onload = () => setupDograhListeners();
  document.head.appendChild(script);
};

const setupDograhListeners = () => {
  const widget = (window as any).DograhWidget;
  if (!widget) return;

  widget.onStatusChange((status: string) => {
    callStatus.value = status;
    
    // وقتی تماس وصل شد، تگ صدای ساخته شده توسط Dograh را پیدا کن
    if (status === 'connected') {
      setTimeout(attachLipSyncToDograh, 500); // نیم ثانیه تاخیر برای رندر شدن تگ صدا
    }
  });
};

const toggleCall = () => {
  const widget = (window as any).DograhWidget;
  if (!widget) return;

  if (isLive.value) {
    widget.end();
  } else {
    widget.start();
  }
};

// ------------------------------------------------------------------
// ۴. رهگیری صدای Dograh برای تکان دادن لب‌ها (Lip-Sync Magic)
// ------------------------------------------------------------------
const attachLipSyncToDograh = () => {
  // پیدا کردن تگ audio که Dograh در DOM ساخته است
  const audioElements = document.getElementsByTagName('audio');
  if (audioElements.length === 0) {
    console.warn("Dograh audio element not found yet. Retrying...");
    setTimeout(attachLipSyncToDograh, 1000);
    return;
  }

  const dograhAudio = audioElements[0]; // اولین تگ صدایی که پیدا کند
  
  if ((dograhAudio as any).__vrmConnected) return;

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!audioContext) audioContext = new AudioCtx();
    
    if (!analyser) {
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      audioDataArray = new Uint8Array(analyser.frequencyBinCount);
    }

    const source = audioContext.createMediaElementSource(dograhAudio);
    source.connect(analyser);
    analyser.connect(audioContext.destination); // حتما باید به مقصد وصل شود تا صدا قطع نشود
    
    (dograhAudio as any).__vrmConnected = true;
    console.log("✅ Lip-Sync successfully attached to Dograh Stream!");
  } catch (err) {
    console.error("Failed to attach Lip-Sync:", err);
  }
};

const getVoiceVolume = (): number => {
  if (!analyser || !audioDataArray) return 0;
  
  // ⚡ اضافه شدن as any برای دور زدن باگ تایپ‌اسکریپت
  analyser.getByteFrequencyData(audioDataArray as any);
  
  let sum = 0;
  for (let i = 2; i < 40; i++) sum += audioDataArray[i];
  const avg = sum / 38;
  
  return Math.min(1.0, (avg / 120) * 1.5);
};

// ------------------------------------------------------------------
// ۵. حلقه انیمیشن
// ------------------------------------------------------------------
const startLoop = () => {
  animationFrameId = requestAnimationFrame(startLoop);
  const delta = clock.getDelta();
  const elapsedTime = clock.getElapsedTime();

  if (currentVRM) {
    currentVRM.update(delta);

    // تنفس بدن و حرکت ملایم سر
    if (currentVRM.humanoid) {
      const spine = currentVRM.humanoid.getRawBoneNode('spine');
      if (spine) spine.rotation.x = Math.sin(elapsedTime * 1.5) * 0.01;

      const head = currentVRM.humanoid.getRawBoneNode('head');
      if (head && callStatus.value !== 'connected') {
        head.rotation.y = Math.sin(elapsedTime * 0.5) * 0.03;
      }
    }

    // پلک زدن طبیعی
    blinkTimer += delta;
    if (blinkTimer >= nextBlinkTime) {
      const p = (blinkTimer - nextBlinkTime) * 15;
      if (p <= Math.PI) {
        currentVRM.expressionManager?.setValue('blink', Math.sin(p));
      } else {
        currentVRM.expressionManager?.setValue('blink', 0);
        blinkTimer = 0;
        nextBlinkTime = 2.0 + Math.random() * 4.0;
      }
    }

    // لب‌خوانی بر اساس صدای Dograh
    if (callStatus.value === 'connected' && analyser) {
      const targetMouth = getVoiceVolume();
      smoothedMouthOpen = THREE.MathUtils.lerp(smoothedMouthOpen, targetMouth, 0.4);

      if (currentVRM.expressionManager) {
        currentVRM.expressionManager.setValue('aa', smoothedMouthOpen);
        currentVRM.expressionManager.setValue('ih', smoothedMouthOpen * 0.4); 
      }
      
      if (currentVRM.humanoid && smoothedMouthOpen > 0.15) {
        const head = currentVRM.humanoid.getRawBoneNode('head');
        if (head) head.rotation.x = (Math.sin(elapsedTime * 8) * 0.02) * smoothedMouthOpen;
      }
    } else if (currentVRM.expressionManager && smoothedMouthOpen > 0) {
      smoothedMouthOpen = THREE.MathUtils.lerp(smoothedMouthOpen, 0, 0.2);
      currentVRM.expressionManager.setValue('aa', smoothedMouthOpen);
      currentVRM.expressionManager.setValue('ih', 0);
    }
  }

  renderer.render(scene, camera);
};

const onWindowResize = () => {
  if (!camera || !renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
};

onMounted(() => {
  init3DWorld();
  loadDograhWidget(); // لود اسکریپت در زمان Mount شدن کامپوننت
});

onBeforeUnmount(() => {
  if ((window as any).DograhWidget && isLive.value) {
    (window as any).DograhWidget.end();
  }
  cancelAnimationFrame(animationFrameId);
  window.removeEventListener('resize', onWindowResize);
  if (audioContext) audioContext.close();
  if (renderer) renderer.dispose();
});
</script>