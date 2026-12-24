<script setup lang="ts">
import { computed } from 'vue'

import { ICON_PATHS, type IconName } from '@/utils/icons'

const props = withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 18 })

const body = computed(() => ICON_PATHS[props.name] ?? '')
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="body"
  />
</template>
