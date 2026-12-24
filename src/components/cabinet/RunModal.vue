<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { ApiRequestError } from '@/api/client'
import type { DbfMethod } from '@/api/types'
import type { ParamsSet, Project } from '@/domain/models'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'
import { duration, smart } from '@/utils/format'

const props = defineProps<{ open: boolean; project: Project; params: ParamsSet[] }>()
const emit = defineEmits<{ close: [] }>()

const router = useRouter()
const projects = useProjectsStore()
const toasts = useToastStore()

const paramsId = ref<number | null>(null)
const method = ref<DbfMethod>('LINEAR')
const error = ref('')
const busy = ref(false)

const selected = computed(() => props.params.find((p) => p.id === paramsId.value) ?? props.params[0])

watch(
  () => props.open,
  (open) => {
    if (open) {
      paramsId.value = props.params[0]?.id ?? null
      method.value = 'LINEAR'
      error.value = ''
    }
  }
)

async function submit(): Promise<void> {
  if (!selected.value) return
  busy.value = true
  error.value = ''
  try {
    const run = await projects.submitRun(props.project.id, selected.value.id, method.value)
    toasts.push(`Расчёт #${run.id} поставлен в очередь`, 'clock')
    emit('close')
    await router.push({
      name: 'run',
      params: { section: 'filters', projectId: props.project.id, runId: run.id }
    })
  } catch (e) {
    error.value = e instanceof ApiRequestError ? e.message : 'Не удалось поставить расчёт в очередь'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="open" labelled-by="run-modal-title" described-by="run-modal-subtitle" @close="emit('close')">
    <div class="modal-head">
      <span class="eyebrow">{{ project.name }}</span>
      <h2 id="run-modal-title">Запуск расчёта</h2>
      <p id="run-modal-subtitle">
        Расчёт выполняется асинхронно: статус меняется с «В очереди» на «Выполняется» и «Завершён».
      </p>
    </div>

    <form class="modal-form" novalidate @submit.prevent="submit">
      <div class="field">
        <label class="field-label" for="run-params">Набор начальных данных</label>
        <select v-model.number="paramsId" class="select" id="run-params">
          <option v-for="set in params" :key="set.id" :value="set.id">{{ set.name }}</option>
        </select>
      </div>

      <div class="field">
        <span class="field-label" id="run-method-label">Постановка уравнений фильтрации</span>
        <div class="segmented segmented-block" role="group" aria-labelledby="run-method-label">
          <button type="button" :aria-pressed="method === 'LINEAR'" @click="method = 'LINEAR'">
            LINEAR · плоская
          </button>
          <button type="button" :aria-pressed="method === 'RADIAL'" @click="method = 'RADIAL'">
            RADIAL · радиальная
          </button>
        </div>
      </div>

      <dl v-if="selected" class="kv">
        <dt>Горизонт</dt>
        <dd>{{ duration(selected.timeHorizonSeconds) }}</dd>
        <dt>Шаг по времени</dt>
        <dd>{{ smart(selected.timeHorizonSeconds / selected.timeSteps, 3) }} с</dd>
        <dt>Ячеек фильтрации</dt>
        <dd>{{ selected.filtrationSteps + 1 }}</dd>
        <dt>Фильтрационная корка</dt>
        <dd>{{ selected.cakeEnabled ? 'включена' : 'выключена' }}</dd>
        <dt>Тип расчёта</dt>
        <dd>{{ project.kind === 'series' ? 'интегрированный' : 'фильтрация' }}</dd>
      </dl>

      <div v-if="error" class="field-error" role="alert">{{ error }}</div>

      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="busy || !selected">
        <AppIcon name="play" :size="16" />
        Поставить в очередь
      </button>
    </form>
  </AppModal>
</template>
