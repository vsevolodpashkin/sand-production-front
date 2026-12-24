/**
 * Данные личного кабинета: проекты (скважины), наборы начальных данных и расчёты.
 *
 * Источник — REST API. Пока backend не связывает наборы и расчёты со скважиной,
 * привязка берётся из локального хранилища (stores/links.ts).
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { ApiRequestError } from '@/api/client'
import { filtrationApi, integratedApi, wellboreApi, wellsApi } from '@/api/endpoints'
import type {
  DbfMethod,
  FiltrationCalculation,
  FiltrationParams,
  FiltrationSnapshot,
  IntegratedRun,
  Well,
  WellboreFillingParams
} from '@/api/types'
import {
  cloneParamsFields,
  toFiltrationResult,
  toFiltrationRun,
  toIntegratedResult,
  toIntegratedRun,
  toProject,
  type FiltrationResult,
  type IntegratedResult,
  type ParamsSet,
  type Project,
  type ProjectRun
} from '@/domain/models'
import { useLinksStore } from '@/stores/links'

const POLL_INTERVAL_MS = 2000

function messageOf(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message
  if (error instanceof Error) return error.message
  return 'Неизвестная ошибка'
}

function byCreatedDesc<T extends { createdAt: string; id: number }>(a: T, b: T): number {
  const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  return diff !== 0 ? diff : b.id - a.id
}

export const useProjectsStore = defineStore('projects', () => {
  const links = useLinksStore()

  const wells = ref<Well[]>([])
  const params = ref<FiltrationParams[]>([])
  const filtrationCalcs = ref<FiltrationCalculation[]>([])
  const integratedRuns = ref<IntegratedRun[]>([])
  const snapshots = ref<Record<number, FiltrationSnapshot[]>>({})
  const wellboreParams = ref<Record<number, WellboreFillingParams>>({})

  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)

  let pollTimer: ReturnType<typeof setInterval> | null = null
  const pendingSnapshots = new Map<number, Promise<FiltrationSnapshot[]>>()

  /* ------------------------------------------------------------------ */
  /* Производные данные                                                  */
  /* ------------------------------------------------------------------ */

  const projects = computed<Project[]>(() => wells.value.map(toProject))

  const paramsIndex = computed(() => new Map(params.value.map((p) => [p.id, p])))

  const runs = computed<ProjectRun[]>(() => {
    const list: ProjectRun[] = []
    for (const calc of filtrationCalcs.value) {
      const run = toFiltrationRun(calc, paramsIndex.value.get(calc.paramsId))
      run.wellId = links.wellIdOf('filtration', calc.id, calc.wellId)
      list.push(run)
    }
    for (const item of integratedRuns.value) {
      const run = toIntegratedRun(item, paramsIndex.value.get(item.filtrationParamsId))
      run.wellId = links.wellIdOf('integrated', item.id, item.wellId)
      list.push(run)
    }
    return list.sort(byCreatedDesc)
  })

  /** Отдаёт ли API привязку сущностей к скважине (расширение `wellId`). */
  const apiProvidesWellLink = computed(
    () =>
      params.value.some((p) => p.wellId != null) ||
      filtrationCalcs.value.some((c) => c.wellId != null) ||
      integratedRuns.value.some((r) => r.wellId != null)
  )

  /** Есть ли расчёты и наборы, не привязанные ни к одному проекту. */
  const unassignedCount = computed(
    () => params.value.filter((p) => links.wellIdOf('params', p.id, p.wellId) === null).length +
      runs.value.filter((r) => r.wellId === null).length
  )

  function projectById(id: number): Project | undefined {
    return projects.value.find((p) => p.id === id)
  }

  function paramsById(id: number): ParamsSet | undefined {
    return paramsIndex.value.get(id)
  }

  function paramsOf(wellId: number): ParamsSet[] {
    return params.value
      .filter((p) => links.wellIdOf('params', p.id, p.wellId) === wellId)
      .sort(byCreatedDesc)
  }

  function runsOf(wellId: number): ProjectRun[] {
    return runs.value.filter((r) => r.wellId === wellId)
  }

  function runById(wellId: number, runId: number): ProjectRun | undefined {
    const matches = runs.value.filter((r) => r.wellId === wellId && r.id === runId)
    if (matches.length <= 1) return matches[0]
    const kind = projectById(wellId)?.kind
    return matches.find((r) => r.type === (kind === 'series' ? 'integrated' : 'filtration')) ?? matches[0]
  }

  function resultOf(run: ProjectRun): FiltrationResult | IntegratedResult | null {
    if (run.status !== 'COMPLETED') return null
    if (run.type === 'filtration' && run.filtration) {
      return toFiltrationResult(run.filtration, snapshots.value[run.id] ?? null)
    }
    if (run.type === 'integrated' && run.integrated) {
      return toIntegratedResult(run.integrated, wellboreParams.value[run.integrated.wellboreParamsId])
    }
    return null
  }

  function resultIsFiltration(result: FiltrationResult | IntegratedResult | null): result is FiltrationResult {
    return result !== null && 'snapshots' in result
  }

  /* ------------------------------------------------------------------ */
  /* Загрузка                                                            */
  /* ------------------------------------------------------------------ */

  async function loadAll(force = false): Promise<void> {
    if (loaded.value && !force) return
    loading.value = true
    error.value = null
    try {
      const [wellList, paramList, calcList, integratedList] = await Promise.all([
        wellsApi.list(),
        filtrationApi.listParams(),
        filtrationApi.listCalculations(),
        integratedApi.listRuns()
      ])
      wells.value = wellList
      params.value = paramList
      filtrationCalcs.value = calcList
      integratedRuns.value = integratedList
      loaded.value = true
      syncPolling()
    } catch (e) {
      error.value = messageOf(e)
    } finally {
      loading.value = false
    }
  }

  function upsertFiltration(calc: FiltrationCalculation): void {
    const index = filtrationCalcs.value.findIndex((c) => c.id === calc.id)
    if (index >= 0) filtrationCalcs.value[index] = calc
    else filtrationCalcs.value.unshift(calc)
  }

  /** Опрос статусов расчётов, пока есть незавершённые. */
  function syncPolling(): void {
    const pending = filtrationCalcs.value.some((c) => c.status === 'PENDING' || c.status === 'RUNNING')
    if (pending && !pollTimer) {
      pollTimer = setInterval(() => void poll(), POLL_INTERVAL_MS)
    } else if (!pending && pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  async function poll(): Promise<void> {
    const ids = filtrationCalcs.value
      .filter((c) => c.status === 'PENDING' || c.status === 'RUNNING')
      .map((c) => c.id)
    if (!ids.length) {
      syncPolling()
      return
    }
    await Promise.all(
      ids.map(async (id) => {
        try {
          upsertFiltration(await filtrationApi.getCalculation(id))
        } catch {
          /* оставляем прежний статус — следующий цикл повторит запрос */
        }
      })
    )
    syncPolling()
  }

  async function loadSnapshots(calcId: number): Promise<FiltrationSnapshot[]> {
    const cached = snapshots.value[calcId]
    if (cached) return cached
    let pending = pendingSnapshots.get(calcId)
    if (!pending) {
      pending = filtrationApi
        .listSnapshots(calcId)
        .then((list) => {
          snapshots.value = { ...snapshots.value, [calcId]: list }
          pendingSnapshots.delete(calcId)
          return list
        })
        .catch((e) => {
          pendingSnapshots.delete(calcId)
          throw e
        })
      pendingSnapshots.set(calcId, pending)
    }
    return pending
  }

  async function loadWellboreParams(id: number): Promise<WellboreFillingParams | undefined> {
    const cached = wellboreParams.value[id]
    if (cached) return cached
    const found = await wellboreApi.getParams(id)
    wellboreParams.value = { ...wellboreParams.value, [id]: found }
    return found
  }

  /** Догружает данные, нужные для отображения результатов расчёта. */
  async function ensureRunData(run: ProjectRun): Promise<void> {
    try {
      if (run.type === 'filtration') {
        if (run.status === 'COMPLETED') await loadSnapshots(run.id)
      } else if (run.integrated) {
        await loadWellboreParams(run.integrated.wellboreParamsId)
      }
    } catch (e) {
      error.value = messageOf(e)
    }
  }

  /* ------------------------------------------------------------------ */
  /* Изменение данных                                                    */
  /* ------------------------------------------------------------------ */

  /** Эталонный набор (Main.xls) — шаблон для новых проектов. */
  function referenceParams(): ParamsSet | undefined {
    return params.value.find((p) => /эталон/i.test(p.name) && !p.cakeEnabled) ?? params.value[0]
  }

  async function createProject(input: {
    name: string
    field: string
    description?: string
    withReference: boolean
  }): Promise<Project> {
    const well = await wellsApi.create({
      name: input.name,
      field: input.field,
      description: input.description,
      kind: 'filtration'
    })
    wells.value.push(well)

    const template = input.withReference ? referenceParams() : undefined
    if (template) {
      const created = await filtrationApi.createParams({
        ...cloneParamsFields(template, `${input.name} — эталон Main.xls`),
        wellId: well.id
      })
      links.link('params', created.id, well.id)
      params.value.unshift(created)
    }
    return toProject(well)
  }

  async function submitRun(wellId: number, paramsId: number, method: DbfMethod): Promise<ProjectRun> {
    const calc = await filtrationApi.submit({ paramsId, method, wellId })
    links.link('filtration', calc.id, wellId)
    upsertFiltration(calc)
    syncPolling()
    const run = runs.value.find((r) => r.type === 'filtration' && r.id === calc.id)
    if (!run) throw new Error('Расчёт создан, но не найден в списке')
    return run
  }

  function reset(): void {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    wells.value = []
    params.value = []
    filtrationCalcs.value = []
    integratedRuns.value = []
    snapshots.value = {}
    wellboreParams.value = {}
    loaded.value = false
    error.value = null
  }

  return {
    wells,
    params,
    filtrationCalcs,
    integratedRuns,
    snapshots,
    wellboreParams,
    loading,
    loaded,
    error,
    projects,
    runs,
    apiProvidesWellLink,
    unassignedCount,
    projectById,
    paramsById,
    paramsOf,
    runsOf,
    runById,
    resultOf,
    resultIsFiltration,
    loadAll,
    loadSnapshots,
    loadWellboreParams,
    ensureRunData,
    createProject,
    submitRun,
    reset
  }
})
