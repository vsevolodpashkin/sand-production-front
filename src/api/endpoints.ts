/**
 * Прикладные эндпоинты REST API (префикс `/api/v1`).
 */

import { request } from '@/api/client'
import type {
  AuthResponse,
  AuthUser,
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
 * Авторизация. В текущей спецификации этих эндпоинтов нет — они работают
 * только с моками (см. docs/missing-rest-methods.md).
 */
export const authApi = {
  login: (login: string, password: string) =>
    request<AuthResponse>(`${API}/auth/login`, { method: 'POST', body: { login, password } }),
  register: (login: string, password: string) =>
    request<AuthResponse>(`${API}/auth/register`, { method: 'POST', body: { login, password } }),
  me: () => request<AuthUser>(`${API}/auth/me`),
  logout: () => request<void>(`${API}/auth/logout`, { method: 'POST' })
}
