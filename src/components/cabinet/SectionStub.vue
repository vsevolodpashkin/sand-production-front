<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import type { SectionInfo } from '@/constants/sections'

defineProps<{ section: SectionInfo }>()
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <span class="eyebrow">Раздел в разработке</span>
        <h1 class="page-head__title">{{ section.name }}</h1>
        <p class="page-head__desc">{{ section.tagline }}. {{ section.description }}</p>
      </div>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Что появится в разделе</h2>
          <span class="badge badge-outline">В разработке</span>
        </div>
        <div class="card-body">
          <ul class="planned">
            <li v-for="item in section.planned" :key="item">
              <AppIcon name="check" :size="18" /><span>{{ item }}</span>
            </li>
          </ul>
        </div>
      </section>

      <div class="grid-side">
        <section class="card">
          <div class="card-head">
            <h2 class="card-title">Пока доступен раздел «Фильтры»</h2>
          </div>
          <div class="card-body">
            <p class="note">
              В нём уже можно работать с проектами, запускать расчёты и просматривать результаты в табличном и
              графическом виде.
            </p>
            <RouterLink class="btn btn-primary" :to="{ name: 'section', params: { section: 'filters' } }">
              <AppIcon name="filter" />Перейти в «Фильтры»
            </RouterLink>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
