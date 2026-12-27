<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

import AppIcon from '@/components/ui/AppIcon.vue'

const props = defineProps<{
  open: boolean
  labelledBy?: string
  describedBy?: string
  /** Широкое окно — для форм с большим числом полей. */
  wide?: boolean
}>()

const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLElement | null>(null)
let returnFocus: HTMLElement | null = null

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function onKeydown(ev: KeyboardEvent): void {
  if (!props.open) return
  if (ev.key === 'Escape') {
    ev.preventDefault()
    emit('close')
    return
  }
  if (ev.key !== 'Tab' || !dialog.value) return
  const nodes = Array.from(dialog.value.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (node) => node.offsetParent !== null
  )
  if (!nodes.length) return
  const first = nodes[0]
  const last = nodes[nodes.length - 1]
  if (ev.shiftKey && document.activeElement === first) {
    ev.preventDefault()
    last.focus()
  } else if (!ev.shiftKey && document.activeElement === last) {
    ev.preventDefault()
    first.focus()
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      returnFocus = document.activeElement as HTMLElement | null
      document.body.style.overflow = 'hidden'
      document.addEventListener('keydown', onKeydown)
      await nextTick()
      dialog.value?.querySelector<HTMLElement>('input, select, button:not(.modal-close)')?.focus()
    } else {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', onKeydown)
      returnFocus?.focus?.()
      returnFocus = null
    }
  }
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal">
      <div class="modal-backdrop" @click="emit('close')"></div>
      <div
        ref="dialog"
        class="modal-dialog"
        :class="{ 'modal-dialog-wide': wide }"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="labelledBy"
        :aria-describedby="describedBy"
      >
        <button class="modal-close" type="button" aria-label="Закрыть окно" @click="emit('close')">
          <AppIcon name="close" />
        </button>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
