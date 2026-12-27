<script setup lang="ts">
import { reactive, ref, watch } from 'vue'

import AppIcon from '@/components/ui/AppIcon.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { ApiRequestError } from '@/api/client'
import type { FailureParamsRequest } from '@/api/types'
import type { Project } from '@/domain/models'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'

type FieldKey = Exclude<keyof FailureParamsRequest, 'name' | 'wellId' | 'ownerId'>

interface FieldSpec {
  key: FieldKey
  label: string
  unit?: string
  min?: number
  max?: number
}

interface FieldGroup {
  title: string
  fields: FieldSpec[]
}

/** Поля набора начальных данных разрушения ПЗП — как во входной форме legacy-приложения. */
const FIELD_GROUPS: FieldGroup[] = [
  {
    title: 'Порода',
    fields: [
      { key: 'youngsModulusGPa', label: 'Модуль Юнга E', unit: 'ГПа' },
      { key: 'poissonRatio', label: 'Коэффициент Пуассона PR', min: 0, max: 0.499 },
      { key: 'ucsMPa', label: 'Предел прочности UCS', unit: 'МПа', min: 0 },
      { key: 'frictionAngleDeg', label: 'Угол внутреннего трения FANG', unit: '°', min: 0 },
      { key: 'dilatancyAngleDeg', label: 'Угол дилатансии DANG', unit: '°', min: 0 }
    ]
  },
  {
    title: 'Пласт и флюид',
    fields: [
      { key: 'initialStressMPa', label: 'Начальное напряжение Sinf', unit: 'МПа', min: 0 },
      { key: 'reservoirPressureAtm', label: 'Пластовое давление Pe', unit: 'атм' },
      { key: 'viscosityCp', label: 'Вязкость жидкости Mu', unit: 'cP', min: 0 },
      { key: 'totalCompressibilityPerMPa', label: 'Общая сжимаемость Ct', unit: '1/МПа', min: 0 },
      { key: 'permeabilityDarcy', label: 'Проницаемость K', unit: 'Дарси', min: 0 },
      { key: 'porosity', label: 'Пористость PORO', min: 0 }
    ]
  },
  {
    title: 'Скважина и режим эксплуатации',
    fields: [
      { key: 'wellRadiusMm', label: 'Радиус скважины Rw', unit: 'мм', min: 0 },
      { key: 'drainageRadiusM', label: 'Радиус зоны дренирования Re', unit: 'м' },
      { key: 'fluidRateM3PerDay', label: 'Дебит жидкости Qf', unit: 'м³/сут' },
      { key: 'fluidRateDivisor', label: 'Делитель дебита h', min: 0 }
    ]
  }
]

/** Значения по умолчанию — пример из README бэкенда. */
const DEFAULTS: Record<FieldKey, number> = {
  youngsModulusGPa: 2.0,
  poissonRatio: 0.25,
  ucsMPa: 1.5,
  frictionAngleDeg: 50.0,
  dilatancyAngleDeg: 50.0,
  initialStressMPa: 6.0,
  reservoirPressureAtm: 10.0,
  viscosityCp: 1.6,
  totalCompressibilityPerMPa: 5.0,
  wellRadiusMm: 120.0,
  drainageRadiusM: 100.0,
  fluidRateM3PerDay: 5.0,
  fluidRateDivisor: 2.0,
  permeabilityDarcy: 0.1,
  porosity: 0.25
}

const props = defineProps<{ open: boolean; project: Project }>()
const emit = defineEmits<{ close: [] }>()

const projects = useProjectsStore()
const toasts = useToastStore()

const form = reactive({ name: '', ...DEFAULTS })
const errors = reactive<Partial<Record<'name' | FieldKey | 'form', string>>>({})
const busy = ref(false)

function reset(): void {
  form.name = ''
  for (const key of Object.keys(DEFAULTS) as FieldKey[]) form[key] = DEFAULTS[key]
  for (const key of Object.keys(errors) as Array<keyof typeof errors>) delete errors[key]
}

watch(
  () => props.open,
  (open) => {
    if (open) reset()
  }
)

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function validate(): boolean {
  for (const key of Object.keys(errors) as Array<keyof typeof errors>) delete errors[key]
  let ok = true

  if (form.name.trim().length < 3) {
    errors.name = 'Минимум 3 символа'
    ok = false
  }

  for (const group of FIELD_GROUPS) {
    for (const field of group.fields) {
      const value = form[field.key]
      if (!isNumber(value)) {
        errors[field.key] = 'Укажите число'
        ok = false
        continue
      }
      if (field.min !== undefined && value < field.min) {
        errors[field.key] = `Минимум ${field.min}`
        ok = false
      }
      if (field.max !== undefined && value > field.max) {
        errors[field.key] = `Максимум ${field.max}`
        ok = false
      }
    }
  }
  return ok
}

async function submit(): Promise<void> {
  if (!validate()) return

  busy.value = true
  try {
    const payload: Omit<FailureParamsRequest, 'wellId'> = { name: form.name.trim(), ...DEFAULTS }
    for (const key of Object.keys(DEFAULTS) as FieldKey[]) payload[key] = form[key] as number

    const created = await projects.createFailureParams(props.project.id, payload)
    toasts.push(`Набор «${created.name}» добавлен`, 'sliders')
    emit('close')
  } catch (error) {
    errors.form = error instanceof ApiRequestError ? error.message : 'Не удалось сохранить набор'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="open" wide labelled-by="geomech-params-title" described-by="geomech-params-subtitle" @close="emit('close')">
    <div class="modal-head">
      <span class="eyebrow">{{ project.name }}</span>
      <h2 id="geomech-params-title">Новый набор начальных данных</h2>
      <p id="geomech-params-subtitle">
        Свойства породы, пласта и флюида, геометрия скважины и режим эксплуатации. Значения — в единицах входной формы
        legacy-приложения.
      </p>
    </div>

    <form class="modal-form" novalidate @submit.prevent="submit">
      <div class="field">
        <label class="field-label" for="geomech-params-name">Название набора</label>
        <input
          v-model="form.name"
          class="input"
          id="geomech-params-name"
          type="text"
          placeholder="Например: Пласт А — базовый режим"
          :aria-invalid="!!errors.name"
          aria-describedby="geomech-params-name-error"
          required
        />
        <div class="field-error" id="geomech-params-name-error" aria-live="polite">{{ errors.name }}</div>
      </div>

      <fieldset v-for="group in FIELD_GROUPS" :key="group.title" class="group">
        <legend class="group__title">{{ group.title }}</legend>
        <div class="fields-grid">
          <div v-for="field in group.fields" :key="field.key" class="field">
            <label class="field-label" :for="`geomech-${field.key}`">
              {{ field.label }}<span v-if="field.unit" class="field-unit">, {{ field.unit }}</span>
            </label>
            <input
              v-model.number="form[field.key]"
              class="input"
              :id="`geomech-${field.key}`"
              type="number"
              step="any"
              inputmode="decimal"
              :aria-invalid="!!errors[field.key]"
              :aria-describedby="`geomech-${field.key}-error`"
              required
            />
            <div class="field-error" :id="`geomech-${field.key}-error`" aria-live="polite">
              {{ errors[field.key] }}
            </div>
          </div>
        </div>
      </fieldset>

      <div v-if="errors.form" class="field-error" role="alert">{{ errors.form }}</div>

      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="busy">
        <AppIcon name="plus" :size="16" />Сохранить набор
      </button>
    </form>
  </AppModal>
</template>

<style scoped>
.group {
  margin: 0;
  padding: 0;
  border: 0;
}

.group__title {
  padding: 0;
  margin-bottom: var(--sp-3);
  color: var(--text-2);
  font-size: var(--fs-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.fields-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--sp-3) var(--sp-4);
}

.field-unit {
  color: var(--text-3);
  font-weight: 400;
}

@media (max-width: 560px) {
  .fields-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
