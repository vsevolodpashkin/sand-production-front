<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppIcon from '@/components/ui/AppIcon.vue'

export interface TableColumn {
  key: string
  title: string
  num?: boolean
  /** Значение для сортировки. */
  value: (row: any) => number | string | null | undefined
}

const props = withDefaults(
  defineProps<{
    columns: TableColumn[]
    rows: any[]
    defaultSort?: string
    defaultDir?: 'asc' | 'desc'
    sticky?: boolean
  }>(),
  { defaultDir: 'asc', sticky: false }
)

const router = useRouter()

const sort = ref<{ key: string; dir: 'asc' | 'desc' }>({
  key: props.defaultSort ?? props.columns[0]?.key ?? '',
  dir: props.defaultDir
})

const activeColumn = computed(
  () => props.columns.find((c) => c.key === sort.value.key) ?? props.columns[0]
)

const sortedRows = computed(() => {
  const col = activeColumn.value
  if (!col) return props.rows
  const dir = sort.value.dir === 'asc' ? 1 : -1
  return [...props.rows].sort((a, b) => {
    const va = col.value(a)
    const vb = col.value(b)
    let cmp: number
    if (typeof va === 'number' && typeof vb === 'number') {
      cmp = (va === null ? -Infinity : va) - (vb === null ? -Infinity : vb)
    } else {
      cmp = String(va ?? '').localeCompare(String(vb ?? ''), 'ru')
    }
    return cmp * dir
  })
})

function toggle(column: TableColumn): void {
  if (sort.value.key === column.key) {
    sort.value = { key: column.key, dir: sort.value.dir === 'asc' ? 'desc' : 'asc' }
  } else {
    sort.value = { key: column.key, dir: 'asc' }
  }
}

function cellClass(column: TableColumn, index: number): string {
  return [column.num ? 'num-cell' : '', props.sticky && index === 0 ? 'sticky-col' : '']
    .join(' ')
    .trim()
}

function openRow(event: MouseEvent, row: any): void {
  if (!row.href) return
  const target = event.target as HTMLElement | null
  if (target?.closest('a, button')) return
  router.push(row.href)
}
</script>

<template>
  <div class="table-wrap">
    <table class="table">
      <thead>
        <tr>
          <th v-for="(column, ci) in columns" :key="column.key" :class="cellClass(column, ci)" scope="col">
            <button
              class="sort-btn"
              type="button"
              :data-dir="sort.key === column.key ? sort.dir : ''"
              :aria-sort="
                sort.key === column.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
              "
              @click="toggle(column)"
            >
              {{ column.title }}<AppIcon name="chevron-down" :size="12" />
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(row, ri) in sortedRows"
          :key="row.id ?? ri"
          :class="{ 'is-clickable': !!row.href }"
          @click="openRow($event, row)"
        >
          <td v-for="(column, ci) in columns" :key="column.key" :class="cellClass(column, ci)">
            <slot name="cell" :row="row" :column="column" :value="column.value(row)">
              {{ column.value(row) ?? '—' }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
