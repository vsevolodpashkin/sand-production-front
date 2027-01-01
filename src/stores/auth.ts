/**
 * Сессия пользователя.
 *
 * Источник истины — сервер: токены лежат в HttpOnly-cookie, а состояние сессии
 * определяется запросом `GET /api/v1/auth/me`. Персональные данные в localStorage
 * не хранятся.
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { authApi } from '@/api/endpoints'
import { setUnauthorizedHandler } from '@/api/client'
import type { ApplicationRequest, AuthUser, MessageResponse } from '@/api/types'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  /** Проверка сессии на сервере уже выполнена. */
  const ready = ref(false)
  const busy = ref(false)

  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'ADMIN')

  // Сессия недействительна (истёк refresh-токен, блокировка) — сбрасываем состояние.
  setUnauthorizedHandler(() => clear())

  /** Проверяет сессию на сервере; повторные вызовы без `force` ничего не делают. */
  async function bootstrap(force = false): Promise<void> {
    if (ready.value && !force) return
    try {
      user.value = await authApi.me()
    } catch {
      user.value = null
    } finally {
      ready.value = true
    }
  }

  async function login(login: string, password: string): Promise<void> {
    busy.value = true
    try {
      user.value = await authApi.login(login, password)
      ready.value = true
    } finally {
      busy.value = false
    }
  }

  /** Заявка на получение доступа: учётная запись создаётся администратором. */
  async function submitApplication(input: ApplicationRequest): Promise<MessageResponse> {
    busy.value = true
    try {
      return await authApi.submitApplication(input)
    } finally {
      busy.value = false
    }
  }

  async function forgotPassword(email: string): Promise<MessageResponse> {
    busy.value = true
    try {
      return await authApi.forgotPassword(email)
    } finally {
      busy.value = false
    }
  }

  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } finally {
      clear()
    }
  }

  function clear(): void {
    user.value = null
    ready.value = true
  }

  return {
    user,
    ready,
    busy,
    isAuthenticated,
    isAdmin,
    bootstrap,
    login,
    submitApplication,
    forgotPassword,
    logout,
    clear
  }
})
