import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

import { DEFAULT_SECTION } from '@/constants/sections'
import { useAuthStore } from '@/stores/auth'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'landing',
    component: () => import('@/pages/LandingPage.vue')
  },
  {
    path: '/app',
    component: () => import('@/components/layout/CabinetLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: { name: 'section', params: { section: DEFAULT_SECTION } } },
      {
        path: ':section',
        name: 'section',
        component: () => import('@/pages/cabinet/SectionPage.vue')
      },
      {
        path: ':section/:projectId',
        name: 'project',
        component: () => import('@/pages/cabinet/ProjectPage.vue')
      },
      {
        path: ':section/:projectId/:tab',
        name: 'project-tab',
        component: () => import('@/pages/cabinet/ProjectPage.vue')
      },
      {
        path: ':section/:projectId/run/:runId',
        name: 'run',
        component: () => import('@/pages/cabinet/RunPage.vue')
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, _from, savedPosition) {
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    if (savedPosition) return savedPosition
    return { top: 0 }
  }
})

router.beforeEach((to) => {
  if (!to.meta.requiresAuth) return true
  const auth = useAuthStore()
  if (!auth.isAuthenticated) {
    return { name: 'landing', query: { auth: 'login' }, replace: true }
  }
  return true
})

export default router
