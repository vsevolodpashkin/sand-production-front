<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'
import { authApi } from '@/api/endpoints'
import { ApiRequestError } from '@/api/client'
import type { AuthSessionInfo } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'
import { dateTime } from '@/utils/format'

const router = useRouter()
const auth = useAuthStore()
const projects = useProjectsStore()
const toasts = useToastStore()

const ROLE_LABEL: Record<string, string> = { USER: 'Пользователь', ADMIN: 'Администратор' }

const sessions = ref<AuthSessionInfo[]>([])
const sessionsError = ref('')
const passwordForm = reactive({ current: '', next: '', confirm: '' })
const passwordError = ref('')
const passwordBusy = ref(false)
const deleteForm = reactive({ password: '', confirm: false })
const deleteError = ref('')
const deleteBusy = ref(false)

function messageOf(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback
}

async function loadSessions(): Promise<void> {
  sessionsError.value = ''
  try {
    sessions.value = await authApi.sessions()
  } catch (error) {
    sessionsError.value = messageOf(error, 'Не удалось загрузить список сессий')
  }
}

async function changePassword(): Promise<void> {
  passwordError.value = ''
  if (passwordForm.next.length < 8) {
    passwordError.value = 'Новый пароль: минимум 8 символов'
    return
  }
  if (passwordForm.next !== passwordForm.confirm) {
    passwordError.value = 'Пароли не совпадают'
    return
  }
  passwordBusy.value = true
  try {
    await authApi.changePassword(passwordForm.current, passwordForm.next)
    passwordForm.current = ''
    passwordForm.next = ''
    passwordForm.confirm = ''
    toasts.push('Пароль изменён. Остальные сессии завершены.', 'check')
    await loadSessions()
  } catch (error) {
    passwordError.value = messageOf(error, 'Не удалось изменить пароль')
  } finally {
    passwordBusy.value = false
  }
}

async function revokeSession(id: number): Promise<void> {
  sessionsError.value = ''
  try {
    await authApi.revokeSession(id)
    toasts.push('Сессия завершена', 'check')
    await loadSessions()
  } catch (error) {
    sessionsError.value = messageOf(error, 'Не удалось завершить сессию')
  }
}

async function logoutAll(): Promise<void> {
  try {
    await authApi.logoutAll()
    toasts.push('Все сессии завершены', 'check')
  } catch (error) {
    sessionsError.value = messageOf(error, 'Не удалось завершить сессии')
    return
  }
  auth.clear()
  projects.reset()
  await router.push({ name: 'landing', query: { auth: 'login' } })
}

async function deleteAccount(): Promise<void> {
  deleteError.value = ''
  if (!deleteForm.confirm) {
    deleteError.value = 'Подтвердите удаление учётной записи'
    return
  }
  deleteBusy.value = true
  try {
    await authApi.deleteAccount(deleteForm.password)
    auth.clear()
    projects.reset()
    toasts.push('Учётная запись удалена', 'info')
    await router.push({ name: 'landing' })
  } catch (error) {
    deleteError.value = messageOf(error, 'Не удалось удалить учётную запись')
  } finally {
    deleteBusy.value = false
  }
}

onMounted(() => {
  void loadSessions()
})
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <span class="eyebrow">Аккаунт</span>
        <h1 class="page-head__title">Профиль</h1>
        <p class="page-head__desc">Учётная запись, пароль, активные сессии и удаление данных.</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="grid-side">
        <section class="card">
          <div class="card-head">
            <h2 class="card-title">Учётная запись</h2>
          </div>
          <div class="card-body">
            <dl class="kv">
              <dt>Логин</dt>
              <dd>{{ auth.user?.login }}</dd>
              <dt>Электронная почта</dt>
              <dd>{{ auth.user?.email }}</dd>
              <dt>Роль</dt>
              <dd>{{ auth.user ? ROLE_LABEL[auth.user.role] : '—' }}</dd>
              <dt>Email подтверждён</dt>
              <dd>{{ auth.user?.emailVerified ? 'да' : 'нет' }}</dd>
            </dl>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">Смена пароля</h2>
              <div class="card-subtitle">После смены все сессии, кроме текущей, будут завершены.</div>
            </div>
          </div>
          <div class="card-body">
            <form class="modal-form" novalidate @submit.prevent="changePassword">
              <div class="field">
                <label class="field-label" for="profile-current">Текущий пароль</label>
                <input
                  v-model="passwordForm.current"
                  class="input"
                  id="profile-current"
                  type="password"
                  autocomplete="current-password"
                  required
                />
              </div>
              <div class="field">
                <label class="field-label" for="profile-next">Новый пароль</label>
                <input
                  v-model="passwordForm.next"
                  class="input"
                  id="profile-next"
                  type="password"
                  autocomplete="new-password"
                  placeholder="Минимум 8 символов"
                  required
                />
              </div>
              <div class="field">
                <label class="field-label" for="profile-confirm">Повторите новый пароль</label>
                <input
                  v-model="passwordForm.confirm"
                  class="input"
                  id="profile-confirm"
                  type="password"
                  autocomplete="new-password"
                  required
                />
              </div>
              <div v-if="passwordError" class="field-error" role="alert">{{ passwordError }}</div>
              <button class="btn btn-primary" type="submit" :disabled="passwordBusy">Изменить пароль</button>
            </form>
          </div>
        </section>
      </div>

      <div class="grid-side">
        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">Активные сессии</h2>
              <div class="card-subtitle">Устройства, с которых выполнен вход.</div>
            </div>
            <button class="btn btn-secondary btn-sm" type="button" @click="logoutAll">Выйти везде</button>
          </div>
          <div class="card-body">
            <div v-if="sessionsError" class="alert alert-bad" role="alert">
              <AppIcon name="alert" :size="18" />
              <div>{{ sessionsError }}</div>
            </div>
            <div v-if="!sessions.length && !sessionsError" class="note">Активных сессий нет.</div>
            <div v-else class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th scope="col">Сессия</th>
                    <th scope="col">Последнее использование</th>
                    <th scope="col"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in sessions" :key="item.id">
                    <td>
                      <div class="cell-main">
                        {{ item.current ? 'Текущая сессия' : `Сессия #${item.id}` }}
                      </div>
                      <div class="cell-sub">{{ item.ip ?? 'IP неизвестен' }} · {{ item.userAgent ?? 'устройство неизвестно' }}</div>
                    </td>
                    <td>{{ dateTime(item.lastUsedAt) }}</td>
                    <td class="num-cell">
                      <button
                        v-if="!item.current"
                        class="btn btn-ghost btn-sm"
                        type="button"
                        @click="revokeSession(item.id)"
                      >
                        Завершить
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">Удаление учётной записи</h2>
              <div class="card-subtitle">
                Удаляются персональные данные, проекты, наборы и расчёты. Действие необратимо.
              </div>
            </div>
          </div>
          <div class="card-body">
            <form class="modal-form" novalidate @submit.prevent="deleteAccount">
              <div class="field">
                <label class="field-label" for="profile-delete-password">Пароль для подтверждения</label>
                <input
                  v-model="deleteForm.password"
                  class="input"
                  id="profile-delete-password"
                  type="password"
                  autocomplete="current-password"
                  required
                />
              </div>
              <label class="checkbox">
                <input v-model="deleteForm.confirm" type="checkbox" id="profile-delete-confirm" />
                <span>Я понимаю, что все данные будут удалены безвозвратно</span>
              </label>
              <div v-if="deleteError" class="field-error" role="alert">{{ deleteError }}</div>
              <button class="btn btn-secondary" type="submit" :disabled="deleteBusy">Удалить учётную запись</button>
            </form>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
