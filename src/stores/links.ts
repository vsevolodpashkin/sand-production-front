/**
 * Локальная привязка наборов и расчётов к проекту (скважине).
 *
 * Нужна, пока backend не возвращает `wellId` в ответах: сущности, созданные
 * через интерфейс, запоминаются в localStorage. Если API отдаёт `wellId`
 * (расширение), приоритет у поля из ответа.
 */

import { defineStore } from 'pinia'
import { ref } from 'vue'

const KEY = 'sp.links.v1'

export type LinkKind = 'params' | 'filtration' | 'integrated' | 'failureParams' | 'failure'

type LinksState = Record<LinkKind, Record<string, number>>

function emptyState(): LinksState {
  return { params: {}, filtration: {}, integrated: {}, failureParams: {}, failure: {} }
}

function read(): LinksState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptyState()
    const parsed = JSON.parse(raw) as Partial<LinksState>
    return { ...emptyState(), ...parsed }
  } catch {
    return emptyState()
  }
}

export const useLinksStore = defineStore('links', () => {
  const state = ref<LinksState>(read())

  function persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(state.value))
    } catch {
      /* приватный режим — работаем без сохранения */
    }
  }

  function link(kind: LinkKind, id: number, wellId: number): void {
    state.value[kind][String(id)] = wellId
    persist()
  }

  /** Проект сущности: поле из ответа API важнее локальной привязки. */
  function wellIdOf(kind: LinkKind, id: number, apiWellId?: number | null): number | null {
    if (apiWellId !== undefined && apiWellId !== null) return apiWellId
    return state.value[kind][String(id)] ?? null
  }

  function hasAny(): boolean {
    return Object.values(state.value).some((map) => Object.keys(map).length > 0)
  }

  function clear(): void {
    state.value = emptyState()
    persist()
  }

  return { state, link, wellIdOf, hasAny, clear }
})
