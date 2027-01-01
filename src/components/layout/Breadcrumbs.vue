<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { DEFAULT_SECTION, sectionById, sectionKey } from '@/constants/sections'
import { useProjectsStore } from '@/stores/projects'

const route = useRoute()
const projects = useProjectsStore()

const section = computed(() => sectionById(String(route.params.section)) ?? sectionById(DEFAULT_SECTION)!)

const projectId = computed(() => (route.params.projectId ? Number(route.params.projectId) : null))
const project = computed(() => (projectId.value ? projects.projectById(projectId.value) : undefined))

/** Страницы вне дерева разделов: профиль и администрирование. */
const standaloneTitle = computed(() => {
  if (route.name === 'profile') return 'Профиль'
  if (route.name === 'admin') return 'Администрирование'
  return null
})

const runId = computed(() => (route.params.runId ? Number(route.params.runId) : null))
const run = computed(() =>
  projectId.value && runId.value
    ? projects.runById(projectId.value, runId.value, sectionKey(String(route.params.section)))
    : undefined
)
</script>

<template>
  <nav class="crumbs" aria-label="Хлебные крошки">
    <RouterLink :to="{ name: 'section', params: { section: DEFAULT_SECTION } }">Моделирование</RouterLink>
    <span class="sep">/</span>
    <span v-if="standaloneTitle" class="current">{{ standaloneTitle }}</span>
    <template v-else-if="project">
      <RouterLink :to="{ name: 'section', params: { section: section.id } }">{{ section.name }}</RouterLink>
      <span class="sep">/</span>
      <RouterLink :to="{ name: 'project', params: { section: section.id, projectId: project.id } }">
        {{ project.name }}
      </RouterLink>
    </template>
    <span v-else class="current">{{ section.name }}</span>
    <template v-if="run">
      <span class="sep">/</span>
      <span class="current">Расчёт #{{ run.id }}</span>
    </template>
  </nav>
</template>
