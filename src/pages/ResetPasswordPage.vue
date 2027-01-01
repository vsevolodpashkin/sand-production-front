<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'

import AppIcon from '@/components/ui/AppIcon.vue'
import { authApi } from '@/api/endpoints'
import { ApiRequestError } from '@/api/client'
import { useBodyClass } from '@/composables/useBodyClass'

useBodyClass('landing')

const token = ref<string | null>(null)
const form = reactive({ password: '', confirm: '' })
const error = ref('')
const busy = ref(false)
const done = ref(false)

/** Одноразовый токен передаётся во фрагменте адреса (#token=…), чтобы не попадать в логи сервера. */
function tokenFromHash(): string | null {
  const hash = window.location.hash.replace(/^#/, '')
  return new URLSearchParams(hash).get('token')
}

onMounted(() => {
  token.value = tokenFromHash()
  if (!token.value) error.value = 'Ссылка не содержит токена сброса пароля'
  // Токен не должен оставаться в адресной строке и в истории браузера.
  window.history.replaceState(null, '', window.location.pathname)
})

const canSubmit = computed(() => !!token.value && !busy.value && !done.value)

async function submit(): Promise<void> {
  error.value = ''
  if (!token.value) return
  if (form.password.length < 8) {
    error.value = 'Минимум 8 символов'
    return
  }
  if (form.confirm !== form.password) {
    error.value = 'Пароли не совпадают'
    return
  }
  busy.value = true
  try {
    await authApi.resetPassword(token.value, form.password)
    done.value = true
    form.password = ''
    form.confirm = ''
  } catch (e) {
    error.value = e instanceof ApiRequestError ? e.message : 'Не удалось сменить пароль'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="standalone">
    <RouterLink class="back-link" :to="{ name: 'landing' }"><AppIcon name="arrow-left" />На главную</RouterLink>

    <section class="card">
      <div class="card-head">
        <div>
          <h1 class="card-title">Новый пароль</h1>
          <div class="card-subtitle">После смены пароля все активные сессии будут завершены.</div>
        </div>
      </div>
      <div class="card-body">
        <div v-if="done" class="alert alert-info" role="status">
          <AppIcon name="check" :size="18" />
          <div>Пароль изменён. Войдите с новым паролем.</div>
        </div>

        <form v-else class="modal-form" novalidate @submit.prevent="submit">
          <div class="field">
            <label class="field-label" for="reset-password">Новый пароль</label>
            <input
              v-model="form.password"
              class="input"
              id="reset-password"
              type="password"
              autocomplete="new-password"
              placeholder="Минимум 8 символов"
              :disabled="!token"
              required
            />
          </div>
          <div class="field">
            <label class="field-label" for="reset-confirm">Повторите пароль</label>
            <input
              v-model="form.confirm"
              class="input"
              id="reset-confirm"
              type="password"
              autocomplete="new-password"
              :disabled="!token"
              required
            />
          </div>
          <div v-if="error" class="field-error" role="alert">{{ error }}</div>
          <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="!canSubmit">Сохранить пароль</button>
        </form>

        <RouterLink class="btn btn-secondary" :to="{ name: 'landing', query: { auth: 'login' } }">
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
