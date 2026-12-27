<script setup lang="ts">
import { onMounted, ref } from 'vue'

import AppIcon from '@/components/ui/AppIcon.vue'
import { authApi } from '@/api/endpoints'
import { ApiRequestError } from '@/api/client'
import { useBodyClass } from '@/composables/useBodyClass'

useBodyClass('landing')

const state = ref<'pending' | 'success' | 'error'>('pending')
const message = ref('Подтверждаем адрес электронной почты…')

/** Одноразовый токен передаётся во фрагменте адреса (#token=…), чтобы не попадать в логи сервера. */
function tokenFromHash(): string | null {
  const hash = window.location.hash.replace(/^#/, '')
  return new URLSearchParams(hash).get('token')
}

onMounted(async () => {
  const token = tokenFromHash()
  if (!token) {
    state.value = 'error'
    message.value = 'Ссылка не содержит токена подтверждения'
    return
  }
  try {
    await authApi.verifyEmail(token)
    state.value = 'success'
    message.value = 'Адрес электронной почты подтверждён. Теперь можно войти в личный кабинет.'
  } catch (error) {
    state.value = 'error'
    message.value = error instanceof ApiRequestError ? error.message : 'Не удалось подтвердить адрес'
  } finally {
    // Токен не должен оставаться в адресной строке и в истории браузера.
    window.history.replaceState(null, '', window.location.pathname)
  }
})
</script>

<template>
  <main class="standalone">
    <RouterLink class="back-link" :to="{ name: 'landing' }"><AppIcon name="arrow-left" />На главную</RouterLink>

    <section class="card">
      <div class="card-head">
        <h1 class="card-title">Подтверждение email</h1>
      </div>
      <div class="card-body">
        <div v-if="state === 'pending'" class="alert alert-info" role="status">
          <AppIcon name="clock" :size="18" />
          <div>{{ message }}</div>
        </div>
        <div v-else-if="state === 'success'" class="alert alert-info" role="status">
          <AppIcon name="check" :size="18" />
          <div>{{ message }}</div>
        </div>
        <div v-else class="alert alert-bad" role="alert">
          <AppIcon name="alert" :size="18" />
          <div>{{ message }}</div>
        </div>

        <RouterLink class="btn btn-primary" :to="{ name: 'landing', query: { auth: 'login' } }">
          Перейти ко входу
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.standalone {
  display: grid;
  gap: var(--sp-4);
  max-width: 560px;
  margin: 0 auto;
  padding: 120px 20px 80px;
}
</style>
