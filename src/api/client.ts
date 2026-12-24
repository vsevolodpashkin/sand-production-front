/**
 * HTTP-клиент прикладного API.
 *
 * Базовый адрес по умолчанию пустой: запросы идут на тот же домен, а nginx
 * проксирует `/api` и `/actuator` на backend. Переопределяется переменной
 * `VITE_API_BASE_URL` (например, `http://localhost:8080` при локальной разработке
 * без прокси).
 */

import type { ApiError } from '@/api/types'

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL || ''

const TOKEN_KEY = 'sp.token'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* приватный режим — работаем без сохранения */
  }
}

export class ApiRequestError extends Error {
  readonly status: number
  readonly body: ApiError | null

  constructor(status: number, message: string, body: ApiError | null = null) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.body = body
  }

  /** Ресурс не найден: эндпоинт отсутствует на backend или сущность удалена. */
  get notFound(): boolean {
    return this.status === 404
  }

  get unauthorized(): boolean {
    return this.status === 401 || this.status === 403
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | undefined | null>
  signal?: AbortSignal
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = BASE_URL + path
  if (!query) return url
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue
    search.set(key, String(value))
  }
  const qs = search.toString()
  return qs ? url + (url.includes('?') ? '&' : '?') + qs : url
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal
    })
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error
    throw new ApiRequestError(0, 'Сервер недоступен: не удалось выполнить запрос')
  }

  if (response.status === 204) return undefined as T

  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const apiError = (payload ?? null) as ApiError | null
    const message =
      apiError?.message ||
      (response.status === 404
        ? 'Запрошенный ресурс не найден'
        : response.status >= 500
          ? 'Внутренняя ошибка сервера'
          : 'Ошибка запроса')
    throw new ApiRequestError(response.status, message, apiError)
  }

  return payload as T
}
