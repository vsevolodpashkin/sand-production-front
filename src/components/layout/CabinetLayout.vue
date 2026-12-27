<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'
import ToastStack from '@/components/ui/ToastStack.vue'
import Breadcrumbs from '@/components/layout/Breadcrumbs.vue'
import SidebarTree from '@/components/layout/SidebarTree.vue'
import { useBodyClass } from '@/composables/useBodyClass'
import { DEFAULT_SECTION } from '@/constants/sections'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { initials } from '@/utils/format'

useBodyClass('cabinet')

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const projects = useProjectsStore()

const sidebarOpen = ref(false)
const search = ref(String(route.query.q ?? ''))

const userInitials = computed(() => initials(auth.user?.login))
const roleLabel = computed(() => (auth.user?.role === 'ADMIN' ? 'Администратор' : 'Пользователь'))

onMounted(() => {
  void projects.loadAll()
})

watch(
  () => route.query.q,
  (q) => {
    search.value = String(q ?? '')
  }
)

watch(
  () => route.fullPath,
  () => {
    sidebarOpen.value = false
  }
)

// Сессия недействительна (истёк refresh-токен, блокировка) — возвращаем на вход.
watch(
  () => auth.isAuthenticated,
  (authenticated) => {
    if (!authenticated) router.push({ name: 'landing', query: { auth: 'login' } })
  }
)

/** Поиск из шапки: переводит на список проектов текущего раздела. */
function onSearch(): void {
  const query = search.value ? { q: search.value } : {}
  const section = typeof route.params.section === 'string' ? route.params.section : DEFAULT_SECTION
  if (route.name === 'section' && route.params.section === section) {
    router.replace({ name: 'section', params: { section }, query })
  } else {
    router.push({ name: 'section', params: { section }, query })
  }
}

async function logout(): Promise<void> {
  await auth.logout()
  projects.reset()
  router.push({ name: 'landing' })
}
</script>

<template>
  <div class="app">
    <aside id="sidebar" class="sidebar" :class="{ 'is-open': sidebarOpen }" aria-label="Разделы">
      <div class="sidebar__head">
        <RouterLink class="brand" to="/" aria-label="sand-production — на главную">
          <svg class="brand__mark" width="30" height="30" aria-hidden="true"><use href="#brand-mark" /></svg>
          <span class="brand__name">sand<span>-</span>production</span>
        </RouterLink>
        <button class="sidebar__close" type="button" aria-label="Закрыть меню" @click="sidebarOpen = false">
          <AppIcon name="close" />
        </button>
      </div>

      <nav class="sidebar__nav" aria-label="Дерево разделов">
        <SidebarTree />
      </nav>

      <div class="sidebar__foot">
        <div class="user-card">
          <span class="avatar">{{ userInitials }}</span>
          <div class="user-card__info">
            <div class="user-card__name">{{ auth.user?.login }}</div>
            <div class="user-card__role">{{ roleLabel }}</div>
          </div>
          <RouterLink class="btn btn-ghost btn-icon" :to="{ name: 'profile' }" aria-label="Профиль" title="Профиль">
            <AppIcon name="user" />
          </RouterLink>
          <button
            class="btn btn-ghost btn-icon"
            type="button"
            aria-label="Выйти из аккаунта"
            title="Выйти"
            @click="logout"
          >
            <AppIcon name="logout" />
          </button>
        </div>
      </div>
    </aside>

    <div class="sidebar-backdrop" :hidden="!sidebarOpen" @click="sidebarOpen = false"></div>

    <div class="app__main">
      <header class="topbar">
        <button
          class="topbar__menu"
          type="button"
          aria-label="Открыть меню"
          aria-controls="sidebar"
          :aria-expanded="sidebarOpen"
          @click="sidebarOpen = true"
        >
          <AppIcon name="menu" :size="20" />
        </button>

        <Breadcrumbs />

        <div class="topbar__actions">
          <label class="input-icon topbar__search">
            <AppIcon name="search" :size="16" />
            <input
              v-model="search"
              class="input"
              type="search"
              placeholder="Поиск проекта…"
              aria-label="Поиск проекта"
              @input="onSearch"
            />
          </label>
          <RouterLink class="btn btn-ghost btn-sm" to="/">
            <span data-icon="arrow-left"><AppIcon name="arrow-left" :size="15" /></span>
            На сайт
          </RouterLink>
        </div>
      </header>

      <main id="content" class="content" tabindex="-1">
        <RouterView />
      </main>
    </div>

    <ToastStack />
  </div>
</template>
