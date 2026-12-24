<script setup lang="ts">
import { computed, watch } from 'vue'

import SpChart from '@/components/charts/SpChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import ChartCard from '@/components/ui/ChartCard.vue'
import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { seriesCsvRows } from '@/domain/export'
import type { ParticleType } from '@/api/types'
import { completedRuns, d50Of, type IntegratedResult, type ParamsSet, type Project, type ProjectRun } from '@/domain/models'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'
import { downloadCsv } from '@/utils/csv'
import type { ChartSpec, SeriesSpec } from '@/utils/charts/engine'
import { fixed, outcomeLabel, sci, smart } from '@/utils/format'

const SAND = '#f2b84b'
const FLOW = '#38bdf8'

const props = defineProps<{
  project: Project
  runs: ProjectRun[]
  /** Расчёты парной серии для сравнения (с коркой ↔ без корки). */
  otherRuns: ProjectRun[] | null
  view: 'table' | 'charts'
  compare: boolean
}>()

const emit = defineEmits<{
  'update:view': [value: 'table' | 'charts']
  'update:compare': [value: boolean]
}>()

const projects = useProjectsStore()
const toasts = useToastStore()

const done = computed(() => completedRuns(props.runs))

/** Параметры забоя ещё не загружены — долю пересыпанного забоя считать рано. */
const pending = computed(() =>
  props.runs.some((run) => run.integrated && projects.wellboreParams[run.integrated.wellboreParamsId] === undefined)
)
const otherDone = computed(() => (props.otherRuns ? completedRuns(props.otherRuns) : []))

const otherCake = computed(() => props.otherRuns?.[0]?.cakeEnabled ?? false)
const otherLabel = computed(() => (otherCake.value ? 'с коркой' : 'без корки'))
const ownLabel = computed(() => (props.runs[0]?.cakeEnabled ? 'С коркой' : 'Без корки'))

function resultOf(run: ProjectRun): IntegratedResult | null {
  const value = projects.resultOf(run)
  return value && 'filledPercent' in value ? value : null
}

watch(
  () => [props.runs, props.otherRuns],
  () => {
    for (const run of [...done.value, ...otherDone.value]) void projects.ensureRunData(run)
  },
  { immediate: true, deep: false }
)

/* ---------------------------------------------------------------------- */
/* Таблица                                                                 */
/* ---------------------------------------------------------------------- */

interface Row {
  id: string
  run: ProjectRun
  params: ParamsSet | undefined
  result: IntegratedResult | null
  twin: IntegratedResult | null
  d50: number | null
  href: { name: 'run'; params: { section: string; projectId: number; runId: number } }
}

const rows = computed<Row[]>(() =>
  props.runs.map((run, i) => ({
    id: `${run.type}-${run.id}`,
    run,
    params: projects.paramsById(run.paramsId),
    result: resultOf(run),
    twin: props.compare && props.otherRuns ? resultOf(props.otherRuns[i]) : null,
    d50: d50Of(projects.paramsById(run.paramsId)),
    href: { name: 'run', params: { section: 'filters', projectId: props.project.id, runId: run.id } }
  }))
)

const columns = computed<TableColumn[]>(() => {
  const cols: TableColumn[] = [
    { key: 'd50', title: 'd50, мкм', num: true, value: (row: Row) => row.d50 ?? 0 },
    {
      key: 'types',
      title: 'Диаметры типов, мкм',
      value: (row: Row) => row.params?.particleTypes.map((t) => t.diameterMicrometers).join(';') ?? ''
    },
    { key: 'status', title: 'Статус', value: (row: Row) => row.run.status },
    { key: 'outcome', title: 'Исход', value: (row: Row) => row.result?.outcome ?? '' },
    { key: 'filled', title: 'Доля пересыпанного забоя, %', num: true, value: (row: Row) => row.result?.filledPercent ?? null }
  ]
  if (props.compare && props.otherRuns) {
    cols.push({
      key: 'filledOther',
      title: `Доля, % · ${otherLabel.value}`,
      num: true,
      value: (row: Row) => row.twin?.filledPercent ?? null
    })
  }
  cols.push(
    { key: 'bed', title: 'Высота подушки, м', num: true, value: (row: Row) => row.result?.bedHeight ?? null },
    { key: 'mass', title: 'Масса песка, кг', num: true, value: (row: Row) => row.result?.sandMass ?? null },
    {
      key: 'pore',
      title: 'Средний диаметр пор, м',
      num: true,
      value: (row: Row) => row.result?.meanPoreDiameter ?? null
    },
    {
      key: 'radius',
      title: 'Радиус зоны разрушения, м',
      num: true,
      value: (row: Row) => row.result?.failureRadius ?? null
    },
    { key: 'wall', title: 'Время расчёта, с', num: true, value: (row: Row) => row.run.wallClockSeconds ?? null }
  )
  return cols
})

/* ---------------------------------------------------------------------- */
/* Графики                                                                 */
/* ---------------------------------------------------------------------- */

const categories = computed(() => done.value.map((run) => smart(d50Of(projects.paramsById(run.paramsId)), 3)))
const xAxis = { label: 'Медианный диаметр гравия d50, мкм' }

function seriesOf(
  pick: (run: ProjectRun) => number | null,
  scale = 1
): SeriesSpec[] {
  const own = done.value.map((run) => {
    const value = pick(run)
    return value === null ? null : value * scale
  })
  const list: SeriesSpec[] = [
    { name: ownLabel.value, color: props.runs[0]?.cakeEnabled ? SAND : FLOW, values: own }
  ]
  if (props.compare && props.otherRuns) {
    list.push({
      name: otherCake.value ? 'С коркой' : 'Без корки',
      color: otherCake.value ? SAND : FLOW,
      values: otherDone.value.map((run) => {
        const value = pick(run)
        return value === null ? null : value * scale
      })
    })
  }
  return list
}

const chartFilled = computed<ChartSpec>(() => ({
  height: 300,
  categories: categories.value,
  series: seriesOf((run) => resultOf(run)?.filledPercent ?? null),
  x: xAxis,
  y: { type: 'log', label: 'Доля, %' },
  ariaLabel: 'Доля пересыпанного забоя по d50'
}))

const chartMass = computed<ChartSpec>(() => ({
  height: 300,
  categories: categories.value,
  series: seriesOf((run) => resultOf(run)?.sandMass ?? null),
  x: xAxis,
  y: { type: 'log', label: 'Масса, кг' },
  ariaLabel: 'Масса песка по d50'
}))

const chartPore = computed<ChartSpec>(() => ({
  height: 300,
  markers: true,
  series: seriesOf((run) => resultOf(run)?.meanPoreDiameter ?? null, 1e6).map((s) => ({
    name: s.name,
    color: s.color,
    data: (s.values ?? []).map((v, i) => [i, v] as [number, number | null])
  })),
  x: { type: 'category', categories: categories.value, label: xAxis.label },
  y: { label: 'мкм', format: (v: number) => fixed(v, 3) },
  ariaLabel: 'Средний диаметр пор по d50'
}))

const chartTime = computed<ChartSpec>(() => ({
  height: 300,
  categories: categories.value,
  series: seriesOf((run) => run.wallClockSeconds),
  x: xAxis,
  y: { label: 'Время, с' },
  ariaLabel: 'Время расчёта по d50'
}))

/* ---------------------------------------------------------------------- */
/* Экспорт                                                                 */
/* ---------------------------------------------------------------------- */

function exportCsv(): void {
  downloadCsv(
    `sand-production_${props.project.id}.csv`,
    seriesCsvRows(props.runs, (id) => projects.paramsById(id), resultOf)
  )
  toasts.push('Файл CSV сформирован', 'download')
}
</script>

<template>
  <div>
    <div class="result-toolbar">
      <div class="segmented" role="group" aria-label="Вид результатов">
        <button type="button" :aria-pressed="view === 'table'" @click="emit('update:view', 'table')">
          <AppIcon name="table" :size="14" /> Таблица
        </button>
        <button type="button" :aria-pressed="view === 'charts'" @click="emit('update:view', 'charts')">
          <AppIcon name="chart" :size="14" /> Графики
        </button>
      </div>
      <label v-if="otherRuns" class="checkbox">
        <input
          type="checkbox"
          :checked="compare"
          @change="emit('update:compare', ($event.target as HTMLInputElement).checked)"
        />
        Сравнить с серией «{{ otherLabel }}»
      </label>
      <span class="result-toolbar__spacer"></span>
      <button class="btn btn-secondary btn-sm" type="button" @click="exportCsv">
        <AppIcon name="download" :size="15" />Скачать CSV
      </button>
    </div>

    <div v-if="pending" class="card">
      <div class="card-body">
        <p class="note">Результаты серии загружаются…</p>
      </div>
    </div>

    <template v-else-if="view === 'charts'">
      <div class="charts-grid">
        <ChartCard title="Доля пересыпанного забоя" subtitle="Отношение высоты подушки к высоте забоя, логарифмическая шкала">
          <SpChart kind="bar" :spec="chartFilled" />
        </ChartCard>
        <ChartCard title="Масса песка в подушке" subtitle="Накопленная масса за 90 суток, кг">
          <SpChart kind="bar" :spec="chartMass" />
        </ChartCard>
        <ChartCard title="Средний диаметр пор" subtitle="Итоговое значение расчёта фильтрации, мкм">
          <SpChart kind="line" :spec="chartPore" />
        </ChartCard>
        <ChartCard title="Время расчёта" subtitle="Длительность прогона, с">
          <SpChart kind="bar" :spec="chartTime" />
        </ChartCard>
      </div>
    </template>

    <template v-else>
      <DataTable :columns="columns" :rows="rows" default-sort="d50" default-dir="asc" sticky>
        <template #cell="{ row, column }">
          <template v-if="column.key === 'd50'">
            <span class="cell-main">{{ smart(row.d50, 4) }}</span>
          </template>
          <template v-else-if="column.key === 'types'">
            <span v-if="row.params" class="mono" style="font-size: var(--fs-xs)">
              {{ row.params.particleTypes.map((t: ParticleType) => smart(t.diameterMicrometers, 5)).join(' · ') }}
            </span>
            <template v-else>—</template>
          </template>
          <template v-else-if="column.key === 'status'">
            <StatusBadge :code="row.run.status" />
          </template>
          <template v-else-if="column.key === 'outcome'">
            <span v-if="row.result?.outcome" class="badge">{{ outcomeLabel(row.result.outcome) }}</span>
            <template v-else>—</template>
          </template>
          <template v-else-if="column.key === 'filled'">
            {{ row.result?.filledPercent == null ? '—' : smart(row.result.filledPercent, 3) }}
          </template>
          <template v-else-if="column.key === 'filledOther'">
            {{ row.twin?.filledPercent == null ? '—' : smart(row.twin.filledPercent, 3) }}
          </template>
          <template v-else-if="column.key === 'bed'">
            {{ row.result?.bedHeight == null ? '—' : smart(row.result.bedHeight, 3) }}
          </template>
          <template v-else-if="column.key === 'mass'">
            {{ row.result?.sandMass == null ? '—' : smart(row.result.sandMass, 3) }}
          </template>
          <template v-else-if="column.key === 'pore'">
            {{ row.result?.meanPoreDiameter == null ? '—' : sci(row.result.meanPoreDiameter, 5) }}
          </template>
          <template v-else-if="column.key === 'radius'">
            {{ row.result?.failureRadius == null ? '—' : fixed(row.result.failureRadius, 4) }}
          </template>
          <template v-else-if="column.key === 'wall'">
            {{ row.run.wallClockSeconds == null ? '—' : fixed(row.run.wallClockSeconds, 1) }}
          </template>
        </template>
      </DataTable>
      <p class="table-note">
        Доля пересыпанного забоя — отношение итоговой высоты песчаной подушки к высоте забоя (10 м). Каждый прогон —
        интегрированный расчёт «разрушение ПЗП → фильтрация → забой» на горизонте 90 суток: шаг сетки 3 с, период
        записи 3600 с, постановка LINEAR. Диаметры типов частиц масштабируются как k = d50 / 27 мкм, доли сохраняются.
      </p>
    </template>
  </div>
</template>
