<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import AppIcon from '@/components/ui/AppIcon.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { adminApi } from '@/api/endpoints'
import { ApiRequestError } from '@/api/client'
import type {
  AdminUser,
  ApplicationStatus,
  AuditAction,
  AuditEvent,
  RegistrationApplication,
  UserRole
} from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'
import { dateTime } from '@/utils/format'

const auth = useAuthStore()
const toasts = useToastStore()

const ACTION_LABELS: Record<AuditAction, string> = {
  APPLICATION_SUBMITTED: 'Заявка на доступ',
  APPLICATION_APPROVED: 'Заявка одобрена',
  APPLICATION_REJECTED: 'Заявка отклонена',
  APPLICATION_DELETED: 'Заявка удалена',
  USER_CREATED_BY_ADMIN: 'Создание учётной записи',
  USER_INVITED: 'Повторное приглашение',
  ACCOUNT_ACTIVATED: 'Активация учётной записи',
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
  PENDING_EMAIL: 'Ожидает активации'
}

const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  NEW: 'Новая',
  APPROVED: 'Одобрена',
  REJECTED: 'Отклонена'
}

const LOGIN_RE = /^[a-z0-9._-]{3,32}$/

/* Пользователи */
const users = ref<AdminUser[]>([])
const query = ref('')
const usersError = ref('')
const busyId = ref<number | null>(null)

/* Заявки */
const applications = ref<RegistrationApplication[]>([])
const applicationStatus = ref<ApplicationStatus | ''>('')
const applicationsError = ref('')
const busyApplicationId = ref<number | null>(null)

/* Создание учётной записи */
const createOpen = ref(false)
const createForm = reactive({
  login: '',
  email: '',
  role: 'USER' as UserRole,
  applicationId: null as number | null,
  confirmed: false
})
const createError = ref('')
const createBusy = ref(false)

/* Журнал */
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

async function loadApplications(): Promise<void> {
  applicationsError.value = ''
  try {
    applications.value = await adminApi.applications(applicationStatus.value || undefined)
  } catch (error) {
    applicationsError.value = messageOf(error, 'Не удалось загрузить заявки')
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

async function resendInvite(user: AdminUser): Promise<void> {
  busyId.value = user.id
  usersError.value = ''
  try {
    await adminApi.resendInvite(user.id)
    toasts.push(`Приглашение отправлено повторно на ${user.email}`, 'inbox')
    await loadAudit()
  } catch (error) {
    usersError.value = messageOf(error, 'Не удалось отправить приглашение')
  } finally {
    busyId.value = null
  }
}

/** Логин по умолчанию — начало адреса электронной почты. */
function suggestLogin(email: string): string {
  return email
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32)
}

function openCreate(application?: RegistrationApplication): void {
  createForm.email = application?.email ?? ''
  createForm.login = application ? suggestLogin(application.email) : ''
  createForm.role = 'USER'
  createForm.applicationId = application?.id ?? null
  createForm.confirmed = false
  createError.value = ''
  createOpen.value = true
}

async function submitCreate(): Promise<void> {
  createError.value = ''
  const login = createForm.login.trim().toLowerCase()
  const email = createForm.email.trim().toLowerCase()
  if (!LOGIN_RE.test(login)) {
    createError.value = 'Логин: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание'
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    createError.value = 'Укажите корректный адрес электронной почты'
    return
  }
  if (!createForm.confirmed) {
    createError.value = 'Подтвердите, что проверили адрес электронной почты получателя'
    return
  }

  createBusy.value = true
  try {
    await adminApi.createUser({
      login,
      email,
      role: createForm.role,
      applicationId: createForm.applicationId ?? undefined
    })
    toasts.push(`Учётная запись ${login} создана, приглашение отправлено`, 'inbox')
    createOpen.value = false
    await Promise.all([loadUsers(), loadApplications(), loadAudit()])
  } catch (error) {
    createError.value = messageOf(error, 'Не удалось создать учётную запись')
  } finally {
    createBusy.value = false
  }
}

async function rejectApplication(application: RegistrationApplication): Promise<void> {
  busyApplicationId.value = application.id
  applicationsError.value = ''
  try {
    await adminApi.rejectApplication(application.id)
    toasts.push(`Заявка ${application.email} отклонена`, 'info')
    await Promise.all([loadApplications(), loadAudit()])
  } catch (error) {
    applicationsError.value = messageOf(error, 'Не удалось отклонить заявку')
    await loadApplications()
  } finally {
    busyApplicationId.value = null
  }
}

async function deleteApplication(application: RegistrationApplication): Promise<void> {
  busyApplicationId.value = application.id
  applicationsError.value = ''
  try {
    await adminApi.deleteApplication(application.id)
    toasts.push(`Заявка ${application.email} удалена`, 'info')
    await loadAudit()
  } catch (error) {
    applicationsError.value = messageOf(error, 'Не удалось удалить заявку')
  } finally {
    busyApplicationId.value = null
    await loadApplications()
  }
}

onMounted(() => {
  void loadUsers()
  void loadApplications()
  void loadAudit()
})
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <span class="eyebrow">Администрирование</span>
        <h1 class="page-head__title">Заявки, пользователи и журнал</h1>
        <p class="page-head__desc">
          Учётные записи создаёт администратор: по заявке или без неё. Пользователь получает приглашение и сам задаёт
          пароль. Изменение чужих проектов и расчётов недоступно.
        </p>
      </div>
      <div class="page-head__actions">
        <button class="btn btn-primary" type="button" @click="openCreate()">
          <AppIcon name="plus" />Создать учётную запись
        </button>
      </div>
    </div>

    <!-- ============================== Заявки ============================== -->
    <section class="card">
      <div class="card-head">
        <div>
          <h2 class="card-title">Заявки на доступ</h2>
          <div class="card-subtitle">После обработки текст заявки удаляется.</div>
        </div>
        <div class="chart-card__controls">
          <select v-model="applicationStatus" class="select" aria-label="Фильтр по статусу" @change="loadApplications">
            <option value="">Все заявки</option>
            <option value="NEW">Новые</option>
            <option value="APPROVED">Одобренные</option>
            <option value="REJECTED">Отклонённые</option>
          </select>
          <button class="btn btn-secondary btn-sm" type="button" @click="loadApplications">Обновить</button>
        </div>
      </div>
      <div class="card-body">
        <div v-if="applicationsError" class="alert alert-bad" role="alert">
          <AppIcon name="alert" :size="18" />
          <div>{{ applicationsError }}</div>
        </div>

        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col" class="num-cell">№</th>
                <th scope="col">Электронная почта</th>
                <th scope="col">Текст заявки</th>
                <th scope="col">Статус</th>
                <th scope="col">Подана</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="application in applications" :key="application.id">
                <td class="num-cell mono">{{ application.id }}</td>
                <td class="cell-main">{{ application.email }}</td>
                <td class="wrap-cell">
                  <div class="application-text">{{ application.message ?? '—' }}</div>
                </td>
                <td>
                  <span class="chip" :class="{ 'chip-sand': application.status === 'REJECTED' }">
                    {{ APPLICATION_STATUS_LABELS[application.status] }}
                  </span>
                </td>
                <td>{{ dateTime(application.createdAt) }}</td>
                <td class="num-cell">
                  <div class="row-actions">
                    <button
                      v-if="application.status === 'NEW'"
                      class="btn btn-primary btn-sm"
                      type="button"
                      :disabled="busyApplicationId === application.id"
                      @click="openCreate(application)"
                    >
                      Создать учётную запись
                    </button>
                    <button
                      v-if="application.status === 'NEW'"
                      class="btn btn-ghost btn-sm"
                      type="button"
                      :disabled="busyApplicationId === application.id"
                      @click="rejectApplication(application)"
                    >
                      Отклонить
                    </button>
                    <button
                      class="btn btn-ghost btn-sm"
                      type="button"
                      :disabled="busyApplicationId === application.id"
                      @click="deleteApplication(application)"
                    >
                      Удалить
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!applications.length && !applicationsError" class="note">Заявок нет.</p>
      </div>
    </section>

    <!-- ============================== Пользователи ============================== -->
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
                  <div class="row-actions">
                    <button
                      v-if="user.status === 'PENDING_EMAIL'"
                      class="btn btn-ghost btn-sm"
                      type="button"
                      :disabled="busyId === user.id"
                      @click="resendInvite(user)"
                    >
                      Приглашение повторно
                    </button>
                    <button
                      v-if="user.login !== auth.user?.login"
                      class="btn btn-ghost btn-sm"
                      type="button"
                      :disabled="busyId === user.id"
                      @click="toggleBlock(user)"
                    >
                      {{ user.status === 'BLOCKED' ? 'Разблокировать' : 'Заблокировать' }}
                    </button>
                    <span v-if="user.login === auth.user?.login" class="muted">это вы</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!users.length && !usersError" class="note">Пользователи не найдены.</p>
      </div>
    </section>

    <!-- ============================== Журнал ============================== -->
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

    <!-- ============================== Создание учётной записи ============================== -->
    <AppModal :open="createOpen" labelled-by="create-user-title" described-by="create-user-subtitle" @close="createOpen = false">
      <div class="modal-head">
        <span class="eyebrow">Администрирование</span>
        <h2 id="create-user-title">Новая учётная запись</h2>
        <p id="create-user-subtitle">
          Пользователь получит письмо со ссылкой и сам задаст пароль. До активации вход невозможен.
        </p>
      </div>

      <form class="modal-form" novalidate @submit.prevent="submitCreate">
        <div class="field">
          <label class="field-label" for="create-user-login">Логин</label>
          <input
            v-model="createForm.login"
            class="input"
            id="create-user-login"
            type="text"
            autocomplete="off"
            placeholder="engineer"
            required
          />
        </div>
        <div class="field">
          <label class="field-label" for="create-user-email">Электронная почта</label>
          <input
            v-model="createForm.email"
            class="input"
            id="create-user-email"
            type="email"
            autocomplete="off"
            :readonly="createForm.applicationId !== null"
            required
          />
          <div v-if="createForm.applicationId !== null" class="field-hint">Адрес берётся из заявки.</div>
        </div>
        <div class="field">
          <label class="field-label" for="create-user-role">Роль</label>
          <select v-model="createForm.role" class="select" id="create-user-role">
            <option value="USER">Пользователь</option>
            <option value="ADMIN">Администратор</option>
          </select>
        </div>
        <label class="checkbox">
          <input v-model="createForm.confirmed" type="checkbox" id="create-user-confirmed" />
          <span>
            Я проверил адрес электронной почты: приглашение получает именно тот, кто подавал заявку. Ошибка в адресе
            даёт доступ постороннему лицу.
          </span>
        </label>
        <div v-if="createError" class="field-error" role="alert">{{ createError }}</div>
        <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="createBusy">
          Создать и отправить приглашение
        </button>
      </form>
    </AppModal>
  </div>
</template>

<style scoped>
.application-text {
  max-width: 420px;
  max-height: 140px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: var(--fs-sm);
}

.row-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
</style>
