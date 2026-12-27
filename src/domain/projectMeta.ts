/**
 * Вспомогательные функции витрины проектов: чипы карточки проекта и подписи.
 * Перенесено из макета `assets/js/app.js`.
 */

import { duration, plural, smart } from '@/utils/format'

import type { DbfMethod, FailureParams } from '@/api/types'
import { d50Of, type ParamsSet, type Project, type ProjectRun } from '@/domain/models'

export interface MetaChip {
  text: string
  cls?: string
}

export function projectMeta(project: Project, runs: ProjectRun[], params: ParamsSet[]): MetaChip[] {
  const out: MetaChip[] = []
  if (runs.length) out.push({ text: `${runs.length} ${plural(runs.length, 'расчёт', 'расчёта', 'расчётов')}` })

  if (project.kind === 'series' && runs.length) {
    if (runs[0].method) out.push({ text: runs[0].method })
    out.push({ text: runs[0].cakeEnabled ? 'с коркой' : 'без корки', cls: runs[0].cakeEnabled ? 'chip-sand' : '' })
    const horizon = runs[0].integrated?.timeHorizonSeconds
    out.push({ text: horizon ? duration(horizon) : '90 сут' })
    return out
  }

  const methods = [...new Set(runs.map((r) => r.method).filter((m): m is DbfMethod => m !== null))]
  for (const method of methods) out.push({ text: method, cls: method === 'RADIAL' ? 'chip-flow' : '' })
  if (runs.some((r) => r.cakeEnabled)) out.push({ text: 'корка', cls: 'chip-sand' })

  if (params.length) {
    const horizon = params[0].timeHorizonSeconds
    if (horizon > 86400) out.push({ text: duration(horizon) })
  }
  if (!runs.length) out.push({ text: 'набор параметров' })
  return out
}

/** Подпись d50 набора: «27 мкм». */
export function d50Text(params: ParamsSet | null | undefined): string {
  const d50 = d50Of(params)
  return d50 === null ? '—' : smart(d50, 4) + ' мкм'
}

/** Чипы карточки проекта в разделе «Геомеханика». */
export function geomechMeta(runs: ProjectRun[], params: FailureParams[]): MetaChip[] {
  const out: MetaChip[] = []
  if (runs.length) out.push({ text: `${runs.length} ${plural(runs.length, 'расчёт', 'расчёта', 'расчётов')}` })
  if (params.length) out.push({ text: `${params.length} ${plural(params.length, 'набор', 'набора', 'наборов')}` })

  const horizons = [...new Set(runs.map((r) => r.failure?.requestedEndTime).filter((v): v is number => v != null))]
  for (const horizon of horizons.slice(0, 2)) out.push({ text: `до ${duration(horizon)}` })

  if (!runs.length) out.push({ text: params.length ? 'набор параметров' : 'без данных' })
  return out
}
