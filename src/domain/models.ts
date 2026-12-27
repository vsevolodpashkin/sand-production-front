/**
 * Прикладные модели интерфейса и адаптеры DTO → модель.
 *
 * В интерфейсе «проект» — это скважина (`Well`), «набор начальных данных» —
 * `FiltrationParams`, «расчёт» — расчёт фильтрации либо интегрированный расчёт.
 */

import type {
  CalculationStatus,
  DbfMethod,
  FailureCalculation,
  FailureParams,
  FailureSnapshot,
  FiltrationCalculation,
  FiltrationParams,
  FiltrationSnapshot,
  IntegratedOutcome,
  IntegratedRun,
  ParticleType,
  ProjectKind,
  Well,
  WellboreFillingParams
} from '@/api/types'

/* ---------------------------------------------------------------------- */
/* Проект                                                                  */
/* ---------------------------------------------------------------------- */

export interface Project {
  id: number
  name: string
  field: string
  description: string
  kind: ProjectKind
  createdAt: string
  updatedAt: string
}

export function toProject(well: Well): Project {
  return {
    id: well.id,
    name: well.name,
    field: well.field,
    description: well.description || `Скважина · ${well.field}`,
    kind: well.kind === 'series' ? 'series' : 'filtration',
    createdAt: well.createdAt,
    updatedAt: well.updatedAt || well.createdAt
  }
}

/* ---------------------------------------------------------------------- */
/* Наборы начальных данных                                                 */
/* ---------------------------------------------------------------------- */

export type ParamsSet = FiltrationParams

/**
 * Медианный диаметр гравия d50, мкм: взвешенная медиана по долям типов частиц.
 * В API отдельного поля нет (см. docs/missing-rest-methods.md).
 */
export function d50Of(params: ParamsSet | null | undefined): number | null {
  const types = params?.particleTypes
  if (!types || !types.length) return null
  const sorted = [...types].sort((a, b) => a.diameterMicrometers - b.diameterMicrometers)
  const total = sorted.reduce((sum, t) => sum + t.initialConcentrationPercent, 0)
  if (!(total > 0)) return sorted[Math.floor(sorted.length / 2)].diameterMicrometers
  let acc = 0
  for (const t of sorted) {
    acc += t.initialConcentrationPercent
    if (acc >= total / 2) return t.diameterMicrometers
  }
  return sorted[sorted.length - 1].diameterMicrometers
}

/** Координаты ячеек фильтрации, мм (от лица фильтра или радиус). */
export function cellsOf(params: ParamsSet | null | undefined, method: DbfMethod | null): number[] {
  const filtrationSteps = params?.filtrationSteps ?? 10
  const layerThickness = params?.layerThicknessMeters ?? 0.05
  const faceRadius = params?.faceRadiusMm ?? 100
  const n = filtrationSteps + 1
  const step = (layerThickness / filtrationSteps) * 1000
  const r0 = method === 'RADIAL' ? faceRadius : 0
  const out: number[] = []
  for (let j = 0; j < n; j++) out.push(r0 + j * step)
  return out
}

/* ---------------------------------------------------------------------- */
/* Расчёты                                                                 */
/* ---------------------------------------------------------------------- */

export type RunType = 'filtration' | 'integrated' | 'failure'

export interface FiltrationSnapshotView {
  time: number
  excluded: number
  dPore: number
  face: number
  c: number[]
  sigma: number[]
  porosity: number[]
}

export interface FiltrationResult {
  steps: number | null
  finalTime: number | null
  excludedParticleTypes: number | null
  meanPoreDiameter: number | null
  totalRetainedConcentration: number | null
  cakeThickness: number | null
  faceFlowFactor: number | null
  finalSigma: number[][] | null
  finalConcentration: number[][] | null
  snapshots: FiltrationSnapshotView[]
}

export interface IntegratedSettings {
  timeHorizonSeconds: number
  timeStepSeconds: number
  nwaTimeStepSeconds: number
  outputIntervalSeconds: number
}

export interface IntegratedResult {
  outcome: IntegratedOutcome | null
  filledPercent: number | null
  bedHeight: number | null
  wellboreHeight: number | null
  bedFillingTime: number | null
  sandMass: number | null
  failureStartTime: number | null
  failureRadius: number | null
  meanPoreDiameter: number | null
  settings: IntegratedSettings
}

export interface ProjectRun {
  id: number
  type: RunType
  wellId: number | null
  paramsId: number
  label: string
  status: CalculationStatus
  /** Постановка фильтрации; у расчёта геомеханики отсутствует. */
  method: DbfMethod | null
  cakeEnabled: boolean
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  wallClockSeconds: number | null
  progress: number
  errorMessage: string | null
  filtration: FiltrationCalculation | null
  integrated: IntegratedRun | null
  failure: FailureCalculation | null
}

function wallClock(startedAt: string | null, finishedAt: string | null): number | null {
  if (!startedAt || !finishedAt) return null
  const seconds = (new Date(finishedAt).getTime() - new Date(startedAt).getTime()) / 1000
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null
}

export function toFiltrationRun(calc: FiltrationCalculation, params: ParamsSet | undefined): ProjectRun {
  const cake = params?.cakeEnabled ?? false
  return {
    id: calc.id,
    type: 'filtration',
    wellId: calc.wellId ?? null,
    paramsId: calc.paramsId,
    label: `${calc.method}${cake ? ', корка' : ', без корки'}`,
    status: calc.status,
    method: calc.method,
    cakeEnabled: cake,
    createdAt: calc.createdAt,
    startedAt: calc.startedAt,
    finishedAt: calc.finishedAt,
    wallClockSeconds: wallClock(calc.startedAt, calc.finishedAt),
    progress: calc.progress ?? (calc.status === 'COMPLETED' ? 1 : 0),
    errorMessage: calc.errorMessage,
    filtration: calc,
    integrated: null,
    failure: null
  }
}

export function toIntegratedRun(run: IntegratedRun, params: ParamsSet | undefined): ProjectRun {
  const cake = params?.cakeEnabled ?? false
  const d50 = d50Of(params)
  return {
    id: run.id,
    type: 'integrated',
    wellId: run.wellId ?? null,
    paramsId: run.filtrationParamsId,
    label: d50 === null ? 'Интегрированный расчёт' : `d50 = ${round(d50, 4)} мкм`,
    status: run.status,
    method: run.method ?? 'LINEAR',
    cakeEnabled: cake,
    createdAt: run.createdAt,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    wallClockSeconds: wallClock(run.startedAt, run.finishedAt),
    progress: run.status === 'COMPLETED' ? 1 : 0,
    errorMessage: run.errorMessage,
    filtration: null,
    integrated: run,
    failure: null
  }
}

/* ---------------------------------------------------------------------- */
/* Геомеханика: разрушение ПЗП                                             */
/* ---------------------------------------------------------------------- */

export interface FailureResult {
  requestedEndTime: number
  timeStep: number
  /** Время начала разрушения t_start, с. */
  startTime: number | null
  /** Итоговый радиус зоны разрушения R, м. */
  finalRadius: number | null
  /** Массовая доля песка в продукте Q_s. */
  sandConcentration: number | null
  steps: number | null
  snapshots: FailureSnapshot[]
}

export function toFailureRun(calc: FailureCalculation, params: FailureParams | undefined): ProjectRun {
  return {
    id: calc.id,
    type: 'failure',
    wellId: calc.wellId ?? null,
    paramsId: calc.paramsId,
    label: params ? `${params.name} · до ${round(calc.requestedEndTime, 0)} с` : `до ${round(calc.requestedEndTime, 0)} с`,
    status: calc.status,
    method: null,
    cakeEnabled: false,
    createdAt: calc.createdAt,
    startedAt: calc.startedAt,
    finishedAt: calc.finishedAt,
    wallClockSeconds: wallClock(calc.startedAt, calc.finishedAt),
    progress: calc.status === 'COMPLETED' ? 1 : 0,
    errorMessage: calc.errorMessage,
    filtration: null,
    integrated: null,
    failure: calc
  }
}

export function toFailureResult(calc: FailureCalculation, snapshots: FailureSnapshot[] | null): FailureResult | null {
  if (calc.status !== 'COMPLETED') return null
  return {
    requestedEndTime: calc.requestedEndTime,
    timeStep: calc.timeStep,
    startTime: calc.startTime,
    finalRadius: calc.finalRadius,
    sandConcentration: calc.sandConcentration,
    steps: calc.steps,
    snapshots: snapshots ?? []
  }
}

function round(value: number, digits: number): number {
  const k = Math.pow(10, digits)
  return Math.round(value * k) / k
}

export function toSnapshotView(snapshot: FiltrationSnapshot): FiltrationSnapshotView {
  return {
    time: snapshot.timeSeconds,
    excluded: snapshot.excludedParticleTypes,
    dPore: snapshot.meanPoreDiameterMeters,
    // Концентрация на лице фильтра — значение в нулевой ячейке.
    face: snapshot.concentrationSum[0] ?? 0,
    c: snapshot.concentrationSum,
    sigma: snapshot.sigmaSum,
    porosity: snapshot.porosity
  }
}

export function toFiltrationResult(
  calc: FiltrationCalculation,
  snapshots: FiltrationSnapshot[] | null
): FiltrationResult | null {
  if (calc.status !== 'COMPLETED') return null
  return {
    steps: calc.stepsCompleted,
    finalTime: calc.finalTimeSeconds,
    excludedParticleTypes: calc.finalExcludedParticleTypes,
    meanPoreDiameter: calc.finalMeanPoreDiameterMeters,
    totalRetainedConcentration: calc.totalRetainedConcentration,
    cakeThickness: calc.cakeThickness ?? null,
    faceFlowFactor: calc.faceFlowFactor ?? null,
    finalSigma: calc.finalSigma,
    finalConcentration: calc.finalConcentration,
    snapshots: (snapshots ?? []).map(toSnapshotView)
  }
}

export function toIntegratedResult(
  run: IntegratedRun,
  wellbore: WellboreFillingParams | undefined
): IntegratedResult | null {
  if (run.status !== 'COMPLETED') return null
  const wellboreHeight = wellbore?.cylinderHeightMeters ?? null
  const bedHeight = run.finalBedHeight
  return {
    outcome: run.outcome,
    bedHeight,
    wellboreHeight,
    filledPercent:
      bedHeight !== null && wellboreHeight ? (bedHeight / wellboreHeight) * 100 : null,
    bedFillingTime: run.bedFillingTime,
    sandMass: run.totalSandMass,
    failureStartTime: run.failureStartTime,
    failureRadius: run.finalFailureRadius,
    meanPoreDiameter: run.finalMeanPoreDiameter,
    settings: {
      timeHorizonSeconds: run.timeHorizonSeconds,
      timeStepSeconds: run.timeStepSeconds,
      nwaTimeStepSeconds: run.nwaTimeStepSeconds,
      outputIntervalSeconds: run.outputIntervalSeconds
    }
  }
}

/** Статус проекта по его расчётам. */
export function projectStatus(runs: ProjectRun[]): 'NONE' | 'RUNNING' | 'FAILED' | 'COMPLETED' {
  if (!runs.length) return 'NONE'
  if (runs.some((r) => r.status === 'RUNNING' || r.status === 'PENDING')) return 'RUNNING'
  if (runs.some((r) => r.status === 'FAILED')) return 'FAILED'
  return 'COMPLETED'
}

export function completedRuns(runs: ProjectRun[]): ProjectRun[] {
  return runs.filter((r) => r.status === 'COMPLETED')
}

/** Копия набора параметров без идентификаторов — для создания нового набора. */
export function cloneParamsFields(params: FiltrationParams, name: string): Omit<FiltrationParams, 'id' | 'createdAt' | 'wellId'> {
  return {
    name,
    initialConcentrationC0: params.initialConcentrationC0,
    permeabilityDarcy: params.permeabilityDarcy,
    initialPorosity: params.initialPorosity,
    viscosityCp: params.viscosityCp,
    initialVelocityMPerS: params.initialVelocityMPerS,
    closePackingConcentration: params.closePackingConcentration,
    rockDensityKgM3: params.rockDensityKgM3,
    fluidDensityKgM3: params.fluidDensityKgM3,
    productionRateM3PerDay: params.productionRateM3PerDay,
    trappingLambdaPerM: params.trappingLambdaPerM,
    trappingBeta: params.trappingBeta,
    packingGamma: params.packingGamma,
    grainDiameterMicrometers: params.grainDiameterMicrometers,
    criticalConcentrationNumerator: params.criticalConcentrationNumerator,
    timeHorizonSeconds: params.timeHorizonSeconds,
    timeSteps: params.timeSteps,
    filtrationSteps: params.filtrationSteps,
    layerThicknessMeters: params.layerThicknessMeters,
    outputIntervalSeconds: params.outputIntervalSeconds,
    faceRadiusMm: params.faceRadiusMm,
    cakeEnabled: params.cakeEnabled,
    particleTypes: params.particleTypes.map((t): ParticleType => ({ ...t }))
  }
}
