/**
 * Сессия пользователя.
 *
 * В текущей спецификации API авторизации нет, поэтому вход и регистрация
 * работают через моки (эндпоинты `/api/v1/auth/*`), а «демо-вход» создаёт
 * локальную сессию без обращения к серверу. Список требуемых эндпоинтов —
 * в docs/missing-rest-methods.md.
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { authApi } from '@/api/endpoints'
import { ApiRequestError, getToken, setToken } from '@/api/client'

const SESSION_KEY = 'sp.session'

export interface Session {
  login: string
  name: string
  role: string
  since: string
}

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Session
    return parsed && parsed.login ? parsed : null
  } catch {
    return null
  }
}

function writeSession(session: Session | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* приватный режим — работаем без сохранения */
  }
}

export const useAuthStore = defineStore('auth', () => {
  const session = ref<Session | null>(readSession())
  const busy = ref(false)

  const isAuthenticated = computed(() => session.value !== null)

  function apply(login: string, name: string, role: string, token: string | null): void {
    setToken(token)
    session.value = { login, name, role, since: new Date().toISOString() }
    writeSession(session.value)
  }

  async function login(login: string, password: string): Promise<void> {
    busy.value = true
    try {
      const response = await authApi.login(login, password)
      apply(response.user.login, response.user.name, response.user.role, response.token)
    } finally {
      busy.value = false
    }
  }

  async function register(login: string, password: string): Promise<void> {
    busy.value = true
    try {
      const response = await authApi.register(login, password)
      apply(response.user.login, response.user.name, response.user.role, response.token)
    } finally {
      busy.value = false
    }
  }

  /** Демо-вход без регистрации: локальная сессия, без обращения к API. */
  function demoLogin(): void {
    apply('demo', 'Демо-инженер', 'Гость', null)
  }

  async function logout(): Promise<void> {
    if (getToken()) {
      try {
        await authApi.logout()
      } catch (error) {
        // Эндпоинта может не быть на backend — сессию закрываем в любом случае.
        if (!(error instanceof ApiRequestError)) throw error
      }
    }
    setToken(null)
    session.value = null
    writeSession(null)
  }

  return { session, busy, isAuthenticated, login, register, demoLogin, logout }
})
