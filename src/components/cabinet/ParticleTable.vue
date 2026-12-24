<script setup lang="ts">
import { computed } from 'vue'

import type { ParticleType } from '@/api/types'
import { smart } from '@/utils/format'

const props = defineProps<{ types: ParticleType[] }>()

const max = computed(() =>
  props.types.reduce((m, t) => Math.max(m, t.initialConcentrationPercent), 0) || 1
)
</script>

<template>
  <div class="table-wrap">
    <table class="table">
      <thead>
        <tr>
          <th scope="col">Тип k</th>
          <th scope="col" class="num-cell">Диаметр d_k, мкм</th>
          <th scope="col">Доля в выносимом песке, %</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(type, k) in types" :key="k">
          <td class="mono">k = {{ k }}</td>
          <td class="num-cell">{{ smart(type.diameterMicrometers, 5) }}</td>
          <td>
            <div class="share-bar">
              <span class="share-track">
                <i :style="{ width: ((type.initialConcentrationPercent / max) * 100).toFixed(1) + '%' }"></i>
              </span>
              <span>{{ smart(type.initialConcentrationPercent, 4) }}</span>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
