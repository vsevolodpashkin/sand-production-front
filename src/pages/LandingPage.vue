<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AuthModal from '@/components/auth/AuthModal.vue'
import SpChart from '@/components/charts/SpChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useBodyClass } from '@/composables/useBodyClass'
import demo from '@/constants/landing-demo.json'
import { useAuthStore } from '@/stores/auth'
import type { ChartSpec } from '@/utils/charts/engine'
import { initials, outcomeLabel, sci, smart } from '@/utils/format'

useBodyClass('landing')

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const docsBase = (import.meta.env.VITE_DOCS_BASE_URL || '').replace(/\/$/, '')
const year = new Date().getFullYear()

/* ---------------------------------------------------------------------- */
/* Авторизация                                                             */
/* ---------------------------------------------------------------------- */

const authOpen = ref(false)
const authTab = ref<'login' | 'application'>('login')

function openAuth(tab: 'login' | 'application' = 'login'): void {
  if (auth.isAuthenticated) {
    router.push({ name: 'section', params: { section: 'filters' } })
    return
  }
  authTab.value = tab
  authOpen.value = true
}

watch(
  () => route.query.auth,
  (value) => {
    if (value === 'login' || value === 'application') openAuth(value)
  },
  { immediate: true }
)

// Сессия определяется сервером: проверяем её при открытии страницы.
onMounted(() => {
  void auth.bootstrap()
})

/* ---------------------------------------------------------------------- */
/* Шапка и навигация                                                       */
/* ---------------------------------------------------------------------- */

const navOpen = ref(false)
const scrolled = ref(false)

function onScroll(): void {
  scrolled.value = window.scrollY > 8
}

/* ---------------------------------------------------------------------- */
/* Частицы песка на схеме                                                  */
/* ---------------------------------------------------------------------- */

interface Grain {
  cls: string
  cx: string
  cy: string
  r: string
  fill: string
  style: Record<string, string>
}

/** Детерминированный генератор случайных чисел — схема одинакова при каждой загрузке. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const grains = computed<Grain[]>(() => {
  const rnd = mulberry32(20261223)
  const out: Grain[] = []

  const add = (cls: string, cx: number, cy: number, r: number, dur: number, delay: number, dx?: number, dy?: number) => {
    const style: Record<string, string> = {
      '--dur': dur.toFixed(2) + 's',
      '--delay': (-delay).toFixed(2) + 's'
    }
    if (dx !== undefined) style['--dx'] = dx.toFixed(1) + 'px'
    if (dy !== undefined) style['--dy'] = dy.toFixed(1) + 'px'
    out.push({
      cls: 'grain ' + cls,
      cx: cx.toFixed(1),
      cy: cy.toFixed(1),
      r: r.toFixed(1),
      fill: r > 2.6 ? '#f2b84b' : '#f8d08a',
      style
    })
  }

  // Из пласта к фильтру: слева и справа
  for (let i = 0; i < 16; i++) {
    const y = 208 + rnd() * 156
    const r = 1.6 + rnd() * 1.8
    const dur = 5 + rnd() * 4

    const startLeft = 118 + rnd() * 72
    const endLeft = 268 + rnd() * 34
    add('', startLeft, y, r, dur, rnd() * dur, endLeft - startLeft)

    const startRight = 430 + rnd() * 72
    const endRight = 352 - rnd() * 34
    add('grain--right', startRight, y + (rnd() - 0.5) * 12, r, dur, rnd() * dur, startRight - endRight)
  }

  // В стволе: осаждение на забой
  for (let i = 0; i < 7; i++) {
    const x = 278 + rnd() * 84
    const y0 = 236 + rnd() * 110
    const endY = 424 - rnd() * 12
    add('grain--fall', x, y0, 1.6 + rnd() * 1.4, 4 + rnd() * 3, rnd() * 6, undefined, endY - y0)
  }

  return out
})

/* ---------------------------------------------------------------------- */
/* Мини-графики                                                            */
/* ---------------------------------------------------------------------- */

const heroSpark = computed<ChartSpec>(() => ({
  values: demo.heroSpark,
  log: true,
  color: '#f2b84b',
  height: 58,
  ariaLabel: 'Доля пересыпанного забоя по d50, логарифмическая шкала'
}))

const taskSpark = computed<ChartSpec>(() => ({
  values: demo.taskSpark,
  log: true,
  color: '#38bdf8',
  height: 96,
  ariaLabel: 'Профиль осаждённой концентрации по ячейкам фильтра'
}))

/* ---------------------------------------------------------------------- */
/* Демонстрация результатов                                               */
/* ---------------------------------------------------------------------- */

type PreviewMode = 'cake' | 'legacy' | 'both'
const previewMode = ref<PreviewMode>('cake')

const SERIES = {
  cake: { name: 'С моделью КВЧ', color: '#f2b84b', data: demo.cake },
  legacy: { name: 'Без корки', color: '#38bdf8', data: demo.legacy }
}

const categories = computed(() => demo.categories.map((c) => smart(c, 3)))

const previewSpec = computed<ChartSpec>(() => {
  const keys: Array<'cake' | 'legacy'> = previewMode.value === 'both' ? ['cake', 'legacy'] : [previewMode.value]
  return {
    height: 320,
    categories: categories.value,
    series: keys.map((key) => ({
      name: SERIES[key].name,
      color: SERIES[key].color,
      values: SERIES[key].data.filledPercent
    })),
    x: { label: 'Медианный диаметр гравия d50, мкм' },
    y: { type: 'log', label: 'Доля пересыпанного забоя, %' },
    ariaLabel: 'Доля пересыпанного забоя по d50'
  }
})

const previewColumns = computed(() => {
  if (previewMode.value === 'both') {
    return [
      { title: 'd50, мкм', num: false },
      { title: 'Доля, % · с коркой', num: true },
      { title: 'Доля, % · без корки', num: true },
      { title: 'Масса песка, кг', num: true },
      { title: 'Средний диаметр пор, м', num: true },
      { title: 'Исход', num: false }
    ]
  }
  return [
    { title: 'd50, мкм', num: false },
    { title: 'Доля пересыпанного забоя, %', num: true },
    { title: 'Масса песка, кг', num: true },
    { title: 'Средний диаметр пор, м', num: true },
    { title: 'Исход', num: false }
  ]
})

const previewRows = computed(() =>
  categories.value.map((category, i) => ({
    category,
    cake: demo.cake,
    legacy: demo.legacy,
    filled: previewMode.value === 'legacy' ? demo.legacy.filledPercent[i] : demo.cake.filledPercent[i],
    filledCake: demo.cake.filledPercent[i],
    filledLegacy: demo.legacy.filledPercent[i],
    sandMass: demo.cake.sandMass[i],
    meanPoreDiameter: demo.cake.meanPoreDiameter[i],
    outcome: demo.cake.outcome[i]
  }))
)

/* ---------------------------------------------------------------------- */
/* Появление блоков                                                        */
/* ---------------------------------------------------------------------- */

let observer: IntersectionObserver | null = null

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()

  const items = Array.from(document.querySelectorAll<HTMLElement>('.reveal'))
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!items.length) return
  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-visible'))
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        observer?.unobserve(entry.target)
      })
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  )
  items.forEach((item) => observer?.observe(item))
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  observer?.disconnect()
  observer = null
})
</script>

<template>
  <!-- ============================== Шапка ============================== -->
  <header class="site-header" :class="{ 'is-scrolled': scrolled }" id="top">
    <div class="container site-header__inner">
      <a class="brand" href="#top" aria-label="sand-production — на главную">
        <svg class="brand__mark" width="32" height="32" aria-hidden="true"><use href="#brand-mark" /></svg>
        <span class="brand__name">sand<span>-</span>production</span>
      </a>

      <nav class="site-nav" :class="{ 'is-open': navOpen }" id="site-nav" aria-label="Основная навигация">
        <a href="#tasks" @click="navOpen = false">Задачи</a>
        <a href="#model" @click="navOpen = false">Модель</a>
        <a href="#results" @click="navOpen = false">Результаты</a>
        <a href="#tech" @click="navOpen = false">Технологии</a>
      </nav>

      <div class="site-header__actions">
        <button v-if="!auth.isAuthenticated" class="btn btn-ghost" type="button" @click="openAuth('login')">
          Войти
        </button>
        <RouterLink
          v-if="auth.isAuthenticated"
          class="btn btn-primary"
          :to="{ name: 'section', params: { section: 'filters' } }"
        >
          <span class="avatar avatar--sm">{{ initials(auth.user?.login) }}</span>
          <span class="hide-xs">Перейти в кабинет</span>
          <span class="show-xs">Кабинет</span>
          <span data-icon="arrow-right"><AppIcon name="arrow-right" /></span>
        </RouterLink>
        <button v-else class="btn btn-primary" type="button" @click="openAuth('login')">
          <span class="hide-xs">Личный кабинет</span>
          <span class="show-xs">Кабинет</span>
          <span data-icon="arrow-right"><AppIcon name="arrow-right" /></span>
        </button>
        <button
          class="menu-btn"
          type="button"
          :aria-expanded="navOpen"
          aria-controls="site-nav"
          aria-label="Меню"
          @click="navOpen = !navOpen"
        >
          <AppIcon name="menu" :size="22" />
        </button>
      </div>
    </div>
  </header>

  <main>
    <!-- ============================== Первый экран ============================== -->
    <section class="hero">
      <div class="hero__glow" aria-hidden="true"></div>
      <div class="container hero__inner">
        <div class="hero__content">
          <span class="eyebrow">Научное программное обеспечение</span>
          <h1>
            Комплексное моделирование выноса песка
            <span class="text-gradient">на месторождениях со слабосцементированными коллекторами</span>
          </h1>
          <p class="lead">
            Единая среда расчёта пескопроявления: разрушение приствольной зоны пласта, фильтрация песка в поровом
            пространстве, пересыпание забоя и подбор фильтров. От безопасных депрессий до приёмистости скважин ППД.
          </p>
          <div class="hero__actions">
            <button class="btn btn-primary btn-lg" type="button" @click="openAuth('login')">
              <span>{{ auth.isAuthenticated ? 'Перейти в кабинет' : 'Личный кабинет' }}</span>
              <AppIcon name="arrow-right" />
            </button>
            <a class="btn btn-secondary btn-lg" href="#tasks">Смотреть задачи</a>
          </div>
          <p class="hero__hint">
            <AppIcon name="lock" :size="15" />
            Доступ по логину и паролю · заявка на доступ за минуту
          </p>
        </div>

        <div class="hero__visual">
          <div class="scheme">
            <svg class="scheme__svg" viewBox="0 0 620 520" role="img" aria-labelledby="scheme-title">
              <title id="scheme-title">
                Схема притока песка к скважине: пласт, зона разрушения, фильтр и забой с песчаной подушкой
              </title>
              <defs>
                <clipPath id="hs-clip"><rect width="620" height="520" rx="20" /></clipPath>
                <linearGradient id="hs-bg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#121b26" />
                  <stop offset="1" stop-color="#090e14" />
                </linearGradient>
                <linearGradient id="hs-well" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stop-color="#0a1017" />
                  <stop offset=".5" stop-color="#16212d" />
                  <stop offset="1" stop-color="#0a1017" />
                </linearGradient>
                <linearGradient id="hs-bed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#f8d08a" />
                  <stop offset="1" stop-color="#b97a1c" />
                </linearGradient>
                <pattern id="hs-pores" width="16" height="16" patternUnits="userSpaceOnUse">
                  <circle cx="3" cy="4" r="1.2" fill="#8fa3b8" opacity=".24" />
                  <circle cx="11" cy="11" r="1.2" fill="#8fa3b8" opacity=".16" />
                </pattern>
                <pattern id="hs-gravel" width="14" height="14" patternUnits="userSpaceOnUse">
                  <circle cx="4" cy="4" r="3" fill="#f2b84b" opacity=".5" />
                  <circle cx="11" cy="10" r="2.6" fill="#df9a2c" opacity=".55" />
                  <circle cx="3" cy="12" r="1.8" fill="#f8d08a" opacity=".4" />
                </pattern>
              </defs>

              <g clip-path="url(#hs-clip)">
                <rect width="620" height="520" fill="url(#hs-bg)" />
                <rect width="620" height="520" fill="url(#hs-pores)" />

                <!-- Покрышка -->
                <rect width="620" height="70" fill="#0b1118" />
                <path d="M0 70h620" stroke="#8fa3b8" stroke-opacity=".2" />

                <!-- Зона разрушения -->
                <path
                  d="M262 176C196 190 176 250 176 284s24 96 86 108Z"
                  fill="#f2b84b"
                  fill-opacity=".07"
                  stroke="#f2b84b"
                  stroke-opacity=".55"
                  stroke-dasharray="4 5"
                />
                <path
                  d="M378 176c66 14 86 74 86 108s-24 96-86 108Z"
                  fill="#f2b84b"
                  fill-opacity=".07"
                  stroke="#f2b84b"
                  stroke-opacity=".55"
                  stroke-dasharray="4 5"
                />

                <!-- Ствол скважины -->
                <rect x="262" y="0" width="116" height="452" fill="url(#hs-well)" />

                <!-- Обсадная колонна -->
                <rect x="255" y="0" width="9" height="196" fill="#3a4a5d" />
                <rect x="376" y="0" width="9" height="196" fill="#3a4a5d" />
                <path d="M255 196h9M376 196h9" stroke="#8fa3b8" stroke-opacity=".4" />

                <!-- Фильтр: гравийная набивка и щелевой хвостовик -->
                <rect x="262" y="196" width="116" height="176" fill="#101821" />
                <rect x="262" y="196" width="116" height="176" fill="url(#hs-gravel)" />
                <path d="M262 196v176M378 196v176" stroke="#f2b84b" stroke-width="3" stroke-dasharray="8 6" />

                <!-- Открытый забой -->
                <path d="M262 372v68q0 12 12 12h92q12 0 12-12v-68" fill="none" stroke="#3a4a5d" stroke-width="1.5" />

                <!-- Песчаная подушка -->
                <path class="scheme__bed" d="M263 451v-15q57-32 114 0v15Z" fill="url(#hs-bed)" opacity=".92" />

                <!-- Поток флюида -->
                <g
                  class="scheme__flow"
                  fill="none"
                  stroke="#38bdf8"
                  stroke-opacity=".6"
                  stroke-width="1.5"
                  stroke-linecap="round"
                >
                  <path d="M96 236h132" /><path d="m222 230 7 6-7 6" />
                  <path d="M84 284h142" /><path d="m220 278 7 6-7 6" />
                  <path d="M96 332h132" /><path d="m222 326 7 6-7 6" />
                  <path d="M524 236H392" /><path d="m398 230-7 6 7 6" />
                  <path d="M536 284H394" /><path d="m400 278-7 6 7 6" />
                  <path d="M524 332H392" /><path d="m398 326-7 6 7 6" />
                </g>

                <!-- Частицы песка -->
                <g id="scheme-particles">
                  <circle
                    v-for="(grain, i) in grains"
                    :key="i"
                    :class="grain.cls"
                    :cx="grain.cx"
                    :cy="grain.cy"
                    :r="grain.r"
                    :fill="grain.fill"
                    :style="grain.style"
                  />
                </g>

                <!-- Подписи -->
                <g class="scheme__labels">
                  <text x="320" y="38" text-anchor="middle" class="scheme__title">Скважина</text>

                  <text x="36" y="112" class="scheme__label">Пласт</text>
                  <text x="36" y="130" class="scheme__sub">поровое пространство</text>

                  <text x="36" y="274" class="scheme__label">Зона разрушения</text>
                  <text x="36" y="292" class="scheme__sub">радиус R(t)</text>
                  <path d="M150 280h24" class="scheme__leader" />

                  <text x="492" y="246" class="scheme__label">Фильтр</text>
                  <text x="492" y="264" class="scheme__sub">гравийная набивка</text>
                  <path d="M486 252h-100" class="scheme__leader" />

                  <text x="492" y="424" class="scheme__label">Забой</text>
                  <text x="492" y="442" class="scheme__sub">песчаная подушка</text>
                  <path d="M486 430h-100" class="scheme__leader" />

                  <text x="96" y="222" class="scheme__flow-label">поток флюида</text>
                </g>
              </g>
              <rect x=".5" y=".5" width="619" height="519" rx="19.5" fill="none" stroke="#8fa3b8" stroke-opacity=".18" />
            </svg>

            <div class="hero-card hero-card--tl">
              <div class="hero-card__head">
                <span class="mono">Расчёт #20 · d50 = 27 мкм</span>
                <span class="badge badge-ok"><i class="dot"></i>Завершён</span>
              </div>
              <div class="hero-card__metric">
                <span>Доля пересыпанного забоя</span>
                <b class="mono">3,4·10⁻⁵ %</b>
              </div>
            </div>

            <div class="hero-card hero-card--br">
              <div class="hero-card__head">
                <span>Доля пересыпанного забоя по d50</span>
              </div>
              <div class="hero-card__chart">
                <SpChart kind="sparkline" :spec="heroSpark" />
              </div>
              <div class="hero-card__axis mono">
                <span>5</span><span>27</span><span>100</span><span>400 мкм</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="container">
        <dl class="metrics">
          <div class="metrics__item">
            <dt>Решаемых задач</dt>
            <dd>5</dd>
          </div>
          <div class="metrics__item">
            <dt>Связанных физических модуля</dt>
            <dd>3</dd>
          </div>
          <div class="metrics__item">
            <dt>Постановки фильтрации</dt>
            <dd>2</dd>
          </div>
          <div class="metrics__item">
            <dt>Горизонт расчёта</dt>
            <dd>до 90 сут</dd>
          </div>
        </dl>
      </div>
    </section>

    <!-- ============================== Задачи ============================== -->
    <section class="section" id="tasks">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">Решаемые задачи</span>
          <h2>От геомеханики пласта до приёмистости нагнетательных скважин</h2>
          <p>
            Пять задач в одном рабочем пространстве. Каждая опирается на собственную физическую модель, а результаты
            связаны общей временной сеткой.
          </p>
        </div>

        <div class="tasks">
          <article class="task reveal">
            <div class="task__top">
              <span class="task__icon"><AppIcon name="geomech" :size="22" /></span>
              <span class="task__num mono">01</span>
              <span class="badge badge-outline">В разработке</span>
            </div>
            <h3>Расчёт безопасных депрессий</h3>
            <p>
              Оценка предельной депрессии, при которой приствольная зона пласта сохраняет устойчивость: время начала
              разрушения и радиус зоны разрушения.
            </p>
            <ul class="task__tags">
              <li class="chip">t_start</li>
              <li class="chip">R(t)</li>
              <li class="chip">Q_s(t)</li>
            </ul>
          </article>

          <article class="task task--featured reveal">
            <div class="task__top">
              <span class="task__icon"><AppIcon name="filter" :size="22" /></span>
              <span class="task__num mono">02</span>
              <span class="badge badge-ok"><i class="dot"></i>Доступно в кабинете</span>
            </div>
            <div class="task__body">
              <div>
                <h3>Моделирование фильтров песка</h3>
                <p>
                  Фильтрация песка в поровом пространстве и подбор гранулометрии набивки: профили взвешенной и
                  осаждённой концентрации, средний диаметр пор, фильтрационная корка.
                </p>
                <ul class="task__tags">
                  <li class="chip">C(x, t)</li>
                  <li class="chip">σ(x, t)</li>
                  <li class="chip">d̄(t)</li>
                  <li class="chip">v_c/v₀</li>
                </ul>
                <a class="task__link" href="/app/filters" @click.prevent="openAuth('login')">
                  <span>{{ auth.isAuthenticated ? 'Перейти в кабинет' : 'Открыть в личном кабинете' }}</span>
                  <AppIcon name="arrow-right" :size="16" />
                </a>
              </div>
              <div class="task__viz">
                <div class="task__viz-caption">Профиль осаждённой концентрации σ(x)</div>
                <SpChart kind="sparkline" :spec="taskSpark" />
                <div class="task__viz-axis mono"><span>лицо фильтра</span><span>50 мм</span></div>
              </div>
            </div>
          </article>

          <article class="task reveal">
            <div class="task__top">
              <span class="task__icon"><AppIcon name="integrated" :size="22" /></span>
              <span class="task__num mono">03</span>
              <span class="badge badge-outline">В разработке</span>
            </div>
            <h3>Интегрированный расчёт «Пласт — Фильтр — Скважина — Наземная инфраструктура»</h3>
            <p>
              Связанный расчёт всей цепочки: разрушение ПЗП, фильтрация, пересыпание забоя и ограничения наземного
              обустройства.
            </p>
            <ul class="task__tags">
              <li class="chip">R(t)</li>
              <li class="chip">C_лицо(t)</li>
              <li class="chip">h(t)</li>
            </ul>
          </article>

          <article class="task reveal">
            <div class="task__top">
              <span class="task__icon"><AppIcon name="chemistry" :size="22" /></span>
              <span class="task__num mono">04</span>
              <span class="badge badge-outline">В разработке</span>
            </div>
            <h3>Оценка эффективности химических составов для крепления пласта</h3>
            <p>
              Сравнение реагентов по приросту прочности породы и влиянию обработки на фильтрационные свойства
              призабойной зоны.
            </p>
            <ul class="task__tags">
              <li class="chip">UCS</li>
              <li class="chip">k/k₀</li>
            </ul>
          </article>

          <article class="task reveal">
            <div class="task__top">
              <span class="task__icon"><AppIcon name="injection" :size="22" /></span>
              <span class="task__num mono">05</span>
              <span class="badge badge-outline">В разработке</span>
            </div>
            <h3>Оценка приёмистости скважин ППД с учётом кольматации</h3>
            <p>
              Прогноз снижения приёмистости нагнетательных скважин из-за кольматации порового пространства и подбор
              режимов промывки.
            </p>
            <ul class="task__tags">
              <li class="chip">Q_зак(t)</li>
              <li class="chip">k_кольм</li>
            </ul>
          </article>
        </div>
      </div>
    </section>

    <!-- ============================== Модель ============================== -->
    <section class="section section--alt" id="model">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">Интегрированная модель</span>
          <h2>Один расчёт — вся цепочка от пласта до наземного обустройства</h2>
          <p>
            Результат каждой модели передаётся следующей как граничное условие, зависящее от времени. Все модели
            работают на общей временной сетке.
          </p>
        </div>

        <ol class="chain">
          <li class="chain__node reveal">
            <div class="chain__head">
              <span class="chain__icon"><AppIcon name="geomech" :size="20" /></span>
              <span class="chain__step mono">01</span>
            </div>
            <h3>Пласт</h3>
            <p class="chain__sub">Разрушение приствольной зоны</p>
            <p>
              Радиус зоны разрушения R(t) интегрируется методом Рунге–Кутты; ньютоновским поиском определяется момент
              начала разрушения.
            </p>
            <ul class="chain__out">
              <li class="chip chip-sand">t_start</li>
              <li class="chip chip-sand">R(t)</li>
              <li class="chip chip-sand">Q_s(t)</li>
            </ul>
          </li>

          <li class="chain__node reveal">
            <div class="chain__head">
              <span class="chain__icon"><AppIcon name="filter" :size="20" /></span>
              <span class="chain__step mono">02</span>
            </div>
            <h3>Фильтр</h3>
            <p class="chain__sub">Фильтрация в поровом пространстве</p>
            <p>
              Явная схема считает взвешенную и осаждённую концентрации по ячейкам фильтра, средний диаметр пор и рост
              фильтрационной корки.
            </p>
            <ul class="chain__out">
              <li class="chip chip-sand">C(x, t)</li>
              <li class="chip chip-sand">σ(x, t)</li>
              <li class="chip chip-sand">d̄(t)</li>
            </ul>
          </li>

          <li class="chain__node reveal">
            <div class="chain__head">
              <span class="chain__icon"><AppIcon name="droplet" :size="20" /></span>
              <span class="chain__step mono">03</span>
            </div>
            <h3>Скважина</h3>
            <p class="chain__sub">Пересыпание забоя</p>
            <p>По притоку песка на лице фильтра считается рост песчаной подушки и время заполнения забоя.</p>
            <ul class="chain__out">
              <li class="chip chip-sand">h(t)</li>
              <li class="chip chip-sand">m(t)</li>
              <li class="chip chip-sand">t_зап</li>
            </ul>
          </li>

          <li class="chain__node chain__node--planned reveal">
            <div class="chain__head">
              <span class="chain__icon"><AppIcon name="gauge" :size="20" /></span>
              <span class="chain__step mono">04</span>
              <span class="badge badge-outline">В разработке</span>
            </div>
            <h3>Наземная инфраструктура</h3>
            <p class="chain__sub">Ограничения обустройства</p>
            <p>Учёт ограничений по дебиту, давлению и транспорту продукции при выборе режима эксплуатации.</p>
            <ul class="chain__out">
              <li class="chip">Q_max</li>
              <li class="chip">ΔP_допуст</li>
            </ul>
          </li>
        </ol>

        <div class="formulas">
          <div class="formula">
            <span class="formula__title">Разрушение ПЗП</span>
            <code>dR/dt = (F_упр − F_пл)/D · Q_f/(2R)</code>
          </div>
          <div class="formula">
            <span class="formula__title">Закон захвата</span>
            <code>dσ/dt = λ·(σ_prev + βσ)·C·V</code>
          </div>
          <div class="formula">
            <span class="formula__title">Средний диаметр пор</span>
            <code>d̄ = γ·((1−φ₀)d_GP + Σσ_k·d_k)/(1−φ₀ + Σσ_k)</code>
          </div>
          <div class="formula">
            <span class="formula__title">Рост подушки</span>
            <code>dh/dt = ṁ/(ρ_насып·πr²)</code>
          </div>
        </div>
      </div>
    </section>

    <!-- ============================== Результаты ============================== -->
    <section class="section" id="results">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">Результаты</span>
          <h2>Таблицы и графики по каждому расчёту</h2>
          <p>
            Результаты сохраняются вместе со срезами по времени: итоговые величины, профили концентрации и пористости,
            временные ряды. Ниже — реальная серия расчётов по медианному диаметру гравия.
          </p>
        </div>

        <div class="window reveal">
          <div class="window__bar">
            <span class="window__dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="window__title">sand-production — Фильтры / Серия d50 гравия</span>
            <span class="badge badge-outline">Демо-данные из results/</span>
          </div>
          <div class="window__body">
            <aside class="window__side" aria-hidden="true">
              <span class="window__side-label">Моделирование</span>
              <span class="window__nav-item">Геомеханика</span>
              <span class="window__nav-item is-active">Фильтры</span>
              <span class="window__nav-item">Интегрированное решение</span>
              <span class="window__nav-item">Химия</span>
              <span class="window__nav-item">ППД</span>
            </aside>
            <div class="window__main">
              <div class="window__toolbar">
                <div>
                  <div class="window__heading">Доля пересыпанного забоя по d50</div>
                  <div class="window__sub">Горизонт 90 суток · 8 прогонов · логарифмическая шкала</div>
                </div>
                <div class="segmented" role="group" aria-label="Набор данных">
                  <button type="button" :aria-pressed="previewMode === 'cake'" @click="previewMode = 'cake'">
                    С коркой
                  </button>
                  <button type="button" :aria-pressed="previewMode === 'legacy'" @click="previewMode = 'legacy'">
                    Без корки
                  </button>
                  <button type="button" :aria-pressed="previewMode === 'both'" @click="previewMode = 'both'">
                    Сравнить
                  </button>
                </div>
              </div>
              <div class="window__chart">
                <SpChart kind="bar" :spec="previewSpec" />
              </div>
              <div class="table-wrap window__table">
                <table class="table">
                  <thead>
                    <tr>
                      <th v-for="(column, i) in previewColumns" :key="i" :class="{ 'num-cell': column.num }">
                        {{ column.title }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, i) in previewRows" :key="i">
                      <td class="cell-main mono">{{ row.category }}</td>
                      <template v-if="previewMode === 'both'">
                        <td class="num-cell">{{ smart(row.filledCake, 3) }}</td>
                        <td class="num-cell">{{ smart(row.filledLegacy, 3) }}</td>
                      </template>
                      <td v-else class="num-cell">{{ smart(row.filled, 3) }}</td>
                      <td class="num-cell">{{ smart(row.sandMass, 3) }}</td>
                      <td class="num-cell">{{ sci(row.meanPoreDiameter, 5) }}</td>
                      <td><span class="badge">{{ outcomeLabel(row.outcome) }}</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div class="results__cta">
          <button class="btn btn-primary btn-lg" type="button" @click="openAuth('login')">
            <span>{{ auth.isAuthenticated ? 'Перейти в кабинет' : 'Открыть в личном кабинете' }}</span>
            <AppIcon name="arrow-right" />
          </button>
          <span class="muted">Полная таблица, графики и выгрузка в CSV — в разделе «Фильтры»</span>
        </div>
      </div>
    </section>

    <!-- ============================== Технологии ============================== -->
    <section class="section section--alt" id="tech">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">Технологии</span>
          <h2>Научное ядро с проверенной численной реализацией</h2>
          <p>
            Сервис на Kotlin и Spring Boot: расчётные ядра изолированы от инфраструктуры, результаты хранятся в
            PostgreSQL и доступны через REST API.
          </p>
        </div>

        <div class="tech">
          <article class="tech__card reveal">
            <span class="tech__icon"><AppIcon name="cpu" :size="22" /></span>
            <h3>Численное ядро</h3>
            <p>
              Рунге–Кутта 4-го порядка для разрушения ПЗП и явная схема для фильтрации. Линейная и радиальная
              постановки уравнений.
            </p>
          </article>
          <article class="tech__card reveal">
            <span class="tech__icon"><AppIcon name="shield-check" :size="22" /></span>
            <h3>Верификация</h3>
            <p>
              Расчётные ядра сверены с legacy-реализацией на C++ по «золотым» тестам на эталонном наборе — совпадение
              побитовое.
            </p>
          </article>
          <article class="tech__card reveal">
            <span class="tech__icon"><AppIcon name="clock" :size="22" /></span>
            <h3>Асинхронные расчёты</h3>
            <p>
              Расчёт ставится в очередь и выполняется в фоне: статусы PENDING → RUNNING → COMPLETED, результат
              читается по идентификатору.
            </p>
          </article>
          <article class="tech__card reveal">
            <span class="tech__icon"><AppIcon name="code" :size="22" /></span>
            <h3>Открытый API</h3>
            <p>
              REST API с описанием в OpenAPI 3.1. Итоги и срезы по времени хранятся в PostgreSQL и выгружаются в JSON.
            </p>
          </article>
        </div>

        <ul class="stack">
          <li class="chip">Kotlin 2.2</li>
          <li class="chip">Spring Boot 3.5</li>
          <li class="chip">Java 21</li>
          <li class="chip">PostgreSQL 16</li>
          <li class="chip">OpenAPI 3.1</li>
          <li class="chip">Docker</li>
        </ul>
      </div>
    </section>

    <!-- ============================== Призыв к действию ============================== -->
    <section class="section cta">
      <div class="container">
        <div class="cta__card reveal">
          <div class="cta__glow" aria-hidden="true"></div>
          <span class="eyebrow">Личный кабинет</span>
          <h2>Начните работу с расчёта фильтра</h2>
          <p>
            Войдите по логину и паролю или создайте учётную запись. В разделе «Фильтры» уже доступны проекты, расчёты,
            таблицы и графики.
          </p>
          <div class="cta__actions">
            <template v-if="!auth.isAuthenticated">
              <button class="btn btn-primary btn-lg" type="button" @click="openAuth('login')">
                Войти
                <AppIcon name="arrow-right" />
              </button>
              <button class="btn btn-secondary btn-lg" type="button" @click="openAuth('application')">
                Создать учётную запись
              </button>
            </template>
            <RouterLink
              v-else
              class="btn btn-primary btn-lg"
              :to="{ name: 'section', params: { section: 'filters' } }"
            >
              <span>Перейти в кабинет</span>
              <AppIcon name="arrow-right" />
            </RouterLink>
          </div>
        </div>
      </div>
    </section>
  </main>

  <!-- ============================== Подвал ============================== -->
  <footer class="site-footer">
    <div class="container site-footer__inner">
      <div class="site-footer__brand">
        <a class="brand" href="#top">
          <svg class="brand__mark" width="28" height="28" aria-hidden="true"><use href="#brand-mark" /></svg>
          <span class="brand__name">sand<span>-</span>production</span>
        </a>
        <p>Комплексное моделирование выноса песка на месторождениях со слабосцементированными коллекторами.</p>
      </div>
      <nav class="site-footer__col" aria-label="Разделы">
        <h4>Разделы</h4>
        <RouterLink :to="{ name: 'section', params: { section: 'geomech' } }">Геомеханика</RouterLink>
        <RouterLink :to="{ name: 'section', params: { section: 'filters' } }">Фильтры</RouterLink>
        <RouterLink :to="{ name: 'section', params: { section: 'integrated' } }">Интегрированное решение</RouterLink>
        <RouterLink :to="{ name: 'section', params: { section: 'chemistry' } }">Химия</RouterLink>
        <RouterLink :to="{ name: 'section', params: { section: 'injection' } }">ППД</RouterLink>
      </nav>
      <nav v-if="docsBase" class="site-footer__col" aria-label="Документация">
        <h4>Документация</h4>
        <a :href="`${docsBase}/architecture.md`" target="_blank" rel="noopener">Архитектура</a>
        <a :href="`${docsBase}/openapi.yaml`" target="_blank" rel="noopener">OpenAPI</a>
      </nav>
      <nav class="site-footer__col" aria-label="Правовая информация">
        <h4>Документы</h4>
        <RouterLink :to="{ name: 'privacy' }">Политика обработки персональных данных</RouterLink>
      </nav>
      <div class="site-footer__col">
        <h4>Стек</h4>
        <p class="muted">Kotlin · Spring Boot · PostgreSQL · REST API</p>
        <p class="muted">© {{ year }} sand-production</p>
      </div>
    </div>
  </footer>

  <AuthModal :open="authOpen" :tab="authTab" @close="authOpen = false" />
</template>
