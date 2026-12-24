<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import ParticleTable from '@/components/cabinet/ParticleTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import type { ParamsSet, Project } from '@/domain/models'
import { d50Text } from '@/domain/projectMeta'
import { duration, smart } from '@/utils/format'

interface ParamField {
  key: keyof ParamsSet
  label: string
  unit?: string
  fmt?: (value: never) => string
}

interface ParamGroup {
  title: string
  fields: ParamField[]
}

const PARAM_GROUPS: ParamGroup[] = [
  {
    title: 'Пласт и флюид',
    fields: [
      { key: 'permeabilityDarcy', label: 'Проницаемость k₀', unit: 'Дарси' },
      { key: 'initialPorosity', label: 'Начальная пористость φ₀' },
      { key: 'grainDiameterMicrometers', label: 'Диаметр зёрен породы d₀_GP', unit: 'мкм' },
      { key: 'rockDensityKgM3', label: 'Плотность породы ρ_s', unit: 'кг/м³' },
      { key: 'fluidDensityKgM3', label: 'Плотность флюида ρ_f', unit: 'кг/м³' },
      { key: 'viscosityCp', label: 'Вязкость флюида ν₀', unit: 'cP' }
    ]
  },
  {
    title: 'Поток и концентрация',
    fields: [
      { key: 'productionRateM3PerDay', label: 'Дебит Q', unit: 'м³/сут' },
      { key: 'initialVelocityMPerS', label: 'Начальная скорость фильтрации v₀', unit: 'м/с' },
      { key: 'initialConcentrationC0', label: 'Входная концентрация c₀' },
      { key: 'closePackingConcentration', label: 'Предельная концентрация упаковки C_max' },
      { key: 'criticalConcentrationNumerator', label: 'Числитель критической концентрации' }
    ]
  },
  {
    title: 'Кинетика захвата',
    fields: [
      { key: 'trappingLambdaPerM', label: 'Коэффициент захвата λ', unit: '1/м' },
      { key: 'trappingBeta', label: 'Коэффициент β' },
      { key: 'packingGamma', label: 'Коэффициент упаковки γ' }
    ]
  },
  {
    title: 'Сетка расчёта',
    fields: [
      {
        key: 'timeHorizonSeconds',
        label: 'Горизонт расчёта',
        fmt: (value: number) => `${duration(value)} (${smart(value, 6)} с)`
      },
      { key: 'timeSteps', label: 'Число шагов по времени' },
      {
        key: 'filtrationSteps',
        label: 'Ячеек фильтрации',
        fmt: (value: number) => `${value} (узлов ${value + 1})`
      },
      { key: 'layerThicknessMeters', label: 'Толщина слоя', unit: 'м' },
      { key: 'outputIntervalSeconds', label: 'Период записи срезов', unit: 'с' },
      { key: 'faceRadiusMm', label: 'Радиус лица фильтра', unit: 'мм' }
    ]
  }
]

const props = defineProps<{ project: Project; params: ParamsSet[] }>()

const selectedId = ref<number | null>(null)

const current = computed(() => props.params.find((p) => p.id === selectedId.value) ?? props.params[0])

watch(
  () => props.params,
  (list) => {
    if (!list.some((p) => p.id === selectedId.value)) selectedId.value = list[0]?.id ?? null
  },
  { immediate: true }
)

function text(field: ParamField, set: ParamsSet): string {
  const value = set[field.key] as unknown as number
  if (field.fmt) return field.fmt(value as never)
  return smart(value, 6) + (field.unit ? ' ' + field.unit : '')
}
</script>

<template>
  <div v-if="!params.length" class="card">
    <EmptyState
      icon="sliders"
      title="Наборов начальных данных пока нет"
      text="Набор объединяет свойства пласта и флюида, кинетику захвата, гранулометрию песка и сетку расчёта."
    />
  </div>

  <div v-else-if="current">
    <div v-if="params.length > 1" class="result-toolbar">
      <span class="muted">Набор:</span>
      <div class="segmented" role="group" aria-label="Набор начальных данных">
        <button
          v-for="set in params"
          :key="set.id"
          type="button"
          :aria-pressed="set.id === current.id"
          @click="selectedId = set.id"
        >
          {{ project.kind === 'series' ? `d50 = ${d50Text(set)}` : set.name }}
        </button>
      </div>
    </div>

    <section class="card">
      <div class="card-head">
        <div>
          <h2 class="card-title">Гранулометрия песка</h2>
          <div class="card-subtitle">{{ current.name }}</div>
        </div>
        <span class="chip" :class="{ 'chip-sand': current.cakeEnabled }">
          {{ current.cakeEnabled ? 'модель корки включена' : 'модель корки выключена' }}
        </span>
      </div>
      <div class="card-body">
        <ParticleTable :types="current.particleTypes" />
      </div>
    </section>

    <div class="params-grid">
      <section v-for="group in PARAM_GROUPS" :key="group.title" class="card">
        <div class="card-head">
          <h2 class="card-title">{{ group.title }}</h2>
        </div>
        <div class="card-body">
          <dl class="kv">
            <template v-for="field in group.fields" :key="field.key">
              <dt>{{ field.label }}</dt>
              <dd>{{ text(field, current) }}</dd>
            </template>
          </dl>
        </div>
      </section>
    </div>

    <p class="note">
      Значения приведены в единицах входной формы legacy-приложения (Main.xls). Постановка уравнений фильтрации
      (LINEAR или RADIAL) выбирается при запуске расчёта.
    </p>
  </div>
</template>
