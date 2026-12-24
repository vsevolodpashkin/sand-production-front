/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Базовый адрес API. Пусто — запросы идут на тот же домен (проксируется nginx). */
  readonly VITE_API_BASE_URL?: string
  /** Включить моки (MSW) вместо реального API: 'true' | 'false'. */
  readonly VITE_USE_MOCKS?: string
  /** Адрес backend для прокси dev-сервера (когда моки выключены). */
  readonly VITE_DEV_PROXY_TARGET?: string
  /** Базовый адрес документации backend (ссылки в подвале лендинга). */
  readonly VITE_DOCS_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
