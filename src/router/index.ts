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
    path: '/privacy',
    name: 'privacy',
    component: () => import('@/pages/PrivacyPage.vue')
  },
  {
    path: '/verify-email',
    name: 'verify-email',
    component: () => import('@/pages/VerifyEmailPage.vue')
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('@/pages/ResetPasswordPage.vue')
  },
  {
    path: '/app',
    component: () => import('@/components/layout/CabinetLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: { name: 'section', params: { section: DEFAULT_SECTION } } },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('@/pages/cabinet/ProfilePage.vue')
      },
      {
        path: 'admin',
        name: 'admin',
        component: () => import('@/pages/cabinet/AdminPage.vue'),
        meta: { requiresAdmin: true }
      },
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

router.beforeEach(async (to) => {
  if (!to.matched.some((record) => record.meta.requiresAuth)) return true

  const auth = useAuthStore()
  await auth.bootstrap()
  if (!auth.isAuthenticated) {
    return { name: 'landing', query: { auth: 'login' }, replace: true }
  }
  if (to.matched.some((record) => record.meta.requiresAdmin) && !auth.isAdmin) {
    return { name: 'section', params: { section: DEFAULT_SECTION }, replace: true }
  }
  return true
})

export default router
