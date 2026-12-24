import type { BarOptions, HeatmapOptions, IconOptions, IconSet, SparklineOptions } from './types'

type Level = 0 | 1 | 2

export const iconOptions = (icons: IconSet | IconOptions): IconOptions => (typeof icons === 'string' ? { set: icons } : icons)

export const barOptions = (bar: boolean | BarOptions | undefined): BarOptions | null => (bar === true ? {} : bar || null)

/** 0 is the low icon, 1 the middle and 2 the high. Without limits, values are split into above, exactly at and below 0 */
export function iconLevel(value: number, { limits: given, reverse }: IconOptions, [low, , high]: [number, number, number] = [0, 0, 0]): Level {
  const third = (high - low) / 3
  const limits = given === 'auto' ? [low + third, high - third] : given
  const n = limits ? (value >= limits[1] ? 2 : value >= limits[0] ? 1 : 0) : ((Math.sign(value) + 1) as Level)
  return reverse ? ((2 - n) as Level) : n
}

/** Values at the two ends of the bars. A missing end comes from 0 and the smallest and largest values of the column */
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

/** Start and length of the bar, and the position of 0 (all from 0 to 1 of the width) */
export function barSpan(value: number, [min, max]: [number, number]): { from: number; size: number; zero: number } {
  if (!(max > min)) return { from: 0, size: 0, zero: 0 }
  const at = (v: number) => (Math.max(min, Math.min(v, max)) - min) / (max - min)
  const zero = at(0)
  const end = at(value)
  return { from: Math.min(zero, end), size: Math.abs(end - zero), zero }
}

export const heatOptions = (heatmap: boolean | HeatmapOptions | undefined): HeatmapOptions | null => (heatmap === true ? {} : heatmap || null)

/** Values for the first, middle and last colors. Missing ends come from the smallest and largest values of the column, and the middle is halfway between the ends */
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

/** Position in the colors (0 to 1). The middle value is exactly 0.5 */
export function heatRate(value: number, [low, mid, high]: [number, number, number]): number {
  if (value > mid) return high > mid ? 0.5 + Math.min((value - mid) / (high - mid), 1) / 2 : 1
  if (value < mid) return low < mid ? 0.5 - Math.min((mid - value) / (mid - low), 1) / 2 : 0
  return 0.5
}

type Rgb = [number, number, number]

const mix = (a: Rgb, b: Rgb, rate: number) => a.map((v, i) => Math.round(v + (b[i] - v) * rate)) as Rgb

/** Color at a position (0 to 1) in a list of 2 or 3 colors */
export function heatColor(colors: Rgb[], rate: number): Rgb {
  if (colors.length < 3) return mix(colors[0], colors[1], rate)
  return rate < 0.5 ? mix(colors[0], colors[1], rate * 2) : mix(colors[1], colors[2], rate * 2 - 1)
}

/** The text color that is easier to read on the background */
export function inkOn(back: Rgb): string {
  const [r, g, b] = back.map((v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1b1e24' : '#fff'
}

/** Sparkline drawn in a 100 x 100 area. The line breaks at null */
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
    // Draw a line of length 0, so that a point without neighbors is visible (only the round caps show, as a dot)
    const out = joined ? `L${x} ${y}` : `M${x} ${y}h0`
    joined = true
    return out
  }).join('')
}

// ---------------------------------------------------------------- Drawing

const ARROW = 'M8 2l6 6.5h-3.7V14H5.7V8.5H2z'
const TRIANGLE = 'M8 3l6.5 10h-13z'
const CIRCLE = 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2z'
/** Low, middle and high. The numbers are angles of rotation */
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

/** Turns a CSS color into red, green and blue as painted over white. The browser paints it, so that color names and hsl() also work */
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

/** Colors the background by the value. Without colors in the settings, style.css paints it to match the theme */
export function paintHeat(el: HTMLElement, value: number, { colors }: HeatmapOptions, scale: [number, number, number]): void {
  const rate = heatRate(value, scale)
  if (!colors) return el.style.setProperty('--rg-rate', `${(rate * 100).toFixed(1)}%`)
  const back = heatColor(colors.map(rgbOf), rate)
  el.style.setProperty('--rg-fill', `rgb(${back})`)
  el.style.setProperty('--rg-fill-ink', inkOn(back))
}

export function drawIcon(value: number, o: IconOptions, alone: boolean, scale?: [number, number, number]): Element {
  const level = iconLevel(value, o, scale)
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

/** Size of normal text in the grid, in points. Same as the default of Excel */
export const FONT_SIZE = 11
