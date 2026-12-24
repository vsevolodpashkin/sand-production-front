<script setup lang="ts">
import { computed, watch } from 'vue'

import RunsTable from '@/components/cabinet/RunsTable.vue'
import SpChart from '@/components/charts/SpChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import KpiItem from '@/components/ui/KpiItem.vue'
import { completedRuns, d50Of, type FiltrationResult, type IntegratedResult, type ParamsSet, type Project, type ProjectRun } from '@/domain/models'
import { d50Text } from '@/domain/projectMeta'
import { useProjectsStore } from '@/stores/projects'
import type { ChartSpec } from '@/utils/charts/engine'
import { dateTime, duration, fixed, microns, smart, timeShort } from '@/utils/format'

const SAND = '#f2b84b'
const FLOW = '#38bdf8'

const props = defineProps<{
  project: Project
  runs: ProjectRun[]
  params: ParamsSet[]
}>()

const emit = defineEmits<{ 'new-run': [] }>()

const projects = useProjectsStore()

const done = computed(() => completedRuns(props.runs))
const recent = computed(() =>
  [...props.runs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5)
)

function resultOf(run: ProjectRun): FiltrationResult | IntegratedResult | null {
  return projects.resultOf(run)
}

watch(
  done,
  (runs) => {
    for (const run of runs) void projects.ensureRunData(run)
  },
  { immediate: true }
)

const firstDone = computed(() => done.value[0] ?? null)
const firstResult = computed(() => (firstDone.value ? resultOf(firstDone.value) : null))

/* ---------------------------------------------------------------------- */
/* Показатели                                                              */
/* ---------------------------------------------------------------------- */

const seriesStats = computed(() => {
  if (props.project.kind !== 'series' || !done.value.length) return null
  const withResult = done.value
    .map((run) => ({ run, result: resultOf(run) as IntegratedResult | null }))
    .filter((item): item is { run: ProjectRun; result: IntegratedResult } => !!item.result && item.result.filledPercent !== null)
  if (!withResult.length) return null
  const sorted = [...withResult].sort((a, b) => (a.result.filledPercent ?? 0) - (b.result.filledPercent ?? 0))
  const total = props.runs.reduce((sum, run) => sum + (run.wallClockSeconds ?? 0), 0)
  return { min: sorted[0], max: sorted[sorted.length - 1], total }
})

const filtrationStats = computed(() => {
  const run = firstDone.value
  const result = firstResult.value
  if (!run || !result || !('snapshots' in result)) return null
  return { run, result }
})

/* ---------------------------------------------------------------------- */
/* График                                                                  */
/* ---------------------------------------------------------------------- */

const chartSpec = computed<ChartSpec | null>(() => {
  if (props.project.kind === 'series') {
    const items = done.value
      .map((run) => ({ run, result: resultOf(run) as IntegratedResult | null }))
      .filter((item): item is { run: ProjectRun; result: IntegratedResult } => !!item.result && item.result.filledPercent !== null)
    if (!items.length) return null
    return {
      height: 260,
      categories: items.map((item) => smart(d50Of(projects.paramsById(item.run.paramsId)), 3)),
      series: [
        {
          name: 'Доля пересыпанного забоя',
          color: SAND,
          values: items.map((item) => item.result.filledPercent)
        }
      ],
      x: { label: 'd50, мкм' },
      y: { type: 'log', label: 'Доля, %' },
      ariaLabel: 'Доля пересыпанного забоя по d50'
    }
  }

  const stats = filtrationStats.value
  if (!stats) return null
  return {
    height: 260,
    series: [
      {
        name: 'Средний диаметр пор',
        color: FLOW,
        area: true,
        data: stats.result.snapshots.map((s) => [s.time, s.dPore * 1e6] as [number, number])
      }
    ],
    x: { type: 'time', label: 'Время', format: (v: number) => timeShort(v) },
    y: { label: 'мкм', format: (v: number) => fixed(v, 2) },
    ariaLabel: 'Средний диаметр пор во времени'
  }
})
</script>

<template>
  <div class="grid-2">
    <div class="grid-side">
      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Расчёты</h2>
          <RouterLink
            v-if="runs.length"
            class="card-link"
            :to="{ name: 'project-tab', params: { section: 'filters', projectId: project.id, tab: 'runs' } }"
          >
            Все расчёты<AppIcon name="chevron-right" :size="14" />
          </RouterLink>
        </div>
        <div v-if="runs.length" style="border-top: 1px solid var(--line)">
          <RunsTable :runs="recent" :project-id="project.id" compact />
        </div>
        <div v-else class="card-body">
          <div class="empty">
            <span class="empty-icon"><AppIcon name="play" :size="26" /></span>
            <h3>Расчёт ещё не проводился</h3>
            <p>Запустите расчёт — результаты появятся здесь в табличном и графическом виде.</p>
            <button class="btn btn-primary" type="button" @click="emit('new-run')">
              <AppIcon name="play" />Запустить расчёт
            </button>
          </div>
        </div>
      </section>

      <section v-if="done.length && chartSpec" class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Результаты</h2>
            <div class="card-subtitle">
              {{
                project.kind === 'series'
                  ? 'Доля пересыпанного забоя по d50'
                  : `Средний диаметр пор во времени, расчёт #${firstDone?.id}`
              }}
            </div>
          </div>
          <RouterLink
            class="card-link"
            :to="{ name: 'project-tab', params: { section: 'filters', projectId: project.id, tab: 'results' } }"
          >
            Таблица и графики<AppIcon name="chevron-right" :size="14" />
          </RouterLink>
        </div>
        <div class="card-body">
          <SpChart :kind="project.kind === 'series' ? 'bar' : 'line'" :spec="chartSpec" />
        </div>
      </section>
    </div>

    <div class="grid-side">
      <section class="card">
        <div class="card-head">
          <h2 class="card-title">О проекте</h2>
        </div>
        <div class="card-body">
          <p style="color: var(--text-2); font-size: var(--fs-sm)">{{ project.description }}</p>
          <dl class="kv">
            <dt>Тип</dt>
            <dd>{{ project.kind === 'series' ? 'серия расчётов' : 'расчёт фильтрации' }}</dd>
            <dt>Месторождение</dt>
            <dd>{{ project.field }}</dd>
            <dt>Наборов начальных данных</dt>
            <dd>{{ params.length }}</dd>
            <dt>Расчётов</dt>
            <dd>{{ runs.length }}</dd>
            <dt>Обновлён</dt>
            <dd>{{ dateTime(project.updatedAt) }}</dd>
          </dl>
        </div>
      </section>

      <div class="kpi-grid" style="grid-template-columns: repeat(2, minmax(0, 1fr))">
        <template v-if="seriesStats">
          <KpiItem
            label="Минимальная доля"
            :value="smart(seriesStats.min.result.filledPercent, 3)"
            unit="%"
            :hint="`d50 = ${d50Text(projects.paramsById(seriesStats.min.run.paramsId))}`"
          />
          <KpiItem
            label="Максимальная доля"
            :value="smart(seriesStats.max.result.filledPercent, 3)"
            unit="%"
            :hint="`d50 = ${d50Text(projects.paramsById(seriesStats.max.run.paramsId))}`"
          />
          <KpiItem label="Горизонт" value="90" unit="сут" />
          <KpiItem label="Время расчётов" :value="fixed(seriesStats.total / 60, 1)" unit="мин" />
        </template>
        <template v-else-if="filtrationStats">
          <KpiItem label="Срезов в расчёте" :value="filtrationStats.result.snapshots.length" />
          <KpiItem label="Горизонт" :value="duration(filtrationStats.result.finalTime)" />
          <KpiItem
            label="Средний диаметр пор"
            :value="microns(filtrationStats.result.meanPoreDiameter)"
            unit="мкм"
            :hint="`расчёт #${filtrationStats.run.id}`"
          />
          <KpiItem label="Расчётов" :value="`${runs.length} / ${done.length} завершено`" />
        </template>
        <template v-else>
          <KpiItem label="Расчётов" :value="runs.length" />
          <KpiItem label="Наборов параметров" :value="params.length" />
        </template>
      </div>

      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Наборы начальных данных</h2>
          <RouterLink
            class="card-link"
            :to="{ name: 'project-tab', params: { section: 'filters', projectId: project.id, tab: 'params' } }"
          >
            Открыть<AppIcon name="chevron-right" :size="14" />
          </RouterLink>
        </div>
        <div class="card-body">
          <dl v-if="params.length" class="kv">
            <template v-for="set in params" :key="set.id">
              <dt>{{ set.name }}</dt>
              <dd>{{ set.cakeEnabled ? 'корка' : 'без корки' }}</dd>
            </template>
          </dl>
          <p v-else class="note">Наборы начальных данных ещё не добавлены.</p>
        </div>
      </section>
    </div>
  </div>
</template>
