#!/usr/bin/env node
/**
 * Генератор фикстур для моков и демо-блока лендинга.
 *
 * Источник — данные дизайн-макета `docs/design/assets/js/data.js` из репозитория
 * sand-production-v2 (результаты реальных расчётов ядра фильтрации и серии d50).
 * Скрипт переводит их в DTO из OpenAPI-спецификации, чтобы моки отвечали теми же
 * структурами, что и backend.
 *
 * Запуск:
 *   node scripts/generate-fixtures.mjs [путь-к-data.js]
 *   DESIGN_DATA=/path/to/data.js node scripts/generate-fixtures.mjs
 *
 * Результат:
 *   src/mocks/fixtures.json          — состояние мок-сервера (скважины, наборы, расчёты, срезы)
 *   src/constants/landing-demo.json  — данные демонстрационного блока лендинга
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

const source =
  process.argv[2] ||
  process.env.DESIGN_DATA ||
  '/home/vsevolod/IdeaProjects/sand-production-v2/docs/design/assets/js/data.js'

/** Месторождение (поле `field` скважины) для проектов макета. */
const FIELD_BY_PROJECT = {
  'ref-mainxls': 'Эталонный набор Main.xls',
  'series-cake': 'Серия d50 гравия',
  'series-legacy': 'Серия d50 гравия',
  'long-7d': 'Эталонный набор Main.xls',
  'demo-well': 'Месторождение А',
  'd50-800': 'Серия d50 гравия'
}

/** Скважина, к которой привязаны эталонные наборы разрушения ПЗП и забоя. */
const REFERENCE_WELL_ID = null

const raw = readFileSync(source, 'utf8')
const data = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))

/** Добавляет секунды к ISO-дате. */
function addSeconds(iso, seconds) {
  if (!iso || seconds === null || seconds === undefined) return iso ?? null
  return new Date(new Date(iso).getTime() + seconds * 1000).toISOString()
}

const wells = []
const filtrationParams = []
const filtrationCalculations = []
const filtrationSnapshots = {}
const integratedRuns = []

let paramsSeq = 0
let failureSeq = 0
let wellboreSeq = 0

/** Набор разрушения ПЗП (эталонный, общий для интегрированных расчётов). */
function referenceFailureParams(createdAt) {
  return {
    id: ++failureSeq,
    name: 'Эталон Main.xls — разрушение ПЗП',
    youngsModulusGPa: 12.5,
    poissonRatio: 0.3,
    ucsMPa: 2.5,
    frictionAngleDeg: 30,
    dilatancyAngleDeg: 10,
    initialStressMPa: 20,
    reservoirPressureAtm: 200,
    viscosityCp: 1.6,
    totalCompressibilityPerMPa: 0.0005,
    wellRadiusMm: 100,
    drainageRadiusM: 500,
    fluidRateM3PerDay: 5,
    fluidRateDivisor: 2,
    permeabilityDarcy: 300,
    porosity: 0.35,
    createdAt
  }
}

/** Набор заполнения забоя: высота забоя 10 м, как в расчётах серии d50. */
function referenceWellboreParams(createdAt) {
  return {
    id: ++wellboreSeq,
    name: 'Эталон Main.xls — забой',
    cylinderRadiusMm: 100,
    cylinderHeightMeters: 10,
    flowRateM3PerDay: 5,
    sandMassFraction: 0.0004,
    particleDiameterMicrometers: 27,
    particleDensityKgM3: 2800,
    fluidDensityKgM3: 900,
    fluidViscosityCp: 1.6,
    bedPorosity: 0.35,
    createdAt
  }
}

data.projects.forEach((project, index) => {
  const wellId = index + 1
  wells.push({
    id: wellId,
    name: project.name,
    field: FIELD_BY_PROJECT[project.id] ?? 'Месторождение А',
    status: 'ACTIVE',
    createdAt: new Date(project.updatedAt).toISOString(),
    // Расширения, которых пока нет в API (см. docs/missing-rest-methods.md)
    updatedAt: new Date(project.updatedAt).toISOString(),
    description: project.description,
    kind: project.kind
  })

  const paramsIdByDesignId = new Map()
  for (const set of project.paramsSets) {
    const id = ++paramsSeq
    paramsIdByDesignId.set(set.id, id)
    filtrationParams.push({
      id,
      wellId,
      name: set.fields.name,
      initialConcentrationC0: set.fields.initialConcentrationC0,
      permeabilityDarcy: set.fields.permeabilityDarcy,
      initialPorosity: set.fields.initialPorosity,
      viscosityCp: set.fields.viscosityCp,
      initialVelocityMPerS: set.fields.initialVelocityMPerS,
      closePackingConcentration: set.fields.closePackingConcentration,
      rockDensityKgM3: set.fields.rockDensityKgM3,
      fluidDensityKgM3: set.fields.fluidDensityKgM3,
      productionRateM3PerDay: set.fields.productionRateM3PerDay,
      trappingLambdaPerM: set.fields.trappingLambdaPerM,
      trappingBeta: set.fields.trappingBeta,
      packingGamma: set.fields.packingGamma,
      grainDiameterMicrometers: set.fields.grainDiameterMicrometers,
      criticalConcentrationNumerator: set.fields.criticalConcentrationNumerator,
      timeHorizonSeconds: set.fields.timeHorizonSeconds,
      timeSteps: set.fields.timeSteps,
      filtrationSteps: set.fields.filtrationSteps,
      layerThicknessMeters: set.fields.layerThicknessMeters,
      outputIntervalSeconds: set.fields.outputIntervalSeconds,
      faceRadiusMm: set.fields.faceRadiusMm,
      cakeEnabled: set.fields.cakeEnabled,
      particleTypes: set.fields.particleTypes,
      createdAt: new Date(project.updatedAt).toISOString()
    })
  }

  for (const run of project.runs) {
    const paramsId = paramsIdByDesignId.get(run.paramsId)
    if (!paramsId) throw new Error(`Не найден набор ${run.paramsId} для расчёта #${run.id}`)
    const createdAt = new Date(run.createdAt).toISOString()
    const startedAt = run.startedAt ? new Date(run.startedAt).toISOString() : null
    const finishedAt =
      run.finishedAt && run.wallClockSeconds
        ? addSeconds(startedAt ?? createdAt, run.wallClockSeconds)
        : run.finishedAt
          ? new Date(run.finishedAt).toISOString()
          : null

    if (run.type === 'integrated') {
      const settings = run.settings ?? {}
      const result = run.result ?? {}
      integratedRuns.push({
        id: run.id,
        wellId,
        nwaParamsId: 1,
        filtrationParamsId: paramsId,
        wellboreParamsId: 1,
        status: run.status,
        timeHorizonSeconds: settings.timeHorizonSeconds ?? 86400,
        timeStepSeconds: settings.timeStepSeconds ?? 60,
        nwaTimeStepSeconds: settings.nwaTimeStepSeconds ?? 0.1,
        outputIntervalSeconds: settings.outputIntervalSeconds ?? 3600,
        failureStartTime: result.failureStartTime ?? null,
        finalFailureRadius: result.failureRadius ?? null,
        finalFailureSandConcentration: null,
        finalMeanPoreDiameter: result.meanPoreDiameter ?? null,
        bedFillingTime: result.bedFillingTime ?? null,
        finalBedHeight: result.bedHeight ?? null,
        totalSandMass: result.sandMass ?? null,
        outcome: result.outcome ?? null,
        errorMessage: run.errorMessage ?? null,
        createdAt,
        startedAt,
        finishedAt,
        // Расширения, которых пока нет в API
        method: run.method
      })
      continue
    }

    const result = run.result ?? {}
    filtrationCalculations.push({
      id: run.id,
      wellId,
      paramsId,
      status: run.status,
      method: run.method,
      stepsCompleted: result.steps ?? null,
      finalTimeSeconds: result.finalTime ?? null,
      finalMeanPoreDiameterMeters: result.meanPoreDiameter ?? null,
      finalExcludedParticleTypes: result.excludedParticleTypes ?? null,
      totalRetainedConcentration: result.totalRetainedConcentration ?? null,
      finalSigma: result.finalSigma ?? null,
      finalConcentration: result.finalConcentration ?? null,
      errorMessage: run.errorMessage ?? null,
      createdAt,
      startedAt,
      finishedAt,
      // Расширения, которых пока нет в API
      progress: run.progress ?? (run.status === 'COMPLETED' ? 1 : 0),
      cakeThickness: result.cakeThickness ?? null,
      faceFlowFactor: result.faceFlowFactor ?? null
    })

    if (result.snapshots) {
      filtrationSnapshots[run.id] = result.snapshots.map((s) => ({
        timeSeconds: s.time,
        excludedParticleTypes: s.excluded,
        meanPoreDiameterMeters: s.dPore,
        concentrationSum: s.c,
        sigmaSum: s.sigma,
        porosity: s.porosity
      }))
    }
  }
})

const createdAt = wells[0]?.createdAt ?? new Date().toISOString()
const failureParams = [referenceFailureParams(createdAt)]
const wellboreParams = [referenceWellboreParams(createdAt)]

const fixtures = {
  meta: {
    generated: new Date().toISOString(),
    source,
    note: 'Сгенерировано scripts/generate-fixtures.mjs из data.js дизайн-макета'
  },
  wells,
  filtrationParams,
  failureParams,
  wellboreParams,
  filtrationCalculations,
  filtrationSnapshots,
  integratedRuns,
  integratedSnapshots: {},
  reference: { failureParamsId: 1, wellboreParamsId: 1, wellId: REFERENCE_WELL_ID }
}

mkdirSync(resolve(root, 'src/mocks'), { recursive: true })
mkdirSync(resolve(root, 'src/constants'), { recursive: true })
writeFileSync(resolve(root, 'src/mocks/fixtures.json'), JSON.stringify(fixtures))

/* ---------------------------------------------------------------------- */
/* Демо-блок лендинга                                                      */
/* ---------------------------------------------------------------------- */

function series(projectId) {
  const project = data.projects.find((p) => p.id === projectId)
  const rows = project.runs.map((run) => {
    const set = project.paramsSets.find((s) => s.id === run.paramsId)
    return {
      d50: set.d50,
      filledPercent: run.result.filledPercent,
      sandMass: run.result.sandMass,
      meanPoreDiameter: run.result.meanPoreDiameter,
      outcome: run.result.outcome
    }
  })
  return rows.sort((a, b) => a.d50 - b.d50)
}

const cake = series('series-cake')
const legacy = series('series-legacy')
const refProject = data.projects.find((p) => p.id === 'ref-mainxls')
const refSnapshots = refProject.runs[0].result.snapshots

const landingDemo = {
  categories: cake.map((row) => String(row.d50)),
  cake: {
    name: 'С моделью КВЧ',
    filledPercent: cake.map((r) => r.filledPercent),
    sandMass: cake.map((r) => r.sandMass),
    meanPoreDiameter: cake.map((r) => r.meanPoreDiameter),
    outcome: cake.map((r) => r.outcome)
  },
  legacy: {
    name: 'Без корки',
    filledPercent: legacy.map((r) => r.filledPercent),
    sandMass: legacy.map((r) => r.sandMass),
    meanPoreDiameter: legacy.map((r) => r.meanPoreDiameter),
    outcome: legacy.map((r) => r.outcome)
  },
  heroSpark: cake.map((r) => r.filledPercent),
  taskSpark: refSnapshots[refSnapshots.length - 1].sigma
}

writeFileSync(resolve(root, 'src/constants/landing-demo.json'), JSON.stringify(landingDemo, null, 2) + '\n')

console.log(
  `Фикстуры: ${wells.length} скважин, ${filtrationParams.length} наборов фильтрации, ` +
    `${filtrationCalculations.length} расчётов фильтрации, ${integratedRuns.length} интегрированных расчётов`
)
console.log('Записано: src/mocks/fixtures.json, src/constants/landing-demo.json')
