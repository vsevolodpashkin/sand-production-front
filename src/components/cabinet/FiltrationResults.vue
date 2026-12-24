<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import SpChart from '@/components/charts/SpChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import ChartCard from '@/components/ui/ChartCard.vue'
import KpiItem from '@/components/ui/KpiItem.vue'
import { snapshotsCsvRows } from '@/domain/export'
import { cellsOf, type FiltrationResult, type FiltrationSnapshotView, type ParamsSet, type Project, type ProjectRun } from '@/domain/models'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'
import { downloadCsv } from '@/utils/csv'
import type { ChartSpec, SeriesSpec } from '@/utils/charts/engine'
import { duration, fixed, microns, smart, timeShort } from '@/utils/format'

const PAGE_SIZE = 12
const SAND = '#f2b84b'
const FLOW = '#38bdf8'

const props = defineProps<{
  project: Project
  run: ProjectRun
  params: ParamsSet | undefined
  /** Завершённые расчёты проекта: выбор расчёта и сравнение. */
  completed: ProjectRun[]
  /** На странице расчёта выбор расчёта не показывается. */
  hideRunSelector?: boolean
  view: 'table' | 'charts'
}>()

const emit = defineEmits<{ 'update:view': [value: 'table' | 'charts']; 'update:run': [runId: number] }>()

const projects = useProjectsStore()
const toasts = useToastStore()

const result = computed<FiltrationResult | null>(() => {
  const value = projects.resultOf(props.run)
  return value && 'snapshots' in value ? value : null
})

const snapshots = computed<FiltrationSnapshotView[]>(() => result.value?.snapshots ?? [])

/** Результат с загруженными срезами; `null`, пока срезы не пришли. */
const ready = computed<FiltrationResult | null>(() =>
  !result.value || projects.snapshots[props.run.id] === undefined ? null : result.value
)

/* ---------------------------------------------------------------------- */
/* Загрузка срезов                                                         */
/* ---------------------------------------------------------------------- */

watch(
  () => props.completed,
  (runs) => {
    for (const run of runs) void projects.ensureRunData(run)
  },
  { immediate: true }
)

/* ---------------------------------------------------------------------- */
/* Состояние отображения                                                  */
/* ---------------------------------------------------------------------- */

const slice = ref(0)
const allSlices = ref(false)
const compareMetric = ref<'sumSigma' | 'dPore' | 'face'>('sumSigma')
const page = ref(0)
const expanded = ref<Record<string, boolean>>({})

watch(
  () => props.run.id,
  () => {
    slice.value = 0
    page.value = 0
    expanded.value = {}
  }
)

const sliceIndex = computed(() => {
  const count = snapshots.value.length
  if (!count) return 0
  return Math.min(Math.max(slice.value, 0), count - 1)
})

const pages = computed(() => Math.max(1, Math.ceil(snapshots.value.length / PAGE_SIZE)))
const pageRows = computed(() => {
  const start = page.value * PAGE_SIZE
  return snapshots.value.slice(start, start + PAGE_SIZE).map((snapshot, i) => ({
    key: `${props.run.id}:${start + i}`,
    snapshot
  }))
})

function toggleRow(key: string): void {
  expanded.value = { ...expanded.value, [key]: !expanded.value[key] }
}

function setPage(next: number): void {
  page.value = Math.min(Math.max(next, 0), pages.value - 1)
}

/* ---------------------------------------------------------------------- */
/* Показатели                                                              */
/* ---------------------------------------------------------------------- */

const typesCount = computed(() => props.params?.particleTypes.length ?? null)

/* ---------------------------------------------------------------------- */
/* Графики профилей                                                        */
/* ---------------------------------------------------------------------- */

const cells = computed(() => cellsOf(props.params, props.run.method))
const categories = computed(() => cells.value.map((c) => smart(c, 3)))
const xLabel = computed(() =>
  props.run.method === 'RADIAL' ? 'Радиус r, мм' : 'Расстояние от лица фильтра x, мм'
)

function baseIndices(n: number): number[] {
  const out: number[] = []
  for (let i = 0; i < 5; i++) out.push(Math.round(((n - 1) * i) / 4))
  return [...new Set(out)]
}

const profileIndices = computed(() => {
  const count = snapshots.value.length
  if (!count) return []
  const idx = allSlices.value ? snapshots.value.map((_, i) => i) : baseIndices(count)
  if (!idx.includes(sliceIndex.value)) idx.push(sliceIndex.value)
  return idx.sort((a, b) => a - b)
})

function profileSeries(key: 'c' | 'sigma' | 'porosity'): SeriesSpec[] {
  const many = profileIndices.value.length > 8
  return profileIndices.value.map((i) => {
    const active = i === sliceIndex.value
    return {
      name: timeShort(snapshots.value[i].time),
      data: snapshots.value[i][key].map((v, j) => [j, v] as [number, number]),
      width: active ? 3 : many ? 1 : 1.6,
      opacity: active ? 1 : many ? 0.32 : 0.7,
      color: active ? SAND : undefined
    }
  })
}

function profileSpec(key: 'c' | 'sigma' | 'porosity', yLabel: string, zero: boolean): ChartSpec {
  const many = profileIndices.value.length > 8
  return {
    height: 280,
    series: profileSeries(key),
    legend: !many,
    x: { type: 'category', categories: categories.value, label: xLabel.value },
    y: { label: yLabel, zero },
    ariaLabel: yLabel
  }
}

const chartC = computed(() => profileSpec('c', 'C', true))
const chartSigma = computed(() => profileSpec('sigma', 'σ', true))
const chartPorosity = computed(() => profileSpec('porosity', 'φ', false))

const chartPore = computed<ChartSpec>(() => ({
  height: 280,
  series: [
    {
      name: 'Средний диаметр пор',
      color: FLOW,
      area: true,
      data: snapshots.value.map((s) => [s.time, s.dPore * 1e6] as [number, number])
    }
  ],
  x: { type: 'time', label: 'Время', format: (v: number) => timeShort(v) },
  y: { label: 'мкм', format: (v: number) => fixed(v, 2) },
  markers: snapshots.value.length <= 30,
  ariaLabel: 'Средний диаметр пор во времени'
}))

const chartHeatmap = computed<ChartSpec>(() => ({
  height: 340,
  matrix: snapshots.value.map((s) => s.sigma),
  xLabels: categories.value,
  yLabels: snapshots.value.map((s) => s.time),
  x: { label: xLabel.value },
  y: { label: 'Время', format: (v: number) => timeShort(v) },
  colorScale: { type: 'log', label: 'σ' },
  valueLabel: 'σ',
  format: (v: number) => smart(v, 3),
  ariaLabel: 'Осаждённая концентрация по ячейкам и времени'
}))

/* ---------------------------------------------------------------------- */
/* Сравнение расчётов                                                      */
/* ---------------------------------------------------------------------- */

const COMPARE_METRICS = {
  sumSigma: { label: 'Суммарное осаждение Σσ', fmt: (v: number) => smart(v, 4) },
  dPore: { label: 'Средний диаметр пор, мкм', fmt: (v: number) => fixed(v, 2) },
  face: { label: 'Концентрация на лице C', fmt: (v: number) => smart(v, 3) }
} as const

function metricValue(s: FiltrationSnapshotView, key: keyof typeof COMPARE_METRICS): number {
  if (key === 'sumSigma') return s.sigma.reduce((a, b) => a + b, 0)
  if (key === 'dPore') return s.dPore * 1e6
  return s.face
}

const chartCompare = computed<ChartSpec>(() => {
  const metric = COMPARE_METRICS[compareMetric.value]
  const colors = ['#38bdf8', '#f2b84b', '#a78bfa', '#34d399', '#fb7185', '#fb923c']
  return {
    height: 300,
    series: props.completed.map((run, i) => {
      const value = projects.resultOf(run)
      const snaps = value && 'snapshots' in value ? value.snapshots : []
      return {
        name: `#${run.id} · ${run.label}`,
        color: colors[i % colors.length],
        data: snaps.map((s) => [s.time, metricValue(s, compareMetric.value)] as [number, number])
      }
    }),
    x: { type: 'time', label: 'Время', format: (v: number) => timeShort(v) },
    y: { label: metric.label, format: metric.fmt },
    ariaLabel: 'Сравнение расчётов: ' + metric.label
  }
})

/* ---------------------------------------------------------------------- */
/* Экспорт                                                                 */
/* ---------------------------------------------------------------------- */

function exportCsv(): void {
  if (!result.value) return
  downloadCsv(
    `sand-production_${props.project.id}_run-${props.run.id}.csv`,
    snapshotsCsvRows(props.run, props.params, result.value)
  )
  toasts.push('Файл CSV сформирован', 'download')
}
</script>

<template>
  <div>
    <div v-if="!hideRunSelector && completed.length > 1" class="result-toolbar">
      <span class="muted">Расчёт:</span>
      <div class="segmented" role="group" aria-label="Расчёт">
        <button
          v-for="item in completed"
          :key="item.id"
          type="button"
          :aria-pressed="item.id === run.id"
          @click="emit('update:run', item.id)"
        >
          #{{ item.id }} · {{ item.label }}
        </button>
      </div>
    </div>

    <div v-if="!ready" class="card">
      <div class="card-body">
        <p class="note">Срезы расчёта загружаются…</p>
      </div>
    </div>

    <template v-else>
      <div class="kpi-grid kpi-grid--3">
        <KpiItem label="Итоговое время" :value="duration(ready.finalTime)" />
        <KpiItem label="Средний диаметр пор" :value="microns(ready.meanPoreDiameter)" unit="мкм" />
        <KpiItem
          label="Исключено типов частиц"
          :value="String(ready.excludedParticleTypes ?? '—')"
          :hint="typesCount ? `из ${typesCount}` : ''"
        />
        <KpiItem
          label="Удержанная концентрация"
          :value="smart(ready.totalRetainedConcentration, 4)"
          hint="сумма итоговой сетки C"
        />
        <KpiItem
          label="Толщина корки"
          :value="run.cakeEnabled ? microns(ready.cakeThickness) : '—'"
          :unit="run.cakeEnabled ? 'мкм' : ''"
          :hint="run.cakeEnabled ? '' : 'модель корки выключена'"
        />
        <KpiItem
          label="Фактор потока v_c/v₀"
          :value="fixed(ready.faceFlowFactor, 3)"
          :hint="run.cakeEnabled ? 'ограничение потока коркой' : 'без ограничений'"
        />
      </div>

      <div class="result-toolbar">
        <div class="segmented" role="group" aria-label="Вид результатов">
          <button type="button" :aria-pressed="view === 'table'" @click="emit('update:view', 'table')">
            <AppIcon name="table" :size="14" /> Таблица
          </button>
          <button type="button" :aria-pressed="view === 'charts'" @click="emit('update:view', 'charts')">
            <AppIcon name="chart" :size="14" /> Графики
          </button>
        </div>
        <span class="result-toolbar__spacer"></span>
        <button class="btn btn-secondary btn-sm" type="button" @click="exportCsv">
          <AppIcon name="download" :size="15" />Скачать срезы (CSV)
        </button>
      </div>

      <template v-if="view === 'charts'">
        <div class="slice-control">
          <span class="slice-control__label">
            Срез: <b>{{ snapshots.length ? timeShort(snapshots[sliceIndex].time) : '—' }}</b> из {{ snapshots.length }}
          </span>
          <input
            v-model.number="slice"
            type="range"
            min="0"
            :max="Math.max(0, snapshots.length - 1)"
            step="1"
            aria-label="Выбор среза по времени"
          />
          <label class="checkbox">
            <input v-model="allSlices" type="checkbox" />Все срезы
          </label>
        </div>

        <div class="charts-grid">
          <ChartCard title="Взвешенная концентрация C(x)" subtitle="Сумма по активным типам частиц">
            <SpChart kind="line" :spec="chartC" />
          </ChartCard>
          <ChartCard title="Осаждённая концентрация σ(x)" subtitle="Сумма по всем типам частиц">
            <SpChart kind="line" :spec="chartSigma" />
          </ChartCard>
          <ChartCard title="Пористость φ(x)" subtitle="φ₀ − Σσ по ячейкам">
            <SpChart kind="line" :spec="chartPorosity" />
          </ChartCard>
          <ChartCard title="Средний диаметр пор" subtitle="Изменение во времени, мкм">
            <SpChart kind="line" :spec="chartPore" />
          </ChartCard>
        </div>

        <ChartCard title="Осаждение песка по ячейкам и времени" subtitle="Тепловая карта σ(x, t), логарифмическая шкала цвета">
          <SpChart kind="heatmap" :spec="chartHeatmap" />
        </ChartCard>

        <ChartCard
          v-if="completed.length > 1"
          title="Сравнение расчётов проекта"
          subtitle="Один показатель для всех завершённых расчётов"
        >
          <template #extra>
            <select v-model="compareMetric" class="select" aria-label="Показатель сравнения" style="height: 34px; width: auto">
              <option v-for="(metric, key) in COMPARE_METRICS" :key="key" :value="key">{{ metric.label }}</option>
            </select>
          </template>
          <SpChart kind="line" :spec="chartCompare" />
        </ChartCard>
      </template>

      <template v-else>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col"><span class="visually-hidden">Профиль</span></th>
                <th scope="col">Время</th>
                <th scope="col" class="num-cell">Исключено типов</th>
                <th scope="col" class="num-cell">d_пор, мкм</th>
                <th scope="col" class="num-cell">C на лице</th>
                <th scope="col" class="num-cell">σ, ячейка 0</th>
                <th scope="col" class="num-cell">φ, ячейка 0</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="row in pageRows" :key="row.key">
                <tr class="is-clickable" @click="toggleRow(row.key)">
                  <td style="width: 40px">
                    <button
                      class="expand-btn"
                      type="button"
                      :aria-expanded="!!expanded[row.key]"
                      aria-label="Показать профиль среза"
                      @click.stop="toggleRow(row.key)"
                    >
                      <AppIcon name="chevron-right" :size="14" />
                    </button>
                  </td>
                  <td class="cell-main mono">{{ timeShort(row.snapshot.time) }}</td>
                  <td class="num-cell">{{ row.snapshot.excluded }}</td>
                  <td class="num-cell">{{ microns(row.snapshot.dPore) }}</td>
                  <td class="num-cell">{{ smart(row.snapshot.face, 3) }}</td>
                  <td class="num-cell">{{ smart(row.snapshot.sigma[0], 3) }}</td>
                  <td class="num-cell">{{ fixed(row.snapshot.porosity[0], 4) }}</td>
                </tr>
                <tr v-if="expanded[row.key]" class="row-detail">
                  <td colspan="7">
                    <div class="profile-detail">
                      <div class="profile-detail__title">Профиль среза · t = {{ duration(row.snapshot.time) }}</div>
                      <table class="table">
                        <thead>
                          <tr>
                            <th scope="col">Ячейка j</th>
                            <th scope="col" class="num-cell">Координата, мм</th>
                            <th scope="col" class="num-cell">C</th>
                            <th scope="col" class="num-cell">σ</th>
                            <th scope="col" class="num-cell">φ</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr v-for="(x, j) in cells" :key="j">
                            <td class="mono">j = {{ j }}</td>
                            <td class="num-cell">{{ smart(x, 3) }}</td>
                            <td class="num-cell">{{ smart(row.snapshot.c[j], 4) }}</td>
                            <td class="num-cell">{{ smart(row.snapshot.sigma[j], 4) }}</td>
                            <td class="num-cell">{{ fixed(row.snapshot.porosity[j], 4) }}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
          <div class="table-foot">
            <span class="pagination__info">
              Срезы {{ snapshots.length ? page * PAGE_SIZE + 1 : 0 }}–{{ Math.min(snapshots.length, (page + 1) * PAGE_SIZE) }}
              из {{ snapshots.length }}
            </span>
            <div class="pagination">
              <button class="btn btn-secondary btn-sm" type="button" :disabled="page === 0" @click="setPage(page - 1)">
                Назад
              </button>
              <button
                class="btn btn-secondary btn-sm"
                type="button"
                :disabled="page >= pages - 1"
                @click="setPage(page + 1)"
              >
                Вперёд
              </button>
            </div>
          </div>
        </div>
        <p class="table-note">
          Нажмите на строку, чтобы раскрыть профиль среза: взвешенная концентрация C, осаждённая σ и пористость φ по
          ячейкам фильтра. Отрицательные значения C в дальних ячейках — численные колебания явной схемы.
        </p>
      </template>
    </template>
  </div>
</template>
