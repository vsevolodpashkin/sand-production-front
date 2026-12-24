<script setup lang="ts">
import { computed } from 'vue'

import { status, type StatusCode } from '@/utils/format'

const props = defineProps<{ code: StatusCode | null | undefined }>()

const view = computed(() => status(props.code))
</script>

<template>
  <span class="badge" :class="[`badge-${view.tone}`, { 'badge-running': view.running }]">
    <i class="dot"></i>{{ view.label }}
  </span>
</template>
