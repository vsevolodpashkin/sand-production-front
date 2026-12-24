import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from '@/App.vue'
import router from '@/router'

import '@/styles/tokens.css'
import '@/styles/base.css'
import '@/styles/components.css'
import '@/styles/landing.css'
import '@/styles/cabinet.css'

/**
 * Моки (MSW) включаются переменной `VITE_USE_MOCKS=true`. В этом режиме запросы
 * к `/api/v1/*` перехватываются в браузере и обслуживаются фикстурами.
 */
async function enableMocks(): Promise<void> {
  if (import.meta.env.VITE_USE_MOCKS !== 'true') return
  const { worker } = await import('@/mocks/browser')
  await worker.start({
    onUnhandledFrame: 'bypass',
    serviceWorker: { url: import.meta.env.BASE_URL + 'mockServiceWorker.js' }
  })
}

void enableMocks().then(() => {
  createApp(App).use(createPinia()).use(router).mount('#app')
})
