<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import type { IconName } from '@/utils/icons'

withDefaults(defineProps<{ icon: IconName; title: string; text?: string }>(), { text: '' })
</script>

<template>
  <div class="empty">
    <span class="empty-icon"><AppIcon :name="icon" :size="26" /></span>
    <h3>{{ title }}</h3>
    <p v-if="text">{{ text }}</p>
    <slot />
  </div>
</template>
