<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { 
  UtensilsCrossed, ShoppingBag, Edit3, Plus, Trash2, 
  Users, BarChart3, PhoneOutgoing, Sparkles, X, Check, Loader2, ArrowLeft, RefreshCw, AlertCircle,
  MapPin, Phone, User, Bike, Store, Clock
} from 'lucide-vue-next';
import { apiClient } from '@/api/client';

const router = useRouter();

interface MenuItemInput {
  id?: string;
  name: string;
  price: string | number;
  description?: string;
}

const allAssistants = ref<any[]>([]);
const selectedAssistantId = ref<string>('');
const isLoading = ref<boolean>(true);
const isDashboardLoading = ref<boolean>(false);

// ۱. فیلتر کردن دستیارهای دارای افزونه رستوران فعال
const restaurantAssistants = computed(() => {
  return allAssistants.value.filter(ast => 
    ast.addons?.some((a: any) => a.addonSlug === 'restaurant' && a.status === 'ACTIVE') ||
    ast.plugins?.some((p: any) => p.pluginSlug === 'restaurant' && p.isActive)
  );
});

// استیت‌های داده‌های زنده
const recentOrders = ref<any[]>([]);
const menuItems = ref<MenuItemInput[]>([]);

// مدال منو
const isMenuModalOpen = ref<boolean>(false);
const isSavingMenu = ref<boolean>(false);
const isUpdatingPrice = ref<string | null>(null);
const isSurveyActive = ref<boolean>(false);

// لود لیست دستیارها
const loadAssistants = async () => {
  isLoading.value = true;
  try {
    const res = await apiClient.get('/api/v1/assistants');
    allAssistants.value = Array.isArray(res.data?.data) ? res.data.data : [];
    
    if (restaurantAssistants.value.length > 0) {
      selectedAssistantId.value = restaurantAssistants.value[0].id;
    }
  } catch (e) {
    console.error('Error loading assistants:', e);
  } finally {
    isLoading.value = false;
  }
};

// دریافت داده‌های داشبورد
const fetchDashboardData = async () => {
  if (!selectedAssistantId.value) {
    recentOrders.value = [];
    menuItems.value = [];
    return;
  }

  isDashboardLoading.value = true;
  try {
    const res = await apiClient.get(`/api/v1/restaurant/dashboard/${selectedAssistantId.value}`);
    const data = res.data?.data;
    if (data) {
      recentOrders.value = data.orders || [];
      menuItems.value = (data.menuItems || []).map((item: any) => ({
        id: item.id,
        name: item.name,
        price: Number(item.price).toLocaleString('fa-IR'),
        description: item.description || ''
      }));
    }
  } catch (err) {
    console.error('Error fetching dashboard:', err);
    recentOrders.value = [];
    menuItems.value = [];
  } finally {
    isDashboardLoading.value = false;
  }
};

const selectAssistant = (id: string) => {
  if (selectedAssistantId.value === id) return;
  selectedAssistantId.value = id;
};

watch(selectedAssistantId, () => {
  fetchDashboardData();
});

onMounted(async () => {
  await loadAssistants();
  if (selectedAssistantId.value) {
    await fetchDashboardData();
  }
});

// استخراج اطلاعات کامل سفارش از notes و contact
const parseOrderDetails = (order: any) => {
  let customerName = order.contact?.name || '';
  let address = '';
  let isDelivery = false;

  const notes = order.notes || '';
  if (notes) {
    const nameMatch = notes.match(/تحویل‌گیرنده:\s*([^|]+)/);
    const addrMatch = notes.match(/آدرس:\s*(.+)/);
    if (nameMatch && nameMatch[1]) customerName = customerName || nameMatch[1].trim();
    if (addrMatch && addrMatch[1]) address = addrMatch[1].trim();
  }

  if (address && !address.includes('تحویل حضوری') && address.trim() !== '') {
    isDelivery = true;
  } else {
    isDelivery = false;
    address = 'تحویل حضوری در سالن / پیشخوان رستوران';
  }

  const phone = order.contact?.phoneNumber || 'ثبت نشده';

  return {
    customerName: customerName || 'مشتری مهمان',
    phone,
    address,
    isDelivery
  };
};

const formatOrderItems = (items: any) => {
  if (!items) return 'سفارش خالی';
  if (typeof items === 'string') return items;
  if (Array.isArray(items)) {
    if (items.length > 0 && items[0]?.details) return items[0].details;
    return items.map((i: any) => `${i.name || i.item || ''} ${i.qty ? `(${i.qty} عدد)` : ''}`).join(' ، ');
  }
  return JSON.stringify(items);
};

// عملیات منو
const addMenuItem = () => {
  if (menuItems.value.length >= 250) {
    alert('شما به سقف ۲۵۰ آیتم منو رسیده‌اید.');
    return;
  }
  menuItems.value.push({ name: '', price: '', description: '' });
};

const removeMenuItem = (index: number) => {
  menuItems.value.splice(index, 1);
};

const handleSaveMenu = async () => {
  isSavingMenu.value = true;
  try {
    const sanitized = menuItems.value
      .filter(item => item.name.trim() !== '')
      .map(item => ({
        name: item.name.trim(),
        price: String(item.price).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString()).replace(/\D/g, '').trim(),
        description: item.description?.trim() || ''
      }));

    await apiClient.post(`/api/v1/restaurant/menu/${selectedAssistantId.value}`, { items: sanitized });
    alert('منوی کافه رستوران با موفقیت بروزرسانی شد.');
    isMenuModalOpen.value = false;
    await fetchDashboardData();
  } catch (err: any) {
    alert(err.response?.data?.message || 'خطا در ثبت منو.');
  } finally {
    isSavingMenu.value = false;
  }
};

const handleQuickPriceChange = async (item: MenuItemInput) => {
  if (!item.id) return;
  isUpdatingPrice.value = item.id;
  try {
    const rawPrice = String(item.price).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString()).replace(/\D/g, '');
    await apiClient.patch(`/api/v1/restaurant/menu/item/${item.id}/price`, { price: rawPrice });
    alert(`قیمت ${item.name} با موفقیت بروزرسانی شد.`);
    await fetchDashboardData();
  } catch (err: any) {
    alert('خطا در تغییر سریع قیمت.');
  } finally {
    isUpdatingPrice.value = null;
  }
};

const formatTimeAgo = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
};
</script>

<template>
  <div class="flex flex-col gap-6 text-right">
    
    <!-- لودینگ اولیه -->
    <div v-if="isLoading" class="py-20 flex flex-col items-center justify-center gap-3">
      <Loader2 class="w-8 h-8 text-orange-500 animate-spin" />
      <span class="text-xs text-slate-400">در حال دریافت اطلاعات رستوران...</span>
    </div>

    <!-- وضعیت: دستیار رستورانی وجود ندارد -->
    <div 
      v-else-if="restaurantAssistants.length === 0" 
      class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-8 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col items-center justify-center text-center gap-4 my-6"
    >
      <div class="w-14 h-14 rounded-2xl bg-orange-500/10 text-orange-500 flex items-center justify-center">
        <AlertCircle class="w-7 h-7" />
      </div>
      <div>
        <h3 class="text-base font-bold text-slate-800 dark:text-white">هیچ دستیاری با افزونه رستوران یافت نشد</h3>
        <p class="text-xs text-slate-500 max-w-md mt-1 leading-relaxed">
          برای استفاده از این بخش، ابتدا باید افزونه «مدیریت رستوران و ثبت سفارش» را برای یکی از دستیارهای صوتی خود فعال کنید.
        </p>
      </div>
      <button 
        @click="router.push('/marketplace')" 
        class="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md transition flex items-center gap-2"
      >
        <UtensilsCrossed class="w-4 h-4" />
        <span>مشاهده بازارچه افزونه‌ها</span>
      </button>
    </div>

    <!-- بدنه اصلی -->
    <template v-else>
      <!-- هدر و انتخاب دستیار -->
      <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-500 flex items-center justify-center">
            <UtensilsCrossed class="w-5 h-5" />
          </div>
          <div>
            <h2 class="text-base font-bold text-slate-800 dark:text-white">داشبورد هوش تلفنی کافه و رستوران</h2>
            <p class="text-xs text-slate-500 mt-0.5">مدیریت سفارشات صوتی، آدرس تحویل و کنترل منو</p>
          </div>
        </div>

        <!-- دکمه‌های تبی دستیارها -->
        <div class="flex items-center gap-2 flex-wrap w-full lg:w-auto">
          <span class="text-xs font-bold text-slate-500 ml-1">دستیار فعال:</span>
          
          <button
            v-for="ast in restaurantAssistants"
            :key="ast.id"
            @click="selectAssistant(ast.id)"
            :class="[
              'px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border',
              selectedAssistantId === ast.id
                ? 'bg-orange-500 text-white border-orange-500 shadow-md shadow-orange-500/20'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-orange-500/40'
            ]"
          >
            <UtensilsCrossed class="w-3.5 h-3.5" />
            <span>{{ ast.name }}</span>
          </button>

          <button 
            @click="fetchDashboardData" 
            class="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 rounded-xl transition mr-1" 
            title="بروزرسانی داده‌ها"
          >
            <RefreshCw :class="['w-4 h-4', isDashboardLoading ? 'animate-spin text-orange-500' : '']" />
          </button>
        </div>
      </div>

      <!-- دکمه‌های دسترسی سریع بالای صفحه -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div
          @click="isMenuModalOpen = true"
          class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-orange-500/50 cursor-pointer transition flex items-center justify-between group"
        >
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-500 flex items-center justify-center group-hover:scale-105 transition">
              <Edit3 class="w-5 h-5" />
            </div>
            <div>
              <h4 class="text-xs font-bold text-slate-800 dark:text-white">افزودن یا تغییر منو</h4>
              <span class="text-[10px] text-slate-400">ثبت تا ۲۵۰ غذا و نوشیدنی</span>
            </div>
          </div>
          <Plus class="w-4 h-4 text-slate-400 group-hover:text-orange-500 transition" />
        </div>

        <div
          @click="router.push('/contacts')"
          class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-blue-500/50 cursor-pointer transition flex items-center justify-between group"
        >
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center group-hover:scale-105 transition">
              <Users class="w-5 h-5" />
            </div>
            <div>
              <h4 class="text-xs font-bold text-slate-800 dark:text-white">مشتریان رستوران</h4>
              <span class="text-[10px] text-slate-400">شناسنامه و شماره تماس‌ها</span>
            </div>
          </div>
          <ArrowLeft class="w-4 h-4 text-slate-400 group-hover:text-blue-500 transition" />
        </div>

        <div
          @click="router.push('/reports')"
          class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-emerald-500/50 cursor-pointer transition flex items-center justify-between group"
        >
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center group-hover:scale-105 transition">
              <BarChart3 class="w-5 h-5" />
            </div>
            <div>
              <h4 class="text-xs font-bold text-slate-800 dark:text-white">آرشیو تماس‌ها</h4>
              <span class="text-[10px] text-slate-400">شنیدن فایل‌های ضبط‌شده</span>
            </div>
          </div>
          <ArrowLeft class="w-4 h-4 text-slate-400 group-hover:text-emerald-500 transition" />
        </div>

        <div class="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
              <PhoneOutgoing class="w-5 h-5" />
            </div>
            <div>
              <div class="flex items-center gap-1.5">
                <h4 class="text-xs font-bold text-slate-800 dark:text-white">نظرسنجی کیفیت</h4>
                <span class="px-1.5 py-0.2 rounded bg-purple-500/10 text-purple-600 text-[9px] font-bold">به زودی</span>
              </div>
              <span class="text-[10px] text-slate-400">تماس خودکار پس از تحویل</span>
            </div>
          </div>
          <label class="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" v-model="isSurveyActive" class="sr-only peer">
            <div class="w-9 h-5 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
          </label>
        </div>

      </div>

      <!-- 📊 ۲ باکس اصلی صفحه: سفارشات با دیتای کامل (۷ ستون) + تغییر قیمت (۵ ستون) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        <!-- 🛒 باکس ۱: سفارشات کامل و با جزییات (۷ ستون) -->
        <div class="lg:col-span-7 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-4">
          <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div class="flex items-center gap-2">
              <ShoppingBag class="w-5 h-5 text-orange-500" />
              <div>
                <h3 class="font-bold text-sm text-slate-800 dark:text-white">سفارشات زنده ثبت‌شده توسط هوش تلفنی</h3>
                <span class="text-[10px] text-slate-400">اطلاعات کامل فاکتور، آدرس و شماره تحویل‌گیرنده</span>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 text-[10px] font-bold flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>زنده</span>
            </span>
          </div>

          <div v-if="recentOrders.length === 0" class="py-16 text-center text-xs text-slate-400 font-medium">
            هنوز سفارشی از طریق تماس تلفنی برای این دستیار ثبت نشده است.
          </div>

          <div v-else class="flex flex-col gap-3.5 max-h-[520px] overflow-y-auto pr-1">
            <div
              v-for="order in recentOrders"
              :key="order.id"
              class="p-4 bg-slate-50/70 dark:bg-slate-800/50 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col gap-3 transition hover:border-orange-500/40"
            >
              <!-- ردیف بالا: نام مشتری، تلفن، زمان و نشانگر تحویل -->
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="flex items-center gap-2">
                  <div class="w-7 h-7 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center">
                    <User class="w-4 h-4" />
                  </div>
                  <div>
                    <span class="font-bold text-xs text-slate-800 dark:text-white">{{ parseOrderDetails(order).customerName }}</span>
                    <div class="flex items-center gap-1 text-[11px] text-slate-400 font-mono mt-0.5">
                      <Phone class="w-3 h-3 text-slate-400" />
                      <span>{{ parseOrderDetails(order).phone }}</span>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2">
                  <!-- بج نوع ارسال -->
                  <span 
                    :class="[
                      'px-2.5 py-1 rounded-xl text-[10px] font-bold flex items-center gap-1',
                      parseOrderDetails(order).isDelivery 
                        ? 'bg-blue-500/10 text-blue-600 border border-blue-500/20' 
                        : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                    ]"
                  >
                    <component :is="parseOrderDetails(order).isDelivery ? Bike : Store" class="w-3 h-3" />
                    <span>{{ parseOrderDetails(order).isDelivery ? 'ارسال با پیک' : 'تحویل حضوری' }}</span>
                  </span>

                  <!-- زمان -->
                  <div class="flex items-center gap-1 text-[10px] text-slate-400 font-mono bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                    <Clock class="w-3 h-3" />
                    <span>{{ formatTimeAgo(order.createdAt) }}</span>
                  </div>
                </div>
              </div>

              <!-- ردیف وسط: اقلام سفارش -->
              <div class="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800/80 text-xs">
                <div class="text-[10px] text-slate-400 mb-1 font-semibold">اقلام و سفارش مشتری:</div>
                <div class="font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
                  {{ formatOrderItems(order.items) }}
                </div>
              </div>

              <!-- آدرس تحویل -->
              <div class="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-orange-50/50 dark:bg-orange-950/20 p-2.5 rounded-xl border border-orange-200/40 dark:border-orange-900/40">
                <MapPin class="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
                <span class="text-[11px] leading-relaxed">
                  <strong>آدرس تحویل:</strong> {{ parseOrderDetails(order).address }}
                </span>
              </div>

              <!-- ردیف پایین: مبلغ کل و وضعیت -->
              <div class="flex items-center justify-between pt-2 border-t border-slate-200/50 dark:border-slate-800">
                <div class="flex items-baseline gap-1.5">
                  <span class="text-xs text-slate-400 font-bold">مبلغ نهایی:</span>
                  <span class="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {{ Number(order.totalAmount).toLocaleString('fa-IR') }}
                  </span>
                  <span class="text-[11px] font-bold text-slate-400">تومان</span>
                </div>
                
                <span class="px-2.5 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 text-[10px] font-bold border border-emerald-500/20">
                  {{ order.status === 'CONFIRMED' ? 'ثبت قطعی' : order.status }}
                </span>
              </div>

            </div>
          </div>
        </div>

        <!-- 🍔 باکس ۲: تغییر سریع قیمت ۵ قلم اول (۵ ستون) -->
        <div class="lg:col-span-5 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col gap-4">
          <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div class="flex items-center gap-2">
              <Edit3 class="w-4 h-4 text-emerald-500" />
              <div>
                <h3 class="font-bold text-xs text-slate-800 dark:text-white">تغییر سریع قیمت</h3>
                <span class="text-[10px] text-slate-400">۵ قلم اول در حافظه دگراه</span>
              </div>
            </div>
            <button @click="isMenuModalOpen = true" class="text-[11px] text-orange-500 hover:underline font-bold">مشاهده منوی کامل</button>
          </div>

          <div v-if="menuItems.length === 0" class="py-16 text-center text-xs text-slate-400 font-medium">
            هنوز غذایی در منو ثبت نکرده‌اید.
          </div>

          <div v-else class="flex flex-col gap-2.5">
            <div
              v-for="item in menuItems.slice(0, 5)"
              :key="item.id"
              class="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2"
            >
              <div class="truncate flex-1">
                <span class="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">{{ item.name }}</span>
                <span v-if="item.description" class="text-[10px] text-slate-400 truncate block mt-0.5">{{ item.description }}</span>
              </div>
              
              <div class="flex items-center gap-1.5 flex-shrink-0">
                <input
                  v-model="item.price"
                  class="w-28 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-extrabold font-mono text-center text-emerald-600 dark:text-emerald-400 focus:outline-none focus:border-brand shadow-inner"
                />
                <span class="text-[10px] text-slate-400 font-bold">تومان</span>
                
                <button
                  @click="handleQuickPriceChange(item)"
                  :disabled="isUpdatingPrice === item.id"
                  class="p-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition disabled:opacity-50"
                  title="ذخیره قیمت"
                >
                  <Loader2 v-if="isUpdatingPrice === item.id" class="w-3.5 h-3.5 animate-spin" />
                  <Check v-else class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

      </div>

      <!-- باکس تحلیل‌های هوشمند -->
      <div class="bg-gradient-to-r from-orange-500/10 via-brand/10 to-purple-500/10 border border-brand/20 p-6 rounded-2xl shadow-sm flex flex-col gap-4">
        <div class="flex items-center gap-2.5">
          <Sparkles class="w-5 h-5 text-brand" />
          <h3 class="font-bold text-sm text-slate-800 dark:text-white">بینش‌های هوشمند فروش و رفتار مشتریان کافه و رستوران</h3>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div class="bg-white/80 dark:bg-slate-900/80 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-col gap-1.5">
            <span class="font-bold text-orange-500 text-[11px]">🔥 تحلیل سفارشات:</span>
            <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
              سفارش‌های تلفنی ثبت‌شده بلافاصله در سیستم آشپزخانه و داشبورد ذخیره می‌شوند.
            </p>
          </div>

          <div class="bg-white/80 dark:bg-slate-900/80 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-col gap-1.5">
            <span class="font-bold text-blue-500 text-[11px]">📅 شیوه ارسال:</span>
            <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
              آدرس مشتریان برای ارسال با پیک به همراه شماره تماس در فاکتور جداگانه تفکیک می‌گردد.
            </p>
          </div>

          <div class="bg-white/80 dark:bg-slate-900/80 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-col gap-1.5">
            <span class="font-bold text-purple-500 text-[11px]">📈 پیشنهاد دستیار:</span>
            <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
              ۵ آیتم اول منو با سرعت بسیار بالا در مکالمه تلفنی به مشتریان پیشنهاد می‌شوند.
            </p>
          </div>
        </div>
      </div>
    </template>

    <!-- مودال ثبت و ویرایش کامل منو (تا ۲۵۰ قلم) -->
    <div v-if="isMenuModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div class="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative flex flex-col gap-4 max-h-[90vh]">
        
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2.5">
            <UtensilsCrossed class="w-5 h-5 text-orange-500" />
            <div>
              <h3 class="font-bold text-slate-800 dark:text-white text-base">منوی کامل کافه و رستوران</h3>
              <p class="text-[11px] text-slate-500 mt-0.5">ثبت تا ۲۵۰ آیتم؛ ۵ قلم اول در حافظه سریع مکالمه قرار می‌گیرد.</p>
            </div>
          </div>
          <button @click="isMenuModalOpen = false" class="text-slate-400 hover:text-slate-600 p-1">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800">
          <span class="text-slate-500">تعداد آیتم‌های ثبت‌شده: <strong class="text-orange-500 font-bold">{{ menuItems.length }}</strong> از ۲۵۰</span>
          <button
            @click="addMenuItem"
            class="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm transition"
          >
            <Plus class="w-4 h-4" />
            <span>افزودن آیتم جدید</span>
          </button>
        </div>

        <div class="flex-1 overflow-y-auto flex flex-col gap-3 pr-1 max-h-[50vh]">
          <div
            v-for="(item, index) in menuItems"
            :key="index"
            class="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 bg-slate-50/60 dark:bg-slate-800/30 rounded-xl border border-slate-200/60 dark:border-slate-800 items-center"
          >
            <div class="md:col-span-1 text-center font-mono text-xs text-slate-400 font-bold">
              {{ index + 1 }}
            </div>

            <div class="md:col-span-4 flex flex-col gap-1">
              <label class="text-[10px] text-slate-500 font-semibold">نام غذا / نوشیدنی *</label>
              <input
                v-model="item.name"
                placeholder="مثال: چلو جوجه زعفرانی"
                class="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            <div class="md:col-span-3 flex flex-col gap-1">
              <label class="text-[10px] text-slate-500 font-semibold">قیمت (تومان) *</label>
              <input
                v-model="item.price"
                placeholder="مثال: ۱۹۵,۰۰۰"
                class="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-extrabold text-emerald-600 dark:text-emerald-400 text-center font-mono focus:outline-none focus:border-orange-500"
              />
            </div>

            <div class="md:col-span-3 flex flex-col gap-1">
              <label class="text-[10px] text-slate-400">توضیحات اختیاری</label>
              <input
                v-model="item.description"
                placeholder="مثال: همراه با دورچین کامل"
                class="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            <div class="md:col-span-1 flex items-end justify-center pt-4 md:pt-0">
              <button
                @click="removeMenuItem(index)"
                class="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                title="حذف سطر"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
          <button
            @click="addMenuItem"
            class="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Plus class="w-4 h-4" />
            <span>یک سطر دیگر اضافه کن</span>
          </button>

          <div class="flex items-center gap-2">
            <button
              @click="isMenuModalOpen = false"
              class="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition"
            >
              بستن
            </button>
            <button
              @click="handleSaveMenu"
              :disabled="isSavingMenu"
              class="px-6 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 flex items-center gap-1.5"
            >
              <Loader2 v-if="isSavingMenu" class="w-4 h-4 animate-spin" />
              <Check v-else class="w-4 h-4" />
              <span>ذخیره نهایی منوی رستوران</span>
            </button>
          </div>
        </div>

      </div>
    </div>

  </div>
</template>