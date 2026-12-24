/**
 * Форматирование чисел, дат и величин (русская локаль).
 * Перенесено из макета `assets/js/format.js` без изменения поведения.
 */

const SUP: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹'
}

const formatters = new Map<number, Intl.NumberFormat>()

function nf(digits: number): Intl.NumberFormat {
  let formatter = formatters.get(digits)
  if (!formatter) {
    formatter = new Intl.NumberFormat('ru-RU', {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0
    })
    formatters.set(digits, formatter)
  }
  return formatter
}

export function sup(value: string | number): string {
  return String(value)
    .split('')
    .map((c) => SUP[c] || c)
    .join('')
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/** Научная нотация: 3,45·10⁻⁵ */
export function sci(v: number | null | undefined, digits = 2): string {
  if (!isNum(v)) return '—'
  if (v === 0) return '0'
  let exp = Math.floor(Math.log10(Math.abs(v)))
  let mant = v / Math.pow(10, exp)
  // Округление мантиссы может перевести её в 10,00 — сдвигаем показатель.
  const rounded = Number(mant.toFixed(digits))
  if (Math.abs(rounded) >= 10) {
    mant = mant / 10
    exp += 1
  }
  return nf(digits).format(Number(mant.toFixed(digits))) + '·10' + sup(exp)
}

/** Число с фиксированным числом знаков после запятой. */
export function fixed(v: number | null | undefined, digits: number): string {
  if (!isNum(v)) return '—'
  return nf(digits).format(v)
}

/** «Умное» число: 4 значащих цифры, для |v| < 10⁻³ — научная нотация. */
export function smart(v: unknown, sig = 4): string {
  if (v === null || v === undefined) return '—'
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v)
  if (v === 0) return '0'
  const a = Math.abs(v)
  if (a < 1e-3) return sci(v, Math.max(1, sig - 2))
  if (a >= 1e7) return sci(v, Math.max(1, sig - 2))
  const lead = Math.floor(Math.log10(a))
  const decimals = Math.max(0, sig - 1 - lead)
  return nf(decimals).format(v)
}

/** Степень десяти для осей: 10⁻⁶ */
export function pow10(v: number): string {
  const exp = Math.round(Math.log10(v))
  if (Math.abs(Math.pow(10, exp) - v) < v * 1e-9) return '10' + sup(exp)
  return smart(v, 2)
}

export function percent(v: number | null | undefined, digits = 3): string {
  if (!isNum(v)) return '—'
  return smart(v, digits) + ' %'
}

/** Метры → микрометры. */
export function microns(m: number | null | undefined, sig = 4): string {
  if (!isNum(m)) return '—'
  return smart(m * 1e6, sig)
}

/** Длительность в человекочитаемом виде. */
export function duration(seconds: number | null | undefined): string {
  if (!isNum(seconds)) return '—'
  if (seconds < 1) return nf(2).format(seconds) + ' с'
  if (seconds < 60) return nf(1).format(seconds) + ' с'
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60)
    const s = Math.round(seconds - m * 60)
    return s > 0 ? m + ' мин ' + s + ' с' : m + ' мин'
  }
  if (seconds < 86400) {
    let h = Math.floor(seconds / 3600)
    let mm = Math.round((seconds - h * 3600) / 60)
    if (mm === 60) {
      h += 1
      mm = 0
    }
    return h + ' ч ' + (mm < 10 ? '0' : '') + mm + ' мин'
  }
  let d = Math.floor(seconds / 86400)
  let hh = Math.round((seconds - d * 86400) / 3600)
  if (hh === 24) {
    d += 1
    hh = 0
  }
  return hh > 0 ? d + ' сут ' + hh + ' ч' : d + ' сут'
}

/** Короткая подпись времени для осей: 30 мин, 6 ч, 3 сут. */
export function timeShort(seconds: number): string {
  if (seconds === 0) return '0'
  if (seconds < 3600) return Math.round(seconds / 60) + ' мин'
  if (seconds < 86400) {
    const h = seconds / 3600
    return (Math.abs(h - Math.round(h)) < 0.01 ? Math.round(h) : nf(1).format(h)) + ' ч'
  }
  const d = seconds / 86400
  return (Math.abs(d - Math.round(d)) < 0.01 ? Math.round(d) : nf(1).format(d)) + ' сут'
}

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

export function date(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear()
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => (n < 10 ? '0' : '') + n
  return (
    p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ', ' + p(d.getHours()) + ':' + p(d.getMinutes())
  )
}

export function initials(login: string | null | undefined): string {
  if (!login) return 'SP'
  const parts = String(login)
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return String(login).slice(0, 2).toUpperCase()
}

export type StatusTone = 'ok' | 'info' | 'neutral' | 'bad'

export interface StatusView {
  label: string
  tone: StatusTone
  running?: boolean
}

/** Статусы расчётов: `NONE` — проект без расчётов (вычисляется на клиенте). */
export type StatusCode = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'NONE' | (string & {})

const STATUS: Record<string, StatusView> = {
  COMPLETED: { label: 'Завершён', tone: 'ok' },
  RUNNING: { label: 'Выполняется', tone: 'info', running: true },
  PENDING: { label: 'В очереди', tone: 'neutral', running: true },
  FAILED: { label: 'Ошибка', tone: 'bad' },
  NONE: { label: 'Нет расчёта', tone: 'neutral' }
}

const OUTCOME: Record<string, string> = {
  FILLED: 'Забой заполнен',
  PARTICLES_LIFTED: 'Частицы выносятся',
  NO_SAND_INFLOW: 'Нет притока песка',
  HORIZON_EXCEEDED: 'Горизонт исчерпан'
}

export function status(code: StatusCode | null | undefined): StatusView {
  if (!code) return { label: '—', tone: 'neutral' }
  return STATUS[code] || { label: code, tone: 'neutral' }
}

export function outcomeLabel(code: string | null | undefined): string {
  if (!code) return '—'
  return OUTCOME[code] || code
}

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return ''
  const s = String(v).replace(/"/g, '""')
  return /[";\n]/.test(s) ? '"' + s + '"' : s
}

/** Склонение существительных: plural(5, 'расчёт', 'расчёта', 'расчётов'). */
export function plural(n: number, one: string, few: string, many: string): string {
  const m = Math.abs(n) % 100
  const n1 = m % 10
  if (m > 10 && m < 20) return many
  if (n1 > 1 && n1 < 5) return few
  if (n1 === 1) return one
  return many
}
