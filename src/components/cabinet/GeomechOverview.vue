<script setup lang="ts">
import { computed, watch } from 'vue'

import RunsTable from '@/components/cabinet/RunsTable.vue'
import SpChart from '@/components/charts/SpChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import KpiItem from '@/components/ui/KpiItem.vue'
import type { FailureParams } from '@/api/types'
import { completedRuns, type Project, type ProjectRun } from '@/domain/models'
import { useProjectsStore } from '@/stores/projects'
import type { ChartSpec } from '@/utils/charts/engine'
import { dateTime, duration, fixed, smart, timeShort } from '@/utils/format'

const FLOW = '#38bdf8'

const props = defineProps<{ project: Project; runs: ProjectRun[]; params: FailureParams[] }>()

const emit = defineEmits<{ 'new-run': []; 'new-params': [] }>()

const projects = useProjectsStore()

const done = computed(() => completedRuns(props.runs))
const recent = computed(() =>
  [...props.runs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5)
)

watch(
  done,
  (runs) => {
    for (const run of runs) void projects.ensureRunData(run)
  },
  { immediate: true }
)

const firstDone = computed(() => done.value[0] ?? null)
const firstResult = computed(() => (firstDone.value ? projects.failureResultOf(firstDone.value) : null))

const chartSpec = computed<ChartSpec | null>(() => {
  const result = firstResult.value
  if (!result?.snapshots.length) return null
  return {
    height: 260,
    series: [
      {
        name: 'Радиус зоны разрушения R',
        color: FLOW,
        area: true,
        data: result.snapshots.map((s) => [s.timeSeconds, s.radiusMeters] as [number, number])
      }
    ],
    x: { type: 'time', label: 'Время', format: (v: number) => timeShort(v) },
    y: { label: 'м', format: (v: number) => fixed(v, 4) },
    ariaLabel: 'Радиус зоны разрушения во времени'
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
            :to="{ name: 'project-tab', params: { section: 'geomech', projectId: project.id, tab: 'runs' } }"
          >
            Все расчёты<AppIcon name="chevron-right" :size="14" />
          </RouterLink>
        </div>
        <div v-if="runs.length" style="border-top: 1px solid var(--line)">
          <RunsTable :runs="recent" :project-id="project.id" section="geomech" compact />
        </div>
        <div v-else class="card-body">
          <div class="empty">
            <span class="empty-icon"><AppIcon name="play" :size="26" /></span>
            <h3>Расчёт ещё не проводился</h3>
            <p>
              {{
                params.length
                  ? 'Запустите расчёт — результаты появятся здесь в табличном и графическом виде.'
                  : 'Сначала добавьте набор начальных данных, затем запустите расчёт.'
              }}
            </p>
            <button v-if="params.length" class="btn btn-primary" type="button" @click="emit('new-run')">
              <AppIcon name="play" />Запустить расчёт
            </button>
            <button v-else class="btn btn-primary" type="button" @click="emit('new-params')">
              <AppIcon name="plus" />Добавить набор
            </button>
          </div>
        </div>
      </section>

      <section v-if="done.length && chartSpec" class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Результаты</h2>
            <div class="card-subtitle">Радиус зоны разрушения во времени, расчёт #{{ firstDone?.id }}</div>
          </div>
          <RouterLink
            class="card-link"
            :to="{ name: 'project-tab', params: { section: 'geomech', projectId: project.id, tab: 'results' } }"
          >
            Таблица и графики<AppIcon name="chevron-right" :size="14" />
          </RouterLink>
        </div>
        <div class="card-body">
          <SpChart kind="line" :spec="chartSpec" />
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
            <dt>Раздел</dt>
            <dd>геомеханика</dd>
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
        <template v-if="firstResult">
          <KpiItem
            label="Начало разрушения"
            :value="duration(firstResult.startTime)"
            :hint="`расчёт #${firstDone?.id}`"
          />
          <KpiItem label="Радиус зоны разрушения" :value="fixed(firstResult.finalRadius, 4)" unit="м" />
          <KpiItem label="Массовая доля песка" :value="smart(firstResult.sandConcentration, 4)" />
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
            :to="{ name: 'project-tab', params: { section: 'geomech', projectId: project.id, tab: 'params' } }"
          >
            Открыть<AppIcon name="chevron-right" :size="14" />
          </RouterLink>
        </div>
        <div class="card-body">
          <dl v-if="params.length" class="kv">
            <template v-for="set in params" :key="set.id">
              <dt>{{ set.name }}</dt>
              <dd>{{ smart(set.wellRadiusMm, 4) }} мм · {{ smart(set.fluidRateM3PerDay, 4) }} м³/сут</dd>
            </template>
          </dl>
          <p v-else class="note">Наборы начальных данных ещё не добавлены.</p>
        </div>
      </section>
    </div>
  </div>
</template>
