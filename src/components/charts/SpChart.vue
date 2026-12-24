<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { mountChart, type ChartKind, type ChartSpec } from '@/utils/charts/engine'

const props = defineProps<{ kind: ChartKind; spec: ChartSpec }>()

const host = ref<HTMLElement | null>(null)
let dispose: (() => void) | null = null

function render(): void {
  dispose?.()
  dispose = host.value ? mountChart(host.value, props.kind, props.spec) : null
}

onMounted(render)
watch(() => props.spec, render)
onBeforeUnmount(() => {
  dispose?.()
  dispose = null
})
</script>

<template>
  <div ref="host"></div>
</template>
