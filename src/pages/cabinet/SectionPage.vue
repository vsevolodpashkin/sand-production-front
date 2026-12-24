<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import SectionStub from '@/components/cabinet/SectionStub.vue'
import ProjectsPage from '@/pages/cabinet/ProjectsPage.vue'
import { DEFAULT_SECTION, sectionById } from '@/constants/sections'

const route = useRoute()
const router = useRouter()

const section = computed(() => sectionById(String(route.params.section)) ?? null)

watch(
  section,
  (value) => {
    if (!value) router.replace({ name: 'section', params: { section: DEFAULT_SECTION } })
  },
  { immediate: true }
)
</script>

<template>
  <ProjectsPage v-if="section?.available" />
  <SectionStub v-else-if="section" :section="section" />
</template>
