<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { ApiRequestError } from '@/api/client'
import type { FailureParams } from '@/api/types'
import type { Project } from '@/domain/models'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'
import { duration, smart } from '@/utils/format'

const props = defineProps<{ open: boolean; project: Project; params: FailureParams[] }>()
const emit = defineEmits<{ close: [] }>()

const router = useRouter()
const projects = useProjectsStore()
const toasts = useToastStore()

const paramsId = ref<number | null>(null)
const form = reactive({ endTime: 600, timeStep: 0.1, snapshotIntervalSeconds: 10 })
const errors = reactive<{ endTime?: string; timeStep?: string; snapshotIntervalSeconds?: string; form?: string }>({})
const busy = ref(false)

const selected = computed(() => props.params.find((p) => p.id === paramsId.value) ?? props.params[0])

const stepsEstimate = computed(() =>
  form.endTime > 0 && form.timeStep > 0 ? Math.ceil(form.endTime / form.timeStep) : null
)

watch(
  () => props.open,
  (open) => {
    if (open) {
      paramsId.value = props.params[0]?.id ?? null
      form.endTime = 600
      form.timeStep = 0.1
      form.snapshotIntervalSeconds = 10
      errors.endTime = undefined
      errors.timeStep = undefined
      errors.snapshotIntervalSeconds = undefined
      errors.form = undefined
    }
  }
)

function positive(value: number, label: string): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return `Укажите ${label}`
  if (value <= 0) return 'Значение должно быть больше нуля'
  return undefined
}

function validate(): boolean {
  errors.endTime = positive(form.endTime, 'горизонт')
  errors.timeStep = positive(form.timeStep, 'шаг')
  errors.snapshotIntervalSeconds = positive(form.snapshotIntervalSeconds, 'период записи')
  if (errors.timeStep === undefined && form.timeStep > form.endTime) {
    errors.timeStep = 'Шаг больше горизонта'
  }
  return !errors.endTime && !errors.timeStep && !errors.snapshotIntervalSeconds
}

async function submit(): Promise<void> {
  if (!selected.value || !validate()) return
  busy.value = true
  errors.form = undefined
  try {
    const run = await projects.submitFailureRun(props.project.id, selected.value.id, {
      endTime: form.endTime,
      timeStep: form.timeStep,
      snapshotIntervalSeconds: form.snapshotIntervalSeconds
    })
    toasts.push(`Расчёт #${run.id} поставлен в очередь`, 'clock')
    emit('close')
    await router.push({
      name: 'run',
      params: { section: 'geomech', projectId: props.project.id, runId: run.id }
    })
  } catch (e) {
    errors.form = e instanceof ApiRequestError ? e.message : 'Не удалось поставить расчёт в очередь'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="open" labelled-by="geomech-run-title" described-by="geomech-run-subtitle" @close="emit('close')">
    <div class="modal-head">
      <span class="eyebrow">{{ project.name }}</span>
      <h2 id="geomech-run-title">Запуск расчёта</h2>
      <p id="geomech-run-subtitle">
        Расчёт разрушения ПЗП выполняется асинхронно: статус меняется с «В очереди» на «Выполняется» и «Завершён».
      </p>
    </div>

    <form class="modal-form" novalidate @submit.prevent="submit">
      <div class="field">
        <label class="field-label" for="geomech-run-params">Набор начальных данных</label>
        <select v-model.number="paramsId" class="select" id="geomech-run-params">
          <option v-for="set in params" :key="set.id" :value="set.id">{{ set.name }}</option>
        </select>
      </div>

      <div class="field">
        <label class="field-label" for="geomech-run-end">Горизонт расчёта, с</label>
        <input
          v-model.number="form.endTime"
          class="input"
          id="geomech-run-end"
          type="number"
          step="any"
          min="0"
          :aria-invalid="!!errors.endTime"
          aria-describedby="geomech-run-end-error"
          required
        />
        <div class="field-hint">{{ duration(form.endTime) }}</div>
        <div class="field-error" id="geomech-run-end-error" aria-live="polite">{{ errors.endTime }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="geomech-run-step">Шаг интегрирования, с</label>
        <input
          v-model.number="form.timeStep"
          class="input"
          id="geomech-run-step"
          type="number"
          step="any"
          min="0"
          :aria-invalid="!!errors.timeStep"
          aria-describedby="geomech-run-step-error"
          required
        />
        <div class="field-hint">Метод Рунге–Кутты 4-го порядка</div>
        <div class="field-error" id="geomech-run-step-error" aria-live="polite">{{ errors.timeStep }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="geomech-run-snapshot">Период записи срезов, с</label>
        <input
          v-model.number="form.snapshotIntervalSeconds"
          class="input"
          id="geomech-run-snapshot"
          type="number"
          step="any"
          min="0"
          :aria-invalid="!!errors.snapshotIntervalSeconds"
          aria-describedby="geomech-run-snapshot-error"
          required
        />
        <div class="field-error" id="geomech-run-snapshot-error" aria-live="polite">
          {{ errors.snapshotIntervalSeconds }}
        </div>
      </div>

      <dl v-if="selected" class="kv">
        <dt>Набор</dt>
        <dd>{{ selected.name }}</dd>
        <dt>Шагов интегрирования</dt>
        <dd>{{ stepsEstimate === null ? '—' : smart(stepsEstimate, 6) }}</dd>
        <dt>Радиус скважины</dt>
        <dd>{{ smart(selected.wellRadiusMm, 6) }} мм</dd>
        <dt>Дебит жидкости</dt>
        <dd>{{ smart(selected.fluidRateM3PerDay, 6) }} м³/сут</dd>
      </dl>

      <div v-if="errors.form" class="field-error" role="alert">{{ errors.form }}</div>

      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="busy || !selected">
        <AppIcon name="play" :size="16" />
        Поставить в очередь
      </button>
    </form>
  </AppModal>
</template>
