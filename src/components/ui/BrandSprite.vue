<script setup lang="ts">
/**
 * Спрайт с логотипом: символ `brand-mark` используется через `<use href="#brand-mark">`.
 * Должен присутствовать в документе на всех страницах.
 */
</script>

<template>
  <svg width="0" height="0" style="position: absolute" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="brand-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f8d08a" />
        <stop offset="1" stop-color="#df9a2c" />
      </linearGradient>
      <symbol id="brand-mark" viewBox="0 0 32 32">
        <rect width="32" height="32" rx="8" fill="url(#brand-grad)" />
        <path d="M16 6v13" stroke="#17110a" stroke-width="2.4" stroke-linecap="round" />
        <path d="M10.5 13.5h11" stroke="#17110a" stroke-width="2" stroke-linecap="round" stroke-dasharray="1.6 3.2" />
        <circle cx="11" cy="23.4" r="1.9" fill="#17110a" />
        <circle cx="16" cy="25.4" r="1.9" fill="#17110a" />
        <circle cx="21" cy="23.4" r="1.9" fill="#17110a" />
      </symbol>
    </defs>
  </svg>
</template>
