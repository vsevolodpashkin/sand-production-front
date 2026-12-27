/**
 * Экспорт результатов в CSV. Формирует строки таблицы; скачивание — `utils/csv`.
 * Названия столбцов и порядок — как в макете.
 */

import {
  cellsOf,
  d50Of,
  type FailureResult,
  type FiltrationResult,
  type IntegratedResult,
  type ParamsSet,
  type ProjectRun
} from '@/domain/models'

/** Серия интегрированных расчётов по d50. */
export function seriesCsvRows(
  runs: ProjectRun[],
  paramsOf: (paramsId: number) => ParamsSet | undefined,
  resultOf: (run: ProjectRun) => IntegratedResult | null
): unknown[][] {
  const header = [
    'd50_um',
    'particle_diameters_um',
    'status',
    'outcome',
    'filled_percent',
    'final_bed_height_m',
    'total_sand_mass_kg',
    'failure_start_time_s',
    'final_failure_radius_m',
    'final_mean_pore_diameter_m',
    'wall_clock_s'
  ]
  const rows = runs.map((run) => {
    const params = paramsOf(run.paramsId)
    const result = resultOf(run)
    return [
      d50Of(params) ?? '',
      params ? params.particleTypes.map((t) => t.diameterMicrometers).join(';') : '',
      run.status,
      result?.outcome ?? '',
      result?.filledPercent ?? null,
      result?.bedHeight ?? null,
      result?.sandMass ?? null,
      result?.failureStartTime ?? null,
      result?.failureRadius ?? null,
      result?.meanPoreDiameter ?? null,
      run.wallClockSeconds
    ]
  })
  return [header, ...rows]
}

/** Срезы профилей одного расчёта фильтрации. */
export function snapshotsCsvRows(
  run: ProjectRun,
  params: ParamsSet | undefined,
  result: FiltrationResult
): unknown[][] {
  const cells = cellsOf(params, run.method)
  const header: string[] = ['time_s', 'excluded_particle_types', 'mean_pore_diameter_m', 'face_concentration']
  cells.forEach((_, j) => header.push(`c_${j}`, `sigma_${j}`, `porosity_${j}`))
  const rows = result.snapshots.map((s) => {
    const row: Array<number | string | null> = [s.time, s.excluded, s.dPore, s.face]
    for (let j = 0; j < cells.length; j++) row.push(s.c[j] ?? null, s.sigma[j] ?? null, s.porosity[j] ?? null)
    return row
  })
  return [header, ...rows]
}

/** Срезы одного расчёта разрушения ПЗП (геомеханика). */
export function failureSnapshotsCsvRows(result: FailureResult): unknown[][] {
  const header = ['time_s', 'radius_m', 'sand_concentration', 'rate_m_per_s', 'porosity']
  const rows = result.snapshots.map((s) => [
    s.timeSeconds,
    s.radiusMeters,
    s.sandConcentration,
    s.rateMetersPerSecond,
    s.porosity
  ])
  return [header, ...rows]
}
