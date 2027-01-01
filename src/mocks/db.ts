/**
 * Состояние мок-сервера: копия фикстур в памяти вкладки.
 * Изменения (новые скважины, наборы, расчёты) живут до перезагрузки страницы.
 */

import fixtures from '@/mocks/fixtures.json'
import type {
  FailureCalculation,
  FailureParams,
  FailureSnapshot,
  FiltrationCalculation,
  FiltrationParams,
  FiltrationSnapshot,
  IntegratedRun,
  IntegratedSnapshot,
  UserRole,
  Well,
  WellboreFillingParams
} from '@/api/types'

export interface MockUser {
  login: string
  password: string
  email: string
  role: UserRole
  /** Неактивированная учётная запись, созданная администратором. */
  status?: 'ACTIVE' | 'PENDING_EMAIL'
}

export interface MockDb {
  wells: Well[]
  filtrationParams: FiltrationParams[]
  failureParams: FailureParams[]
  wellboreParams: WellboreFillingParams[]
  filtrationCalculations: FiltrationCalculation[]
  filtrationSnapshots: Record<string, FiltrationSnapshot[]>
  failureCalculations: FailureCalculation[]
  failureSnapshots: Record<string, FailureSnapshot[]>
  integratedRuns: IntegratedRun[]
  integratedSnapshots: Record<string, IntegratedSnapshot[]>
  users: MockUser[]
}

function seed(): MockDb {
  const raw = structuredClone(fixtures) as unknown as Omit<MockDb, 'users'>
  return {
    ...raw,
    // Расчёты геомеханики в фикстурах отсутствуют — создаются через интерфейс.
    failureCalculations: [],
    failureSnapshots: {},
    users: [{ login: 'engineer', password: 'engineer', email: 'engineer@example.com', role: 'USER' }]
  }
}

export const db: MockDb = seed()

/** Сбросить состояние к исходным фикстурам. */
export function resetDb(): void {
  const fresh = seed()
  db.wells = fresh.wells
  db.filtrationParams = fresh.filtrationParams
  db.failureParams = fresh.failureParams
  db.wellboreParams = fresh.wellboreParams
  db.filtrationCalculations = fresh.filtrationCalculations
  db.filtrationSnapshots = fresh.filtrationSnapshots
  db.failureCalculations = fresh.failureCalculations
  db.failureSnapshots = fresh.failureSnapshots
  db.integratedRuns = fresh.integratedRuns
  db.integratedSnapshots = fresh.integratedSnapshots
  db.users = fresh.users
}

export function nextId(list: Array<{ id: number }>): number {
  return list.reduce((max, item) => Math.max(max, item.id), 0) + 1
}

/** Порядок списков на сервере: `createdAt DESC, id DESC`. */
export function byCreatedDesc<T extends { createdAt: string; id: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    return diff !== 0 ? diff : b.id - a.id
  })
}
