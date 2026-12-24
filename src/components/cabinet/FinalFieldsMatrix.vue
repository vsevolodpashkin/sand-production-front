<script setup lang="ts">
import { computed, ref } from 'vue'

import { cellsOf, type FiltrationResult, type ParamsSet, type ProjectRun } from '@/domain/models'
import { smart } from '@/utils/format'

const props = defineProps<{
  run: ProjectRun
  params: ParamsSet | undefined
  result: FiltrationResult
}>()

const matrix = ref<'sigma' | 'c'>('sigma')

const cells = computed(() => cellsOf(props.params, props.run.method))
const grid = computed(() => (matrix.value === 'c' ? props.result.finalConcentration : props.result.finalSigma) ?? [])
const types = computed(() => props.params?.particleTypes ?? [])
</script>

<template>
  <section class="card">
    <div class="card-head">
      <div>
        <h2 class="card-title">Итоговые поля по типам частиц</h2>
        <div class="card-subtitle">
          Сетка [k][j] на последнем шаге: строки — типы частиц, столбцы — ячейки фильтра
        </div>
      </div>
      <div class="segmented" role="group" aria-label="Поле">
        <button type="button" :aria-pressed="matrix === 'sigma'" @click="matrix = 'sigma'">σ · осаждённая</button>
        <button type="button" :aria-pressed="matrix === 'c'" @click="matrix = 'c'">C · взвешенная</button>
      </div>
    </div>
    <div class="card-body">
      <div class="matrix-wrap">
        <table class="table">
          <thead>
            <tr>
              <th scope="col">Тип k</th>
              <th v-for="(x, j) in cells" :key="j" scope="col" class="mono">
                {{ j }}
                <div class="cell-sub" style="font-weight: 400">{{ smart(x, 3) }} мм</div>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, k) in grid" :key="k">
              <td class="mono">
                k = {{ k }}<template v-if="types[k]"> · {{ smart(types[k].diameterMicrometers, 4) }} мкм</template>
              </td>
              <td v-for="(v, j) in row" :key="j" class="num-cell">{{ smart(v, 3) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
