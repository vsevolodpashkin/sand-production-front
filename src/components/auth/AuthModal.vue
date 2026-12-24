<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { ApiRequestError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'

const props = defineProps<{ open: boolean; tab?: 'login' | 'register' }>()
const emit = defineEmits<{ close: [] }>()

const router = useRouter()
const auth = useAuthStore()
const toasts = useToastStore()

const LOGIN_RE = /^[A-Za-z0-9._@+-]{3,32}$/
const LOGIN_ERROR = 'Логин: 3–32 символа, латиница, цифры, . _ - @'
const METER_TEXT = ['Введите пароль', 'Слабый', 'Средний', 'Хороший', 'Надёжный']

const COPY = {
  login: {
    title: 'Вход в sand-production',
    subtitle: 'Введите логин и пароль, выданные администратором, или создайте новую учётную запись.'
  },
  register: {
    title: 'Регистрация',
    subtitle: 'Создайте пару логин/пароль для доступа к личному кабинету.'
  }
}

const activeTab = ref<'login' | 'register'>('login')
const loginForm = reactive({ login: '', password: '', remember: true })
const registerForm = reactive({ login: '', password: '', confirm: '' })
const errors = reactive<Record<string, string>>({})
const formError = ref('')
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

function setTab(tab: 'login' | 'register'): void {
  activeTab.value = tab
}

function errorOf(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 0) return 'Сервер авторизации недоступен. Проверьте подключение или используйте демо-вход.'
    return error.message
  }
  return 'Не удалось выполнить вход'
}

async function submitLogin(): Promise<void> {
  clearErrors()
  let ok = true
  if (!LOGIN_RE.test(loginForm.login.trim())) {
    errors['login-username'] = LOGIN_ERROR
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
    formError.value = errorOf(error)
  }
}

async function submitRegister(): Promise<void> {
  clearErrors()
  let ok = true
  if (!LOGIN_RE.test(registerForm.login.trim())) {
    errors['reg-username'] = LOGIN_ERROR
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
  if (!ok) return

  try {
    await auth.register(registerForm.login.trim(), registerForm.password)
    toasts.push('Учётная запись создана', 'check')
    emit('close')
    await router.push({ name: 'section', params: { section: 'filters' } })
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 400 && /логин/i.test(error.message)) {
      errors['reg-username'] = error.message
    } else {
      formError.value = errorOf(error)
    }
  }
}

async function demoLogin(): Promise<void> {
  auth.demoLogin()
  toasts.push('Открыт демо-режим', 'info')
  emit('close')
  await router.push({ name: 'section', params: { section: 'filters' } })
}
</script>

<template>
  <AppModal :open="open" labelled-by="auth-title" described-by="auth-subtitle" @close="emit('close')">
    <div class="modal-head">
      <span class="eyebrow">Личный кабинет</span>
      <h2 id="auth-title">{{ copy.title }}</h2>
      <p id="auth-subtitle">{{ copy.subtitle }}</p>
    </div>

    <div class="segmented segmented-block" role="tablist" aria-label="Режим авторизации">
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
        <label class="field-label" for="login-username">Логин</label>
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
      <label class="checkbox">
        <input v-model="loginForm.remember" type="checkbox" id="login-remember" />
        Запомнить меня на этом устройстве
      </label>
      <div v-if="formError" class="field-error" role="alert">{{ formError }}</div>
      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="auth.busy">Войти</button>
      <div class="divider">или</div>
      <button class="btn btn-secondary btn-block" type="button" @click="demoLogin">
        Демо-вход без регистрации
      </button>
    </form>

    <form v-else class="modal-form" novalidate @submit.prevent="submitRegister">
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
      <div v-if="formError" class="field-error" role="alert">{{ formError }}</div>
      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="auth.busy">Создать учётную запись</button>
    </form>

    <div class="modal-foot">Демо-режим: подойдёт любая пара логин/пароль. Пароль не сохраняется.</div>
  </AppModal>
</template>
