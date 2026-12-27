/**
 * HTTP-клиент прикладного API.
 *
 * Аутентификация — по cookie: access- и refresh-токены лежат в HttpOnly-cookie,
 * которые браузер отправляет автоматически (`credentials: 'include'`), поэтому
 * токены не хранятся в JavaScript и не могут быть украдены через XSS.
 *
 * Защита от CSRF — double-submit: читаемая cookie `XSRF-TOKEN` дублируется
 * в заголовке `X-XSRF-TOKEN` для всех изменяющих запросов.
 *
 * Базовый адрес по умолчанию пустой: запросы идут на тот же домен, а nginx
 * проксирует `/api` и `/actuator` на backend. Переопределяется переменной
 * `VITE_API_BASE_URL`.
 */

import type { ApiError } from '@/api/types'

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL || ''

const CSRF_COOKIE = 'XSRF-TOKEN'
const CSRF_HEADER = 'X-XSRF-TOKEN'
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const REFRESH_PATH = '/api/v1/auth/refresh'

export class ApiRequestError extends Error {
  readonly status: number
  readonly body: ApiError | null

  constructor(status: number, message: string, body: ApiError | null = null) {
    super(message)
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
  /** Служебное поле: запрос уже повторялся после обновления токена. */
  retried?: boolean
}

/* ---------------------------------------------------------------------- */
/* Событие «сессия недействительна»                                        */
/* ---------------------------------------------------------------------- */

type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

/** Обработчик вызывается, когда сессию не удалось восстановить. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

function readCookie(name: string): string | null {
  const prefix = name + '='
  const row = document.cookie.split('; ').find((item) => item.startsWith(prefix))
  return row ? decodeURIComponent(row.slice(prefix.length)) : null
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

async function rawRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (UNSAFE_METHODS.has(method)) {
    const csrf = readCookie(CSRF_COOKIE)
    if (csrf) headers[CSRF_HEADER] = csrf
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      credentials: 'include',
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

/* ---------------------------------------------------------------------- */
/* Обновление сессии                                                       */
/* ---------------------------------------------------------------------- */

let refreshPromise: Promise<boolean> | null = null

/** Один запрос на обновление на все параллельные вызовы. */
function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = rawRequest(REFRESH_PATH, { method: 'POST' })
      .then(() => true)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

/** Эндпоинты аутентификации возвращают 401 как осмысленный ответ — обновлять сессию для них не нужно. */
function isAuthPath(path: string): boolean {
  return path.startsWith('/api/v1/auth/')
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    return await rawRequest<T>(path, options)
  } catch (error) {
    const expired =
      error instanceof ApiRequestError && error.status === 401 && !options.retried && !isAuthPath(path)
    if (!expired) throw error

    const refreshed = await refreshSession()
    if (!refreshed) {
      unauthorizedHandler?.()
      throw error
    }
    return rawRequest<T>(path, { ...options, retried: true })
  }
}
