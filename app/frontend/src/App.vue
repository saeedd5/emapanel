<template>
  <main class="app-shell" dir="rtl">
    <AvatarStage :status="callStatus" />

    <div class="hud-topbar-icons">
      <template v-if="user">
        <button class="icon-hud-btn" title="تنظیمات دستیار" @click="settingsOpen = true">
          ⚙
        </button>
        <button class="icon-hud-btn logout-icon" title="خروج از حساب" @click="logout">
          ⎋
        </button>
      </template>

      <template v-else>
        <button class="icon-hud-btn login-hud-btn" title="ورود / ثبت‌نام" @click="openAuthModal">
          <span>👤</span>
          <span class="login-label">ورود / ثبت‌نام</span>
        </button>
      </template>
    </div>

    <div class="hud-center-action">
      <button
        v-if="!callActive"
        class="white-start-btn"
        type="button"
        :disabled="!dograhReady"
        @click="toggleCall"
      >
        <span class="btn-icon">🎙</span>
        <span>شروع گفتگو</span>
      </button>

      <button
        v-else
        class="end-call-pill"
        :class="{ 'connecting-pill': callStatus === 'connecting' }"
        type="button"
        @click="toggleCall"
      >
        <span>{{ callStatus === 'connecting' ? '⏳ در حال اتصال...' : '■ پایان مکالمه' }}</span>
      </button>
    </div>

    <!-- مودال ورود هوشمند -->
    <div v-if="authModalOpen" class="settings-modal auth-priority-modal" @click.self="authModalOpen = false">
      <div class="settings-panel auth-mini-panel">
        <div class="settings-heading">
          <span>{{ authStep === 'phone' ? 'ورود با شماره موبایل' : 'کد تایید پیامک‌شده' }}</span>
          <button class="settings-close" @click="authModalOpen = false">✕</button>
        </div>

        <form v-if="authStep === 'phone'" class="settings-body" @submit.prevent="handleSendOtp">
          <div class="field-item">
            <label class="field-label" for="u-phone">شماره موبایل</label>
            <input id="u-phone" v-model.trim="phoneInput" class="text-input" placeholder="0912..." maxlength="11" required />
          </div>
          <div class="field-item">
            <label class="field-label" for="u-name">نام و نام‌خانوادگی</label>
            <input id="u-name" v-model.trim="nameInput" class="text-input" placeholder="مثلاً: علی رضایی" maxlength="60" />
          </div>
          <p v-if="authError" class="form-error">{{ authError }}</p>
          <div class="settings-actions">
            <span></span>
            <button class="primary-button" type="submit" :disabled="authLoading">
              {{ authLoading ? 'در حال ارسال پیامک...' : 'دریافت کد تایید' }}
            </button>
          </div>
        </form>

        <form v-else class="settings-body" @submit.prevent="handleVerifyOtp">
          <p class="otp-desc">کد تایید به شماره {{ phoneInput }} پیامک شد:</p>
          <div class="field-item">
            <input
              v-model.trim="otpCode"
              class="text-input otp-code-input"
              placeholder="— — — — —"
              maxlength="5"
              autofocus
              required
            />
          </div>
          <p v-if="authError" class="form-error">{{ authError }}</p>
          <div class="settings-actions">
            <button class="text-button" type="button" @click="authStep = 'phone'">ویرایش شماره</button>
            <button class="primary-button" type="submit" :disabled="authLoading">
              {{ authLoading ? 'در حال بررسی...' : 'تایید و ورود' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- مودال تنظیمات دستیار -->
    <div v-if="settingsOpen && user" class="settings-modal" @click.self="settingsOpen = false">
      <div class="settings-panel">
        <div class="settings-heading">
          <span>تنظیمات و حساب کاربری</span>
          <button class="settings-close" @click="settingsOpen = false">✕</button>
        </div>

        <div class="settings-body">
          <div class="user-profile-badge">
            <div class="profile-avatar">{{ user.name.charAt(0) }}</div>
            <div class="profile-details">
              <div v-if="!isEditingName" class="profile-name-row">
                <span class="profile-name">{{ user.name }}</span>
                <button class="edit-icon-btn" title="ویرایش نام" @click="startEditName">✏️</button>
              </div>
              <div v-else class="profile-name-edit-row">
                <input v-model.trim="editNameInput" class="text-input name-edit-input" placeholder="نام جدید" maxlength="50" />
                <button class="save-name-btn" :disabled="isSavingName" @click="saveName">✓</button>
                <button class="cancel-name-btn" @click="isEditingName = false">✕</button>
              </div>
              <span class="profile-contact">{{ user.phone }}</span>
            </div>
          </div>

          <p class="prompt-hint">دستورالعمل اختصاصی دستیار (Prompt):</p>
          <textarea
            v-model="assistantPrompt"
            class="prompt-input"
            maxlength="20000"
            placeholder="دستورالعمل‌های اختصاصی دستیار را اینجا بنویسید..."
          ></textarea>

          <div class="settings-actions">
            <span class="settings-feedback">{{ promptFeedback }}</span>
            <button class="secondary-button" type="button" :disabled="promptSaving" @click="savePrompt">
              {{ promptSaving ? 'در حال ذخیره...' : 'ذخیره تنظیمات' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import AvatarStage from './components/AvatarStage.vue';
import { api, type AppUser } from './services/api';
import { loadDograh } from './services/dograh';
import { listenToAssistantEvents } from './services/sse';

const user = ref<AppUser | null>(null);
const authModalOpen = ref(false);
const authStep = ref<'phone' | 'otp'>('phone');
const phoneInput = ref('');
const nameInput = ref('');
const otpCode = ref('');
const authLoading = ref(false);
const authError = ref('');

const isEditingName = ref(false);
const editNameInput = ref('');
const isSavingName = ref(false);

const dograhReady = ref(false);
const dograhError = ref('');
const callStatus = ref<DograhCallStatus>('idle');
const assistantPrompt = ref('');
const promptSaving = ref(false);
const promptFeedback = ref('');
const settingsOpen = ref(false);
const currentSessionId = 'sess_' + Math.random().toString(36).substring(2, 10);

let lastActionTimestamp = Date.now();
let pollTimer: any = null;
let boxDelayTimer: any = null;

const callActive = computed(() => callStatus.value === 'connecting' || callStatus.value === 'connected');

function openAuthModal() {
  authStep.value = 'phone';
  authError.value = '';
  otpCode.value = '';
  authModalOpen.value = true;
}

function startEditName() {
  if (!user.value) return;
  editNameInput.value = user.value.name;
  isEditingName.value = true;
}

async function saveName() {
  if (!editNameInput.value || !user.value) return;
  isSavingName.value = true;
  try {
    const res = await api.syncUser({ name: editNameInput.value });
    user.value = res.user;
    syncUserWithDograh(res.user);
    isEditingName.value = false;
  } catch (err: any) {
    alert(err.message || 'خطا در تغییر نام');
  } finally {
    isSavingName.value = false;
  }
}

async function savePrompt() {
  promptSaving.value = true;
  promptFeedback.value = '';
  try {
    const res = await api.syncUser({ promt_assitant: assistantPrompt.value });
    promptFeedback.value = 'ذخیره شد';
    if (user.value) user.value.promt_assitant = res.user.promt_assitant;
    syncUserWithDograh(user.value);
  } catch (error: any) {
    promptFeedback.value = error instanceof Error ? error.message : 'ذخیره انجام نشد.';
  } finally {
    promptSaving.value = false;
  }
}

// مدیریت دریافت دستورات دستیار
function handleUiAction(action: string, payload?: any) {
  // ۱. اگر دستور باز شدن باکس آمد: فقط برای کاربر مهمان و دقیقاً با ۵ ثانیه تاخیر باز شود
  if (action === 'OPEN_PHONE_BOX') {
    if (user.value) return; // اگر کاربر لاگین است اصلاً باز نشود
    clearTimeout(boxDelayTimer);
    console.log('⏳ [ASSISTANT TRIGGER] دستور باز شدن باکس دریافت شد؛ باز شدن تا ۵ ثانیه دیگر...');
    boxDelayTimer = setTimeout(() => {
      if (!user.value) {
        authStep.value = 'phone';
        authError.value = '';
        authModalOpen.value = true;
        console.log('✨ [BOX OPENED] باکس شماره تلفن باز شد.');
      }
    }, 5000);
  } else if (action === 'OPEN_OTP_BOX') {
    clearTimeout(boxDelayTimer);
    if (payload?.phone) phoneInput.value = payload.phone;
    authStep.value = 'otp';
    authModalOpen.value = true;
  } else if (action === 'USER_UPDATED') {
    if (payload?.user) {
      user.value = payload.user;
      syncUserWithDograh(payload.user);
    }
  }
}

async function handleSendOtp() {
  if (!phoneInput.value) return;
  authLoading.value = true;
  authError.value = '';
  try {
    const res = await api.sendOtp(phoneInput.value);
    if (res.userName) nameInput.value = res.userName;
    authStep.value = 'otp';
  } catch (err: any) {
    authError.value = err.message || 'ارسال پیامک ناموفق بود.';
  } finally {
    authLoading.value = false;
  }
}

async function handleVerifyOtp() {
  if (!otpCode.value) return;
  authLoading.value = true;
  authError.value = '';
  try {
    const res = await api.verifyOtp(phoneInput.value, otpCode.value, nameInput.value, currentSessionId);
    user.value = res.user;
    assistantPrompt.value = res.user.promt_assitant || '';
    authModalOpen.value = false;
    syncUserWithDograh(res.user);
  } catch (err: any) {
    authError.value = err.message || 'کد تایید اشتباه است.';
  } finally {
    authLoading.value = false;
  }
}

function syncUserWithDograh(currentUser: AppUser | null) {
  const widget = (window as any).DograhWidget;
  const contextData = {
    page_url: window.location.href,
    today: new Date().toISOString().slice(0, 10),
    is_authenticated: currentUser ? 'true' : 'false',
    user_name: currentUser ? currentUser.name : '',
    user_phone: currentUser ? currentUser.phone : '',
    user_prompt: currentUser ? (currentUser.promt_assitant || '') : (assistantPrompt.value || ''),
    is_logged_in: !!currentUser,
    user_id: currentUser ? currentUser.id : 'guest',
    session_id: currentSessionId,
  };

  const scriptTag = document.getElementById('dograh-widget');
  if (scriptTag) scriptTag.setAttribute('data-dograh-context', JSON.stringify(contextData));

  if (widget && typeof widget.setContext === 'function') {
    widget.setContext(contextData);
  }
}

async function initializeDograh() {
  dograhReady.value = false;
  dograhError.value = '';
  try {
    await loadDograh({
      onStatus: (status: DograhCallStatus) => { callStatus.value = status; },
      onError: (message: string) => { dograhError.value = message; },
    });
    dograhReady.value = true;
    syncUserWithDograh(user.value);
  } catch (error) {
    dograhError.value = error instanceof Error ? error.message : 'سرویس صوتی در دسترس نیست.';
  }
}

function toggleCall() {
  const widget = (window as any).DograhWidget;
  if (!widget || !dograhReady.value) return;

  try {
    if (callActive.value) {
      widget.end();
      clearTimeout(boxDelayTimer);
      return;
    }

    syncUserWithDograh(user.value);
    callStatus.value = 'connecting';
    widget.start();
  } catch (error) {
    callStatus.value = 'failed';
    dograhError.value = error instanceof Error ? error.message : 'شروع تماس ناموفق بود.';
  }
}

async function logout() {
  try { await api.logout(); } finally {
    user.value = null;
    settingsOpen.value = false;
    syncUserWithDograh(null);
  }
}

onMounted(async () => {
  lastActionTimestamp = Date.now();
  try {
    const result = await api.me();
    user.value = result.user;
    assistantPrompt.value = result.user.promt_assitant || '';
  } catch {}
  await initializeDograh();

  listenToAssistantEvents((evt) => {
    if (evt.action) {
      handleUiAction(evt.action, evt.payload);
    }
  });

  pollTimer = setInterval(async () => {
    // فقط در زمان مکالمه زنده چک شود
    if (!callActive.value) return;
    try {
      const res = await fetch(`/api/assistant/pending-action?since=${lastActionTimestamp}`);
      const data = await res.json();
      if (data.action && data.timestamp > lastActionTimestamp) {
        lastActionTimestamp = data.timestamp;
        handleUiAction(data.action, data.payload);
      }
    } catch {}
  }, 800);
});

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer);
  clearTimeout(boxDelayTimer);
});
</script>
