<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { ApiRequestError } from '@/api/client'
import { POLICY_VERSION } from '@/constants/legal'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'

type Tab = 'login' | 'application' | 'forgot'

const MESSAGE_MAX = 2000
const MESSAGE_MIN = 10

const props = defineProps<{ open: boolean; tab?: 'login' | 'application' }>()
const emit = defineEmits<{ close: [] }>()

const router = useRouter()
const auth = useAuthStore()
const toasts = useToastStore()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const COPY: Record<Tab, { title: string; subtitle: string }> = {
  login: {
    title: 'Вход в sand-production',
    subtitle: 'Введите логин или email и пароль учётной записи.'
  },
  application: {
    title: 'Заявка на доступ',
    subtitle:
      'Учётные записи создаёт администратор. Оставьте заявку — мы свяжемся с вами по электронной почте.'
  },
  forgot: {
    title: 'Восстановление пароля',
    subtitle: 'Укажите email учётной записи — на него придёт ссылка для смены пароля.'
  }
}

const activeTab = ref<Tab>('login')
const loginForm = reactive({ login: '', password: '' })
const applicationForm = reactive({ email: '', message: '', consent: false, website: '' })
const forgotForm = reactive({ email: '' })
const errors = reactive<Record<string, string>>({})
const formError = ref('')
const notice = ref('')
const shown = reactive({ loginPassword: false })

const copy = computed(() => COPY[activeTab.value])
const messageLength = computed(() => applicationForm.message.trim().length)

function clearErrors(): void {
  for (const key of Object.keys(errors)) delete errors[key]
  formError.value = ''
  notice.value = ''
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      activeTab.value = props.tab === 'application' ? 'application' : 'login'
      clearErrors()
    }
  }
)

watch(activeTab, clearErrors)

function setTab(tab: Tab): void {
  activeTab.value = tab
}

function errorOf(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 0) return 'Сервер недоступен. Проверьте подключение.'
    return error.message
  }
  return fallback
}

async function submitLogin(): Promise<void> {
  clearErrors()
  let ok = true
  if (!loginForm.login.trim()) {
    errors['login-username'] = 'Введите логин или email'
    ok = false
  }
  if (!loginForm.password) {
    errors['login-password'] = 'Введите пароль'
    ok = false
  }
  if (!ok) return

  try {
    await auth.login(loginForm.login.trim(), loginForm.password)
    toasts.push('Вы вошли в личный кабинет', 'check')
    emit('close')
    await router.push({ name: 'section', params: { section: 'filters' } })
  } catch (error) {
    formError.value = errorOf(error, 'Не удалось выполнить вход')
  }
}

async function submitApplication(): Promise<void> {
  clearErrors()
  let ok = true
  if (!EMAIL_RE.test(applicationForm.email.trim())) {
    errors['application-email'] = 'Укажите корректный адрес электронной почты'
    ok = false
  }
  if (messageLength.value < MESSAGE_MIN) {
    errors['application-message'] = `Опишите, зачем нужен доступ: минимум ${MESSAGE_MIN} символов`
    ok = false
  }
  if (messageLength.value > MESSAGE_MAX) {
    errors['application-message'] = `Слишком длинный текст: максимум ${MESSAGE_MAX} символов`
    ok = false
  }
  if (!applicationForm.consent) {
    errors['application-consent'] = 'Для отправки заявки необходимо согласие на обработку персональных данных'
    ok = false
  }
  if (!ok) return

  try {
    const response = await auth.submitApplication({
      email: applicationForm.email.trim(),
      message: applicationForm.message.trim(),
      consentAccepted: true,
      policyVersion: POLICY_VERSION,
      website: applicationForm.website
    })
    applicationForm.email = ''
    applicationForm.message = ''
    applicationForm.consent = false
    applicationForm.website = ''
    notice.value = response.message
    toasts.push('Заявка отправлена', 'inbox')
  } catch (error) {
    formError.value = errorOf(error, 'Не удалось отправить заявку')
  }
}

async function submitForgot(): Promise<void> {
  clearErrors()
  if (!EMAIL_RE.test(forgotForm.email.trim())) {
    errors['forgot-email'] = 'Укажите корректный адрес электронной почты'
    return
  }
  try {
    const response = await auth.forgotPassword(forgotForm.email.trim())
    forgotForm.email = ''
    notice.value = response.message
  } catch (error) {
    formError.value = errorOf(error, 'Не удалось отправить письмо')
  }
}
</script>

<template>
  <AppModal :open="open" labelled-by="auth-title" described-by="auth-subtitle" @close="emit('close')">
    <div class="modal-head">
      <span class="eyebrow">Личный кабинет</span>
      <h2 id="auth-title">{{ copy.title }}</h2>
      <p id="auth-subtitle">{{ copy.subtitle }}</p>
    </div>

    <div v-if="activeTab !== 'forgot'" class="segmented segmented-block" role="tablist" aria-label="Режим авторизации">
      <button
        type="button"
        role="tab"
        id="auth-tab-login"
        :aria-selected="activeTab === 'login'"
        @click="setTab('login')"
      >
        Вход
      </button>
      <button
        type="button"
        role="tab"
        id="auth-tab-application"
        :aria-selected="activeTab === 'application'"
        @click="setTab('application')"
      >
        Оставить заявку
      </button>
    </div>

    <form v-if="activeTab === 'login'" class="modal-form" novalidate @submit.prevent="submitLogin">
      <div class="field">
        <label class="field-label" for="login-username">Логин или email</label>
        <input
          v-model="loginForm.login"
          class="input"
          id="login-username"
          name="username"
          type="text"
          autocomplete="username"
          placeholder="engineer"
          :aria-invalid="!!errors['login-username']"
          aria-describedby="login-username-error"
          required
        />
        <div class="field-error" id="login-username-error" aria-live="polite">{{ errors['login-username'] }}</div>
      </div>
      <div class="field">
        <label class="field-label" for="login-password">Пароль</label>
        <div class="input-group">
          <input
            v-model="loginForm.password"
            class="input"
            id="login-password"
            name="password"
            :type="shown.loginPassword ? 'text' : 'password'"
            autocomplete="current-password"
            placeholder="••••••••"
            :aria-invalid="!!errors['login-password']"
            aria-describedby="login-password-error"
            required
          />
          <button
            class="input-affix"
            type="button"
            :aria-label="shown.loginPassword ? 'Скрыть пароль' : 'Показать пароль'"
            @click="shown.loginPassword = !shown.loginPassword"
          >
            <AppIcon :name="shown.loginPassword ? 'eye-off' : 'eye'" />
          </button>
        </div>
        <div class="field-error" id="login-password-error" aria-live="polite">{{ errors['login-password'] }}</div>
      </div>
      <div v-if="formError" class="field-error" role="alert">{{ formError }}</div>
      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="auth.busy">Войти</button>
      <button class="btn btn-ghost btn-block" type="button" @click="setTab('forgot')">Забыли пароль?</button>
    </form>

    <form v-else-if="activeTab === 'application'" class="modal-form" novalidate @submit.prevent="submitApplication">
      <div v-if="notice" class="alert alert-info" role="status">
        <AppIcon name="inbox" :size="18" />
        <div>{{ notice }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="application-email">Электронная почта</label>
        <input
          v-model="applicationForm.email"
          class="input"
          id="application-email"
          name="email"
          type="email"
          autocomplete="email"
          placeholder="engineer@example.com"
          :aria-invalid="!!errors['application-email']"
          aria-describedby="application-email-error"
          required
        />
        <div class="field-hint">На этот адрес придёт приглашение, когда администратор создаст учётную запись.</div>
        <div class="field-error" id="application-email-error" aria-live="polite">{{ errors['application-email'] }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="application-message">Информация о себе и задаче</label>
        <textarea
          v-model="applicationForm.message"
          class="input"
          id="application-message"
          name="message"
          rows="5"
          :maxlength="MESSAGE_MAX"
          placeholder="Организация, должность, какие расчёты планируете выполнять"
          :aria-invalid="!!errors['application-message']"
          aria-describedby="application-message-hint application-message-error"
          required
        ></textarea>
        <div class="field-hint" id="application-message-hint">
          {{ messageLength }} / {{ MESSAGE_MAX }} символов. Не указывайте паспортные данные, адреса и другие сведения,
          которые не нужны для предоставления доступа.
        </div>
        <div class="field-error" id="application-message-error" aria-live="polite">
          {{ errors['application-message'] }}
        </div>
      </div>

      <!-- Honeypot: поле скрыто от пользователя и заполняется только ботами. -->
      <div class="hp" aria-hidden="true">
        <label for="application-website">Сайт</label>
        <input
          v-model="applicationForm.website"
          id="application-website"
          name="website"
          type="text"
          tabindex="-1"
          autocomplete="off"
        />
      </div>

      <div class="field">
        <label class="checkbox">
          <input
            v-model="applicationForm.consent"
            type="checkbox"
            id="application-consent"
            :aria-invalid="!!errors['application-consent']"
            aria-describedby="application-consent-error"
          />
          <span>
            Я даю согласие на обработку персональных данных в соответствии с
            <a href="/privacy" target="_blank" rel="noopener">Политикой обработки персональных данных</a>
          </span>
        </label>
        <div class="field-error" id="application-consent-error" aria-live="polite">
          {{ errors['application-consent'] }}
        </div>
      </div>

      <div v-if="formError" class="field-error" role="alert">{{ formError }}</div>
      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="auth.busy">Отправить заявку</button>
    </form>

    <form v-else class="modal-form" novalidate @submit.prevent="submitForgot">
      <div v-if="notice" class="alert alert-info" role="status">
        <AppIcon name="inbox" :size="18" />
        <div>{{ notice }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="forgot-email">Электронная почта</label>
        <input
          v-model="forgotForm.email"
          class="input"
          id="forgot-email"
          name="email"
          type="email"
          autocomplete="email"
          placeholder="engineer@example.com"
          :aria-invalid="!!errors['forgot-email']"
          aria-describedby="forgot-email-error"
          required
        />
        <div class="field-error" id="forgot-email-error" aria-live="polite">{{ errors['forgot-email'] }}</div>
      </div>

      <div v-if="formError" class="field-error" role="alert">{{ formError }}</div>
      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="auth.busy">Отправить ссылку</button>
      <button class="btn btn-ghost btn-block" type="button" @click="setTab('login')">Вернуться ко входу</button>
    </form>

    <div class="modal-foot">
      Пароль передаётся по защищённому соединению и хранится только в виде хэша.
    </div>
  </AppModal>
</template>

<style scoped>
/* Honeypot: поле невидимо для пользователя, но доступно ботам. */
.hp {
  position: absolute;
  left: -9999px;
  width: 1px;
  height: 1px;
  overflow: hidden;
}

textarea.input {
  resize: vertical;
  min-height: 120px;
}
</style>
