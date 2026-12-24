<script setup lang="ts">
import { useToastStore } from '@/stores/toasts'
import AppIcon from '@/components/ui/AppIcon.vue'

const toasts = useToastStore()
</script>

<template>
  <div class="toast-stack" aria-live="polite">
    <div v-for="toast in toasts.items" :key="toast.id" class="toast">
      <AppIcon :name="toast.icon" :size="18" /><span>{{ toast.message }}</span>
    </div>
  </div>
</template>
