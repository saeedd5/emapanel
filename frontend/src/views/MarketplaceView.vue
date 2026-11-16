<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue';
import { 
  SlidersHorizontal, X, Bot, Loader2, 
  Search, CheckSquare, Square, CheckCircle2,
  BookOpen, LayoutGrid, List
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';
import { TOOLS_CATALOG, type ToolItem } from './tools.config';
import Skeleton from '@/components/common/Skeleton.vue';

interface Assistant { 
  id: string; 
  name: string; 
  status?: string;
}

const assistants = ref<Assistant[]>([]);
const selectedAssistantId = ref<string>('');
const assistantFilter = ref<'ALL' | 'APPROVED'>('ALL');
const isLoading = ref<boolean>(true);
const togglingSlug = ref<string | null>(null);

// حالت نمایش: 'grid' (کارتی پیش‌فرض) | 'compact' (نمایش ریز)
const viewMode = ref<'grid' | 'compact'>('grid');

// سوییچ ۳ حالته فیلتر افزونه‌ها
const addonFilter = ref<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

// وضعیت روشن/خاموش بودن افزونه‌ها
const addonStates = ref<Record<string, boolean>>({
  contacts: true,
  telegram: false,
  digikala: false,
  khanoumi: false,
  fidibo: false,
  woocommerce: false,
  booking: false,
  restaurant: false
});

// وضعیت افزونه‌های داخلی فعال
const addonConfigs = ref<Record<string, string[]>>({
  digikala: [],
  khanoumi: [],
  fidibo: []
});

// مودال تنظیمات
const isConfigModalOpen = ref<boolean>(false);
const activeConfigTool = ref<ToolItem | null>(null);
const tempSelectedSubTools = ref<string[]>([]);
const subToolSearch = ref<string>('');
const isSavingConfig = ref<boolean>(false);

const activeToolsCount = computed(() => {
  return TOOLS_CATALOG.filter(t => !!addonStates.value[t.slug]).length;
});

const inactiveToolsCount = computed(() => {
  return TOOLS_CATALOG.filter(t => !addonStates.value[t.slug]).length;
});

const filteredTools = computed(() => {
  return TOOLS_CATALOG.filter(tool => {
    const isActive = !!addonStates.value[tool.slug];
    if (addonFilter.value === 'ACTIVE') return isActive;
    if (addonFilter.value === 'INACTIVE') return !isActive;
    return true;
  });
});

const filteredSubTools = computed(() => {
  if (!activeConfigTool.value?.subTools) return [];
  if (!subToolSearch.value.trim()) return activeConfigTool.value.subTools;
  const q = subToolSearch.value.trim().toLowerCase();
  return activeConfigTool.value.subTools.filter(t => t.name.includes(q) || t.desc.includes(q));
});

const fetchData = async () => {
  isLoading.value = true;
  try {
    const res = await apiClient.get('/api/v1/assistants');
    if (res.data?.data?.length > 0) {
      assistants.value = res.data.data;
      selectedAssistantId.value = res.data.data[0].id;
      await fetchAssistantAddons(res.data.data[0].id);
    }
  } finally { 
    isLoading.value = false; 
  }
};

const fetchAssistantAddons = async (astId: string) => {
  try {
    const res = await apiClient.get(`/api/v1/billing/subscriptions/${astId}`);
    Object.keys(addonStates.value).forEach(k => addonStates.value[k] = false);
    addonStates.value.contacts = true;

    res.data?.data?.forEach((s: any) => {
      if (s.status === 'ACTIVE') {
        addonStates.value[s.addonSlug] = true;
        if (s.config?.enabled_tools) {
          addonConfigs.value[s.addonSlug] = s.config.enabled_tools;
        }
      }
    });
  } catch (e) {
    console.error('Error loading subscriptions:', e);
  }
};

const handleToggle = async (tool: ToolItem) => {
  if (tool.isDefaultAlwaysOn || tool.isComingSoon || !selectedAssistantId.value || togglingSlug.value) return;

  const current = addonStates.value[tool.slug] || false;
  const newStatus = !current;
  addonStates.value[tool.slug] = newStatus;
  togglingSlug.value = tool.slug;

  try {
    await apiClient.post('/api/v1/billing/addons/toggle-free', {
      assistantId: selectedAssistantId.value,
      addonSlug: tool.slug,
      enable: newStatus
    });

    if (newStatus && tool.subTools && tool.subTools.length > 0) {
      openConfigModal(tool);
    }
  } catch (e: any) {
    addonStates.value[tool.slug] = current;
    alert('خطا در تغییر وضعیت افزونه.');
  } finally {
    togglingSlug.value = null;
  }
};

const openConfigModal = (tool: ToolItem) => {
  if (tool.isComingSoon) return;
  activeConfigTool.value = tool;
  subToolSearch.value = '';

  if (tool.subTools && tool.subTools.length > 0) {
    const saved = addonConfigs.value[tool.slug];
    if (saved && saved.length > 0) {
      tempSelectedSubTools.value = [...saved];
    } else {
      tempSelectedSubTools.value = tool.subTools.map(t => t.id);
    }
  } else {
    tempSelectedSubTools.value = [];
  }

  isConfigModalOpen.value = true;
};

const toggleSubToolItem = (id: string) => {
  const idx = tempSelectedSubTools.value.indexOf(id);
  if (idx > -1) tempSelectedSubTools.value.splice(idx, 1);
  else tempSelectedSubTools.value.push(id);
};

const selectAllSubTools = () => {
  if (!activeConfigTool.value?.subTools) return;
  tempSelectedSubTools.value = activeConfigTool.value.subTools.map(t => t.id);
};

const deselectAllSubTools = () => {
  tempSelectedSubTools.value = [];
};

const saveSubToolsConfig = async () => {
  if (!activeConfigTool.value || !selectedAssistantId.value) return;
  isSavingConfig.value = true;

  try {
    const slug = activeConfigTool.value.slug;
    const selected = tempSelectedSubTools.value;

    await apiClient.post('/api/v1/billing/addons/configure', {
      assistantId: selectedAssistantId.value,
      addonSlug: slug,
      config: { enabled_tools: selected }
    });

    addonConfigs.value[slug] = selected;
    isConfigModalOpen.value = false;
  } catch (e) {
    alert('خطا در ذخیره تنظیمات افزونه.');
  } finally {
    isSavingConfig.value = false;
  }
};

const openArticle = () => {
  alert('مقاله راهنما به زودی قرار خواهد گرفت.');
};

watch(selectedAssistantId, (newId) => { if (newId) fetchAssistantAddons(newId); });
onMounted(fetchData);
</script>

<template>
  <div class="flex flex-col gap-6 text-right pb-10 max-w-6xl mx-auto">
    
    <!-- هدر صفحه، کنترل‌های فیلتر و سوییچر نوع نمایش -->
    <div class="flex flex-col gap-4 bg-white/80 dark:bg-slate-900/80 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
      
      <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 class="text-lg font-black text-slate-800 dark:text-white">افزونه های هوش تلفنی اِمـــا</h2>
          <p class="text-xs text-slate-400 mt-0.5">مدیریت و اتصال افزونه‌های هوشمند به خطوط تلفنی و دستیارهای صوتی شما.</p>
        </div>

        <div class="flex items-center gap-2.5 flex-wrap">
          <!-- 🌟 سوییچ ۳ حالته افزونه‌ها -->
          <div class="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 text-xs font-bold shadow-inner">
            <button 
              type="button"
              @click="addonFilter = 'ALL'"
              :class="addonFilter === 'ALL' ? 'bg-white dark:bg-slate-700 text-[#0a91d5] dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'"
              class="px-3.5 py-1.5 rounded-lg transition cursor-pointer"
            >
              هر دو ({{ TOOLS_CATALOG.length }})
            </button>
            
            <button 
              type="button"
              @click="addonFilter = 'ACTIVE'"
              :class="addonFilter === 'ACTIVE' ? 'bg-[#0a91d5] text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'"
              class="px-3.5 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer"
            >
              <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
              فعال ({{ activeToolsCount }})
            </button>

            <button 
              type="button"
              @click="addonFilter = 'INACTIVE'"
              :class="addonFilter === 'INACTIVE' ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'"
              class="px-3.5 py-1.5 rounded-lg transition cursor-pointer"
            >
              غیرفعال ({{ inactiveToolsCount }})
            </button>
          </div>

          <!-- 🎛️ سوییچر حالت نمایش (کارتی پیش‌فرض / نمایش ریز) -->
          <div class="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 shadow-inner">
            <button 
              type="button"
              @click="viewMode = 'grid'"
              :class="viewMode === 'grid' ? 'bg-white dark:bg-slate-700 text-[#0a91d5] dark:text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'"
              class="p-1.5 rounded-lg transition cursor-pointer"
              title="نمایش کارتی پیش‌فرض"
            >
              <LayoutGrid class="w-4 h-4" />
            </button>
            <button 
              type="button"
              @click="viewMode = 'compact'"
              :class="viewMode === 'compact' ? 'bg-white dark:bg-slate-700 text-[#0a91d5] dark:text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'"
              class="p-1.5 rounded-lg transition cursor-pointer"
              title="نمایش ریز و فشرده"
            >
              <List class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <!-- دکمه‌های انتخاب دستیار هدف -->
      <div v-if="isLoading" class="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <Skeleton width="80px" height="32px" rounded="rounded-xl" />
        <Skeleton width="120px" height="32px" rounded="rounded-xl" />
        <Skeleton width="120px" height="32px" rounded="rounded-xl" />
      </div>

      <div v-else-if="assistants.length > 0" class="flex items-center gap-2 overflow-x-auto pb-1 pt-2 border-t border-slate-100 dark:border-slate-800">
        <span class="text-xs font-bold text-slate-400 whitespace-nowrap pl-2">دستیار هدف:</span>
        <button
          v-for="ast in assistants"
          :key="ast.id"
          type="button"
          @click="selectedAssistantId = ast.id"
          :class="[
            'px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 flex-shrink-0 cursor-pointer shadow-sm',
            selectedAssistantId === ast.id 
              ? 'bg-[#0a91d5] text-white shadow-[#0a91d5]/20' 
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700/80 border border-slate-200/60 dark:border-slate-700/50'
          ]"
        >
          <Bot class="w-3.5 h-3.5" />
          <span>{{ ast.name }}</span>
          <span 
            :class="[
              'w-2 h-2 rounded-full', 
              ast.status === 'APPROVED' ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50' : 'bg-slate-400'
            ]"
          ></span>
        </button>
      </div>
    </div>

    <!-- 💀 بخش لودینگ اسکلتی -->
    <template v-if="isLoading">
      <!-- لودینگ نمایش کارتی -->
      <div v-if="viewMode === 'grid'" class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div 
          v-for="i in 6" 
          :key="i"
          class="min-h-[210px] bg-white/80 dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between"
        >
          <div class="flex items-start justify-between gap-4">
            <div class="flex items-start gap-4 min-w-0 pr-1.5 flex-1">
              <Skeleton width="80px" height="80px" rounded="rounded-2xl" class="flex-shrink-0" />
              <div class="flex flex-col gap-2 flex-1 pt-1">
                <Skeleton width="65%" height="20px" rounded="rounded-md" />
                <Skeleton width="40%" height="14px" rounded="rounded-md" />
                <Skeleton width="90%" height="12px" rounded="rounded-md" />
                <Skeleton width="75%" height="12px" rounded="rounded-md" />
              </div>
            </div>
            <Skeleton width="48px" height="26px" rounded="rounded-full" class="flex-shrink-0" />
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <div class="flex items-center gap-2">
              <Skeleton width="90px" height="14px" rounded="rounded-md" />
              <Skeleton width="90px" height="14px" rounded="rounded-md" />
            </div>
            <Skeleton width="95px" height="30px" rounded="rounded-xl" />
          </div>
        </div>
      </div>

      <!-- لودینگ نمایش ریز -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <div 
          v-for="i in 9" 
          :key="i"
          class="p-3 bg-white/80 dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3">
            <Skeleton width="44px" height="44px" rounded="rounded-xl" class="flex-shrink-0" />
            <Skeleton width="110px" height="18px" rounded="rounded-md" />
          </div>
          <Skeleton width="48px" height="26px" rounded="rounded-full" class="flex-shrink-0" />
        </div>
      </div>
    </template>

    <!-- 🌟 گرید آیتم‌های افزونه -->
    <template v-else-if="filteredTools.length > 0">
      
      <!-- ۱. نمایش پیش‌فرض (کارت‌های بزرگ کامل) -->
      <div v-if="viewMode === 'grid'" class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div 
          v-for="tool in filteredTools" 
          :key="tool.slug" 
          @click="openConfigModal(tool)"
          class="min-h-[210px] bg-white/80 dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm hover:border-[#0a91d5]/60 transition flex flex-col justify-between relative overflow-hidden cursor-pointer select-none group"
          :class="{
            'border-[#0a91d5]/60 dark:border-[#0a91d5]/50 shadow-md shadow-[#0a91d5]/10': addonStates[tool.slug]
          }"
        >
          <!-- بخش بالا: عکس بزرگ، مشخصات و سوییچ -->
          <div class="flex items-start justify-between gap-4">
            <div class="flex items-start gap-4 min-w-0 pr-1.5" :class="{'opacity-50 grayscale': tool.isComingSoon}">
              <!-- عکس ۸۰×۸۰ پیکسل -->
              <div class="w-20 h-20 rounded-2xl bg-slate-50 dark:bg-slate-800/90 border border-slate-100 dark:border-slate-700/60 p-2.5 flex items-center justify-center flex-shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                <img :src="tool.image" :alt="tool.name" class="w-full h-full object-contain" />
              </div>

              <div class="flex flex-col gap-1 min-w-0 pt-0.5">
                <div class="flex items-center gap-2 flex-wrap">
                  <h3 class="text-sm sm:text-base font-black text-slate-800 dark:text-white truncate">{{ tool.name }}</h3>
                  
                  <!-- 🔹 برچسب آبی رنگ فعال به جای نوار کناری -->
                  <span 
                    v-if="addonStates[tool.slug]" 
                    class="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-[#0a91d5]/10 text-[#0a91d5] border border-[#0a91d5]/30 inline-flex items-center gap-1 shadow-sm"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-[#0a91d5]"></span>
                    فعال
                  </span>

                  <span v-if="tool.isComingSoon" class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600">به زودی</span>
                </div>
                <span class="text-[11px] font-bold text-[#0a91d5]">{{ tool.category }}</span>
                <p class="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed mt-0.5">{{ tool.shortDesc }}</p>
              </div>
            </div>

            <!-- ⚡ سوییچ روشن/خاموش -->
            <div class="flex-shrink-0 pt-1 pl-1" @click.stop>
              <div dir="ltr" class="relative inline-flex items-center">
                <button 
                  type="button"
                  @click.stop="handleToggle(tool)" 
                  :disabled="tool.isDefaultAlwaysOn || tool.isComingSoon || togglingSlug === tool.slug"
                  :class="[
                    'relative inline-flex flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none shadow-inner',
                    addonStates[tool.slug] ? 'bg-[#0a91d5]' : 'bg-slate-300 dark:bg-slate-700',
                    (tool.isDefaultAlwaysOn || tool.isComingSoon) ? 'opacity-60 cursor-not-allowed' : ''
                  ]"
                  style="width: 48px; height: 26px; padding: 2px;"
                >
                  <span v-if="togglingSlug === tool.slug" class="w-full h-full flex items-center justify-center text-white">
                    <Loader2 class="w-3.5 h-3.5 animate-spin" />
                  </span>

                  <span 
                    v-else
                    class="pointer-events-none inline-block rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out"
                    :style="{
                      width: '22px',
                      height: '22px',
                      transform: addonStates[tool.slug] ? 'translateX(22px)' : 'translateX(0px)'
                    }"
                  ></span>
                </button>
              </div>
            </div>
          </div>

          <!-- بخش پایین کارت: نکات کلیدی + دکمه تنظیمات -->
          <div class="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 pr-1.5">
            <div class="flex items-center gap-3 overflow-hidden text-[11px] text-slate-500 dark:text-slate-400">
              <span v-for="(hl, idx) in tool.highlights.slice(0, 2)" :key="idx" class="flex items-center gap-1 truncate">
                <CheckCircle2 class="w-3.5 h-3.5 text-[#0a91d5] flex-shrink-0" />
                <span>{{ hl }}</span>
              </span>
            </div>

            <div class="flex items-center gap-2 flex-shrink-0">
              <button 
                type="button"
                @click.stop="openConfigModal(tool)"
                class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#0a91d5]/10 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-[#0a91d5] dark:text-slate-300 dark:hover:text-white text-xs font-bold flex items-center gap-1.5 transition border border-slate-200/80 dark:border-slate-700 cursor-pointer"
              >
                <SlidersHorizontal class="w-3.5 h-3.5 text-[#0a91d5]" />
                <span>تنظیمات</span>
                <span class="text-[10px] text-slate-400 font-normal">({{ tool.subTools?.length || 1 }} افزونه)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- ۲. نمایش ریز و فشرده (کم‌ارتفاع، فقط عکس، اسم، لیبل فعال و دکمه سوییچ) -->
      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div 
          v-for="tool in filteredTools" 
          :key="tool.slug" 
          @click="openConfigModal(tool)"
          class="bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-2.5 sm:p-3 shadow-sm hover:border-[#0a91d5]/60 transition flex items-center justify-between gap-3 cursor-pointer select-none group"
          :class="{
            'border-[#0a91d5]/50 dark:border-[#0a91d5]/40 shadow-sm shadow-[#0a91d5]/5': addonStates[tool.slug]
          }"
        >
          <!-- عکس + نام + لیبل فعال کنار هم -->
          <div class="flex items-center gap-2.5 min-w-0" :class="{'opacity-50 grayscale': tool.isComingSoon}">
            <!-- تصویر کوچک -->
            <div class="w-11 h-11 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 p-1.5 flex items-center justify-center flex-shrink-0 shadow-xs">
              <img :src="tool.image" :alt="tool.name" class="w-full h-full object-contain" />
            </div>

            <!-- نام و برچسب فعال -->
            <div class="flex items-center gap-2 min-w-0 flex-wrap">
              <span class="text-xs sm:text-sm font-bold text-slate-800 dark:text-white truncate max-w-[130px] sm:max-w-[160px]">{{ tool.name }}</span>
              
              <!-- لیبل آبی رنگ فعال -->
              <span 
                v-if="addonStates[tool.slug]" 
                class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#0a91d5]/10 text-[#0a91d5] border border-[#0a91d5]/30 inline-flex items-center gap-1 flex-shrink-0 shadow-xs"
              >
                <span class="w-1.5 h-1.5 rounded-full bg-[#0a91d5]"></span>
                فعال
              </span>

              <span v-if="tool.isComingSoon" class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 flex-shrink-0">به زودی</span>
            </div>
          </div>

          <!-- دکمه سوییچ -->
          <div class="flex-shrink-0" @click.stop>
            <div dir="ltr" class="relative inline-flex items-center">
              <button 
                type="button"
                @click.stop="handleToggle(tool)" 
                :disabled="tool.isDefaultAlwaysOn || tool.isComingSoon || togglingSlug === tool.slug"
                :class="[
                  'relative inline-flex flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none shadow-inner',
                  addonStates[tool.slug] ? 'bg-[#0a91d5]' : 'bg-slate-300 dark:bg-slate-700',
                  (tool.isDefaultAlwaysOn || tool.isComingSoon) ? 'opacity-60 cursor-not-allowed' : ''
                ]"
                style="width: 44px; height: 24px; padding: 2px;"
              >
                <span v-if="togglingSlug === tool.slug" class="w-full h-full flex items-center justify-center text-white">
                  <Loader2 class="w-3 h-3 animate-spin" />
                </span>

                <span 
                  v-else
                  class="pointer-events-none inline-block rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out"
                  :style="{
                    width: '20px',
                    height: '20px',
                    transform: addonStates[tool.slug] ? 'translateX(20px)' : 'translateX(0px)'
                  }"
                ></span>
              </button>
            </div>
          </div>
        </div>
      </div>

    </template>

    <!-- پیام خالی بودن فیلتر -->
    <div v-else class="p-10 text-center bg-white/60 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
      <p class="text-sm font-bold text-slate-500">هیچ افزونه‌ای در این وضعیت یافت نشد.</p>
    </div>

    <!-- 🎛️ مدال تنظیمات با تم #0a91d5 -->
    <div v-if="isConfigModalOpen && activeConfigTool" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-all" @click="isConfigModalOpen = false">
      <div class="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 text-right max-h-[88vh]" @click.stop>
        
        <!-- هدر مدال -->
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-xl bg-slate-50 dark:bg-slate-800 p-2 border border-slate-100 dark:border-slate-700 flex-shrink-0">
              <img :src="activeConfigTool.image" class="w-full h-full object-contain" />
            </div>
            <div>
              <h3 class="text-sm sm:text-base font-black text-slate-800 dark:text-white">تنظیمات {{ activeConfigTool.name }}</h3>
              <p class="text-[11px] text-slate-400 mt-0.5">مدیریت رفتار و افزونه‌های فعال این افزونه در مکالمات تلفنی.</p>
            </div>
          </div>
          <button @click="isConfigModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"><X class="w-5 h-5" /></button>
        </div>

        <!-- لیست زیرافزونه‌ها -->
        <template v-if="activeConfigTool.subTools && activeConfigTool.subTools.length > 0">
          <div class="flex items-center justify-between gap-3">
            <div class="relative flex-1">
              <Search class="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input v-model="subToolSearch" type="text" placeholder="جستجوی افزونه..." class="w-full pr-9 pl-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs border border-transparent focus:border-[#0a91d5] focus:outline-none" />
            </div>
            <div class="flex items-center gap-1.5 text-xs font-bold text-[#0a91d5]">
              <button @click="selectAllSubTools" class="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer">انتخاب همه</button>
              <span>/</span>
              <button @click="deselectAllSubTools" class="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition cursor-pointer">لغو همه</button>
            </div>
          </div>

          <div class="flex flex-col gap-2 overflow-y-auto pr-1 max-h-[360px]">
            <div 
              v-for="sub in filteredSubTools" 
              :key="sub.id"
              @click="toggleSubToolItem(sub.id)"
              class="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition select-none"
              :class="{'border-[#0a91d5]/40 bg-[#0a91d5]/5 dark:bg-[#0a91d5]/5': tempSelectedSubTools.includes(sub.id)}"
            >
              <div class="flex flex-col gap-0.5">
                <span class="text-xs font-bold text-slate-800 dark:text-slate-200">{{ sub.name }}</span>
                <span class="text-[10px] font-mono text-slate-400">{{ sub.id }}</span>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{{ sub.desc }}</p>
              </div>

              <div class="mt-0.5 text-[#0a91d5] flex-shrink-0">
                <CheckSquare v-if="tempSelectedSubTools.includes(sub.id)" class="w-5 h-5 text-[#0a91d5]" />
                <Square v-else class="w-5 h-5 text-slate-300 dark:text-slate-600" />
              </div>
            </div>
          </div>
        </template>

        <template v-else>
          <div class="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-center flex flex-col items-center gap-2 my-2">
            <CheckCircle2 class="w-8 h-8 text-[#0a91d5]" />
            <h4 class="text-xs font-bold text-slate-800 dark:text-white">پیکربندی هوشمند و یکپارچه</h4>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
              این افزونه به صورت خودکار به دستیار شما متصل است و تمامی قابلیت‌های آن در مکالمات فعال می‌باشند.
            </p>
          </div>
        </template>

        <!-- فوتر مدال -->
        <div class="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3.5 mt-1">
          <button 
            type="button"
            @click="openArticle"
            class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <BookOpen class="w-3.5 h-3.5 text-[#0a91d5]" />
            <span>نمایش مقاله این افزونه</span>
          </button>

          <div class="flex items-center gap-2">
            <button @click="isConfigModalOpen = false" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-slate-600 transition cursor-pointer">انصراف</button>
            <button 
              @click="saveSubToolsConfig" 
              :disabled="isSavingConfig" 
              class="px-5 py-2.5 rounded-xl bg-[#0a91d5] hover:bg-[#087db8] text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-[#0a91d5]/20 transition cursor-pointer"
            >
              <Loader2 v-if="isSavingConfig" class="w-3.5 h-3.5 animate-spin" />
              <span>ذخیره و اعمال</span>
            </button>
          </div>
        </div>

      </div>
    </div>

  </div>
</template>