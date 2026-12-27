/**
 * Дерево разделов личного кабинета.
 * Доступны разделы «Геомеханика» и «Фильтры»; остальные три — заглушки «скоро»
 * (в макете они также не реализованы).
 */

import type { IconName } from '@/utils/icons'

export interface SectionInfo {
  id: string
  name: string
  available: boolean
  icon: IconName
  tagline: string
  description: string
  planned: string[]
}

export const SECTIONS: SectionInfo[] = [
  {
    id: 'geomech',
    name: 'Геомеханика',
    available: true,
    icon: 'geomech',
    tagline: 'Устойчивость приствольной зоны пласта',
    description:
      'Расчёт безопасных депрессий: время начала разрушения, радиус зоны разрушения и приток песка при заданном режиме эксплуатации.',
    planned: []
  },
  {
    id: 'filters',
    name: 'Фильтры',
    available: true,
    icon: 'filter',
    tagline: 'Фильтрация песка в поровом пространстве',
    description:
      'Моделирование фильтров песка: профили концентрации и осаждения по ячейкам фильтра, гранулометрия набивки, фильтрационная корка.',
    planned: []
  },
  {
    id: 'integrated',
    name: 'Интегрированное решение',
    available: false,
    icon: 'integrated',
    tagline: 'Пласт — Фильтр — Скважина — Наземная инфраструктура',
    description:
      'Связанный расчёт всей цепочки: разрушение ПЗП, фильтрация, пересыпание забоя и ограничения наземного обустройства.',
    planned: [
      'Связанный расчёт «разрушение ПЗП → фильтрация → забой» на общей временной сетке',
      'Сводные итоги и общий временной ряд всех моделей',
      'Учёт ограничений наземной инфраструктуры',
      'Сравнение сценариев эксплуатации'
    ]
  },
  {
    id: 'chemistry',
    name: 'Химия',
    available: false,
    icon: 'chemistry',
    tagline: 'Химическое крепление пласта',
    description:
      'Оценка эффективности химических составов для крепления пласта: прирост прочности породы и влияние на фильтрационные свойства.',
    planned: [
      'Сравнение реагентов по приросту прочности породы',
      'Оценка влияния обработки на проницаемость ПЗП',
      'Подбор концентрации и объёма закачки',
      'Прогноз длительности эффекта'
    ]
  },
  {
    id: 'injection',
    name: 'ППД',
    available: false,
    icon: 'injection',
    tagline: 'Приёмистость нагнетательных скважин',
    description: 'Оценка приёмистости скважин ППД с учётом кольматации порового пространства.',
    planned: [
      'Прогноз снижения приёмистости из-за кольматации',
      'Моделирование промывки и восстановления приёмистости',
      'Подбор режимов закачки',
      'Планирование ремонтно-профилактических работ'
    ]
  }
]

export const DEFAULT_SECTION = 'filters'

/** Разделы кабинета, для которых есть данные; остальные считаются «Фильтрами». */
export type SectionKey = 'filters' | 'geomech'

export function sectionKey(id: string | undefined): SectionKey {
  return id === 'geomech' ? 'geomech' : 'filters'
}

export function sectionById(id: string | undefined): SectionInfo | undefined {
  return SECTIONS.find((s) => s.id === id)
}
