// backend/src/modules/support/agent/action.catalog.ts
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { VoiceType, AssistantStatus, CallStatus } from '@prisma/client';
import { prisma } from '../../../utils/prisma';
import { AuthService } from '../../auth/auth.service';
import { AssistantsService } from '../../assistants/assistants.service';
import { ContactsService } from '../../contacts/contacts.service';
import { BookingService } from '../../booking/booking.service';
import { RestaurantService } from '../../restaurant/restaurant.service';
import { ReportsService } from '../../reports/reports.service';
import { ActionDefinition } from './action.types';
import { redis } from '../../../utils/redis';
import { IntegrationsService } from '../../integrations/integrations.service';
import { CUSTOM_WIDGET_RULES } from './rich-widgets.config';

const authService = new AuthService();
const assistantsService = new AssistantsService();
const contactsService = new ContactsService();
const bookingService = new BookingService();
const restaurantService = new RestaurantService();
const reportsService = new ReportsService();
const TEST_LINE_NUMBER = '02191098765';
const TEST_DURATION_MS = 7 * 60 * 1000; // ۷ دقیقه
const TEST_COOLDOWN_SEC = 6 * 60 * 60; // ۶ ساعت
const MAX_TEST_ATTEMPTS = 2;
const integrationsService = new IntegrationsService();

const pbClient = axios.create({
  baseURL: 'http://127.0.0.1:8090/api',
  timeout: 4000,
});



function formatRemainingCooldown(diffMs: number): string {
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours} ساعت و ${mins} دقیقه`;
  if (hours > 0) return `${hours} ساعت`;
  return `${mins} دقیقه`;
}




function toEnglishDigits(input: string): string {
  return String(input || '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function normalizeVoiceType(raw?: any): VoiceType {
  if (!raw) return VoiceType.FEMALE;
  const v = String(raw).trim().toLowerCase();
  if (['male', 'man', 'm', 'مرد', 'آقا', 'اقا', 'پسر'].some(k => v.includes(k))) {
    return VoiceType.MALE;
  }
  return VoiceType.FEMALE;
}

async function assertAssistantOwned(userId: string, assistantId: string) {
  const ast = await prisma.assistant.findFirst({
    where: { id: assistantId, userId },
    select: { id: true, name: true, dograhAgentId: true },
  });
  if (!ast) throw new Error('دستیار یافت نشد یا متعلق به شما نیست.');
  return ast;
}

async function assertAppointmentOwned(userId: string, appointmentId: string) {
  const assistants = await prisma.assistant.findMany({
    where: { userId },
    select: { id: true, dograhAgentId: true },
  });
  const validIds = new Set(
    assistants.flatMap(a => [a.id, a.dograhAgentId]).filter(Boolean) as string[]
  );

  const res = await pbClient.get(`/collections/appointments/records/${appointmentId}`);
  const record = res.data;
  if (!record || !validIds.has(String(record.assistant_id))) {
    throw new Error('نوبت یافت نشد یا متعلق به دستیارهای شما نیست.');
  }
  return record;
}

async function resolveUserContact(userId: string, query: string) {
  const clean = toEnglishDigits(String(query || '').trim());
  if (!clean) throw new Error('نام، شماره تماس یا شناسه مخاطب مشخص نیست.');

  const found = await prisma.contact.findFirst({
    where: {
      userId,
      OR: [
        { id: clean },
        { phoneNumber: { contains: clean } },
        { name: { contains: clean, mode: 'insensitive' } },
      ],
    },
  });

  if (!found) throw new Error(`مخاطبی با مشخصات «${clean}» یافت نشد.`);
  return found;
}




function normalizeIranPhoneLocal(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0098') && digits.length >= 12) return '0' + digits.slice(4);
  if (digits.startsWith('98') && digits.length >= 11) return '0' + digits.slice(2);
  if (digits.length === 10 && digits.startsWith('9')) return '0' + digits;
  return digits;
}



const CREATE_ASSISTANT_PROMPT = `لطفاً نام دستیار و پرامپت اختصاصی خودتون رو بگید

مثال:
نام دستیار: منشی فروشگاه اِماتکنولوژی
پرامپت:
تو منشی هوشمند فروشگاه اِماتکنولوژی هستی
ساعت کاری ما: ۸ صبح تا ۱۱ شب
خرید از طریق سایت و اینستاگرام
آیدی اینستاگرام: @...
آدرس: ...

`;

export const ACTION_CATALOG: ActionDefinition[] = [
  // ==================== ۱. پروفایل ====================
  {
    id: 'profile.get',
    summary: 'مشاهده اطلاعات پروفایل و اعتبار دقایق کاربر',
    requiredFields: [],
    predefinedIntro: '',
    execute: async (_params, ctx) => {
      const profile = await authService.getProfile(ctx.userId);
      return {
        data: {
          name: profile.name || 'ثبت نشده',
          phoneNumber: profile.phoneNumber,
          role: profile.role,
          minutesBalance: profile.minutesBalance,
        },
      };
    },
  },
  {
    id: 'profile.update',
    summary: 'ثبت یا ویرایش نام پروفایل کاربر',
    paramHints: 'name (فقط اگر گفت)',
    requiredFields: [{ key: 'name', label: 'نام و نام خانوادگی', example: 'علی رضایی' }],
    predefinedIntro: 'لطفاً نامی که می‌خواهید در پروفایلتان ثبت شود را بنویسید:',
    execute: async (params, ctx) => {
      const cleanName = String(params.name || '').trim();
      const updated = await authService.updateProfile(ctx.userId, { name: cleanName });
      return {
        savedName: updated.name,
        data: { name: updated.name, phoneNumber: updated.phoneNumber },
      };
    },
  },

  // ==================== ۱.۱ شماره‌های رئیس / صاحب دستیار ====================
  {
    id: 'owner.list_phones',
    summary: 'مشاهده لیست شماره‌های موبایل صاحب/رئیس که دستیار آن‌ها را می‌شناسد',
    requiredFields: [],
    predefinedIntro: '',
    execute: async (_params, ctx) => {
      const user = await prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { phoneNumber: true, ownerPhones: true, name: true },
      });
      return {
        data: {
          ownerName: user?.name || 'ثبت نشده',
          primaryPhone: user?.phoneNumber,
          extraOwnerPhones: user?.ownerPhones || [],
        },
      };
    },
  },
  {
    id: 'owner.add_phone',
    summary: 'افزودن یک شماره موبایل دیگر به لیست شماره‌های رئیس/صاحب دستیار',
    paramHints: 'phoneNumber?',
    requiredFields: [{ key: 'phoneNumber', label: 'شماره موبایل جدید رئیس', example: '09123456789' }],
    predefinedIntro: 'شماره موبایلی که می‌خواهید به لیست شماره‌های صاحب دستیار اضافه شود را بفرستید:',
    execute: async (params, ctx) => {
      const phone = normalizeIranPhoneLocal(String(params.phoneNumber || ''));
      if (!/^09\d{9}$/.test(phone)) {
        throw new Error('شماره موبایل معتبر نیست (الگوی صحیح: 09xxxxxxxxx).');
      }
      const user = await prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { phoneNumber: true, ownerPhones: true },
      });
      if (!user) throw new Error('کاربر یافت نشد.');
      if (normalizeIranPhoneLocal(user.phoneNumber) === phone) {
        return { replyText: `شماره ${phone} شماره اصلی اکانت شماست و از قبل به عنوان رئیس شناخته می‌شود.` };
      }
      const current = Array.isArray(user.ownerPhones) ? user.ownerPhones : [];
      if (current.includes(phone)) {
        return { replyText: `شماره ${phone} از قبل در لیست شماره‌های رئیس ثبت شده است.` };
      }
      const updated = await prisma.user.update({
        where: { id: ctx.userId },
        data: { ownerPhones: [...current, phone] },
        select: { ownerPhones: true },
      });
      return { data: { added: phone, extraOwnerPhones: updated.ownerPhones } };
    },
  },
  {
    id: 'owner.remove_phone',
    summary: 'حذف یک شماره اضافی از لیست شماره‌های رئیس/صاحب دستیار',
    paramHints: 'phoneNumber?',
    requiresConfirmation: true,
    requiredFields: [{ key: 'phoneNumber', label: 'شماره موبایلی که می‌خواهید از لیست رئیس حذف شود' }],
    predefinedIntro: 'کدام شماره از لیست شماره‌های صاحب دستیار حذف شود؟',
    getConfirmLabel: params => `شماره رئیس «${params.phoneNumber}»`,
    execute: async (params, ctx) => {
      const phone = normalizeIranPhoneLocal(String(params.phoneNumber || ''));
      const user = await prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { phoneNumber: true, ownerPhones: true },
      });
      if (!user) throw new Error('کاربر یافت نشد.');
      if (normalizeIranPhoneLocal(user.phoneNumber) === phone) {
        throw new Error('شماره اصلی اکانت قابل حذف از لیست رئیس نیست.');
      }
      const next = (user.ownerPhones || []).filter(p => normalizeIranPhoneLocal(p) !== phone);
      await prisma.user.update({
        where: { id: ctx.userId },
        data: { ownerPhones: next },
      });
      return { data: { removed: phone, extraOwnerPhones: next } };
    },
  },

  // ==================== ۲. دستیارها ====================
  {
    id: 'assistants.list',
    summary: 'لیست دستیارهای کاربر',
    requiredFields: [],
    predefinedIntro: '',
    execute: async (_params, ctx) => {
      const list = await assistantsService.getUserAssistants(ctx.userId);
      if (list.length === 0) {
        return {
          replyText: 'شما هنوز هیچ دستیاری ندارید! برو یه دستیار بساز تا فعال بشه.',
          actionButton: { label: 'ساخت دستیار جدید', prompt: 'می‌خوام دستیار جدید بسازم' },
        };
      }
      return {
        data: list.map(a => ({
          id: a.id,
          name: a.name,
          status: a.status,
          voiceType: a.voiceType,
          greeting: a.greeting,
        })),
      };
    },
  },
  {
    id: 'assistants.create',
    summary: 'ساخت دستیار صوتی جدید',
    paramHints: 'name, prompt, greeting?, voiceType?',
    requiredFields: [
      { key: 'name', label: 'نام دستیار' },
      { key: 'prompt', label: 'پرامپت اختصاصی دستیار' },
    ],
    predefinedIntro: 'لطفاً نام دستیار و پرامپت اختصاصی خودتون رو بگید:',
    customMissingPrompt: CREATE_ASSISTANT_PROMPT,
    execute: async (params, ctx) => {
      const cleanName = String(params.name).trim();
      const cleanPrompt = String(params.prompt).trim();
      if (cleanPrompt.length < 10) {
        throw new Error('پرامپت دستیار باید حداقل ۱۰ کاراکتر باشد. لطفاً توضیح بیشتری درباره کار دستیار بدهید.');
      }
      const greeting = params.greeting
        ? String(params.greeting).trim()
        : `سلام! من ${cleanName} هستم، چطور می‌تونم کمکتون کنم؟`;
      const voiceType = normalizeVoiceType(params.voiceType);

      const created = await assistantsService.createRequest(ctx.userId, {
        name: cleanName,
        greeting,
        prompt: cleanPrompt,
        voiceType,
      });
      return {
        data: {
          id: created.id,
          name: created.name,
          status: created.status,
          voiceType: created.voiceType,
        },
      };
    },
  },
  {
    id: 'assistants.update',
    summary: 'ویرایش مشخصات دستیار (نام، سلام، پرامپت یا صدا)',
    paramHints: 'assistantName?, name?, greeting?, prompt?, voiceType?',
    needsAssistant: true,
    requiredFields: [],
    predefinedIntro: 'برای ویرایش دستیار، بگویید کدام مورد را به چه مقداری تغییر دهم:',
    hasMissingCustomCheck: params => {
      const hasAny = params.name || params.greeting || params.prompt || params.voiceType;
      if (!hasAny) {
        return 'لطفاً مشخص کنید کدام بخش دستیار را می‌خواهید تغییر دهید و مقدار جدید چیست؟\n- نام جدید\n- جمله شروع مکالمه\n- پرامپت جدید\n- نوع صدا (مرد یا زن)';
      }
      return null;
    },
    execute: async (params, ctx) => {
      const patch: any = {};
      if (params.name) patch.name = String(params.name).trim();
      if (params.greeting) patch.greeting = String(params.greeting).trim();
      if (params.prompt) patch.prompt = String(params.prompt).trim();
      if (params.voiceType) patch.voiceType = normalizeVoiceType(params.voiceType);
      const updated = await assistantsService.updateRequest(ctx.userId, params.assistantId, patch);
      return { data: { id: updated?.id, name: updated?.name, status: updated?.status } };
    },
  },
  {
    id: 'assistants.delete',
    summary: 'حذف یک دستیار',
    paramHints: 'assistantName?',
    needsAssistant: true,
    requiresConfirmation: true,
    requiredFields: [],
    predefinedIntro: 'کدام دستیار را می‌خواهید حذف کنید؟',
    getConfirmLabel: params => `دستیار «${params._assistantName || params.assistantId}»`,
    execute: async (params, ctx) => {
      return { data: await assistantsService.deleteRequest(ctx.userId, params.assistantId) };
    },
  },
  {
    id: 'assistants.embed',
    summary: 'دریافت کد امبد ویجت سایت برای دستیار',
    paramHints: 'assistantName?',
    needsAssistant: true,
    requiredFields: [],
    predefinedIntro: 'کد امبد کدام دستیار را می‌خواهید؟',
    execute: async (params, ctx) => {
      return { data: await assistantsService.getEmbedCode(ctx.userId, params.assistantId) };
    },
  },

  // ==================== ۲.۱ ادمین دستیارها ====================
  {
    id: 'assistants.admin_list',
    summary: '(ادمین) لیست تمام دستیارهای سیستم',
    paramHints: 'status?',
    adminOnly: true,
    requiredFields: [],
    predefinedIntro: '',
    execute: async params => {
      const status = params.status as AssistantStatus | undefined;
      const list = await assistantsService.getAdminRequests(status);
      return {
        data: list.slice(0, 20).map(a => ({
          id: a.id,
          name: a.name,
          status: a.status,
          ownerPhone: a.user?.phoneNumber,
        })),
      };
    },
  },
  {
    id: 'assistants.admin_approve',
    summary: '(ادمین) تایید دستیار با شناسه',
    paramHints: 'targetAssistantId?',
    adminOnly: true,
    requiredFields: [{ key: 'targetAssistantId', label: 'شناسه (UUID) دستیار مورد نظر' }],
    predefinedIntro: 'لطفاً شناسه دستیار برای تایید را بفرستید:',
    execute: async params => {
      const res = await assistantsService.approveRequest(String(params.targetAssistantId).trim());
      return { data: { id: res.id, name: res.name, status: res.status } };
    },
  },
  {
    id: 'assistants.admin_reject',
    summary: '(ادمین) رد دستیار با شناسه',
    paramHints: 'targetAssistantId?',
    adminOnly: true,
    requiredFields: [{ key: 'targetAssistantId', label: 'شناسه (UUID) دستیار مورد نظر' }],
    predefinedIntro: 'لطفاً شناسه دستیار برای رد کردن را بفرستید:',
    execute: async params => {
      const res = await assistantsService.rejectRequest(String(params.targetAssistantId).trim());
      return { data: { id: res.id, name: res.name, status: res.status } };
    },
  },

  // ==================== ۳. مخاطبین ====================
  {
    id: 'contacts.list',
    summary: 'جستجو یا مشاهده لیست مخاطبین',
    paramHints: 'search?',
    requiredFields: [],
    predefinedIntro: '',
    execute: async (params, ctx) => {
      const res = await contactsService.getContacts(ctx.userId, {
        search: params.search,
        assistantId: params.assistantId,
        page: params.page || 1,
        limit: 15,
      });
      return {
        data: {
          total: res.pagination.total,
          items: res.items.map(c => ({
            id: c.id,
            name: c.name,
            phoneNumber: c.phoneNumber,
            assistantName: c.assistantName,
            address: c.address,
          })),
        },
      };
    },
  },
  // ==================== ۵.۱ فروشگاه ووکامرس ====================
  {
    id: 'woocommerce.status',
    summary: 'مشاهده وضعیت اتصال ووکامرس و ابزارهای متصل دستیار',
    paramHints: 'assistantName?',
    needsAssistant: true,
    requiredFields: [],
    predefinedIntro: 'وضعیت ووکامرس کدام دستیار را بررسی کنم؟',
    execute: async (params, ctx) => {
      const plugins = await integrationsService.getAssistantPlugins(ctx.userId, params.assistantId);
      return { data: plugins };
    },
  },
  {
    id: 'woocommerce.setup',
    summary: 'اتصال یا تنظیم فروشگاه ووکامرس/وردپرس به دستیار (با افزونه یا کلید API)',
    paramHints: 'assistantName?, siteUrl?, connectionType?(plugin|api_keys), pluginToken?, consumerKey?, consumerSecret?',
    needsAssistant: true,
    requiredFields: [
      { key: 'siteUrl', label: 'آدرس سایت فروشگاه (مثال: https://myshop.ir)' },
    ],
    predefinedIntro: 'برای اتصال ووکامرس به دستیار، لطفاً این اطلاعات را ارسال کنید:',
    hasMissingCustomCheck: params => {
      const hasToken = Boolean(params.pluginToken && String(params.pluginToken).trim());
      const hasKeys = Boolean(
        params.consumerKey &&
          String(params.consumerKey).trim() &&
          params.consumerSecret &&
          String(params.consumerSecret).trim()
      );
      if (!hasToken && !hasKeys) {
        return 'برای تکمیل اتصال ووکامرس به این سایت، لطفاً یکی از دو روش زیر را ارسال کنید:\n۱. توکن افزونه وردپرس (pluginToken)\n۲. یا هر دو کلید Consumer Key و Consumer Secret ووکامرس';
      }
      return null;
    },
    execute: async (params, ctx) => {
      const hasToken = Boolean(params.pluginToken && String(params.pluginToken).trim());
      const connectionType = hasToken ? 'plugin' : 'api_keys';
      const result = await integrationsService.setupWooCommerce(ctx.userId, params.assistantId, {
        siteUrl: String(params.siteUrl).trim(),
        connectionType,
        pluginToken: params.pluginToken ? String(params.pluginToken).trim() : undefined,
        consumerKey: params.consumerKey ? String(params.consumerKey).trim() : undefined,
        consumerSecret: params.consumerSecret ? String(params.consumerSecret).trim() : undefined,
      });
      return { data: result };
    },
  },
  {
    id: 'woocommerce.deactivate',
    summary: 'قطع و غیرفعال‌سازی اتصال ووکامرس یک دستیار',
    paramHints: 'assistantName?',
    needsAssistant: true,
    requiresConfirmation: true,
    requiredFields: [],
    predefinedIntro: 'اتصال ووکامرس کدام دستیار قطع شود؟',
    getConfirmLabel: params => `اتصال ووکامرس دستیار «${params._assistantName || params.assistantId}»`,
    execute: async (params, ctx) => {
      return {
        data: await integrationsService.deactivateWooCommerce(ctx.userId, params.assistantId),
      };
    },
  },

  // ==================== ۸. ویجت‌ها و کارت‌های اختصاصی (مثل تعرفه و قیمت) ====================
  ...CUSTOM_WIDGET_RULES.map(rule => ({
    id: `widget.${rule.id}`,
    summary: rule.summary,
    requiredFields: [],
    predefinedIntro: '',
    execute: async () => ({
      replyText: rule.replyText,
      richWidget: { id: rule.id, html: rule.html, css: rule.css },
      actionButtons: rule.actionButtons,
    }),
  })),
  
  {
    id: 'contacts.create',
    summary: 'ساخت مخاطب جدید در دفترچه تلفن',
    paramHints: 'phoneNumber?, name?, address?, businessName?',
    requiredFields: [
      { key: 'phoneNumber', label: 'شماره موبایل یا تلفن', example: '09123456789' },
    ],
    predefinedIntro: 'برای ثبت مخاطب جدید، لطفاً این مشخصات را بفرستید:',
    execute: async (params, ctx) => {
      let assistantId = params.assistantId ? String(params.assistantId).trim() : undefined;
      if (assistantId && !/^[0-9a-f-]{36}$/i.test(assistantId)) {
        const ast = await prisma.assistant.findFirst({
          where: { userId: ctx.userId, name: { contains: assistantId, mode: 'insensitive' } },
          select: { id: true },
        });
        assistantId = ast?.id;
      }
      const created = await contactsService.createContact(ctx.userId, {
        phoneNumber: toEnglishDigits(String(params.phoneNumber)),
        name: params.name ? String(params.name).trim() : undefined,
        address: params.address ? String(params.address).trim() : undefined,
        businessName: params.businessName ? String(params.businessName).trim() : undefined,
        assistantId,
      });
      return { data: { id: created.id, name: created.name, phoneNumber: created.phoneNumber } };
    },
  },
  {
    id: 'contacts.update',
    summary: 'ویرایش اطلاعات یک مخاطب',
    paramHints: 'contactQuery?, name?, phoneNumber?, address?',
    requiredFields: [{ key: 'contactQuery', label: 'نام یا شماره فعلی مخاطب' }],
    predefinedIntro: 'مشخصات کدام مخاطب را می‌خواهید ویرایش کنید؟',
    hasMissingCustomCheck: params => {
      if (!params.name && !params.phoneNumber && !params.address && !params.businessName) {
        return 'لطفاً بفرمایید چه فیلدی از این مخاطب تغییر کند (مثلاً نام جدید، شماره جدید یا آدرس جدید)؟';
      }
      return null;
    },
    execute: async (params, ctx) => {
      const target = await resolveUserContact(ctx.userId, params.contactQuery);
      const patch: any = {};
      if (params.name) patch.name = String(params.name).trim();
      if (params.phoneNumber) patch.phoneNumber = toEnglishDigits(String(params.phoneNumber));
      if (params.address) patch.address = String(params.address).trim();
      if (params.businessName) patch.businessName = String(params.businessName).trim();
      const updated = await contactsService.updateContact(ctx.userId, target.id, patch);
      return { data: { id: updated.id, name: updated.name, phoneNumber: updated.phoneNumber } };
    },
  },
  {
    id: 'contacts.delete',
    summary: 'حذف یک مخاطب',
    paramHints: 'contactQuery?',
    requiresConfirmation: true,
    requiredFields: [{ key: 'contactQuery', label: 'نام یا شماره تماس مخاطب برای حذف' }],
    predefinedIntro: 'کدام مخاطب (نام یا شماره تماس) را می‌خواهید حذف کنید؟',
    getConfirmLabel: params => `مخاطب «${params.contactQuery}»`,
    execute: async (params, ctx) => {
      const target = await resolveUserContact(ctx.userId, params.contactQuery);
      await contactsService.deleteContact(ctx.userId, target.id);
      return { data: { deleted: true, name: target.name, phoneNumber: target.phoneNumber } };
    },
  },

  // ==================== ۴. نوبت‌دهی (فقط دستیارهای با افزونه booking) ====================
  {
    id: 'booking.get_config',
    summary: 'دریافت تنظیمات ساعت‌های کاری نوبت‌دهی دستیار',
    paramHints: 'assistantName?',
    needsAssistant: true,
    requiredAddon: 'booking',
    requiredFields: [],
    predefinedIntro: 'تنظیمات نوبت‌دهی کدام دستیار را می‌خواهید؟',
    execute: async (params, ctx) => {
      return { data: await bookingService.getAssistantBookingConfig(ctx.userId, params.assistantId) };
    },
  },
  {
    id: 'booking.update_config',
    summary: 'تغییر تنظیمات نوبت‌دهی (ساعت‌ها، روزهای کاری، نام سرویس)',
    paramHints: 'assistantName?, serviceName?, defaultSlots?, workingDays?, slotDurationMinutes?',
    needsAssistant: true,
    requiredAddon: 'booking',
    requiredFields: [],
    predefinedIntro: 'لطفاً تنظیمات جدید نوبت‌دهی را بنویسید:',
    hasMissingCustomCheck: params => {
      const hasAny =
        params.serviceName ||
        params.defaultSlots ||
        params.workingDays ||
        params.slotDurationMinutes !== undefined ||
        params.autoConfirm !== undefined;
      if (!hasAny) {
        return 'لطفاً بفرمایید چه تنظیماتی در تقویم نوبت‌دهی تغییر کند؟\n- نام سرویس (مثلاً: مشاوره تخصصی)\n- ساعت‌های نوبت (مثلاً: 10:00, 11:30, 16:00)\n- روزهای کاری (مثلاً: شنبه تا چهارشنبه)\n- مدت هر نوبت به دقیقه';
      }
      return null;
    },
    execute: async (params, ctx) => {
      const patch: any = {};
      if (params.serviceName) patch.serviceName = String(params.serviceName).trim();
      if (Array.isArray(params.defaultSlots)) patch.defaultSlots = params.defaultSlots;
      if (Array.isArray(params.workingDays)) patch.workingDays = params.workingDays;
      if (params.slotDurationMinutes !== undefined) {
        patch.slotDurationMinutes = Number(params.slotDurationMinutes);
      }
      if (params.autoConfirm !== undefined) patch.autoConfirm = Boolean(params.autoConfirm);
      return {
        data: await bookingService.updateAssistantBookingConfig(ctx.userId, params.assistantId, patch),
      };
    },
  },
  {
    id: 'booking.list',
    summary: 'مشاهده لیست نوبت‌های ثبت‌شده',
    paramHints: 'assistantName?, date?, status?, search?',
    needsAssistant: true,
    requiredAddon: 'booking',
    requiredFields: [],
    predefinedIntro: 'نوبت‌های کدام دستیار را نمایش دهم؟',
    execute: async (params, ctx) => {
      return {
        data: await bookingService.getAppointments(ctx.userId, params.assistantId, {
          date: params.date,
          status: params.status,
          search: params.search,
          limit: 15,
        }),
      };
    },
  },
  {
    id: 'booking.create',
    summary: 'ثبت دستی نوبت جدید',
    paramHints: 'assistantName?, customerName?, customerPhone?, date?, time?',
    needsAssistant: true,
    requiredAddon: 'booking',
    requiredFields: [
      { key: 'customerName', label: 'نام و نام خانوادگی مشتری', example: 'زهرا کریمی' },
      { key: 'customerPhone', label: 'شماره تماس مشتری', example: '09123456789' },
      { key: 'date', label: 'تاریخ شمسی نوبت', example: '1404/02/15' },
      { key: 'time', label: 'ساعت نوبت', example: '16:30' },
    ],
    predefinedIntro: 'برای ثبت نوبت جدید، لطفاً اطلاعات زیر را ارسال کنید:',
    execute: async (params, ctx) => {
      const created = await bookingService.createManualAppointment(ctx.userId, {
        assistantId: params.assistantId,
        customerName: String(params.customerName).trim(),
        customerPhone: toEnglishDigits(String(params.customerPhone)),
        date: toEnglishDigits(String(params.date)).replace(/-/g, '/'),
        time: toEnglishDigits(String(params.time)),
        serviceName: params.serviceName ? String(params.serviceName).trim() : undefined,
        notes: params.notes ? String(params.notes).trim() : undefined,
      });
      return { data: created };
    },
  },
  {
    id: 'booking.update_status',
    summary: 'تغییر وضعیت یک نوبت (تایید یا لغو)',
    paramHints: 'appointmentId?, status?',
    needsAssistant: true,
    requiredAddon: 'booking',
    requiredFields: [
      { key: 'appointmentId', label: 'شناسه نوبت' },
      { key: 'status', label: 'وضعیت جدید (تایید / لغو)' },
    ],
    predefinedIntro: 'برای تغییر وضعیت نوبت، شناسه نوبت و وضعیت جدید را بفرستید:',
    execute: async (params, ctx) => {
      const appointmentId = String(params.appointmentId).trim();
      await assertAppointmentOwned(ctx.userId, appointmentId);
      const rawStatus = String(params.status).toLowerCase();
      const status =
        rawStatus.includes('لغو') || rawStatus.includes('cancel')
          ? 'cancelled'
          : rawStatus.includes('انتظار') || rawStatus.includes('pending')
            ? 'pending'
            : 'confirmed';
      return { data: await bookingService.updateAppointmentStatus(ctx.userId, appointmentId, status) };
    },
  },
  {
    id: 'booking.delete',
    summary: 'حذف یک نوبت',
    paramHints: 'appointmentId?',
    needsAssistant: true,
    requiredAddon: 'booking',
    requiresConfirmation: true,
    requiredFields: [{ key: 'appointmentId', label: 'شناسه نوبت برای حذف' }],
    predefinedIntro: 'لطفاً شناسه نوبتی که می‌خواهید حذف شود را بفرستید:',
    getConfirmLabel: params => `نوبت با شناسه «${params.appointmentId}»`,
    execute: async (params, ctx) => {
      const appointmentId = String(params.appointmentId).trim();
      await assertAppointmentOwned(ctx.userId, appointmentId);
      return { data: await bookingService.deleteAppointment(ctx.userId, appointmentId) };
    },
  },

  // ==================== ۵. رستوران (فقط دستیارهای با افزونه restaurant) ====================
  {
    id: 'restaurant.get_menu',
    summary: 'مشاهده منوی رستوران دستیار',
    paramHints: 'assistantName?',
    needsAssistant: true,
    requiredAddon: 'restaurant',
    requiredFields: [],
    predefinedIntro: 'منوی کدام دستیار را نمایش دهم؟',
    execute: async (params, ctx) => {
      await assertAssistantOwned(ctx.userId, params.assistantId);
      const items = await restaurantService.getMenu(params.assistantId);
      return {
        data: items.map(i => ({
          id: i.id,
          name: i.name,
          price: Number(i.price),
          description: i.description,
          isAvailable: i.isAvailable,
        })),
      };
    },
  },
  {
    id: 'restaurant.save_menu',
    summary: 'ذخیره یا جایگزینی کامل منوی غذا',
    paramHints: 'assistantName?, items?',
    needsAssistant: true,
    requiredAddon: 'restaurant',
    requiredFields: [
      {
        key: 'items',
        label: 'لیست غذاها همراه با قیمت به تومان',
        example: 'چلوکباب ۳۸۰ هزار، جوجه ۳۲۰ هزار',
      },
    ],
    predefinedIntro: 'لطفاً لیست اقلام منو همراه با قیمت هر کدام را ارسال کنید (توجه: منوی فعلی جایگزین می‌شود):',
    execute: async (params, ctx) => {
      await assertAssistantOwned(ctx.userId, params.assistantId);
      if (!Array.isArray(params.items) || params.items.length === 0) {
        throw new Error('حداقل یک آیتم منو با نام و قیمت لازم است.');
      }
      return { data: await restaurantService.saveMenu(params.assistantId, params.items) };
    },
  },
  {
    id: 'restaurant.update_price',
    summary: 'تغییر قیمت یک غذا یا آیتم منو',
    paramHints: 'itemQuery?, newPrice?',
    needsAssistant: true,
    requiredAddon: 'restaurant',
    requiredFields: [
      { key: 'itemQuery', label: 'نام غذا یا شناسه آیتم' },
      { key: 'newPrice', label: 'قیمت جدید به تومان', example: '250000' },
    ],
    predefinedIntro: 'برای تغییر قیمت غذا، نام غذا و قیمت جدید (به تومان) را بفرستید:',
    execute: async (params, ctx) => {
      const q = String(params.itemQuery).trim();
      const matchedItems = await prisma.menuItem.findMany({
        where: {
          assistantId: params.assistantId,
          assistant: { userId: ctx.userId },
          OR: [{ id: q }, { name: { contains: q, mode: 'insensitive' } }],
        },
        include: { assistant: { select: { name: true } } },
      });

      if (matchedItems.length === 0) {
        throw new Error(`آیتمی با نام «${q}» در منوی این دستیار پیدا نشد.`);
      }
      if (matchedItems.length > 1 && matchedItems[0].id !== q) {
        const listStr = matchedItems
          .map((m, idx) => `${idx + 1}. ${m.name} - شناسه: ${m.id}`)
          .join('\n');
        throw new Error(`چند مورد پیدا شد، لطفاً دقیق‌تر یا با شناسه مشخص کنید:\n${listStr}`);
      }

      const cleanPrice = toEnglishDigits(String(params.newPrice)).replace(/\D/g, '');
      if (!cleanPrice) throw new Error('قیمت جدید معتبر نیست.');

      const updated = await restaurantService.updateItemPrice(matchedItems[0].id, cleanPrice);
      return {
        data: { id: updated.id, name: updated.name, newPrice: Number(updated.price) },
      };
    },
  },
  {
    id: 'restaurant.dashboard',
    summary: 'مشاهده سفارشات، تماس‌های اخیر و داشبورد رستوران',
    paramHints: 'assistantName?',
    needsAssistant: true,
    requiredAddon: 'restaurant',
    requiredFields: [],
    predefinedIntro: 'داشبورد رستوران کدام دستیار را نمایش دهم؟',
    execute: async (params, ctx) => {
      await assertAssistantOwned(ctx.userId, params.assistantId);
      const data = await restaurantService.getDashboardData(params.assistantId);
      return {
        data: {
          ordersCount: data.orders.length,
          recentOrders: data.orders.slice(0, 6).map(o => ({
            id: o.id,
            totalAmount: Number(o.totalAmount),
            status: o.status,
            customer: o.contact?.name || o.contact?.phoneNumber,
            items: o.items,
            createdAt: o.createdAt,
          })),
          menuCount: data.menuItems.length,
          recentCalls: data.recentCalls.slice(0, 5),
        },
      };
    },
  },

  // ==================== ۶. گزارشات و تلفن ====================
  {
    id: 'reports.stats',
    summary: 'آمار کلی داشبورد (کل تماس‌ها، امروز، نرخ موفقیت، شارژ)',
    requiredFields: [],
    predefinedIntro: '',
    execute: async (_params, ctx) => {
      return { data: await reportsService.getDashboardStats(ctx.userId) };
    },
  },
  {
      id: 'reports.calls',
      summary: 'لیست لاگ تماس‌ها و لینک فایل صوتی ضبط مکالمات',
      paramHints: 'limit?, status?(COMPLETED|FAILED|BUSY|NO_ANSWER), search?, page?',
      requiredFields: [],
      predefinedIntro: '',
      execute: async (params, ctx) => {
        const VALID_CALL_STATUSES = new Set<string>(Object.values(CallStatus));
        const rawStatus = params.status ? String(params.status).trim().toUpperCase() : '';
        const safeStatus = VALID_CALL_STATUSES.has(rawStatus) ? (rawStatus as CallStatus) : undefined;
        const safeLimit = Math.min(20, Math.max(1, Number(params.limit) || 10));

        const res = await reportsService.getCallLogs(ctx.userId, {
          assistantId: params.assistantId,
          status: safeStatus,
          search: params.search,
          page: params.page || 1,
          limit: safeLimit,
        });
        return {
          data: {
            total: res.pagination.total,
            items: res.items.map(c => ({
              id: c.id,
              agentName: c.agentName,
              callerNumber: c.callerNumber,
              status: c.status,
              durationSec: c.durationSec,
              recordingUrl: c.recordingUrl,
              startedAt: c.startedAt,
            })),
          },
        };
      },
    },
    {
        id: 'telephony.sync',
        summary:
          'همگام‌سازی و دریافت لیست مکالمات قبلی از سرور (فقط وقتی کاربر صریحاً خواست تماس‌ها را سینک یا به‌روزرسانی کند؛ هرگز برای برقراری تماس یا تست تلفنی استفاده نشود)',
        requiredFields: [],
        predefinedIntro: '',
        execute: async (_params, ctx) => {
          const mod: any = await import('../../telephony/telephony.service');
          const ServiceCls = mod.TelephonyService || mod.default;
          const instance = mod.telephonyService || (ServiceCls ? new ServiceCls() : null);
          if (!instance?.syncLogsFromDograh) {
            throw new Error('متد همگام‌سازی تماس در دسترس نیست.');
          }
          const res = await instance.syncLogsFromDograh(ctx.userId);
          return { data: res || { synced: true } };
        },
      },

  // ==================== ۶.۱ تست تلفنی دستیار (۷ دقیقه اختصاصی) ====================
  {
    id: 'phone.test',
    summary:
      'تست دستیار روی خط تلفن واقعی و گرفتن شماره تماس ۷ دقیقه‌ای (وقتی کاربر گفت تست رو تلفن، شماره تست بده، یا می‌خوام رو تلفن امتحان کنم)',
    paramHints: 'assistantName?',
    needsAssistant: true,
    requiredFields: [],
    predefinedIntro: 'کدام دستیار را می‌خواهید روی تلفن تست کنید؟',
    execute: async (params, ctx) => {
      const assistantName = params._assistantName || 'دستیار شما';
      const quotaKey = `phone_test_quota:${ctx.userId}`;
      const now = Date.now();

      let quota = {
        count: 0,
        windowResetAt: now + TEST_COOLDOWN_SEC * 1000,
      };

      try {
        const raw = await redis.get(quotaKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.count === 'number') {
            quota = parsed;
          }
        }
      } catch (e) {
        console.warn('⚠️ [PHONE TEST REDIS READ WARN]:', e);
      }

      if (quota.count >= MAX_TEST_ATTEMPTS && now < quota.windowResetAt) {
        const waitText = formatRemainingCooldown(quota.windowResetAt - now);
        return {
          replyText: `سقف ۲ نوبت تست تلفنی شما پر شده است. تا ۶ ساعت آینده (حدود ${waitText} دیگر) نمی‌توانید درخواست تست جدید ثبت کنید.`,
        };
      }

      const nextCount = quota.count >= MAX_TEST_ATTEMPTS ? 1 : quota.count + 1;
      const nextWindowResetAt = now + TEST_COOLDOWN_SEC * 1000;
      const expiresAt = now + TEST_DURATION_MS;

      try {
        await redis.setex(
          quotaKey,
          TEST_COOLDOWN_SEC,
          JSON.stringify({
            count: nextCount,
            expiresAt,
            windowResetAt: nextWindowResetAt,
            assistantId: params.assistantId,
          })
        );
      } catch (e) {
        console.warn('⚠️ [PHONE TEST REDIS WRITE WARN]:', e);
      }

      const note =
        nextCount === 2
          ? '\n(این دومین نوبت تست شماست؛ پس از اتمام تا ۶ ساعت آینده امکان درخواست مجدد ندارید.)'
          : '';

      return {
        replyText: `بفرمایید ${TEST_LINE_NUMBER}\n۷ دقیقه خدمت شما برای تست دستیار «${assistantName}»! همین الان تماس بگیرید و دستیار را امتحان کنید.${note}`,
        timer: {
          phoneNumber: TEST_LINE_NUMBER,
          assistantName,
          expiresAt,
          durationSeconds: 7 * 60,
          attempt: nextCount,
          maxAttempts: MAX_TEST_ATTEMPTS,
        },
      };
    },
  },

  // ==================== ۷. تاریخچه چت ====================
{
    id: 'support.get_session',
    summary: 'خواندن تاریخچه یک جلسه چت ذخیره‌شده',
    paramHints: 'sessionId?',
    requiredFields: [{ key: 'sessionId', label: 'شناسه جلسه چت (مثلاً chat_...)' }],
    predefinedIntro: 'لطفاً شناسه جلسه چتی که می‌خواهید تاریخچه‌اش خوانده شود را بفرستید:',
    execute: async (params, ctx) => {
      const safeId = String(params.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!safeId) throw new Error('شناسه چت نامعتبر است.');

      const session = await prisma.supportChatSession.findFirst({
        where: {
          userId: ctx.userId,
          OR: [{ sessionKey: safeId }, { id: safeId }],
        },
        include: {
          messages: { orderBy: { createdAt: 'desc' }, take: 12 },
        },
      });
      if (!session) throw new Error(`جلسه چت «${safeId}» یافت نشد.`);

      return {
        data: {
          sessionId: session.sessionKey,
          title: session.title,
          messages: session.messages.reverse().map(m => ({
            role: m.role,
            content: m.content,
            timestamp: m.createdAt,
          })),
        },
      };
    },
  },
];

export function getVisibleActions(userRole: 'USER' | 'ADMIN'): ActionDefinition[] {
  return ACTION_CATALOG.filter(a => !a.adminOnly || userRole === 'ADMIN');
}

export function findActionById(actionId: string, userRole: 'USER' | 'ADMIN'): ActionDefinition | null {
  const action = ACTION_CATALOG.find(a => a.id === actionId);
  if (!action) return null;
  if (action.adminOnly && userRole !== 'ADMIN') return null;
  return action;
}