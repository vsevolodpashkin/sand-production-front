<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import FiltrationResults from '@/components/cabinet/FiltrationResults.vue'
import FinalFieldsMatrix from '@/components/cabinet/FinalFieldsMatrix.vue'
import ParticleTable from '@/components/cabinet/ParticleTable.vue'
import SpChart from '@/components/charts/SpChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import KpiItem from '@/components/ui/KpiItem.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { completedRuns, d50Of, type FiltrationResult, type IntegratedResult } from '@/domain/models'
import { useProjectsStore } from '@/stores/projects'
import type { ChartSpec } from '@/utils/charts/engine'
import { dateTime, duration, fixed, microns, outcomeLabel, smart } from '@/utils/format'

const route = useRoute()
const projects = useProjectsStore()

const projectId = computed(() => Number(route.params.projectId))
const runId = computed(() => Number(route.params.runId))

const project = computed(() => projects.projectById(projectId.value))
const runs = computed(() => (project.value ? projects.runsOf(projectId.value) : []))
const run = computed(() => projects.runById(projectId.value, runId.value))
const params = computed(() => (run.value ? projects.paramsById(run.value.paramsId) : undefined))
const completed = computed(() => completedRuns(runs.value))

const result = computed<FiltrationResult | IntegratedResult | null>(() =>
  run.value ? projects.resultOf(run.value) : null
)

const view = ref<'table' | 'charts'>('table')

watch(
  () => [run.value?.id, run.value?.status],
  () => {
    if (run.value) void projects.ensureRunData(run.value)
  },
  { immediate: true }
)

/* ---------------------------------------------------------------------- */
/* Интегрированный расчёт                                                  */
/* ---------------------------------------------------------------------- */

const integrated = computed<IntegratedResult | null>(() =>
  result.value && 'filledPercent' in result.value ? result.value : null
)

const filtration = computed<FiltrationResult | null>(() =>
  result.value && 'snapshots' in result.value ? result.value : null
)

const seriesChart = computed<ChartSpec | null>(() => {
  if (!project.value || project.value.kind !== 'series') return null
  const items = runs.value
    .map((item) => ({ item, value: projects.resultOf(item) }))
    .filter((entry): entry is { item: (typeof runs.value)[number]; value: IntegratedResult } =>
      !!entry.value && 'filledPercent' in entry.value
    )
  if (!items.length) return null
  const index = items.findIndex((entry) => entry.item.id === run.value?.id)
  return {
    height: 280,
    categories: items.map((entry) => smart(d50Of(projects.paramsById(entry.item.paramsId)), 3)),
    series: [
      {
        name: 'Доля пересыпанного забоя',
        color: '#f2b84b',
        values: items.map((entry) => (entry.value as IntegratedResult).filledPercent)
      }
    ],
    highlight: index >= 0 ? index : null,
    x: { label: 'd50, мкм' },
    y: { type: 'log', label: 'Доля, %' },
    ariaLabel: 'Место расчёта в серии'
  }
})

const progressPercent = computed(() => Math.round((run.value?.progress ?? 0) * 100))
</script>

<template>
  <div v-if="projects.loaded && (!project || !run)" class="card">
    <EmptyState icon="chart" title="Расчёт не найден" text="Возможно, он был удалён или ссылка устарела.">
      <RouterLink class="btn btn-primary" :to="{ name: 'section', params: { section: 'filters' } }">
        К списку проектов
      </RouterLink>
    </EmptyState>
  </div>

  <div v-else-if="project && run">
    <RouterLink class="back-link" :to="{ name: 'project', params: { section: 'filters', projectId: project.id } }">
      <AppIcon name="arrow-left" />{{ project.name }}
    </RouterLink>

    <div class="page-head">
      <div>
        <span class="eyebrow">
          {{ run.type === 'integrated' ? 'Интегрированный расчёт' : 'Расчёт фильтрации' }}
        </span>
        <h1 class="page-head__title">Расчёт #{{ run.id }} · {{ run.label }}</h1>
        <div class="page-meta">
          <StatusBadge :code="run.status" />
          <span class="chip" :class="{ 'chip-flow': run.method === 'RADIAL' }">{{ run.method }}</span>
          <span class="chip" :class="{ 'chip-sand': run.cakeEnabled }">
            {{ run.cakeEnabled ? 'корка' : 'без корки' }}
          </span>
          <span v-if="params" class="chip">{{ params.name }}</span>
        </div>
      </div>
      <div class="page-head__actions">
        <RouterLink
          class="btn btn-secondary"
          :to="{ name: 'project-tab', params: { section: 'filters', projectId: project.id, tab: 'results' } }"
        >
          <AppIcon name="chart" />Результаты проекта
        </RouterLink>
      </div>
    </div>

    <section class="card">
      <div class="card-body">
        <div class="timeline">
          <div class="timeline__item"><span>Создан</span><b>{{ dateTime(run.createdAt) }}</b></div>
          <div class="timeline__item"><span>Запущен</span><b>{{ dateTime(run.startedAt) }}</b></div>
          <div class="timeline__item"><span>Завершён</span><b>{{ dateTime(run.finishedAt) }}</b></div>
          <div class="timeline__item">
            <span>Длительность</span>
            <b>{{ run.wallClockSeconds ? duration(run.wallClockSeconds) : '—' }}</b>
          </div>
          <div v-if="filtration?.steps" class="timeline__item">
            <span>Шагов по времени</span><b>{{ filtration.steps }}</b>
          </div>
        </div>
      </div>
    </section>

    <template v-if="run.status === 'FAILED'">
      <div class="alert alert-bad">
        <AppIcon name="alert" :size="18" />
        <div>
          <strong>Расчёт завершился ошибкой</strong><br />
          <code>{{ run.errorMessage || 'Неизвестная ошибка' }}</code>
        </div>
      </div>
      <section class="card">
        <div class="card-body">
          <p class="note">
            Результаты недоступны. Проверьте набор начальных данных и параметры сетки, затем запустите расчёт повторно.
          </p>
        </div>
      </section>
    </template>

    <template v-else-if="run.status === 'RUNNING' || run.status === 'PENDING'">
      <div class="running-card">
        <div class="running-card__head">
          <AppIcon name="clock" :size="18" />Расчёт выполняется
          <span class="mono muted">{{ progressPercent }} %</span>
        </div>
        <div class="progress"><i :style="{ width: progressPercent + '%' }"></i></div>
        <div class="running-card__hint">
          Результаты появятся автоматически после завершения: итоговые величины, срезы по времени и профили.
        </div>
      </div>
    </template>

    <template v-else-if="run.type === 'integrated' && integrated">
      <div class="kpi-grid kpi-grid--4">
        <KpiItem label="Доля пересыпанного забоя" :value="smart(integrated.filledPercent, 3)" unit="%" />
        <KpiItem
          label="Высота подушки"
          :value="smart(integrated.bedHeight, 3)"
          unit="м"
          :hint="integrated.wellboreHeight ? `высота забоя ${smart(integrated.wellboreHeight, 3)} м` : ''"
        />
        <KpiItem label="Масса песка" :value="smart(integrated.sandMass, 3)" unit="кг" />
        <KpiItem label="Радиус зоны разрушения" :value="fixed(integrated.failureRadius, 4)" unit="м" />
        <KpiItem label="Средний диаметр пор" :value="microns(integrated.meanPoreDiameter, 6)" unit="мкм" />
        <KpiItem label="Начало разрушения" :value="duration(integrated.failureStartTime)" hint="t_start" />
        <KpiItem
          label="Время заполнения"
          :value="integrated.bedFillingTime ? duration(integrated.bedFillingTime) : 'Не достигнуто'"
        />
        <KpiItem label="Время расчёта" :value="duration(run.wallClockSeconds)" />
      </div>

      <div class="grid-2">
        <section class="card chart-card">
          <div class="card-head">
            <div>
              <h2 class="card-title">Место в серии</h2>
              <div class="card-subtitle">Доля пересыпанного забоя по d50, выделен текущий расчёт</div>
            </div>
            <RouterLink
              class="card-link"
              :to="{ name: 'project-tab', params: { section: 'filters', projectId: project.id, tab: 'results' } }"
            >
              Все результаты<AppIcon name="chevron-right" :size="14" />
            </RouterLink>
          </div>
          <div class="card-body">
            <SpChart v-if="seriesChart" kind="bar" :spec="seriesChart" />
            <p v-else class="note">В серии нет других завершённых расчётов.</p>
          </div>
        </section>

        <div class="grid-side">
          <section class="card">
            <div class="card-head">
              <h2 class="card-title">Параметры расчёта</h2>
            </div>
            <div class="card-body">
              <dl class="kv">
                <dt>Горизонт</dt>
                <dd>{{ duration(integrated.settings.timeHorizonSeconds) }}</dd>
                <dt>Шаг временной сетки</dt>
                <dd>{{ smart(integrated.settings.timeStepSeconds, 3) }} с</dd>
                <dt>Внутренний шаг Рунге–Кутты</dt>
                <dd>{{ smart(integrated.settings.nwaTimeStepSeconds, 3) }} с</dd>
                <dt>Период записи</dt>
                <dd>{{ smart(integrated.settings.outputIntervalSeconds, 4) }} с</dd>
                <dt>Постановка фильтрации</dt>
                <dd>{{ run.method }}</dd>
                <dt>Исход</dt>
                <dd>{{ outcomeLabel(integrated.outcome) }}</dd>
              </dl>
            </div>
          </section>

          <section v-if="params" class="card">
            <div class="card-head">
              <h2 class="card-title">Гранулометрия фильтра</h2>
            </div>
            <div class="card-body">
              <ParticleTable :types="params.particleTypes" />
            </div>
          </section>
        </div>
      </div>
    </template>

    <template v-else-if="filtration">
      <FiltrationResults
        :project="project"
        :run="run"
        :params="params"
        :completed="completed"
        hide-run-selector
        :view="view"
        @update:view="(value) => (view = value)"
      />
      <FinalFieldsMatrix v-if="filtration.finalSigma || filtration.finalConcentration" :run="run" :params="params" :result="filtration" />
    </template>

    <p v-else class="note">Загрузка результатов расчёта…</p>
  </div>

  <p v-else class="note">Загрузка расчёта…</p>
</template>
