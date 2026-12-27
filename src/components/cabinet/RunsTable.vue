<script setup lang="ts">
import { computed } from 'vue'

import DataTable, { type TableColumn } from '@/components/ui/DataTable.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import type { SectionKey } from '@/constants/sections'
import type { ProjectRun } from '@/domain/models'
import { dateTime, duration, smart } from '@/utils/format'

const props = withDefaults(
  defineProps<{
    runs: ProjectRun[]
    projectId: number
    section?: SectionKey
    compact?: boolean
    showType?: boolean
  }>(),
  { section: 'filters', compact: false, showType: false }
)

const rows = computed(() =>
  props.runs.map((run) => ({
    id: `${run.type}-${run.id}`,
    run,
    href: { name: 'run' as const, params: { section: props.section, projectId: props.projectId, runId: run.id } }
  }))
)

const columns = computed<TableColumn[]>(() => {
  const cols: TableColumn[] = [{ key: 'id', title: 'Расчёт', value: (row) => row.run.id }]

  if (props.section === 'geomech') {
    cols.push({
      key: 'horizon',
      title: 'Горизонт, с',
      num: true,
      value: (row) => row.run.failure?.requestedEndTime ?? 0
    })
  } else {
    cols.push(
      { key: 'method', title: 'Метод', value: (row) => row.run.method },
      { key: 'cake', title: 'Корка', value: (row) => (row.run.cakeEnabled ? 1 : 0) }
    )
  }

  cols.push(
    { key: 'status', title: 'Статус', value: (row) => row.run.status },
    { key: 'created', title: 'Создан', value: (row) => row.run.createdAt },
    { key: 'wall', title: 'Длительность', num: true, value: (row) => row.run.wallClockSeconds ?? 0 }
  )

  if (props.compact) return cols.filter((c) => c.key !== 'cake')
  if (props.showType) {
    cols.splice(1, 0, { key: 'type', title: 'Тип', value: (row) => row.run.type })
  }
  return cols
})
</script>

<template>
  <DataTable
    :columns="columns"
    :rows="rows"
    :default-sort="'id'"
    :default-dir="'desc'"
    :sticky="false"
  >
    <template #cell="{ row, column }">
      <template v-if="column.key === 'id'">
        <RouterLink
          class="cell-main mono"
          :to="{ name: 'run', params: { section, projectId, runId: row.run.id } }"
        >
          #{{ row.run.id }}
        </RouterLink>
        <div class="cell-sub">{{ row.run.label }}</div>
      </template>
      <template v-else-if="column.key === 'type'">
        <span class="chip chip-flow">интегрированный</span>
      </template>
      <template v-else-if="column.key === 'horizon'">
        {{ smart(row.run.failure?.requestedEndTime ?? null, 4) }}
      </template>
      <template v-else-if="column.key === 'method'">
        <span v-if="row.run.method" class="chip" :class="{ 'chip-flow': row.run.method === 'RADIAL' }">
          {{ row.run.method }}
        </span>
        <span v-else>—</span>
      </template>
      <template v-else-if="column.key === 'cake'">
        <span class="chip" :class="{ 'chip-sand': row.run.cakeEnabled }">
          {{ row.run.cakeEnabled ? 'вкл' : 'выкл' }}
        </span>
      </template>
      <template v-else-if="column.key === 'status'">
        <StatusBadge :code="row.run.status" />
      </template>
      <template v-else-if="column.key === 'created'">{{ dateTime(row.run.createdAt) }}</template>
      <template v-else-if="column.key === 'wall'">
        {{ row.run.wallClockSeconds ? duration(row.run.wallClockSeconds) : '—' }}
      </template>
    </template>
  </DataTable>
</template>
