/**
 * Прикладные эндпоинты REST API (префикс `/api/v1`).
 */

import { request } from '@/api/client'
import type {
  AdminUser,
  ApplicationRequest,
  ApplicationStatus,
  AuditAction,
  AuditEvent,
  AuthSessionInfo,
  AuthUser,
  CreateUserRequest,
  CreateWellRequest,
  FailureCalculateRequest,
  FailureCalculation,
  FailureParams,
  FailureParamsRequest,
  FailureSnapshot,
  FiltrationCalculateRequest,
  FiltrationCalculation,
  FiltrationParams,
  FiltrationParamsRequest,
  FiltrationSnapshot,
  IntegratedRun,
  IntegratedSnapshot,
  MessageResponse,
  RegistrationApplication,
  UpdateUserRequest,
  Well,
  WellboreFillingParams
} from '@/api/types'

const API = '/api/v1'

export const wellsApi = {
  list: () => request<Well[]>(`${API}/wells`),
  get: (id: number) => request<Well>(`${API}/wells/${id}`),
  create: (body: CreateWellRequest) => request<Well>(`${API}/wells`, { method: 'POST', body }),
  remove: (id: number) => request<void>(`${API}/wells/${id}`, { method: 'DELETE' })
}

export const filtrationApi = {
  /** `wellId` — расширение: backend его игнорирует, клиент фильтрует список сам. */
  listParams: () => request<FiltrationParams[]>(`${API}/filtration/params`),
  getParams: (id: number) => request<FiltrationParams>(`${API}/filtration/params/${id}`),
  createParams: (body: FiltrationParamsRequest) =>
    request<FiltrationParams>(`${API}/filtration/params`, { method: 'POST', body }),

  listCalculations: () => request<FiltrationCalculation[]>(`${API}/filtration/calculate`),
  getCalculation: (id: number) => request<FiltrationCalculation>(`${API}/filtration/calculate/${id}`),
  submit: (body: FiltrationCalculateRequest) =>
    request<FiltrationCalculation>(`${API}/filtration/calculate`, { method: 'POST', body }),
  listSnapshots: (id: number) => request<FiltrationSnapshot[]>(`${API}/filtration/calculate/${id}/snapshots`)
}

export const integratedApi = {
  listRuns: () => request<IntegratedRun[]>(`${API}/integrated/calculate`),
  getRun: (id: number) => request<IntegratedRun>(`${API}/integrated/calculate/${id}`),
  listSnapshots: (id: number) => request<IntegratedSnapshot[]>(`${API}/integrated/calculate/${id}/snapshots`)
}

export const wellboreApi = {
  listParams: () => request<WellboreFillingParams[]>(`${API}/wellbore-filling/params`),
  getParams: (id: number) => request<WellboreFillingParams>(`${API}/wellbore-filling/params/${id}`)
}

export const failureApi = {
  listParams: () => request<FailureParams[]>(`${API}/failure/params`),
  getParams: (id: number) => request<FailureParams>(`${API}/failure/params/${id}`),
  createParams: (body: FailureParamsRequest) =>
    request<FailureParams>(`${API}/failure/params`, { method: 'POST', body }),

  listCalculations: () => request<FailureCalculation[]>(`${API}/failure/calculate`),
  getCalculation: (id: number) => request<FailureCalculation>(`${API}/failure/calculate/${id}`),
  submit: (body: FailureCalculateRequest) =>
    request<FailureCalculation>(`${API}/failure/calculate`, { method: 'POST', body }),
  listSnapshots: (id: number) => request<FailureSnapshot[]>(`${API}/failure/calculate/${id}/snapshots`)
}

/**
 * Авторизация. Токены передаются в HttpOnly-cookie и в теле ответов отсутствуют.
 */
export const authApi = {
  /** Текущий пользователь; `401` без входа. Первый запрос приложения — он же выдаёт CSRF-токен. */
  me: () => request<AuthUser>(`${API}/auth/me`),
  login: (login: string, password: string) =>
    request<AuthUser>(`${API}/auth/login`, { method: 'POST', body: { login, password } }),
  /** Заявка на получение доступа: email и текст в свободной форме. */
  submitApplication: (body: ApplicationRequest) =>
    request<MessageResponse>(`${API}/auth/applications`, { method: 'POST', body }),
  /** Установка пароля и активация учётной записи по ссылке-приглашению. */
  activate: (token: string, password: string, consentAccepted: boolean, policyVersion?: string) =>
    request<void>(`${API}/auth/activate`, { method: 'POST', body: { token, password, consentAccepted, policyVersion } }),
  refresh: () => request<AuthUser>(`${API}/auth/refresh`, { method: 'POST' }),
  logout: () => request<void>(`${API}/auth/logout`, { method: 'POST' }),
  logoutAll: () => request<void>(`${API}/auth/logout-all`, { method: 'POST' }),
  forgotPassword: (email: string) =>
    request<MessageResponse>(`${API}/auth/forgot-password`, { method: 'POST', body: { email } }),
  resetPassword: (token: string, password: string) =>
    request<void>(`${API}/auth/reset-password`, { method: 'POST', body: { token, password } }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>(`${API}/auth/change-password`, { method: 'POST', body: { currentPassword, newPassword } }),
  sessions: () => request<AuthSessionInfo[]>(`${API}/auth/sessions`),
  revokeSession: (id: number) => request<void>(`${API}/auth/sessions/${id}`, { method: 'DELETE' }),
  deleteAccount: (password: string) => request<void>(`${API}/auth/me`, { method: 'DELETE', body: { password } })
}

/** Административные операции (роль ADMIN). */
export const adminApi = {
  users: (query?: string) => request<AdminUser[]>(`${API}/admin/users`, { query: { query } }),
  /** Создание учётной записи (по заявке или без неё) с отправкой приглашения. */
  createUser: (body: CreateUserRequest) => request<AdminUser>(`${API}/admin/users`, { method: 'POST', body }),
  updateUser: (id: number, body: UpdateUserRequest) =>
    request<AdminUser>(`${API}/admin/users/${id}`, { method: 'PATCH', body }),
  /** Повторная отправка приглашения неактивированной учётной записи. */
  resendInvite: (id: number) => request<void>(`${API}/admin/users/${id}/invite`, { method: 'POST' }),
  applications: (status?: ApplicationStatus) =>
    request<RegistrationApplication[]>(`${API}/admin/applications`, { query: { status } }),
  rejectApplication: (id: number) =>
    request<RegistrationApplication>(`${API}/admin/applications/${id}/reject`, { method: 'POST' }),
  deleteApplication: (id: number) => request<void>(`${API}/admin/applications/${id}`, { method: 'DELETE' }),
  audit: (params: { userId?: number; action?: AuditAction; limit?: number } = {}) =>
    request<AuditEvent[]>(`${API}/admin/audit`, { query: { ...params } })
}
