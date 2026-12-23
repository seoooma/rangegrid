import type { BarOptions, HeatmapOptions, IconOptions, IconSet, SparklineOptions } from './types'

type Level = 0 | 1 | 2

export const iconOptions = (icons: IconSet | IconOptions): IconOptions => (typeof icons === 'string' ? { set: icons } : icons)

export const barOptions = (bar: boolean | BarOptions | undefined): BarOptions | null => (bar === true ? {} : bar || null)

/** 0 が下、1 が中、2 が上の印。limits がないときは、0 より上、ちょうど 0、0 より下で分ける */
export function iconLevel(value: number, { limits, reverse }: IconOptions): Level {
  const n = limits ? (value >= limits[1] ? 2 : value >= limits[0] ? 1 : 0) : ((Math.sign(value) + 1) as Level)
  return reverse ? ((2 - n) as Level) : n
}

/** 棒の両端の値。省かれた端は、0 と列の最小・最大から決める */
export function barScale({ min, max }: BarOptions, values: () => Iterable<unknown>): [number, number] {
  if (min !== undefined && max !== undefined) return [min, max]
  let low = 0
  let high = 0
  for (const v of values()) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue
    if (v < low) low = v
    if (v > high) high = v
  }
  return [min ?? low, max ?? high]
}

/** 棒の始まりと長さ、0 の位置（どれも幅に対する 0〜1） */
export function barSpan(value: number, [min, max]: [number, number]): { from: number; size: number; zero: number } {
  if (!(max > min)) return { from: 0, size: 0, zero: 0 }
  const at = (v: number) => (Math.max(min, Math.min(v, max)) - min) / (max - min)
  const zero = at(0)
  const end = at(value)
  return { from: Math.min(zero, end), size: Math.abs(end - zero), zero }
}

export const heatOptions = (heatmap: boolean | HeatmapOptions | undefined): HeatmapOptions | null => (heatmap === true ? {} : heatmap || null)

/** 最初、中、最後の色にする値。省かれた端は列の最小と最大から、中は両端の真ん中に決める */
export function heatScale({ min, mid, max }: HeatmapOptions, values: () => Iterable<unknown>): [number, number, number] {
  let low = Infinity
  let high = -Infinity
  if (min === undefined || max === undefined) {
    for (const v of values()) {
      if (typeof v !== 'number' || !Number.isFinite(v)) continue
      if (v < low) low = v
      if (v > high) high = v
    }
  }
  low = min ?? low
  high = max ?? high
  return [low, mid ?? (low + high) / 2, high]
}

/** 色の並びの中での位置（0〜1）。中の値がちょうど 0.5 になる */
export function heatRate(value: number, [low, mid, high]: [number, number, number]): number {
  if (value > mid) return high > mid ? 0.5 + Math.min((value - mid) / (high - mid), 1) / 2 : 1
  if (value < mid) return low < mid ? 0.5 - Math.min((mid - value) / (mid - low), 1) / 2 : 0
  return 0.5
}

type Rgb = [number, number, number]

const mix = (a: Rgb, b: Rgb, rate: number) => a.map((v, i) => Math.round(v + (b[i] - v) * rate)) as Rgb

/** 2 色か 3 色の並びから、位置（0〜1）の色を求める */
export function heatColor(colors: Rgb[], rate: number): Rgb {
  if (colors.length < 3) return mix(colors[0], colors[1], rate)
  return rate < 0.5 ? mix(colors[0], colors[1], rate * 2) : mix(colors[1], colors[2], rate * 2 - 1)
}

/** 背景の上で読みやすい方の文字色 */
export function inkOn(back: Rgb): string {
  const [r, g, b] = back.map((v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1b1e24' : '#fff'
}

/** 100 × 100 の中に描く折れ線。null の所は線を切る */
export function linePath(values: (number | null)[], { min, max }: SparklineOptions = {}): string {
  const given = values.filter((v) => typeof v === 'number')
  if (!given.length) return ''
  const low = min ?? given.reduce((a, b) => Math.min(a, b))
  const high = max ?? given.reduce((a, b) => Math.max(a, b))
  const round = (n: number) => Number(n.toFixed(2))
  let joined = false
  return values.map((v, i) => {
    if (typeof v !== 'number') {
      joined = false
      return ''
    }
    const x = round(values.length > 1 ? (i / (values.length - 1)) * 100 : 50)
    const y = round(high > low ? 100 - ((Math.max(low, Math.min(v, high)) - low) / (high - low)) * 100 : 50)
    // 隣のない点も見えるよう、長さ 0 の線を引く（丸い端だけが点になる）
    const out = joined ? `L${x} ${y}` : `M${x} ${y}h0`
    joined = true
    return out
  }).join('')
}

// ---------------------------------------------------------------- 描画

const ARROW = 'M8 2l6 6.5h-3.7V14H5.7V8.5H2z'
const TRIANGLE = 'M8 3l6.5 10h-13z'
const CIRCLE = 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2z'
/** 下、中、上の順。数は回す角度 */
const SHAPES: Record<IconSet, [string, number?][]> = {
  arrows: [[ARROW, 180], [ARROW, 90], [ARROW]],
  triangles: [[TRIANGLE, 180], ['M2 6.5h12v3H2z'], [TRIANGLE]],
  lights: [[CIRCLE], [CIRCLE], [CIRCLE]],
  marks: [
    ['M3.6 1.9L8 6.3l4.4-4.4 1.7 1.7L9.7 8l4.4 4.4-1.7 1.7L8 9.7l-4.4 4.4-1.7-1.7L6.3 8 1.9 3.6z'],
    ['M6.6 2h2.8L9 9.6H7zM6.7 11.2h2.6v2.6H6.7z'],
    ['M6.3 13L1.8 8.5l1.9-1.9 2.6 2.6 6-6 1.9 1.9z'],
  ],
}

function svg(className: string, box: string, d: string): [SVGElement, SVGElement] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  el.setAttribute('class', className)
  el.setAttribute('viewBox', box)
  el.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', d)
  el.append(path)
  return [el, path]
}

const known = new Map<string, Rgb>()
let canvas: CanvasRenderingContext2D | null = null

/** CSS の色を、白の上に塗ったときの赤、緑、青にする。色の名前や hsl() も読めるように、ブラウザに塗らせて調べる */
export function rgbOf(css: string): Rgb {
  let rgb = known.get(css)
  if (rgb) return rgb
  if (!canvas) {
    const el = document.createElement('canvas')
    el.width = el.height = 1
    canvas = el.getContext('2d', { willReadFrequently: true })!
  }
  for (const color of ['#fff', css]) {
    canvas.fillStyle = color
    canvas.fillRect(0, 0, 1, 1)
  }
  const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data
  known.set(css, (rgb = [r, g, b]))
  return rgb
}

/** 背景を値に応じた色にする。色の指定がなければ、テーマに合わせて style.css が塗る */
export function paintHeat(el: HTMLElement, value: number, { colors }: HeatmapOptions, scale: [number, number, number]): void {
  const rate = heatRate(value, scale)
  if (!colors) return el.style.setProperty('--rg-rate', `${(rate * 100).toFixed(1)}%`)
  const back = heatColor(colors.map(rgbOf), rate)
  el.style.setProperty('--rg-fill', `rgb(${back})`)
  el.style.setProperty('--rg-fill-ink', inkOn(back))
}

export function drawIcon(value: number, o: IconOptions, alone: boolean): Element {
  const level = iconLevel(value, o)
  const [d, turn] = SHAPES[o.set][level]
  const [el, path] = svg(`rg-mark rg-level${level}${alone ? ' rg-alone' : ''}`, '0 0 16 16', d)
  if (turn) path.setAttribute('transform', `rotate(${turn} 8 8)`)
  return el
}

export function drawBar(value: number, o: BarOptions, scale: [number, number]): Element[] {
  const { from, size, zero } = barSpan(value, scale)
  const at = (n: number) => `calc(3px + (100% - 6px) * ${n})`
  const out: HTMLElement[] = []
  if (size) {
    const bar = document.createElement('i')
    bar.className = value < 0 ? 'rg-bar rg-negative' : 'rg-bar'
    bar.style.left = at(from)
    bar.style.width = `calc((100% - 6px) * ${size})`
    const color = value < 0 ? o.negativeColor : o.color
    if (color) bar.style.background = color
    out.push(bar)
  }
  if (zero > 0 && zero < 1) {
    const axis = document.createElement('i')
    axis.className = 'rg-axis'
    axis.style.left = at(zero)
    out.push(axis)
  }
  return out
}

export function drawLine(values: (number | null)[], o: SparklineOptions = {}): Element {
  const [el, path] = svg('rg-line', '0 0 100 100', linePath(values, o))
  el.setAttribute('preserveAspectRatio', 'none')
  if (o.color) path.style.stroke = o.color
  return el
}

/** 表のふつうの文字の大きさ（ポイント）。Excel の標準と同じ */
export const FONT_SIZE = 11
