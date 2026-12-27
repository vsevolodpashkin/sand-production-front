<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import SpChart from '@/components/charts/SpChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import ChartCard from '@/components/ui/ChartCard.vue'
import KpiItem from '@/components/ui/KpiItem.vue'
import type { FailureParams, FailureSnapshot } from '@/api/types'
import { failureSnapshotsCsvRows } from '@/domain/export'
import type { FailureResult, Project, ProjectRun } from '@/domain/models'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'
import { downloadCsv } from '@/utils/csv'
import type { ChartSpec } from '@/utils/charts/engine'
import { duration, fixed, smart, timeShort } from '@/utils/format'

const PAGE_SIZE = 12
const SAND = '#f2b84b'
const FLOW = '#38bdf8'

const props = defineProps<{
  project: Project
  run: ProjectRun
  params: FailureParams | undefined
  /** Завершённые расчёты проекта: выбор расчёта. */
  completed: ProjectRun[]
  /** На странице расчёта выбор расчёта не показывается. */
  hideRunSelector?: boolean
  view: 'table' | 'charts'
}>()

const emit = defineEmits<{ 'update:view': [value: 'table' | 'charts']; 'update:run': [runId: number] }>()

const projects = useProjectsStore()
const toasts = useToastStore()

const result = computed<FailureResult | null>(() => projects.failureResultOf(props.run))

const snapshots = computed<FailureSnapshot[]>(() => result.value?.snapshots ?? [])

/** Результат с загруженными срезами; `null`, пока срезы не пришли. */
const ready = computed<FailureResult | null>(() =>
  !result.value || projects.failureSnapshots[props.run.id] === undefined ? null : result.value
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
/* Таблица                                                                 */
/* ---------------------------------------------------------------------- */

const page = ref(0)

watch(
  () => props.run.id,
  () => {
    page.value = 0
  }
)

const pages = computed(() => Math.max(1, Math.ceil(snapshots.value.length / PAGE_SIZE)))

const pageRows = computed(() => {
  const start = page.value * PAGE_SIZE
  return snapshots.value.slice(start, start + PAGE_SIZE)
})

function setPage(next: number): void {
  page.value = Math.min(Math.max(next, 0), pages.value - 1)
}

/* ---------------------------------------------------------------------- */
/* Графики                                                                 */
/* ---------------------------------------------------------------------- */

const chartRadius = computed<ChartSpec>(() => ({
  height: 280,
  series: [
    {
      name: 'Радиус зоны разрушения R',
      color: FLOW,
      area: true,
      data: snapshots.value.map((s) => [s.timeSeconds, s.radiusMeters] as [number, number])
    }
  ],
  x: { type: 'time', label: 'Время', format: (v: number) => timeShort(v) },
  y: { label: 'м', format: (v: number) => fixed(v, 4) },
  ariaLabel: 'Радиус зоны разрушения во времени'
}))

const chartSand = computed<ChartSpec>(() => ({
  height: 280,
  series: [
    {
      name: 'Массовая доля песка Q_s',
      color: SAND,
      area: true,
      data: snapshots.value.map((s) => [s.timeSeconds, s.sandConcentration] as [number, number])
    }
  ],
  x: { type: 'time', label: 'Время', format: (v: number) => timeShort(v) },
  y: { label: 'Q_s', format: (v: number) => smart(v, 4) },
  ariaLabel: 'Массовая доля песка в продукте во времени'
}))

/* ---------------------------------------------------------------------- */
/* Экспорт                                                                 */
/* ---------------------------------------------------------------------- */

function exportCsv(): void {
  if (!result.value) return
  downloadCsv(
    `sand-production_geomech_${props.project.id}_run-${props.run.id}.csv`,
    failureSnapshotsCsvRows(result.value)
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
        <KpiItem
          label="Начало разрушения t_start"
          :value="duration(ready.startTime)"
          hint="время до начала разрушения ПЗП"
        />
        <KpiItem label="Радиус зоны разрушения R" :value="fixed(ready.finalRadius, 4)" unit="м" />
        <KpiItem label="Массовая доля песка Q_s" :value="smart(ready.sandConcentration, 4)" />
        <KpiItem label="Горизонт расчёта" :value="duration(ready.requestedEndTime)" />
        <KpiItem label="Шаг интегрирования" :value="smart(ready.timeStep, 4)" unit="с" />
        <KpiItem label="Шагов интегрирования" :value="String(ready.steps ?? '—')" />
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

      <div v-if="view === 'charts'" class="charts-grid">
        <ChartCard title="Радиус зоны разрушения R(t)" subtitle="Развитие зоны разрушения ПЗП во времени, м">
          <SpChart kind="line" :spec="chartRadius" />
        </ChartCard>
        <ChartCard title="Массовая доля песка Q_s(t)" subtitle="Приток песка в продукте во времени">
          <SpChart kind="line" :spec="chartSand" />
        </ChartCard>
      </div>

      <template v-else>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Время</th>
                <th scope="col" class="num-cell">R, м</th>
                <th scope="col" class="num-cell">Q_s</th>
                <th scope="col" class="num-cell">dR/dt, м/с</th>
                <th scope="col" class="num-cell">Пористость</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in pageRows" :key="`${run.id}:${page * PAGE_SIZE + i}`">
                <td class="cell-main mono">{{ timeShort(row.timeSeconds) }}</td>
                <td class="num-cell">{{ fixed(row.radiusMeters, 4) }}</td>
                <td class="num-cell">{{ smart(row.sandConcentration, 4) }}</td>
                <td class="num-cell">{{ smart(row.rateMetersPerSecond, 4) }}</td>
                <td class="num-cell">{{ fixed(row.porosity, 4) }}</td>
              </tr>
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
          Срез — состояние зоны разрушения в момент времени: радиус R, массовая доля песка Q_s, скорость роста радиуса
          dR/dt и пористость.
        </p>
      </template>
    </template>
  </div>
</template>
