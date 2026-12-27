<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppModal from '@/components/ui/AppModal.vue'
import { ApiRequestError } from '@/api/client'
import { sectionById, type SectionKey } from '@/constants/sections'
import { useProjectsStore } from '@/stores/projects'
import { useToastStore } from '@/stores/toasts'

const props = withDefaults(defineProps<{ open: boolean; section?: SectionKey }>(), { section: 'filters' })

const sectionName = computed(() => sectionById(props.section)?.name ?? 'Фильтры')
const emit = defineEmits<{ close: [] }>()

const router = useRouter()
const projects = useProjectsStore()
const toasts = useToastStore()

const form = reactive({ name: '', field: '', description: '', withReference: true })
const errors = reactive<{ name?: string; field?: string; form?: string }>({})
const busy = ref(false)

watch(
  () => props.open,
  (open) => {
    if (open) {
      form.name = ''
      form.field = ''
      form.description = ''
      form.withReference = true
      errors.name = undefined
      errors.field = undefined
      errors.form = undefined
    }
  }
)

async function submit(): Promise<void> {
  errors.name = undefined
  errors.field = undefined
  errors.form = undefined
  let ok = true
  if (form.name.trim().length < 3) {
    errors.name = 'Минимум 3 символа'
    ok = false
  }
  if (!form.field.trim()) {
    errors.field = 'Укажите месторождение'
    ok = false
  }
  if (!ok) return

  busy.value = true
  try {
    const project = await projects.createProject({
      name: form.name.trim(),
      field: form.field.trim(),
      description: form.description.trim() || undefined,
      withReference: props.section === 'filters' && form.withReference
    })
    toasts.push(`Проект «${project.name}» создан`, 'folder')
    emit('close')
    await router.push({ name: 'project', params: { section: props.section, projectId: project.id } })
  } catch (error) {
    errors.form = error instanceof ApiRequestError ? error.message : 'Не удалось создать проект'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="open" labelled-by="new-project-title" @close="emit('close')">
    <div class="modal-head">
      <span class="eyebrow">Раздел «{{ sectionName }}»</span>
      <h2 id="new-project-title">Новый проект</h2>
      <p>Проект объединяет наборы начальных данных и расчёты. Набор параметров можно добавить позже.</p>
    </div>

    <form class="modal-form" novalidate @submit.prevent="submit">
      <div class="field">
        <label class="field-label" for="new-project-name">Название проекта</label>
        <input
          v-model="form.name"
          class="input"
          id="new-project-name"
          type="text"
          placeholder="Например: Скважина 42 — подбор фильтра"
          :aria-invalid="!!errors.name"
          aria-describedby="new-project-name-error"
          required
        />
        <div class="field-error" id="new-project-name-error" aria-live="polite">{{ errors.name }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="new-project-field">Месторождение</label>
        <input
          v-model="form.field"
          class="input"
          id="new-project-field"
          type="text"
          placeholder="Например: Месторождение А"
          :aria-invalid="!!errors.field"
          aria-describedby="new-project-field-error"
          required
        />
        <div class="field-error" id="new-project-field-error" aria-live="polite">{{ errors.field }}</div>
      </div>

      <div class="field">
        <label class="field-label" for="new-project-desc">Описание</label>
        <input
          v-model="form.description"
          class="input"
          id="new-project-desc"
          type="text"
          placeholder="Необязательно"
        />
      </div>

      <label v-if="section === 'filters'" class="checkbox">
        <input v-model="form.withReference" type="checkbox" id="new-project-ref" />
        Добавить эталонный набор начальных данных (Main.xls)
      </label>

      <div v-if="errors.form" class="field-error" role="alert">{{ errors.form }}</div>

      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="busy">Создать проект</button>
    </form>
  </AppModal>
</template>
