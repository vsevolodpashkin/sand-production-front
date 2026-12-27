<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { ApiRequestError } from '@/api/client'
import { POLICY_VERSION } from '@/constants/legal'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'

type Tab = 'login' | 'register' | 'forgot'

const props = defineProps<{ open: boolean; tab?: 'login' | 'register' }>()
const emit = defineEmits<{ close: [] }>()

const router = useRouter()
const auth = useAuthStore()
const toasts = useToastStore()

const LOGIN_RE = /^[A-Za-z0-9._-]{3,32}$/
const LOGIN_ERROR = 'Логин: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const METER_TEXT = ['Введите пароль', 'Слабый', 'Средний', 'Хороший', 'Надёжный']

const COPY: Record<Tab, { title: string; subtitle: string }> = {
  login: {
    title: 'Вход в sand-production',
    subtitle: 'Введите логин или email и пароль учётной записи.'
  },
  register: {
    title: 'Регистрация',
    subtitle: 'Создайте учётную запись: логин, email и пароль. На email придёт ссылка для подтверждения.'
  },
  forgot: {
    title: 'Восстановление пароля',
    subtitle: 'Укажите email учётной записи — на него придёт ссылка для смены пароля.'
  }
}

const activeTab = ref<Tab>('login')
const loginForm = reactive({ login: '', password: '' })
const registerForm = reactive({ login: '', email: '', password: '', confirm: '', consent: false })
const forgotForm = reactive({ email: '' })
const errors = reactive<Record<string, string>>({})
const formError = ref('')
const notice = ref('')
const shown = reactive({ loginPassword: false, regPassword: false, regConfirm: false })

const copy = computed(() => COPY[activeTab.value])

const passwordScore = computed(() => {
  const value = registerForm.password
  if (!value) return 0
  let score = 0
  if (value.length >= 8) score += 1
  if (value.length >= 12) score += 1
  if (/[a-zа-я]/.test(value) && /[A-ZА-Я]/.test(value)) score += 1
  if (/\d/.test(value)) score += 1
  if (/[^\w\s]/.test(value)) score += 1
  return Math.min(4, score)
})

function clearErrors(): void {
  for (const key of Object.keys(errors)) delete errors[key]
  formError.value = ''
  notice.value = ''
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      activeTab.value = props.tab === 'register' ? 'register' : 'login'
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
    if (error.status === 0) return 'Сервер авторизации недоступен. Проверьте подключение.'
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

async function submitRegister(): Promise<void> {
  clearErrors()
  let ok = true
  if (!LOGIN_RE.test(registerForm.login.trim())) {
    errors['reg-username'] = LOGIN_ERROR
    ok = false
  }
  if (!EMAIL_RE.test(registerForm.email.trim())) {
    errors['reg-email'] = 'Укажите корректный адрес электронной почты'
    ok = false
  }
  if (registerForm.password.length < 8) {
    errors['reg-password'] = 'Минимум 8 символов'
    ok = false
  }
  if (registerForm.confirm !== registerForm.password) {
    errors['reg-confirm'] = 'Пароли не совпадают'
    ok = false
  }
  if (!registerForm.consent) {
    errors['reg-consent'] = 'Для регистрации необходимо согласие на обработку персональных данных'
    ok = false
  }
  if (!ok) return

  try {
    const response = await auth.register({
      login: registerForm.login.trim(),
      email: registerForm.email.trim(),
      password: registerForm.password,
      consentAccepted: true,
      policyVersion: POLICY_VERSION
    })
    registerForm.login = ''
    registerForm.email = ''
    registerForm.password = ''
    registerForm.confirm = ''
    registerForm.consent = false
    notice.value = response.message
    toasts.push('Проверьте почту: отправлено письмо для подтверждения', 'inbox')
  } catch (error) {
    formError.value = errorOf(error, 'Не удалось создать учётную запись')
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
        id="auth-tab-register"
        :aria-selected="activeTab === 'register'"
        @click="setTab('register')"
      >
        Регистрация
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

    <form v-else-if="activeTab === 'register'" class="modal-form" novalidate @submit.prevent="submitRegister">
      <div v-if="notice" class="alert alert-info" role="status">
        <AppIcon name="inbox" :size="18" />
        <div>{{ notice }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="reg-username">Логин</label>
        <input
          v-model="registerForm.login"
          class="input"
          id="reg-username"
          name="username"
          type="text"
          autocomplete="username"
          placeholder="engineer"
          :aria-invalid="!!errors['reg-username']"
          aria-describedby="reg-username-error"
          required
        />
        <div class="field-error" id="reg-username-error" aria-live="polite">{{ errors['reg-username'] }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="reg-email">Электронная почта</label>
        <input
          v-model="registerForm.email"
          class="input"
          id="reg-email"
          name="email"
          type="email"
          autocomplete="email"
          placeholder="engineer@example.com"
          :aria-invalid="!!errors['reg-email']"
          aria-describedby="reg-email-error"
          required
        />
        <div class="field-hint">На этот адрес придёт ссылка для подтверждения и письма для восстановления пароля.</div>
        <div class="field-error" id="reg-email-error" aria-live="polite">{{ errors['reg-email'] }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="reg-password">Пароль</label>
        <div class="input-group">
          <input
            v-model="registerForm.password"
            class="input"
            id="reg-password"
            name="password"
            :type="shown.regPassword ? 'text' : 'password'"
            autocomplete="new-password"
            placeholder="Минимум 8 символов"
            :aria-invalid="!!errors['reg-password']"
            aria-describedby="reg-password-error"
            required
          />
          <button
            class="input-affix"
            type="button"
            :aria-label="shown.regPassword ? 'Скрыть пароль' : 'Показать пароль'"
            @click="shown.regPassword = !shown.regPassword"
          >
            <AppIcon :name="shown.regPassword ? 'eye-off' : 'eye'" />
          </button>
        </div>
        <div class="password-meter" :data-score="passwordScore" aria-hidden="true">
          <i></i><i></i><i></i><i></i>
        </div>
        <div class="field-hint">{{ METER_TEXT[passwordScore] }}</div>
        <div class="field-error" id="reg-password-error" aria-live="polite">{{ errors['reg-password'] }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="reg-confirm">Повторите пароль</label>
        <div class="input-group">
          <input
            v-model="registerForm.confirm"
            class="input"
            id="reg-confirm"
            name="confirm"
            :type="shown.regConfirm ? 'text' : 'password'"
            autocomplete="new-password"
            placeholder="••••••••"
            :aria-invalid="!!errors['reg-confirm']"
            aria-describedby="reg-confirm-error"
            required
          />
          <button
            class="input-affix"
            type="button"
            :aria-label="shown.regConfirm ? 'Скрыть пароль' : 'Показать пароль'"
            @click="shown.regConfirm = !shown.regConfirm"
          >
            <AppIcon :name="shown.regConfirm ? 'eye-off' : 'eye'" />
          </button>
        </div>
        <div class="field-error" id="reg-confirm-error" aria-live="polite">{{ errors['reg-confirm'] }}</div>
      </div>

      <div class="field">
        <label class="checkbox">
          <input
            v-model="registerForm.consent"
            type="checkbox"
            id="reg-consent"
            :aria-invalid="!!errors['reg-consent']"
            aria-describedby="reg-consent-error"
          />
          <span>
            Я даю согласие на обработку персональных данных в соответствии с
            <a href="/privacy" target="_blank" rel="noopener">Политикой обработки персональных данных</a>
          </span>
        </label>
        <div class="field-error" id="reg-consent-error" aria-live="polite">{{ errors['reg-consent'] }}</div>
      </div>

      <div v-if="formError" class="field-error" role="alert">{{ formError }}</div>
      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="auth.busy">Создать учётную запись</button>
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
