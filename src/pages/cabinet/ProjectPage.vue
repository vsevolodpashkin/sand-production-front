<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import FiltrationResults from '@/components/cabinet/FiltrationResults.vue'
import ProjectOverview from '@/components/cabinet/ProjectOverview.vue'
import ProjectParams from '@/components/cabinet/ProjectParams.vue'
import ProjectRuns from '@/components/cabinet/ProjectRuns.vue'
import RunModal from '@/components/cabinet/RunModal.vue'
import SeriesResults from '@/components/cabinet/SeriesResults.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { seriesCsvRows, snapshotsCsvRows } from '@/domain/export'
import {
  completedRuns,
  projectStatus,
  type FiltrationResult,
  type IntegratedResult,
  type ProjectRun
} from '@/domain/models'
import { projectMeta } from '@/domain/projectMeta'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'
import { downloadCsv } from '@/utils/csv'
import { date } from '@/utils/format'

type TabKey = 'overview' | 'params' | 'runs' | 'results'
const TABS: TabKey[] = ['overview', 'params', 'runs', 'results']

const route = useRoute()
const router = useRouter()
const projects = useProjectsStore()
const toasts = useToastStore()

const projectId = computed(() => Number(route.params.projectId))
const project = computed(() => projects.projectById(projectId.value))
const runs = computed(() => (project.value ? projects.runsOf(projectId.value) : []))
const params = computed(() => (project.value ? projects.paramsOf(projectId.value) : []))
const done = computed(() => completedRuns(runs.value))

const tab = computed<TabKey>(() => {
  const value = String(route.params.tab ?? 'overview') as TabKey
  return TABS.includes(value) ? value : 'overview'
})

const view = computed<'table' | 'charts'>(() => (route.query.view === 'charts' ? 'charts' : 'table'))
const compare = computed(() => route.query.compare === '1')
const resultRunId = computed(() => (route.query.run ? Number(route.query.run) : null))

const resultRun = computed<ProjectRun | null>(() => {
  const wanted = resultRunId.value ? done.value.find((r) => r.id === resultRunId.value) : null
  return wanted ?? done.value[0] ?? null
})

/** Парная серия для сравнения: тот же размер, другая модель корки. */
const otherSeriesRuns = computed<ProjectRun[] | null>(() => {
  if (project.value?.kind !== 'series') return null
  const other = projects.projects.find(
    (p) => p.kind === 'series' && p.id !== project.value?.id && projects.runsOf(p.id).length === runs.value.length
  )
  return other ? projects.runsOf(other.id) : null
})

function tabHref(key: TabKey) {
  return key === 'overview'
    ? { name: 'project' as const, params: { section: 'filters', projectId: projectId.value } }
    : { name: 'project-tab' as const, params: { section: 'filters', projectId: projectId.value, tab: key } }
}

function setQuery(patch: Record<string, string | null>): void {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries({ ...route.query, ...patch })) {
    if (typeof value === 'string' && value !== '') query[key] = value
  }
  router.replace({ name: route.name!, params: route.params, query })
}

function resultOf(run: ProjectRun): FiltrationResult | IntegratedResult | null {
  return projects.resultOf(run)
}

function exportProject(): void {
  if (!project.value) return
  if (project.value.kind === 'series') {
    downloadCsv(
      `sand-production_${project.value.id}.csv`,
      seriesCsvRows(
        runs.value,
        (id) => projects.paramsById(id),
        (run) => {
          const value = resultOf(run)
          return value && 'filledPercent' in value ? value : null
        }
      )
    )
    toasts.push('Файл CSV сформирован', 'download')
    return
  }

  const run = resultRun.value
  const value = run ? resultOf(run) : null
  if (!run || !value || !('snapshots' in value)) return
  downloadCsv(
    `sand-production_${project.value.id}_run-${run.id}.csv`,
    snapshotsCsvRows(run, projects.paramsById(run.paramsId), value)
  )
  toasts.push('Файл CSV сформирован', 'download')
}

/* ---------------------------------------------------------------------- */
/* Запуск расчёта                                                          */
/* ---------------------------------------------------------------------- */

const runModalOpen = ref(false)

function openRunModal(): void {
  if (!params.value.length) {
    toasts.push('Сначала добавьте набор начальных данных', 'info')
    return
  }
  runModalOpen.value = true
}
</script>

<template>
  <div v-if="projects.loaded && !project" class="card">
    <EmptyState icon="folder" title="Проект не найден" text="Возможно, он был удалён или ссылка устарела.">
      <RouterLink class="btn btn-primary" :to="{ name: 'section', params: { section: 'filters' } }">
        К списку проектов
      </RouterLink>
    </EmptyState>
  </div>

  <div v-else-if="project">
    <RouterLink class="back-link" :to="{ name: 'section', params: { section: 'filters' } }">
      <AppIcon name="arrow-left" />Проекты раздела «Фильтры»
    </RouterLink>

    <div class="page-head">
      <div>
        <span class="eyebrow">Проект</span>
        <h1 class="page-head__title">{{ project.name }}</h1>
        <div class="page-meta">
          <StatusBadge :code="projectStatus(runs)" />
          <span
            v-for="chip in projectMeta(project, runs, params)"
            :key="chip.text"
            class="chip"
            :class="chip.cls"
          >
            {{ chip.text }}
          </span>
          <span class="muted">Обновлён {{ date(project.updatedAt) }}</span>
        </div>
      </div>
      <div class="page-head__actions">
        <button v-if="done.length" class="btn btn-secondary" type="button" @click="exportProject">
          <AppIcon name="download" />Экспорт CSV
        </button>
        <button class="btn btn-primary" type="button" @click="openRunModal">
          <AppIcon name="play" />Запустить расчёт
        </button>
      </div>
    </div>

    <div class="tabs" role="tablist">
      <RouterLink
        v-for="item in [
          { key: 'overview', label: 'Обзор', count: null },
          { key: 'params', label: 'Параметры', count: params.length },
          { key: 'runs', label: 'Расчёты', count: runs.length },
          { key: 'results', label: 'Результаты', count: done.length }
        ]"
        :key="item.key"
        class="tab"
        role="tab"
        :to="tabHref(item.key as TabKey)"
        :aria-selected="tab === item.key"
      >
        {{ item.label }}<span v-if="item.count !== null" class="count">{{ item.count }}</span>
      </RouterLink>
    </div>

    <ProjectOverview v-if="tab === 'overview'" :project="project" :runs="runs" :params="params" @new-run="openRunModal" />

    <ProjectParams v-else-if="tab === 'params'" :project="project" :params="params" />

    <ProjectRuns v-else-if="tab === 'runs'" :project="project" :runs="runs" @new-run="openRunModal" />

    <template v-else>
      <div v-if="!done.length" class="card">
        <EmptyState
          icon="chart"
          title="Результатов пока нет"
          text="Результаты появятся после завершения расчёта: итоговые величины, срезы по времени, профили концентрации и пористости."
        />
      </div>

      <SeriesResults
        v-else-if="project.kind === 'series'"
        :project="project"
        :runs="runs"
        :other-runs="otherSeriesRuns"
        :view="view"
        :compare="compare"
        @update:view="(value) => setQuery({ view: value === 'charts' ? 'charts' : null })"
        @update:compare="(value) => setQuery({ compare: value ? '1' : null })"
      />

      <FiltrationResults
        v-else-if="resultRun"
        :project="project"
        :run="resultRun"
        :params="projects.paramsById(resultRun.paramsId)"
        :completed="done"
        :view="view"
        @update:view="(value) => setQuery({ view: value === 'charts' ? 'charts' : null })"
        @update:run="(runId) => setQuery({ run: String(runId) })"
      />
    </template>

    <RunModal
      v-if="params.length"
      :open="runModalOpen"
      :project="project"
      :params="params"
      @close="runModalOpen = false"
    />
  </div>

  <p v-else class="note">Загрузка проекта…</p>
</template>
