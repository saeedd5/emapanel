//emapanel/frontend/src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router';
import { authGuard } from './guards';

import LoginView from '@/views/LoginView.vue';
import DashboardView from '@/views/DashboardView.vue';
import ReportsView from '@/views/ReportsView.vue';
import AdminView from '@/views/admin/AdminView.vue';
import AssistantsView from '@/views/AssistantsView.vue';
import PhoneNumbersView from '@/views/PhoneNumbersView.vue';
import MarketplaceView from '@/views/MarketplaceView.vue';
import WooCommerceConfigView from '@/views/WooCommerceConfigView.vue';
import ContactsView from '@/views/ContactsView.vue';
import BookingView from '@/views/BookingView.vue';
import RestaurantView from '@/views/RestaurantView.vue'; // 👈 اضافه شد
import AppLayout from '@/components/layout/AppLayout.vue';
import TelegramView from '@/views/TelegramView.vue';

// @ts-ignore
import EmaChatApp from '@/app/home.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { requiresAuth: false }
    },
    {
      path: '/app',
      name: 'ema-chat-app',
      component: EmaChatApp,
      meta: { requiresAuth: false }
    },
    {
      path: '/',
      component: AppLayout,
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'dashboard',
          component: DashboardView
        },
        {
          path: 'telegram',
          name: 'telegram',
          component: TelegramView
        },
        {
          path: 'reports',
          name: 'reports',
          component: ReportsView
        },
        {
          path: 'assistants',
          name: 'assistants',
          component: AssistantsView
        },
        {
          path: 'phone-numbers',
          name: 'phone-numbers',
          component: PhoneNumbersView
        },
        {
          path: 'tools',
          name: 'tools',
          component: MarketplaceView
        },
        {
          path: 'woocommerce-config',
          name: 'woocommerce-config',
          component: WooCommerceConfigView
        },
        {
          path: 'contacts',
          name: 'contacts',
          component: ContactsView
        },
        {
          path: 'booking',
          name: 'booking',
          component: BookingView
        },
        {
          path: 'restaurant', // 👈 روت جدید رستوران
          name: 'restaurant',
          component: RestaurantView
        },
        {
          path: 'admin',
          name: 'admin',
          component: AdminView,
          meta: { requiresAdmin: true }
        },
        
        {
          path: '/support',
          redirect: '/'
        }
      ]
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/'
    }
  ]
});

router.beforeEach(authGuard);

export default router;