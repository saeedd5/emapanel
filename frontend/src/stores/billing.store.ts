import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { apiClient } from '@/api/client';
import type { Subscription } from '@/types';

export const useBillingStore = defineStore('billing', () => {
  const globalSubscriptions = ref<Subscription[]>([]);
  const loading = ref<boolean>(false);

  // بررسی گلوبال فعال بودن افزونه‌ها برای سایدبار
  const hasWooCommerce = computed(() => {
    return globalSubscriptions.value.some(s => s.addonSlug === 'woocommerce' && !s.isExpired);
  });

  const hasContacts = computed(() => {
    return globalSubscriptions.value.some(s => s.addonSlug === 'contacts' && !s.isExpired);
  });

  const hasBooking = computed(() => {
    return globalSubscriptions.value.some(s => s.addonSlug === 'booking' && !s.isExpired);
  });

  // 🍔 بررسی اشتراک فعال رستوران
  const hasRestaurant = computed(() => {
    return globalSubscriptions.value.some(s => s.addonSlug === 'restaurant' && !s.isExpired);
  });

  // دریافت وضعیت اشتراک‌های تمام دستیارها جهت قفل‌گشایی سایدبار
  const fetchGlobalSubscriptions = async () => {
    loading.value = true;
    try {
      const assistantsRes = await apiClient.get('/api/v1/assistants');
      const assistants = assistantsRes.data?.data || [];
      
      const allSubs: Subscription[] = [];
      for (const ast of assistants) {
        try {
          const subRes = await apiClient.get(`/api/v1/billing/subscriptions/${ast.id}`);
          const subs = subRes.data?.data;
          if (Array.isArray(subs)) {
            allSubs.push(...subs);
          }
        } catch {
          // نادیده گرفتن خطا برای دستیار خاص
        }
      }
      globalSubscriptions.value = allSubs;
    } catch (err) {
      console.error('Error fetching global subscriptions:', err);
      globalSubscriptions.value = [];
    } finally {
      loading.value = false;
    }
  };

  return {
    globalSubscriptions,
    loading,
    hasWooCommerce,
    hasContacts,
    hasBooking,
    hasRestaurant, // 👈 اضافه شد
    fetchGlobalSubscriptions
  };
});