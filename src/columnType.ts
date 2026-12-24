import { cellTypes, isEmpty, staticOptions, toOption, valueToText } from './cellTypes'
import { jsonText } from './json'
import { isDateCode } from './numberFormat'
import type { Column, ColumnType, Option } from './types'

/** Types offered to users. Passwords and sparklines need an app that prepares the values */
export const USER_TYPES: ColumnType[] = ['text', 'numeric', 'date', 'time', 'datetime', 'checkbox', 'select', 'multiselect', 'link']

/** Most choices made from the values of a column */
const MAX_CHOICES = 1000

export const typeOf = (c: Pick<Column, 'type'>): ColumnType => c.type ?? 'text'
export const hasChoices = (type: ColumnType): boolean => type === 'select' || type === 'multiselect'

/** Settings that depend on the type. They are put aside while another type is chosen */
const TIED = ['type', 'options', 'format', 'formatter', 'parser'] as const
export type OwnType = Pick<Column, (typeof TIED)[number]>
/** own holds the settings of the column from before its type was changed, and first those from before its look was changed */
type Typed = Column & { own?: OwnType; first?: Partial<Column> }

/** Whether a format still makes sense after changing from one type to another */
export function formatFits(format: Column['format'], from: ColumnType, to: ColumnType): boolean {
  if (!format || from === to) return true
  if (typeof format !== 'string') return false
  if (to === 'text') return true
  if (to === 'numeric') return !isDateCode(format)
  if (!isDateCode(format)) return false
  const letters = format.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')
  return to === 'datetime' || (to === 'date' && !/[hs]/i.test(letters)) || (to === 'time' && !/[yd]/i.test(letters))
}

/** The settings of a column with another type. null returns to its own type */
export function withType<T extends Column>(column: T, type: ColumnType | null, options?: Column['options']): T {
  const { own: old, first: looks, ...rest } = column as Typed
  const next = rest as Record<string, unknown>
  const first = { ...looks } as Record<string, unknown>
  const own = old ?? (Object.fromEntries(TIED.filter((k) => (k in first ? first : next)[k] !== undefined).map((k) => [k, (k in first ? first : next)[k]])) as OwnType)
  const from = typeOf(own)
  const to = type ?? from
  const choices = type === null ? own.options : (options ?? column.options)
  const back = to === from && (!hasChoices(to) || choices === own.options)
  // A format chosen by the user goes away if it does not fit, and shows what the column says again
  if ('format' in first && !formatFits(column.format, typeOf(column), to)) {
    for (const k of ['format', 'formatter']) {
      if (k in first) next[k] = first[k]
      delete first[k]
    }
  }
  const now: Record<string, unknown> = back ? { ...own } : {
    type: to, options: choices,
    format: formatFits(own.format, from, to) ? own.format : undefined,
    ...(to === from && { formatter: own.formatter, parser: own.parser }),
  }
  for (const k of TIED) {
    if (k in first) first[k] = now[k]
    else if (now[k] === undefined) delete next[k]
    else next[k] = now[k]
  }
  return { ...next, ...(Object.keys(first).length && { first }), ...(!back && { own }) } as unknown as T
}

/** Whether text would lose digits or signs as a number, as in 007, +81 or 20 digits */
const isCode = (text: string): boolean => /^[+＋]|^-?[0０][\d０-９]|[\d０-９]{16}/.test(text.trim().replaceAll(',', ''))

/** The value for a column of another type. A value that cannot be read as that type is returned as it is, so that nothing is lost */
export function convertValue(value: unknown, from: Column, to: Column, decimal = '.'): unknown {
  if (isEmpty(value)) return value
  const type = typeOf(to)
  const was = typeOf(from)
  if (type === 'json') return value
  if (was === 'json' && type === 'text') return jsonText(value)
  if (typeof value === 'object' && !Array.isArray(value)) return value
  const plain = typeof value === 'number' && decimal === ',' ? String(value).replace('.', ',') : valueToText(value)
  const label = hasChoices(was) ? cellTypes[was].format(value, from) : plain
  if (type === 'text' || type === 'password') return label
  const { parse, validate } = cellTypes[type]
  const inside = Array.isArray(value) && value.length === 1 && type !== 'multiselect' && type !== 'sparkline' ? value[0] : value
  if (validate(inside, to) && (!Array.isArray(inside) || type === 'multiselect' || type === 'sparkline')) return inside
  // One of the choices cannot stand for several
  if (Array.isArray(inside) && type === 'select') return value
  if (type === 'numeric' && was === 'checkbox') {
    if (value === (from.checkedValue ?? true)) return 1
    if (value === (from.uncheckedValue ?? false)) return 0
  }
  for (const text of new Set([plain, label])) {
    if (type === 'numeric' && isCode(text)) continue
    const out = parse(text, to, decimal)
    if (!isEmpty(out) && validate(out, to)) return out
  }
  return value
}

/** Choices made from values, in order of appearance. Numbers stay numbers */
export function choicesFrom(values: Iterable<unknown>, from: Column, type: ColumnType, decimal = '.'): (string | Option)[] {
  const out = new Map<string, string | Option>()
  const known = new Map(staticOptions(from).map((o) => [o.value, o]))
  for (const value of values) {
    if (isEmpty(value)) continue
    const parts = Array.isArray(value) ? value : type === 'multiselect' && typeof value === 'string' ? value.split(/[,、\n]/).map((s) => s.trim()).filter(Boolean) : [value]
    for (const v of parts) {
      const label = known.get(v as string)?.label ?? (typeof v === 'number' && decimal === ',' ? String(v).replace('.', ',') : valueToText(v))
      if (!label || out.has(label)) continue
      if (out.size >= MAX_CHOICES) return [...out.values()]
      const kept = typeof v === 'number' || typeof v === 'string' ? v : label
      out.set(label, kept === label ? label : { value: kept, label })
    }
  }
  return [...out.values()]
}

/** Reads choices from lines of text. Choices that were there before keep their values */
export function readChoices(text: string, before: (string | Option)[]): (string | Option)[] {
  const known = new Map(before.map((o) => [toOption(o).label.trim(), o]))
  return [...new Set(text.split('\n').map((s) => s.trim()).filter(Boolean))].map((s) => known.get(s) ?? s)
}
