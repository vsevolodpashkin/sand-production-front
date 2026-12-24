<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <section class="card chart-card">
    <div class="card-head">
      <div>
        <h3 class="card-title">{{ title }}</h3>
        <div v-if="subtitle" class="card-subtitle">{{ subtitle }}</div>
      </div>
      <slot name="extra" />
    </div>
    <div class="card-body">
      <slot />
    </div>
  </section>
</template>
