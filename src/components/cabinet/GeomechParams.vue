<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import AppIcon from '@/components/ui/AppIcon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import type { FailureParams } from '@/api/types'
import { dateTime, smart } from '@/utils/format'

interface ParamField {
  key: keyof FailureParams
  label: string
  unit?: string
}

interface ParamGroup {
  title: string
  fields: ParamField[]
}

const PARAM_GROUPS: ParamGroup[] = [
  {
    title: 'Порода',
    fields: [
      { key: 'youngsModulusGPa', label: 'Модуль Юнга E', unit: 'ГПа' },
      { key: 'poissonRatio', label: 'Коэффициент Пуассона PR' },
      { key: 'ucsMPa', label: 'Предел прочности UCS', unit: 'МПа' },
      { key: 'frictionAngleDeg', label: 'Угол внутреннего трения FANG', unit: '°' },
      { key: 'dilatancyAngleDeg', label: 'Угол дилатансии DANG', unit: '°' }
    ]
  },
  {
    title: 'Пласт и флюид',
    fields: [
      { key: 'initialStressMPa', label: 'Начальное напряжение Sinf', unit: 'МПа' },
      { key: 'reservoirPressureAtm', label: 'Пластовое давление Pe', unit: 'атм' },
      { key: 'viscosityCp', label: 'Вязкость жидкости Mu', unit: 'cP' },
      { key: 'totalCompressibilityPerMPa', label: 'Общая сжимаемость Ct', unit: '1/МПа' },
      { key: 'permeabilityDarcy', label: 'Проницаемость K', unit: 'Дарси' },
      { key: 'porosity', label: 'Пористость PORO' }
    ]
  },
  {
    title: 'Скважина и режим эксплуатации',
    fields: [
      { key: 'wellRadiusMm', label: 'Радиус скважины Rw', unit: 'мм' },
      { key: 'drainageRadiusM', label: 'Радиус зоны дренирования Re', unit: 'м' },
      { key: 'fluidRateM3PerDay', label: 'Дебит жидкости Qf', unit: 'м³/сут' },
      { key: 'fluidRateDivisor', label: 'Делитель дебита h' }
    ]
  }
]

const props = defineProps<{ params: FailureParams[] }>()
const emit = defineEmits<{ 'new-params': [] }>()

const selectedId = ref<number | null>(null)

const current = computed(() => props.params.find((p) => p.id === selectedId.value) ?? props.params[0])

watch(
  () => props.params,
  (list) => {
    if (!list.some((p) => p.id === selectedId.value)) selectedId.value = list[0]?.id ?? null
  },
  { immediate: true }
)

function text(field: ParamField, set: FailureParams): string {
  const value = set[field.key]
  return smart(value, 6) + (field.unit ? ' ' + field.unit : '')
}
</script>

<template>
  <div v-if="!params.length" class="card">
    <EmptyState
      icon="sliders"
      title="Наборов начальных данных пока нет"
      text="Набор объединяет свойства породы и флюида, геометрию скважины и режим эксплуатации."
    >
      <button class="btn btn-primary" type="button" @click="emit('new-params')">
        <AppIcon name="plus" />Добавить набор
      </button>
    </EmptyState>
  </div>

  <div v-else-if="current">
    <div class="result-toolbar">
      <template v-if="params.length > 1">
        <span class="muted">Набор:</span>
        <div class="segmented" role="group" aria-label="Набор начальных данных">
          <button
            v-for="set in params"
            :key="set.id"
            type="button"
            :aria-pressed="set.id === current.id"
            @click="selectedId = set.id"
          >
            {{ set.name }}
          </button>
        </div>
      </template>
      <span class="result-toolbar__spacer"></span>
      <button class="btn btn-secondary btn-sm" type="button" @click="emit('new-params')">
        <AppIcon name="plus" :size="15" />Добавить набор
      </button>
    </div>

    <div class="params-grid">
      <section v-for="group in PARAM_GROUPS" :key="group.title" class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">{{ group.title }}</h2>
            <div class="card-subtitle">{{ current.name }} · создан {{ dateTime(current.createdAt) }}</div>
          </div>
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
      Значения приведены в единицах входной формы legacy-приложения: МПа, мм, м³/сут, Дарси, cP, градусы, атм. Перевод
      в СИ выполняется на бэкенде. Горизонт расчёта, шаг интегрирования и период записи срезов задаются при запуске
      расчёта.
    </p>
  </div>
</template>
