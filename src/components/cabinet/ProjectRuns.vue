<script setup lang="ts">
import RunsTable from '@/components/cabinet/RunsTable.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import type { SectionKey } from '@/constants/sections'
import type { Project, ProjectRun } from '@/domain/models'

withDefaults(defineProps<{ project: Project; runs: ProjectRun[]; section?: SectionKey }>(), { section: 'filters' })

const emit = defineEmits<{ 'new-run': [] }>()
</script>

<template>
  <div v-if="!runs.length" class="card">
    <EmptyState icon="play" title="Расчётов пока нет" text="Запустите первый расчёт по набору начальных данных.">
      <button class="btn btn-primary" type="button" @click="emit('new-run')">
        <AppIcon name="play" />Запустить расчёт
      </button>
    </EmptyState>
  </div>

  <div v-else>
    <RunsTable :runs="runs" :project-id="project.id" :section="section" :show-type="project.kind === 'series'" />
    <p class="table-note">
      Расчёт выполняется асинхронно: «В очереди» → «Выполняется» → «Завершён» или «Ошибка». Откройте расчёт, чтобы
      увидеть итоги, срезы и профили.
    </p>
  </div>
</template>
