import { setupWorker } from 'msw/browser'

import { handlers } from '@/mocks/handlers'

/** Перехватчик запросов в браузере: те же URL и DTO, что у backend. */
export const worker = setupWorker(...handlers)
