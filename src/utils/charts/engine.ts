/**
 * Графики на SVG без внешних зависимостей: line · bar · heatmap · sparkline.
 * Перенесено из макета `assets/js/charts.js` без изменения поведения:
 * подсказки, легенда с переключением рядов, логарифмические шкалы, сетка.
 */

import * as F from '@/utils/format'

const NS = 'http://www.w3.org/2000/svg'

export const COLORS = ['#38bdf8', '#f2b84b', '#a78bfa', '#34d399', '#fb7185', '#fb923c']
const HEAT_STOPS = ['#0b1626', '#0f3a5c', '#1b7f9e', '#7fae6a', '#f2b84b', '#fde7b8']
const TIME_STEPS = [60, 300, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 604800]

export type ChartPoint = [number, number | null]

export interface SeriesSpec {
  name: string
  color?: string
  /** Точки [x, y] — для линейного графика. */
  data?: ChartPoint[]
  /** Значения по категориям — для столбчатого графика. */
  values?: Array<number | null>
  hidden?: boolean
  area?: boolean
  width?: number
  dashed?: boolean
  opacity?: number
  markers?: boolean
}

export type AxisType = 'linear' | 'log' | 'time' | 'category'

export interface AxisSpec {
  type?: AxisType
  label?: string
  domain?: [number, number]
  tickCount?: number
  zero?: boolean
  categories?: Array<string | number>
  format?: (value: any, index?: number) => string
}

export interface HeatColorSpec {
  type?: 'linear' | 'log'
  domain?: [number, number]
  stops?: string[]
  label?: string
}

export interface ChartSpec {
  height?: number
  ariaLabel?: string
  legend?: boolean
  markers?: boolean
  highlight?: number | null
  series?: SeriesSpec[]
  categories?: Array<string | number>
  x?: AxisSpec
  y?: AxisSpec
  /** Тепловая карта: строки — срезы, столбцы — ячейки. */
  matrix?: Array<Array<number | null>>
  xLabels?: Array<string | number>
  yLabels?: Array<string | number>
  colorScale?: HeatColorSpec
  valueLabel?: string
  format?: (value: number) => string
  /** Спарклайн: значения, логарифмическая шкала, цвет и заливка. */
  values?: Array<number | null>
  color?: string
  log?: boolean
  area?: boolean
  /** Служебное поле: перерисовка после переключения ряда в легенде. */
  __rerender?: () => void
}

export type ChartKind = 'line' | 'bar' | 'heatmap' | 'sparkline'

/* ---------------------------------------------------------------------- */
/* Утилиты                                                                 */
/* ---------------------------------------------------------------------- */

function el(name: string, attrs: Record<string, unknown> | null, parent?: Element): SVGElement {
  const node = document.createElementNS(NS, name)
  if (attrs) {
    for (const key of Object.keys(attrs)) {
      const value = attrs[key]
      if (value !== undefined && value !== null) node.setAttribute(key, String(value))
    }
  }
  if (parent) parent.appendChild(node)
  return node
}

function h(tag: string, cls: string, parent?: Element, text?: string): HTMLElement {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text !== undefined) node.textContent = text
  if (parent) parent.appendChild(node)
  return node
}

function esc(s: unknown): string {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function colorAt(stops: string[], t: number): string {
  const n = stops.length - 1
  const p = Math.min(Math.max(t, 0), 1) * n
  const i = Math.min(Math.floor(p), n - 1)
  const f = p - i
  const a = hex(stops[i])
  const b = hex(stops[i + 1])
  return (
    'rgb(' +
    Math.round(a[0] + (b[0] - a[0]) * f) +
    ',' +
    Math.round(a[1] + (b[1] - a[1]) * f) +
    ',' +
    Math.round(a[2] + (b[2] - a[2]) * f) +
    ')'
  )
}

function niceStep(span: number, count: number): number {
  const step0 = span / Math.max(1, count)
  const mag = Math.pow(10, Math.floor(Math.log10(step0)))
  const norm = step0 / mag
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag
}

interface Ticks {
  lo: number
  hi: number
  ticks: number[]
  step: number
}

function linearTicks(d0: number, d1: number, count: number): Ticks {
  if (!(d1 > d0)) d1 = d0 + (Math.abs(d0) || 1)
  const step = niceStep(d1 - d0, count)
  const lo = Math.floor(d0 / step + 1e-9) * step
  const hi = Math.ceil(d1 / step - 1e-9) * step
  const ticks: number[] = []
  for (let i = 0; lo + i * step <= hi + step * 1e-9; i++) ticks.push(+(lo + i * step).toPrecision(12))
  return { lo, hi, ticks, step }
}

function logTicks(d0: number, d1: number): Ticks {
  const e0 = Math.floor(Math.log10(d0) + 1e-9)
  let e1 = Math.ceil(Math.log10(d1) - 1e-9)
  if (e1 <= e0) e1 = e0 + 1
  const ticks: number[] = []
  for (let e = e0; e <= e1; e++) ticks.push(Math.pow(10, e))
  return { lo: Math.pow(10, e0), hi: Math.pow(10, e1), ticks, step: Math.pow(10, e0) }
}

function timeTicks(d0: number, d1: number, count: number): Ticks {
  if (!(d1 > d0)) d1 = d0 + 60
  const span = d1 - d0
  let step = TIME_STEPS[TIME_STEPS.length - 1]
  for (let i = 0; i < TIME_STEPS.length; i++) {
    if (span / TIME_STEPS[i] <= count) {
      step = TIME_STEPS[i]
      break
    }
  }
  const lo = Math.floor(d0 / step) * step
  const hi = Math.ceil(d1 / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + 1e-6; v += step) ticks.push(v)
  return { lo, hi, ticks, step }
}

/** Формат подписи оси, согласованный с шагом сетки. */
function tickFormatter(lo: number, hi: number, step: number): (v: number) => string {
  const maxAbs = Math.max(Math.abs(lo), Math.abs(hi))
  if (maxAbs >= 1e7 || (step < 1e-6 && maxAbs > 0)) return (v) => F.sci(v, 1)
  // Малые величины — в научной нотации: 5·10⁻⁴, 1·10⁻³, 0, −5·10⁻⁴
  if (maxAbs > 0 && maxAbs < 1e-2) {
    return (v) => {
      if (v === 0) return '0'
      let exp = Math.floor(Math.log10(Math.abs(v)) + 1e-9)
      let mant = v / Math.pow(10, exp)
      if (Math.abs(Number(mant.toFixed(2))) >= 10) {
        mant = mant / 10
        exp += 1
      }
      return F.fixed(mant, 2) + '·10' + F.sup(exp)
    }
  }
  const decimals = step >= 1 ? 0 : Math.ceil(-Math.log10(step) - 1e-9)
  return (v) => F.fixed(v, decimals)
}

interface Scale {
  (v: number): number
  invert: (p: number) => number
  clamp: (v: number) => number
}

function scale(type: 'linear' | 'log', d0: number, d1: number, r0: number, r1: number): Scale {
  let f: Scale
  if (type === 'log') {
    const l0 = Math.log10(d0)
    const l1 = Math.log10(d1)
    f = ((v: number) => r0 + ((Math.log10(v) - l0) / (l1 - l0)) * (r1 - r0)) as Scale
    f.invert = (p) => Math.pow(10, l0 + ((p - r0) / (r1 - r0)) * (l1 - l0))
  } else {
    if (d1 === d0) d1 = d0 + 1
    f = ((v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0)) as Scale
    f.invert = (p) => d0 + ((p - r0) / (r1 - r0)) * (d1 - d0)
  }
  f.clamp = (v) => Math.min(Math.max(v, d0), d1)
  return f
}

function nearest(data: ChartPoint[], xv: number): number {
  let lo = 0
  let hi = data.length - 1
  if (hi <= 0) return 0
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (data[mid][0] <= xv) lo = mid
    else hi = mid
  }
  return Math.abs(data[lo][0] - xv) <= Math.abs(data[hi][0] - xv) ? lo : hi
}

function pointIn(svg: Element, ev: MouseEvent, W: number): { x: number; y: number } {
  const r = svg.getBoundingClientRect()
  const k = r.width ? W / r.width : 1
  return { x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k }
}

/* ---------------------------------------------------------------------- */
/* Подсказка и легенда                                                     */
/* ---------------------------------------------------------------------- */

interface TooltipRow {
  name: string
  value: string
  color?: string
}

function showTooltip(wrap: HTMLElement, x: number, y: number, title: string, rows: TooltipRow[]): void {
  let tt = wrap.querySelector<HTMLElement>('.chart-tooltip')
  if (!tt) tt = h('div', 'chart-tooltip', wrap)
  let html = '<div class="tt-title">' + esc(title) + '</div>'
  for (const r of rows) {
    html +=
      '<div class="tt-row"><span class="tt-key">' +
      (r.color ? '<i style="background:' + esc(r.color) + '"></i>' : '') +
      esc(r.name) +
      '</span><b>' +
      esc(r.value) +
      '</b></div>'
  }
  tt.innerHTML = html
  tt.hidden = false
  const w = tt.offsetWidth
  const W = wrap.clientWidth
  tt.style.left = Math.min(Math.max(x, w / 2 + 4), W - w / 2 - 4) + 'px'
  tt.style.top = y + 'px'
}

function hideTooltip(wrap: HTMLElement): void {
  const tt = wrap.querySelector<HTMLElement>('.chart-tooltip')
  if (tt) tt.hidden = true
}

function legend(wrap: HTMLElement, spec: ChartSpec): void {
  if (spec.legend === false || !spec.series || spec.series.length < 2) return
  const box = h('div', 'chart-legend', wrap)
  for (const s of spec.series) {
    const b = h('button', s.hidden ? 'is-off' : '', box)
    b.setAttribute('type', 'button')
    b.setAttribute('aria-pressed', String(!s.hidden))
    b.title = 'Показать или скрыть ряд'
    const sw = h('span', 'swatch', b)
    sw.style.background = s.color ?? COLORS[0]
    b.appendChild(document.createTextNode(s.name))
    b.addEventListener('click', () => {
      s.hidden = !s.hidden
      spec.__rerender?.()
    })
  }
}

function colorOf(s: SeriesSpec, i: number): string {
  return s.color || COLORS[i % COLORS.length]
}

/* ---------------------------------------------------------------------- */
/* Оси                                                                     */
/* ---------------------------------------------------------------------- */

interface Tick {
  v: number
  label: string
}

interface Margins {
  top: number
  right: number
  bottom: number
  left: number
}

function drawFrame(
  svg: Element,
  m: Margins,
  pw: number,
  ph: number,
  yTicks: Tick[],
  yScale: Scale,
  xTicks: Tick[],
  xScale: Scale,
  x: AxisSpec,
  y: AxisSpec
): void {
  const base = m.top + ph
  for (const t of yTicks) {
    const py = yScale(t.v)
    el('line', { x1: m.left, x2: m.left + pw, y1: py, y2: py, class: 'chart-grid' }, svg)
    el('text', { x: m.left - 8, y: py, dy: '0.35em', 'text-anchor': 'end', class: 'chart-tick' }, svg).textContent =
      t.label
  }
  el('line', { x1: m.left, x2: m.left + pw, y1: base, y2: base, class: 'chart-axis' }, svg)
  for (const t of xTicks) {
    el('text', { x: xScale(t.v), y: base + 18, 'text-anchor': 'middle', class: 'chart-tick' }, svg).textContent =
      t.label
  }
  if (x.label) {
    el(
      'text',
      { x: m.left + pw / 2, y: base + 40, 'text-anchor': 'middle', class: 'chart-axis-label' },
      svg
    ).textContent = x.label
  }
  if (y.label) {
    const ly = m.top + ph / 2
    el(
      'text',
      {
        x: 14,
        y: ly,
        'text-anchor': 'middle',
        class: 'chart-axis-label',
        transform: 'rotate(-90 14 ' + ly + ')'
      },
      svg
    ).textContent = y.label
  }
}

function resolveTicks(
  kind: AxisType,
  d0: number,
  d1: number,
  count: number,
  axis: AxisSpec,
  isLog: boolean
): { lo: number; hi: number; ticks: Tick[] } {
  let tk: Ticks
  if (isLog) tk = logTicks(d0, d1)
  else if (kind === 'time') tk = timeTicks(d0, d1, count)
  else tk = linearTicks(d0, d1, count)
  const fmt = axis.format || (isLog ? (v: number) => F.pow10(v) : tickFormatter(tk.lo, tk.hi, tk.step))
  return {
    lo: tk.lo,
    hi: tk.hi,
    ticks: tk.ticks.map((v) => ({ v, label: fmt(v) }))
  }
}

function margins(x: AxisSpec, y: AxisSpec): Margins {
  return {
    top: 16,
    right: 20,
    bottom: x && x.label ? 54 : 34,
    left: y && y.label ? 66 : 54
  }
}

function emptyChart(wrap: HTMLElement, W: number, H: number, message: string): void {
  const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': message }, wrap)
  el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'chart-axis-label' }, svg).textContent = message
}

/* ---------------------------------------------------------------------- */
/* Линейный график                                                         */
/* ---------------------------------------------------------------------- */

function drawLine(wrap: HTMLElement, spec: ChartSpec, W: number): void {
  const H = spec.height || 300
  const x = spec.x || {}
  const y = spec.y || {}
  const m = margins(x, y)
  const pw = Math.max(40, W - m.left - m.right)
  const ph = Math.max(40, H - m.top - m.bottom)

  legend(wrap, spec)

  const all = spec.series || []
  const visible = all.filter((s) => !s.hidden && s.data && s.data.length)
  if (!visible.length) {
    emptyChart(wrap, W, H, 'Нет данных для отображения')
    return
  }

  const xVals: number[] = []
  const yVals: number[] = []
  const yLog = y.type === 'log'
  for (const s of visible) {
    for (const p of s.data!) {
      if (p[0] !== null && Number.isFinite(p[0])) xVals.push(p[0])
      if (p[1] !== null && Number.isFinite(p[1]) && (!yLog || p[1] > 0)) yVals.push(p[1])
    }
  }
  if (!xVals.length || !yVals.length) {
    emptyChart(wrap, W, H, 'Нет данных для отображения')
    return
  }

  const svg = el(
    'svg',
    {
      viewBox: '0 0 ' + W + ' ' + H,
      width: W,
      height: H,
      role: 'img',
      'aria-label': spec.ariaLabel || 'Линейный график'
    },
    wrap
  )

  // Ось X
  const xType = x.type || 'linear'
  let xScale: Scale
  let xTicks: Tick[]
  if (xType === 'category') {
    const cats = x.categories || []
    xScale = scale('linear', -0.5, Math.max(0.5, cats.length - 0.5), m.left, m.left + pw)
    const maxLabels = Math.max(2, Math.floor(pw / 64))
    const every = Math.max(1, Math.ceil(cats.length / maxLabels))
    xTicks = []
    cats.forEach((c, i) => {
      if (i % every === 0) xTicks.push({ v: i, label: x.format ? x.format(c, i) : String(c) })
    })
  } else {
    const xd = resolveTicks(
      xType,
      x.domain ? x.domain[0] : Math.min(...xVals),
      x.domain ? x.domain[1] : Math.max(...xVals),
      x.tickCount || Math.max(3, Math.floor(pw / 110)),
      x,
      xType === 'log'
    )
    xScale = scale(xType === 'log' ? 'log' : 'linear', xd.lo, xd.hi, m.left, m.left + pw)
    xTicks = xd.ticks
  }

  // Ось Y
  const yd = resolveTicks(
    y.type || 'linear',
    y.domain ? y.domain[0] : y.zero ? Math.min(0, Math.min(...yVals)) : Math.min(...yVals),
    y.domain ? y.domain[1] : Math.max(...yVals),
    y.tickCount || Math.max(3, Math.floor(ph / 46)),
    y,
    yLog
  )
  const yScale = scale(yLog ? 'log' : 'linear', yd.lo, yd.hi, m.top + ph, m.top)

  drawFrame(svg, m, pw, ph, yd.ticks, yScale, xTicks, xScale, x, y)

  const clipId = 'sp-clip-' + Math.random().toString(36).slice(2)
  const defs = el('defs', null, svg)
  const clip = el('clipPath', { id: clipId }, defs)
  el('rect', { x: m.left, y: m.top, width: pw, height: ph }, clip)

  const plot = el('g', { 'clip-path': 'url(#' + clipId + ')' }, svg)
  const base = m.top + ph

  for (const s of visible) {
    const idx = all.indexOf(s)
    const color = colorOf(s, idx)
    let d = ''
    let started = false
    let firstX: number | null = null
    let lastX: number | null = null
    for (const p of s.data!) {
      if (p[1] === null || !Number.isFinite(p[1]) || (yLog && p[1] <= 0)) {
        started = false
        continue
      }
      const px = xScale(p[0])
      const py = yScale(p[1])
      d += (started ? 'L' : 'M') + px.toFixed(2) + ' ' + py.toFixed(2)
      started = true
      if (firstX === null) firstX = px
      lastX = px
    }
    if (!d) continue
    if (s.area && firstX !== null && lastX !== null) {
      const y0 = y.zero && !yLog ? yScale(0) : base
      el(
        'path',
        {
          d: d + 'L' + lastX.toFixed(2) + ' ' + y0.toFixed(2) + 'L' + firstX.toFixed(2) + ' ' + y0.toFixed(2) + 'Z',
          fill: color,
          opacity: 0.12,
          stroke: 'none'
        },
        plot
      )
    }
    el(
      'path',
      {
        d,
        fill: 'none',
        stroke: color,
        'stroke-width': s.width || 2,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
        'stroke-dasharray': s.dashed ? '5 4' : null,
        opacity: s.opacity || 1
      },
      plot
    )
    const showMarkers = s.markers !== undefined ? s.markers : spec.markers
    if (showMarkers && s.data!.length <= 60) {
      for (const p of s.data!) {
        if (p[1] === null || !Number.isFinite(p[1]) || (yLog && p[1] <= 0)) continue
        el(
          'circle',
          { cx: xScale(p[0]), cy: yScale(p[1]), r: 3, fill: color, stroke: '#0b1016', 'stroke-width': 1.5 },
          plot
        )
      }
    }
  }

  // Наведение
  const hover = el('g', { style: 'pointer-events:none' }, svg)
  const cross = el('line', { y1: m.top, y2: base, class: 'chart-axis', visibility: 'hidden' }, hover)
  const dots = visible.map((s) =>
    el(
      'circle',
      { r: 4.5, fill: colorOf(s, all.indexOf(s)), stroke: '#0b1016', 'stroke-width': 2, visibility: 'hidden' },
      hover
    )
  )
  const overlay = el('rect', { x: m.left, y: m.top, width: pw, height: ph, fill: 'transparent' }, svg)

  overlay.addEventListener('mousemove', (ev) => {
    const mouse = ev as MouseEvent
    const pt = pointIn(svg, mouse, W)
    let xv = xScale.invert(pt.x)
    const cats = x.categories || []
    if (xType === 'category') xv = Math.min(Math.max(Math.round(xv), 0), cats.length - 1)
    const rows: TooltipRow[] = []
    let crossX: number | null = null
    let topY = base
    visible.forEach((s, i) => {
      const k = nearest(s.data!, xv)
      const p = s.data![k]
      const value = p ? p[1] : null
      const ok = value !== null && Number.isFinite(value) && (!yLog || value > 0)
      dots[i].setAttribute('visibility', ok ? 'visible' : 'hidden')
      if (!ok || !p || value === null) return
      const px = xScale(p[0])
      const py = yScale(value)
      dots[i].setAttribute('cx', String(px))
      dots[i].setAttribute('cy', String(py))
      if (crossX === null) crossX = px
      topY = Math.min(topY, py)
      rows.push({
        color: colorOf(s, all.indexOf(s)),
        name: s.name,
        value: y.format ? y.format(value) : F.smart(value, 4)
      })
    })
    if (crossX === null) return
    cross.setAttribute('x1', String(crossX))
    cross.setAttribute('x2', String(crossX))
    cross.setAttribute('visibility', 'visible')
    const ref = visible[0].data![nearest(visible[0].data!, xv)]
    const title =
      xType === 'category'
        ? x.format
          ? x.format(cats[ref[0]], ref[0])
          : String(cats[ref[0]])
        : x.format
          ? x.format(ref[0])
          : F.smart(ref[0], 4)
    showTooltip(wrap, crossX, topY, title, rows)
  })

  overlay.addEventListener('mouseleave', () => {
    cross.setAttribute('visibility', 'hidden')
    for (const d of dots) d.setAttribute('visibility', 'hidden')
    hideTooltip(wrap)
  })
}

/* ---------------------------------------------------------------------- */
/* Столбчатый график                                                       */
/* ---------------------------------------------------------------------- */

function topRoundedRect(x: number, y: number, w: number, hgt: number, r: number): string {
  r = Math.max(0, Math.min(r, w / 2, hgt))
  return (
    'M' + x + ' ' + (y + hgt) +
    'L' + x + ' ' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y +
    'L' + (x + w - r) + ' ' + y + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) +
    'L' + (x + w) + ' ' + (y + hgt) + 'Z'
  )
}

function drawBar(wrap: HTMLElement, spec: ChartSpec, W: number): void {
  const H = spec.height || 300
  const x = spec.x || {}
  const y = spec.y || {}
  const m = margins(x, y)
  const pw = Math.max(40, W - m.left - m.right)
  const ph = Math.max(40, H - m.top - m.bottom)

  legend(wrap, spec)

  const cats = spec.categories || []
  const all = spec.series || []
  const series = all.filter((s) => !s.hidden)
  if (!cats.length || !series.length) {
    emptyChart(wrap, W, H, 'Нет данных для отображения')
    return
  }

  const yLog = y.type === 'log'
  const yVals: number[] = []
  for (const s of series) {
    for (const v of s.values || []) {
      if (v !== null && v !== undefined && Number.isFinite(v) && (!yLog || v > 0)) yVals.push(v)
    }
  }
  if (!yVals.length) {
    emptyChart(wrap, W, H, 'Нет данных для отображения')
    return
  }

  const svg = el(
    'svg',
    {
      viewBox: '0 0 ' + W + ' ' + H,
      width: W,
      height: H,
      role: 'img',
      'aria-label': spec.ariaLabel || 'Столбчатый график'
    },
    wrap
  )

  const yd = resolveTicks(
    y.type || 'linear',
    y.domain ? y.domain[0] : y.zero === false || yLog ? Math.min(...yVals) : Math.min(0, Math.min(...yVals)),
    y.domain ? y.domain[1] : Math.max(...yVals),
    y.tickCount || Math.max(3, Math.floor(ph / 46)),
    y,
    yLog
  )
  const yScale = scale(yLog ? 'log' : 'linear', yd.lo, yd.hi, m.top + ph, m.top)

  const n = cats.length
  const k = series.length
  const band = pw / n
  const groupW = Math.min(band * 0.74, 72 * k)
  const barW = groupW / k
  const base = m.top + ph

  const xScale = scale('linear', 0, n, m.left, m.left + pw)
  const maxLabels = Math.max(2, Math.floor(pw / 56))
  const every = Math.max(1, Math.ceil(n / maxLabels))
  const xTicks: Tick[] = []
  cats.forEach((c, i) => {
    if (i % every === 0) xTicks.push({ v: i + 0.5, label: x.format ? x.format(c, i) : String(c) })
  })

  drawFrame(svg, m, pw, ph, yd.ticks, yScale, xTicks, xScale, x, y)

  const bars = el('g', null, svg)
  const tops: number[] = []
  series.forEach((s, si) => {
    ;(s.values || []).forEach((v, i) => {
      const ok = v !== null && v !== undefined && Number.isFinite(v) && (!yLog || v > 0)
      if (!ok) return
      const bx = m.left + band * i + (band - groupW) / 2 + barW * si
      const by = yScale(v as number)
      const dim = spec.highlight !== undefined && spec.highlight !== null && spec.highlight !== i
      el(
        'path',
        {
          d: topRoundedRect(bx + 1, by, Math.max(1, barW - 2), Math.max(1, base - by), Math.min(4, barW / 3)),
          fill: colorOf(s, all.indexOf(s)),
          opacity: dim ? 0.32 : 1
        },
        bars
      )
      tops[i] = Math.min(tops[i] === undefined ? base : tops[i], by)
    })
  })

  const bandHighlight = el(
    'rect',
    { x: 0, y: m.top, width: band, height: ph, fill: 'rgba(148,163,184,0.07)', visibility: 'hidden' },
    svg
  )
  const overlay = el('rect', { x: m.left, y: m.top, width: pw, height: ph, fill: 'transparent' }, svg)

  overlay.addEventListener('mousemove', (ev) => {
    const pt = pointIn(svg, ev as MouseEvent, W)
    const i = Math.min(n - 1, Math.max(0, Math.floor((pt.x - m.left) / band)))
    bandHighlight.setAttribute('x', String(m.left + band * i))
    bandHighlight.setAttribute('visibility', 'visible')
    const rows: TooltipRow[] = series.map((s) => {
      const v = (s.values || [])[i]
      return {
        color: colorOf(s, all.indexOf(s)),
        name: s.name,
        value: v === null || v === undefined || !Number.isFinite(v) ? '—' : y.format ? y.format(v) : F.smart(v, 4)
      }
    })
    showTooltip(
      wrap,
      m.left + band * (i + 0.5),
      tops[i] === undefined ? base : tops[i],
      x.format ? x.format(cats[i], i) : String(cats[i]),
      rows
    )
  })

  overlay.addEventListener('mouseleave', () => {
    bandHighlight.setAttribute('visibility', 'hidden')
    hideTooltip(wrap)
  })
}

/* ---------------------------------------------------------------------- */
/* Тепловая карта                                                          */
/* ---------------------------------------------------------------------- */

function drawHeatmap(wrap: HTMLElement, spec: ChartSpec, W: number): void {
  const H = spec.height || 320
  const x = spec.x || {}
  const y = spec.y || {}
  const m: Margins = { top: 10, right: 16, bottom: x.label ? 50 : 32, left: y.label ? 66 : 54 }
  const pw = Math.max(40, W - m.left - m.right)
  const ph = Math.max(40, H - m.top - m.bottom)
  const values = spec.matrix || []
  const rows = values.length
  const cols = rows ? values[0].length : 0
  if (!rows || !cols) {
    emptyChart(wrap, W, H, 'Нет данных для отображения')
    return
  }

  const isLog = spec.colorScale?.type === 'log'
  const all: number[] = []
  for (const r of values) {
    for (const v of r) {
      if (v !== null && v !== undefined && Number.isFinite(v) && (!isLog || v > 0)) all.push(v)
    }
  }
  if (!all.length) {
    emptyChart(wrap, W, H, 'Нет данных для отображения')
    return
  }
  const vmin = spec.colorScale?.domain ? spec.colorScale.domain[0] : Math.min(...all)
  const vmax = spec.colorScale?.domain ? spec.colorScale.domain[1] : Math.max(...all)
  const stops = spec.colorScale?.stops || HEAT_STOPS
  const lmin = isLog ? Math.log10(vmin) : 0
  const lmax = isLog ? Math.log10(vmax) : 1

  function tOf(v: number): number {
    if (vmax === vmin) return 0.5
    return isLog ? (Math.log10(v) - lmin) / (lmax - lmin) : (v - vmin) / (vmax - vmin)
  }

  const svg = el(
    'svg',
    {
      viewBox: '0 0 ' + W + ' ' + H,
      width: W,
      height: H,
      role: 'img',
      'aria-label': spec.ariaLabel || 'Тепловая карта'
    },
    wrap
  )

  const cw = pw / cols
  const chh = ph / rows
  const cells = el('g', null, svg)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = values[r][c]
      const ok = v !== null && v !== undefined && Number.isFinite(v) && (!isLog || v > 0)
      el(
        'rect',
        {
          x: (m.left + c * cw).toFixed(2),
          y: (m.top + r * chh).toFixed(2),
          width: (cw + 0.6).toFixed(2),
          height: (chh + 0.6).toFixed(2),
          fill: ok ? colorAt(stops, tOf(v as number)) : '#0b1016'
        },
        cells
      )
    }
  }

  const base = m.top + ph
  const xLabels = spec.xLabels || []
  const xEvery = Math.max(1, Math.ceil(cols / Math.max(2, Math.floor(pw / 44))))
  for (let xi = 0; xi < cols; xi++) {
    if (xi % xEvery !== 0) continue
    el('text', { x: m.left + cw * (xi + 0.5), y: base + 16, 'text-anchor': 'middle', class: 'chart-tick' }, svg)
      .textContent = x.format ? x.format(xLabels[xi], xi) : String(xLabels[xi])
  }
  if (x.label) {
    el('text', { x: m.left + pw / 2, y: base + 38, 'text-anchor': 'middle', class: 'chart-axis-label' }, svg)
      .textContent = x.label
  }

  const yLabels = spec.yLabels || []
  const yCount = Math.max(2, Math.min(rows, Math.floor(ph / 22)))
  for (let yi = 0; yi < yCount; yi++) {
    const ri = Math.round((yi * (rows - 1)) / Math.max(1, yCount - 1))
    el('text', { x: m.left - 8, y: m.top + chh * (ri + 0.5), dy: '0.35em', 'text-anchor': 'end', class: 'chart-tick' }, svg)
      .textContent = y.format ? y.format(yLabels[ri], ri) : String(yLabels[ri])
  }
  if (y.label) {
    const ly = m.top + ph / 2
    el(
      'text',
      {
        x: 14,
        y: ly,
        'text-anchor': 'middle',
        class: 'chart-axis-label',
        transform: 'rotate(-90 14 ' + ly + ')'
      },
      svg
    ).textContent = y.label
  }

  const overlay = el('rect', { x: m.left, y: m.top, width: pw, height: ph, fill: 'transparent' }, svg)
  overlay.addEventListener('mousemove', (ev) => {
    const pt = pointIn(svg, ev as MouseEvent, W)
    const c = Math.min(cols - 1, Math.max(0, Math.floor((pt.x - m.left) / cw)))
    const r = Math.min(rows - 1, Math.max(0, Math.floor((pt.y - m.top) / chh)))
    const v = values[r][c]
    showTooltip(
      wrap,
      m.left + cw * (c + 0.5),
      m.top + chh * r,
      (y.format ? y.format(yLabels[r], r) : yLabels[r]) + ' · ' + (x.format ? x.format(xLabels[c], c) : xLabels[c]),
      [{ name: spec.valueLabel || 'Значение', value: spec.format ? spec.format(v as number) : F.smart(v, 4) }]
    )
  })
  overlay.addEventListener('mouseleave', () => hideTooltip(wrap))

  // Шкала цвета
  const scaleBox = h('div', 'heat-scale', wrap)
  scaleBox.style.cssText =
    'display:flex;align-items:center;gap:10px;margin-top:10px;font-size:var(--fs-xs);color:var(--text-3);font-family:var(--font-mono);'
  h('span', '', scaleBox, spec.format ? spec.format(vmin) : F.smart(vmin, 3))
  const bar = h('div', '', scaleBox)
  bar.style.cssText = 'flex:1;height:8px;border-radius:999px;background:linear-gradient(90deg,' + stops.join(',') + ');'
  h('span', '', scaleBox, spec.format ? spec.format(vmax) : F.smart(vmax, 3))
  if (spec.colorScale?.label) {
    h('span', '', scaleBox, spec.colorScale.label).style.cssText = 'font-family:var(--font-sans);'
  }
}

/* ---------------------------------------------------------------------- */
/* Спарклайн                                                               */
/* ---------------------------------------------------------------------- */

function drawSparkline(wrap: HTMLElement, spec: ChartSpec, W: number): void {
  const H = spec.height || 40
  const vals = (spec.values ?? []).filter((v): v is number => v !== null && Number.isFinite(v))
  const svg = el(
    'svg',
    {
      viewBox: '0 0 ' + W + ' ' + H,
      width: W,
      height: H,
      role: 'img',
      'aria-label': spec.ariaLabel || 'Мини-график'
    },
    wrap
  )
  if (vals.length < 2) return
  const isLog = spec.log
  const f = isLog ? (v: number) => Math.log10(Math.max(v, 1e-30)) : (v: number) => v
  const t = vals.map(f)
  let lo = Math.min(...t)
  let hi = Math.max(...t)
  if (hi === lo) {
    hi = lo + 1
    lo = lo - 1
  }
  const pad = 4
  const px = (i: number) => pad + ((W - 2 * pad) * i) / (vals.length - 1)
  const py = (v: number) => H - pad - ((H - 2 * pad) * (f(v) - lo)) / (hi - lo)
  const d = vals.map((v, i) => (i ? 'L' : 'M') + px(i).toFixed(2) + ' ' + py(v).toFixed(2)).join('')
  const color = spec.color || COLORS[0]
  if (spec.area !== false) {
    el(
      'path',
      {
        d: d + 'L' + px(vals.length - 1).toFixed(2) + ' ' + (H - pad) + 'L' + px(0).toFixed(2) + ' ' + (H - pad) + 'Z',
        fill: color,
        opacity: 0.14
      },
      svg
    )
  }
  el(
    'path',
    { d, fill: 'none', stroke: color, 'stroke-width': 1.75, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' },
    svg
  )
  el('circle', { cx: px(vals.length - 1), cy: py(vals[vals.length - 1]), r: 2.5, fill: color }, svg)
}

/* ---------------------------------------------------------------------- */
/* Публичный API                                                           */
/* ---------------------------------------------------------------------- */

const DRAWERS: Record<ChartKind, (wrap: HTMLElement, spec: ChartSpec, W: number) => void> = {
  line: drawLine,
  bar: drawBar,
  heatmap: drawHeatmap,
  sparkline: drawSparkline
}

/**
 * Рисует график в контейнере и перерисовывает его при изменении ширины.
 * Возвращает функцию очистки: отключает наблюдатель и очищает контейнер.
 */
export function mountChart(container: HTMLElement, kind: ChartKind, spec: ChartSpec): () => void {
  const draw = DRAWERS[kind]
  let raf = 0

  const render = () => {
    const W = Math.max(260, Math.floor(container.clientWidth))
    container.innerHTML = ''
    const wrap = h('div', 'chart', container)
    spec.__rerender = render
    draw(wrap, spec, W)
  }

  render()

  let ro: ResizeObserver | null = null
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (container.isConnected) render()
      })
    })
    ro.observe(container)
  }

  return () => {
    cancelAnimationFrame(raf)
    ro?.disconnect()
    spec.__rerender = undefined
    container.innerHTML = ''
  }
}
