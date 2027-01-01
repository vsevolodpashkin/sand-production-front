<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'
import { SECTIONS } from '@/constants/sections'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'

const route = useRoute()
const router = useRouter()
const projects = useProjectsStore()
const auth = useAuthStore()

const open = ref(true)
const tree = ref<HTMLElement | null>(null)

function go(sectionId: string): void {
  router.push({ name: 'section', params: { section: sectionId } })
}

function onKeydown(ev: KeyboardEvent): void {
  if (!tree.value) return
  const items = Array.from(tree.value.querySelectorAll<HTMLElement>('[role="treeitem"]'))
  const index = items.indexOf(document.activeElement as HTMLElement)
  if (index === -1) return
  const focus = (node: HTMLElement | undefined) => node?.focus()

  if (ev.key === 'ArrowDown') {
    ev.preventDefault()
    focus(items[Math.min(items.length - 1, index + 1)])
  } else if (ev.key === 'ArrowUp') {
    ev.preventDefault()
    focus(items[Math.max(0, index - 1)])
  } else if (ev.key === 'Home') {
    ev.preventDefault()
    focus(items[0])
  } else if (ev.key === 'End') {
    ev.preventDefault()
    focus(items[items.length - 1])
  } else if (ev.key === 'ArrowLeft' && (document.activeElement as HTMLElement).classList.contains('tree-root')) {
    ev.preventDefault()
    open.value = false
  } else if (ev.key === 'ArrowRight' && (document.activeElement as HTMLElement).classList.contains('tree-root')) {
    ev.preventDefault()
    open.value = true
  }
}
</script>

<template>
  <div ref="tree" class="tree" role="tree" aria-label="Разделы моделирования" @keydown="onKeydown">
    <button
      class="tree-root"
      type="button"
      role="treeitem"
      :aria-expanded="open"
      @click="open = !open"
    >
      <AppIcon name="chevron-down" :size="14" /><span>Моделирование</span>
    </button>
    <div class="tree-children" role="group" :hidden="!open">
      <button
        v-for="section in SECTIONS"
        :key="section.id"
        class="tree-item"
        :class="{ 'is-locked': !section.available }"
        type="button"
        role="treeitem"
        :aria-current="route.params.section === section.id ? 'page' : undefined"
        :aria-selected="route.params.section === section.id"
        @click="go(section.id)"
      >
        <AppIcon :name="section.icon" :size="18" />
        <span>{{ section.name }}</span>
        <span v-if="section.available" class="tree-count" title="Проектов">{{ projects.projects.length }}</span>
        <span v-else class="tree-meta">скоро</span>
      </button>
    </div>

    <div class="tree-account">
      <RouterLink
        class="tree-item"
        :to="{ name: 'profile' }"
        :aria-current="route.name === 'profile' ? 'page' : undefined"
      >
        <AppIcon name="user" :size="18" />
        <span>Профиль</span>
      </RouterLink>
      <RouterLink
        v-if="auth.isAdmin"
        class="tree-item"
        :to="{ name: 'admin' }"
        :aria-current="route.name === 'admin' ? 'page' : undefined"
      >
        <AppIcon name="key" :size="18" />
        <span>Администрирование</span>
      </RouterLink>
    </div>
  </div>
</template>
