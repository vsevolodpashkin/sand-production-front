import { onBeforeUnmount, onMounted } from 'vue'

/** Класс на `<body>` для страницы (стили лендинга и кабинета разнесены по классам). */
export function useBodyClass(className: string): void {
  onMounted(() => document.body.classList.add(className))
  onBeforeUnmount(() => document.body.classList.remove(className))
}
