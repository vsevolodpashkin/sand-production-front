<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  label: string
  value: string | number
  unit?: string
  hint?: string
  tone?: 'ok' | 'info' | 'bad' | 'warn'
}>()

const isText = computed(() => String(props.value).length > 9)
</script>

<template>
  <div class="kpi">
    <span class="kpi-label">{{ label }}</span>
    <span
      class="kpi-value"
      :class="{ 'kpi-value--text': isText }"
      :style="tone ? { color: `var(--${tone})` } : undefined"
    >
      {{ value }}<small v-if="unit">{{ unit }}</small>
    </span>
    <span v-if="hint" class="kpi-hint">{{ hint }}</span>
  </div>
</template>
