import type { Column } from './types'

export interface CellType {
  /** 入力・貼り付けされた文字列を値に変換する。解釈できなければ文字列のまま返す */
  parse(text: string, column: Column): unknown
  /** 表示用の文字列 */
  format(value: unknown, column: Column): string
  validate(value: unknown, column: Column): boolean
  align?: 'right' | 'center'
}

export const isEmpty = (v: unknown): v is null | undefined | '' => v === null || v === undefined || v === ''

export function valueToText(v: unknown): string {
  if (isEmpty(v)) return ''
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  return String(v)
}

/** 全角数字、桁区切り、通貨記号、% を受け付ける */
export function parseNumber(text: string): number | string | null {
  const s = text.normalize('NFKC').trim().replace(/^[−ー‐]/, '-').replace(/[,\s¥\\$円]/g, '')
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

/** 2026/1/5、2026年1月5日、20260105、1/5 などを YYYY-MM-DD にそろえる */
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

const formatters = new WeakMap<Intl.NumberFormatOptions, Intl.NumberFormat>()

function formatNumber(v: number, options?: Intl.NumberFormatOptions): string {
  if (!options) return String(v)
  let f = formatters.get(options)
  if (!f) formatters.set(options, (f = new Intl.NumberFormat('ja-JP', options)))
  return f.format(v)
}

export const cellTypes: Record<NonNullable<Column['type']>, CellType> = {
  text: { parse: (t) => (t === '' ? null : t), format: valueToText, validate: () => true },
  numeric: {
    parse: parseNumber,
    format: (v, c) => (typeof v === 'number' ? formatNumber(v, c.format) : valueToText(v)),
    validate: (v) => isEmpty(v) || (typeof v === 'number' && Number.isFinite(v)),
    align: 'right',
  },
  checkbox: {
    parse: (t) => (/^(true|1|yes|on|✓|はい)$/i.test(t.trim()) ? true : /^(false|0|no|off|いいえ|)$/i.test(t.trim()) ? false : t),
    format: valueToText,
    validate: (v) => isEmpty(v) || typeof v === 'boolean',
    align: 'center',
  },
  select: {
    parse: (t) => (t === '' ? null : t),
    format: valueToText,
    validate: (v, c) => isEmpty(v) || c.strict === false || (c.options ?? []).includes(String(v)),
  },
  date: { parse: (t) => parseDate(t), format: valueToText, validate: (v) => isEmpty(v) || isIsoDate(v) },
}
