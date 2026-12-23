import type { Column, Option } from './types'

export interface CellType {
  /** Converts typed or pasted text to a value. Returns the text as is if it cannot be read */
  parse(text: string, column: Column, decimal?: string): unknown
  /** Text to display */
  format(value: unknown, column: Column, locale?: string): string
  validate(value: unknown, column: Column): boolean
  align?: 'right' | 'center'
}

export const isEmpty = (v: unknown): v is null | undefined | '' =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)

export const sameValue = (a: unknown, b: unknown): boolean =>
  Object.is(a, b) || (isEmpty(a) && isEmpty(b)) || (Array.isArray(a) && Array.isArray(b) && JSON.stringify(a) === JSON.stringify(b))

export function valueToText(v: unknown): string {
  if (isEmpty(v)) return ''
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  return Array.isArray(v) ? v.join(', ') : String(v)
}

export const toOption = (o: string | Option): Option => (typeof o === 'string' ? { value: o, label: o } : o)

/** Fixed choices. Empty when they are given as a function */
export const staticOptions = (c: Column): Option[] => (Array.isArray(c.options) ? c.options.map(toOption) : [])

const labelOf = (v: unknown, c: Column): string => staticOptions(c).find((o) => o.value === v)?.label ?? valueToText(v)

const valueOf = (text: string, c: Column): string | number => {
  const all = staticOptions(c)
  return (all.find((o) => o.label === text) ?? all.find((o) => String(o.value) === text))?.value ?? text
}

/** Accepts full-width digits, digit grouping, currency symbols and %. In languages where decimal is ',', reads text like 1.234,5 */
export function parseNumber(text: string, decimal = '.'): number | string | null {
  let s = text.normalize('NFKC').trim().replace(/^[−ー‐]/, '-').replace(/R\$|[\s\\円元원'’]|\p{Sc}/gu, '')
  if (decimal === ',') {
    // A dot that cannot be digit grouping, as in 1.5, is taken as the decimal point
    const dot = !s.includes(',') && /^[+-]?\d*\.\d+%?$/.test(s) && !/^[+-]?\d{1,3}\.\d{3}%?$/.test(s)
    if (!dot) s = s.replaceAll('.', '').replace(',', '.')
  } else s = s.replaceAll(',', '')
  if (s === '') return null
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/i.exec(s)
  if (!m) return text
  return m[2] ? Number((Number(m[1]) / 100).toPrecision(15)) : Number(m[1])
}

export const formatIsoDate = (d: Date): string => d.toISOString().slice(0, 10)

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const t = Date.parse(s)
  return !Number.isNaN(t) && formatIsoDate(new Date(t)) === s
}

/** Turns 2026/1/5, 2026年1月5日, 20260105, 1/5 and so on into YYYY-MM-DD */
export function parseDate(text: string, now = new Date()): string | null {
  const s = text.normalize('NFKC').trim()
  if (s === '') return null
  const m =
    /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/.exec(s) ??
    /^(\d{4})(\d{2})(\d{2})$/.exec(s) ??
    /^()(\d{1,2})[-/月](\d{1,2})日?$/.exec(s)
  if (!m) return text
  const iso = `${m[1] || now.getFullYear()}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  return isIsoDate(iso) ? iso : text
}

/** Turns 9:05, 9時5分, 0905, 午後3:00, 3:00 PM and so on into HH:MM. Seconds are kept only when written */
export function parseTime(text: string): string | null {
  const s = text.normalize('NFKC').trim()
  if (s === '') return null
  const pm = /^午後|pm$/i.test(s)
  const am = /^午前|am$/i.test(s)
  const body = s.replace(/^(午前|午後)|(am|pm)$/gi, '').trim()
  const m = /^(\d{1,2})[:時](\d{1,2})(?:[:分](\d{1,2})?秒?)?$/.exec(body) ?? /^(\d{1,2})(\d{2})$/.exec(body) ?? /^(\d{1,2})時?()$/.exec(am || pm || /時$/.test(body) ? body : '')
  if (!m) return text
  let h = Number(m[1])
  if (pm && h < 12) h += 12
  if (am && h === 12) h = 0
  const min = Number(m[2] || 0)
  const sec = m[3] ? Number(m[3]) : 0
  if (h > 23 || min > 59 || sec > 59) return text
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(h)}:${two(min)}${m[3] ? `:${two(sec)}` : ''}`
}

/** Turns "3, 5, 4" into an array of numbers. Gaps become null. Returns the text as is if anything in it is not a number */
export function parseNumbers(text: string): (number | null)[] | string | null {
  if (!text.trim()) return null
  const all = text.split(/[,、;\n]/).map((s) => parseNumber(s))
  return all.some((v) => typeof v === 'string') ? text : (all as (number | null)[])
}

export const isNumbers = (v: unknown): v is (number | null)[] =>
  Array.isArray(v) && v.every((n) => n === null || (typeof n === 'number' && Number.isFinite(n)))

const isTime = (v: unknown): boolean => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v)

export function parseDateTime(text: string): string | null {
  const s = text.normalize('NFKC').trim()
  if (s === '') return null
  const m = /^(\S+?日?)(?:[T\s]+|(?<=日))(\S.*)$/.exec(s)
  const date = parseDate(m ? m[1] : s)
  const time = m ? parseTime(m[2]) : '00:00'
  return isIsoDate(date) && isTime(time) ? `${date} ${time}` : text
}

/** Returns only addresses that are safe to open, which excludes javascript: and the like */
export function safeUrl(v: unknown): string | null {
  const s = String(v ?? '').trim()
  if (/^(https?:\/\/|mailto:|tel:)\S+$/i.test(s)) return s
  return /^www\.\S+$/i.test(s) ? `https://${s}` : null
}

const formatters = new WeakMap<Intl.NumberFormatOptions, Map<string, Intl.NumberFormat>>()

function formatNumber(v: number, options: Intl.NumberFormatOptions, locale: string): string {
  let all = formatters.get(options)
  if (!all) formatters.set(options, (all = new Map()))
  let f = all.get(locale)
  if (!f) all.set(locale, (f = new Intl.NumberFormat(locale, options)))
  return f.format(v)
}

export const cellTypes: Record<NonNullable<Column['type']>, CellType> = {
  text: { parse: (t) => (t === '' ? null : t), format: valueToText, validate: () => true },
  numeric: {
    parse: (t, _, decimal) => parseNumber(t, decimal),
    format: (v, c, locale = 'en') => (typeof v === 'number' && c.format ? formatNumber(v, c.format, locale) : valueToText(v)),
    validate: (v) => isEmpty(v) || (typeof v === 'number' && Number.isFinite(v)),
    align: 'right',
  },
  checkbox: {
    parse: (t, c) => {
      const s = t.trim()
      if (/^(true|1|yes|on|✓|はい)$/i.test(s) || (s && s === String(c.checkedValue))) return c.checkedValue ?? true
      if (/^(false|0|no|off|いいえ|)$/i.test(s) || s === String(c.uncheckedValue)) return c.uncheckedValue ?? false
      return t
    },
    format: valueToText,
    validate: (v, c) => isEmpty(v) || v === (c.checkedValue ?? true) || v === (c.uncheckedValue ?? false),
    align: 'center',
  },
  select: {
    parse: (t, c) => (t === '' ? null : valueOf(t, c)),
    format: labelOf,
    validate: (v, c) => isEmpty(v) || c.strict === false || typeof c.options === 'function' || staticOptions(c).some((o) => o.value === v),
  },
  multiselect: {
    parse: (t, c) => {
      const all = t.split(/[,、\n]/).map((s) => s.trim()).filter(Boolean)
      return all.length ? [...new Set(all.map((s) => valueOf(s, c)))] : null
    },
    format: (v, c) => (Array.isArray(v) ? v.map((x) => labelOf(x, c)).join(', ') : labelOf(v, c)),
    validate: (v, c) => isEmpty(v) || (Array.isArray(v) && (c.strict === false || v.every((x) => staticOptions(c).some((o) => o.value === x)))),
  },
  time: { parse: parseTime, format: valueToText, validate: (v) => isEmpty(v) || isTime(v) },
  datetime: {
    parse: parseDateTime,
    format: valueToText,
    validate: (v) => isEmpty(v) || (typeof v === 'string' && isIsoDate(v.slice(0, 10)) && v[10] === ' ' && isTime(v.slice(11))),
  },
  password: { parse: (t) => (t === '' ? null : t), format: (v) => (isEmpty(v) ? '' : '●●●●●●●●'), validate: () => true },
  sparkline: { parse: parseNumbers, format: valueToText, validate: (v) => isEmpty(v) || isNumbers(v) },
  link: { parse: (t) => (t === '' ? null : t), format: valueToText, validate: (v) => isEmpty(v) || !!safeUrl(v) },
  date: { parse: (t) => parseDate(t), format: valueToText, validate: (v) => isEmpty(v) || isIsoDate(v) },
}
