<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import NewProjectModal from '@/components/cabinet/NewProjectModal.vue'
import SpChart from '@/components/charts/SpChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import KpiItem from '@/components/ui/KpiItem.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { sectionById, sectionKey } from '@/constants/sections'
import { completedRuns, projectStatus, type ProjectRun } from '@/domain/models'
import { geomechMeta, projectMeta } from '@/domain/projectMeta'
import { useProjectsStore } from '@/stores/projects'
import type { ChartSpec } from '@/utils/charts/engine'
import { date, plural } from '@/utils/format'

type StatusFilter = 'all' | 'done' | 'none' | 'running' | 'failed'

const route = useRoute()
const router = useRouter()
const projects = useProjectsStore()

const sectionId = computed(() => sectionKey(String(route.params.section)))
const section = computed(() => sectionById(sectionId.value))
const isGeomech = computed(() => sectionId.value === 'geomech')

const q = ref(String(route.query.q ?? ''))
const status = ref<StatusFilter>('all')
const sort = ref<'recent' | 'name'>('recent')
const modalOpen = ref(false)

watch(
  () => route.query.q,
  (value) => {
    q.value = String(value ?? '')
  }
)

function onSearch(): void {
  router.replace({ name: 'section', params: { section: sectionId.value }, query: q.value ? { q: q.value } : {} })
}

const cards = computed(() =>
  projects.projects.map((project) => {
    const runs = projects.runsOf(project.id, sectionId.value)
    if (isGeomech.value) {
      const params = projects.failureParamsOf(project.id)
      return { project, runs, chips: geomechMeta(runs, params) }
    }
    const params = projects.paramsOf(project.id)
    return { project, runs, chips: projectMeta(project, runs, params) }
  })
)

const stats = computed(() => {
  let total = 0
  let done = 0
  let running = 0
  let failed = 0
  for (const card of cards.value) {
    for (const run of card.runs) {
      total++
      if (run.status === 'COMPLETED') done++
      else if (run.status === 'FAILED') failed++
      else running++
    }
  }
  return { projects: cards.value.length, total, done, running, failed }
})

const filtered = computed(() => {
  const query = q.value.trim().toLowerCase()
  const list = cards.value.filter((card) => {
    if (query && `${card.project.name} ${card.project.description}`.toLowerCase().indexOf(query) === -1) {
      return false
    }
    const st = projectStatus(card.runs)
    if (status.value === 'done' && st !== 'COMPLETED') return false
    if (status.value === 'none' && st !== 'NONE') return false
    if (status.value === 'running' && st !== 'RUNNING') return false
    if (status.value === 'failed' && st !== 'FAILED') return false
    return true
  })
  return list.sort((a, b) =>
    sort.value === 'name'
      ? a.project.name.localeCompare(b.project.name, 'ru')
      : new Date(b.project.updatedAt).getTime() - new Date(a.project.updatedAt).getTime()
  )
})

const isFiltered = computed(() => q.value.trim() !== '' || status.value !== 'all')

function resetFilters(): void {
  q.value = ''
  status.value = 'all'
  router.replace({ name: 'section', params: { section: sectionId.value }, query: {} })
}

/* ---------------------------------------------------------------------- */
/* Спарклайны карточек                                                     */
/* ---------------------------------------------------------------------- */

const sparks = ref<Record<number, ChartSpec | null>>({})
let sparkToken = 0

function sparkSpec(runs: ProjectRun[]): ChartSpec | null {
  const done = completedRuns(runs)
  if (!done.length) return null

  if (isGeomech.value) {
    const result = projects.failureResultOf(done[0])
    if (!result?.snapshots.length) return null
    return {
      values: result.snapshots.map((s) => s.radiusMeters),
      color: '#38bdf8',
      height: 48,
      ariaLabel: 'Радиус зоны разрушения во времени'
    }
  }

  const first = projects.integratedResultOf(done[0]) ?? projects.filtrationResultOf(done[0])
  if (!first) return null

  if ('filledPercent' in first) {
    const values = done
      .map((run) => projects.integratedResultOf(run)?.filledPercent ?? null)
      .filter((v): v is number => v !== null)
    return values.length
      ? { values, log: true, color: '#f2b84b', height: 48, ariaLabel: 'Доля пересыпанного забоя по d50' }
      : null
  }

  if (!first.snapshots.length) return null
  return {
    values: first.snapshots.map((s) => s.dPore),
    color: '#38bdf8',
    height: 48,
    ariaLabel: 'Средний диаметр пор во времени'
  }
}

async function buildSparks(): Promise<void> {
  const token = ++sparkToken
  const next: Record<number, ChartSpec | null> = {}
  for (const card of cards.value) {
    const done = completedRuns(card.runs)
    if (done.length) await projects.ensureRunData(done[0])
    if (token !== sparkToken) return
    next[card.project.id] = sparkSpec(card.runs)
  }
  if (token === sparkToken) sparks.value = next
}

watch(
  [() => projects.loaded, () => projects.runs],
  () => {
    if (projects.loaded) void buildSparks()
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <span class="eyebrow">Раздел</span>
        <h1 class="page-head__title">{{ section?.name ?? 'Фильтры' }}</h1>
        <p class="page-head__desc">{{ section?.description }}</p>
      </div>
      <div class="page-head__actions">
        <button class="btn btn-primary" type="button" @click="modalOpen = true">
          <AppIcon name="plus" />Новый проект
        </button>
      </div>
    </div>

    <div class="kpi-grid kpi-grid--5">
      <KpiItem label="Проектов" :value="stats.projects" />
      <KpiItem label="Расчётов" :value="stats.total" />
      <KpiItem label="Завершено" :value="stats.done" tone="ok" />
      <KpiItem label="В работе" :value="stats.running" tone="info" />
      <KpiItem label="С ошибкой" :value="stats.failed" tone="bad" />
    </div>

    <div v-if="projects.error" class="alert alert-bad">
      <AppIcon name="alert" :size="18" />
      <div>
        <strong>Не удалось загрузить данные</strong><br />
        <code>{{ projects.error }}</code>
      </div>
    </div>

    <div
      v-if="!isGeomech && projects.loaded && !projects.apiProvidesWellLink && projects.unassignedCount > 0"
      class="alert alert-info"
    >
      <AppIcon name="info" :size="18" />
      <div>
        Backend не связывает наборы и расчёты со скважинами, поэтому показаны только сущности, созданные в этом
        браузере. Требуемые поля и методы — в <code>docs/missing-rest-methods.md</code>.
      </div>
    </div>

    <div class="toolbar">
      <label class="input-icon toolbar__search">
        <AppIcon name="search" />
        <input
          v-model="q"
          class="input"
          type="search"
          placeholder="Поиск по названию и описанию…"
          aria-label="Поиск проектов"
          @input="onSearch"
        />
      </label>
      <select v-model="status" class="select" aria-label="Фильтр по статусу">
        <option value="all">Все статусы</option>
        <option value="done">С расчётом</option>
        <option value="none">Без расчёта</option>
        <option value="running">В работе</option>
        <option value="failed">С ошибкой</option>
      </select>
      <select v-model="sort" class="select" aria-label="Сортировка">
        <option value="recent">Сначала недавние</option>
        <option value="name">По названию</option>
      </select>
      <span class="toolbar__count">
        {{ filtered.length }} {{ plural(filtered.length, 'проект', 'проекта', 'проектов') }}
      </span>
    </div>

    <p v-if="projects.loading && !projects.loaded" class="note">Загрузка проектов…</p>

    <div v-if="!filtered.length && projects.loaded" class="card">
      <EmptyState
        icon="search"
        :title="isFiltered ? 'Ничего не найдено' : 'Проектов пока нет'"
        :text="
          isFiltered
            ? 'Попробуйте изменить запрос или сбросить фильтр по статусу.'
            : 'Создайте первый проект — набор параметров можно добавить сразу или позже.'
        "
      >
        <button v-if="isFiltered" class="btn btn-secondary" type="button" @click="resetFilters">
          Сбросить фильтры
        </button>
        <button v-else class="btn btn-primary" type="button" @click="modalOpen = true">
          <AppIcon name="plus" />Новый проект
        </button>
      </EmptyState>
    </div>

    <div v-else class="projects">
      <RouterLink
        v-for="card in filtered"
        :key="card.project.id"
        class="project-card"
        :to="{ name: 'project', params: { section: sectionId, projectId: card.project.id } }"
      >
        <div class="project-card__head">
          <div class="project-card__title">{{ card.project.name }}</div>
          <StatusBadge :code="projectStatus(card.runs)" />
        </div>
        <p class="project-card__desc">{{ card.project.description }}</p>
        <div class="project-card__meta">
          <span
            v-for="chip in card.chips"
            :key="chip.text"
            class="chip"
            :class="chip.cls"
          >
            {{ chip.text }}
          </span>
        </div>
        <div class="project-card__spark">
          <SpChart v-if="sparks[card.project.id]" kind="sparkline" :spec="sparks[card.project.id]!" />
          <span v-else class="muted" style="display: grid; place-items: center; height: 100%; font-size: var(--fs-xs)">
            {{ card.runs.length ? 'Нет завершённых расчётов' : 'Расчёт ещё не запускался' }}
          </span>
        </div>
        <div class="project-card__foot">
          <span>Обновлён {{ date(card.project.updatedAt) }}</span>
          <span class="project-card__open">Открыть<AppIcon name="chevron-right" :size="14" /></span>
        </div>
      </RouterLink>
    </div>

    <NewProjectModal :open="modalOpen" :section="sectionId" @close="modalOpen = false" />
  </div>
</template>
