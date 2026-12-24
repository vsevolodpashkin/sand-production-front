import { defineStore } from 'pinia'
import { ref } from 'vue'

import type { IconName } from '@/utils/icons'

export interface Toast {
  id: number
  message: string
  icon: IconName
}

export const useToastStore = defineStore('toasts', () => {
  const items = ref<Toast[]>([])
  let seq = 0

  function push(message: string, icon: IconName = 'check'): void {
    const id = ++seq
    items.value.push({ id, message, icon })
    setTimeout(() => dismiss(id), 4200)
  }

  function dismiss(id: number): void {
    items.value = items.value.filter((t) => t.id !== id)
  }

  return { items, push, dismiss }
})
