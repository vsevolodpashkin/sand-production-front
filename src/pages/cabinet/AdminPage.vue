<script setup lang="ts">
import { onMounted, ref } from 'vue'

import AppIcon from '@/components/ui/AppIcon.vue'
import { adminApi } from '@/api/endpoints'
import { ApiRequestError } from '@/api/client'
import type { AdminUser, AuditAction, AuditEvent, UserRole } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'
import { dateTime } from '@/utils/format'

const auth = useAuthStore()
const toasts = useToastStore()

const ACTION_LABELS: Record<AuditAction, string> = {
  REGISTER: 'Регистрация',
  EMAIL_VERIFIED: 'Email подтверждён',
  LOGIN_SUCCESS: 'Успешный вход',
  LOGIN_FAILED: 'Неудачная попытка входа',
  LOGOUT: 'Выход',
  LOGOUT_ALL: 'Выход со всех устройств',
  PASSWORD_CHANGED: 'Смена пароля',
  PASSWORD_RESET_REQUESTED: 'Запрос сброса пароля',
  PASSWORD_RESET: 'Сброс пароля',
  SESSION_REVOKED: 'Отзыв сессии',
  ACCOUNT_DELETED: 'Удаление аккаунта',
  ADMIN_BOOTSTRAPPED: 'Создание администратора',
  DATA_ASSIGNED: 'Привязка данных',
  USER_ROLE_CHANGED: 'Смена роли',
  USER_BLOCKED: 'Блокировка пользователя',
  USER_UNBLOCKED: 'Разблокировка пользователя'
}

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Активен',
  BLOCKED: 'Заблокирован',
  PENDING_EMAIL: 'Email не подтверждён'
}

const users = ref<AdminUser[]>([])
const query = ref('')
const usersError = ref('')
const busyId = ref<number | null>(null)

const audit = ref<AuditEvent[]>([])
const auditAction = ref<AuditAction | ''>('')
const auditError = ref('')

function messageOf(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback
}

async function loadUsers(): Promise<void> {
  usersError.value = ''
  try {
    users.value = await adminApi.users(query.value.trim() || undefined)
  } catch (error) {
    usersError.value = messageOf(error, 'Не удалось загрузить список пользователей')
  }
}

async function loadAudit(): Promise<void> {
  auditError.value = ''
  try {
    audit.value = await adminApi.audit({ action: auditAction.value || undefined, limit: 100 })
  } catch (error) {
    auditError.value = messageOf(error, 'Не удалось загрузить журнал событий')
  }
}

function replaceUser(updated: AdminUser): void {
  users.value = users.value.map((item) => (item.id === updated.id ? updated : item))
}

async function changeRole(user: AdminUser, role: UserRole): Promise<void> {
  if (role === user.role) return
  busyId.value = user.id
  usersError.value = ''
  try {
    replaceUser(await adminApi.updateUser(user.id, { role }))
    toasts.push(`Роль пользователя ${user.login} изменена`, 'check')
    await loadAudit()
  } catch (error) {
    usersError.value = messageOf(error, 'Не удалось изменить роль')
    await loadUsers()
  } finally {
    busyId.value = null
  }
}

async function toggleBlock(user: AdminUser): Promise<void> {
  const status = user.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED'
  busyId.value = user.id
  usersError.value = ''
  try {
    replaceUser(await adminApi.updateUser(user.id, { status }))
    toasts.push(status === 'BLOCKED' ? `Пользователь ${user.login} заблокирован` : `Пользователь ${user.login} разблокирован`, 'check')
    await loadAudit()
  } catch (error) {
    usersError.value = messageOf(error, 'Не удалось изменить статус')
    await loadUsers()
  } finally {
    busyId.value = null
  }
}

onMounted(() => {
  void loadUsers()
  void loadAudit()
})
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <span class="eyebrow">Администрирование</span>
        <h1 class="page-head__title">Пользователи и журнал</h1>
        <p class="page-head__desc">
          Управление учётными записями и журнал событий безопасности. Изменение чужих проектов и расчётов недоступно.
        </p>
      </div>
    </div>

    <section class="card">
      <div class="card-head">
        <div>
          <h2 class="card-title">Пользователи</h2>
          <div class="card-subtitle">Блокировка завершает все сессии пользователя.</div>
        </div>
        <form class="chart-card__controls" @submit.prevent="loadUsers">
          <label class="input-icon">
            <AppIcon name="search" />
            <input
              v-model="query"
              class="input"
              type="search"
              placeholder="Логин или email"
              aria-label="Поиск пользователей"
            />
          </label>
          <button class="btn btn-secondary btn-sm" type="submit">Найти</button>
        </form>
      </div>
      <div class="card-body">
        <div v-if="usersError" class="alert alert-bad" role="alert">
          <AppIcon name="alert" :size="18" />
          <div>{{ usersError }}</div>
        </div>

        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col" class="num-cell">ID</th>
                <th scope="col">Логин</th>
                <th scope="col">Email</th>
                <th scope="col">Роль</th>
                <th scope="col">Статус</th>
                <th scope="col">Создан</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in users" :key="user.id">
                <td class="num-cell mono">{{ user.id }}</td>
                <td class="cell-main">{{ user.login }}</td>
                <td>{{ user.email }}</td>
                <td>
                  <select
                    class="select"
                    :value="user.role"
                    :disabled="busyId === user.id || user.login === auth.user?.login"
                    :aria-label="`Роль пользователя ${user.login}`"
                    @change="changeRole(user, ($event.target as HTMLSelectElement).value as UserRole)"
                  >
                    <option value="USER">Пользователь</option>
                    <option value="ADMIN">Администратор</option>
                  </select>
                </td>
                <td>
                  <span class="chip" :class="{ 'chip-sand': user.status === 'BLOCKED' }">
                    {{ STATUS_LABELS[user.status] ?? user.status }}
                  </span>
                </td>
                <td>{{ dateTime(user.createdAt) }}</td>
                <td class="num-cell">
                  <button
                    v-if="user.login !== auth.user?.login"
                    class="btn btn-ghost btn-sm"
                    type="button"
                    :disabled="busyId === user.id"
                    @click="toggleBlock(user)"
                  >
                    {{ user.status === 'BLOCKED' ? 'Разблокировать' : 'Заблокировать' }}
                  </button>
                  <span v-else class="muted">это вы</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!users.length && !usersError" class="note">Пользователи не найдены.</p>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <h2 class="card-title">Журнал событий безопасности</h2>
          <div class="card-subtitle">Последние 100 записей. Персональные данные в журнал не попадают.</div>
        </div>
        <div class="chart-card__controls">
          <select v-model="auditAction" class="select" aria-label="Фильтр по событию" @change="loadAudit">
            <option value="">Все события</option>
            <option v-for="(label, action) in ACTION_LABELS" :key="action" :value="action">{{ label }}</option>
          </select>
          <button class="btn btn-secondary btn-sm" type="button" @click="loadAudit">Обновить</button>
        </div>
      </div>
      <div class="card-body">
        <div v-if="auditError" class="alert alert-bad" role="alert">
          <AppIcon name="alert" :size="18" />
          <div>{{ auditError }}</div>
        </div>

        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Время</th>
                <th scope="col">Событие</th>
                <th scope="col" class="num-cell">Пользователь</th>
                <th scope="col">Объект</th>
                <th scope="col">IP</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="event in audit" :key="event.id">
                <td>{{ dateTime(event.createdAt) }}</td>
                <td class="cell-main">{{ ACTION_LABELS[event.action] ?? event.action }}</td>
                <td class="num-cell mono">{{ event.userId ?? '—' }}</td>
                <td>{{ event.target ?? '—' }}</td>
                <td class="mono">{{ event.ip ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!audit.length && !auditError" class="note">Записей нет.</p>
      </div>
    </section>
  </div>
</template>
