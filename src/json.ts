import type { Column, Key, Row } from './types'
import { isPlain } from './same'

/** Rows read to find out which properties there are */
const SAMPLE = 1000
/** Objects with more properties than this are most likely lists by id, not records */
const MAX_FIELDS = 100
const MAX_DEPTH = 6

const CACHE_LIMIT = 5000
const parsed = new Map<string, unknown>()

/** Whether a number in the text has more digits than JavaScript can hold, such as a long id. Reading and writing it would change it */
function losesDigits(text: string): boolean {
  if (!/[\d.]{16}/.test(text)) return false
  const numbers = text.replace(/"(?:[^"\\]|\\.)*"/g, '""').match(/\d[\d.]{15,}/g) ?? []
  return numbers.some((n) => String(Number(n)) !== n)
}

/** Opens text that holds a JSON object or array. Everything else is returned as it is, also text with numbers that would lose digits. The result is shared, so copy it before changing it */
export function openJson(value: unknown): unknown {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value
  let out = parsed.get(value)
  if (out !== undefined) return out
  try {
    out = losesDigits(value) ? value : JSON.parse(value)
  } catch {
    out = value
  }
  if (parsed.size >= CACHE_LIMIT) parsed.clear()
  parsed.set(value, out)
  return out
}

/** Whether text starts like a JSON object or array, but cannot be read as one */
export const isBroken = (value: unknown): boolean => typeof value === 'string' && /^\s*[[{]/.test(value) && openJson(value) === value && !losesDigits(value)

/** Text in a cell. A list of plain values reads better without the marks of JSON, which come back while editing */
export const jsonShown = (value: unknown): string => {
  const open = openJson(value)
  return Array.isArray(open) && open.every((x) => x !== null && typeof x !== 'object') ? open.join(', ') : jsonText(value)
}

export const jsonText = (value: unknown): string => (value === null || value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value))

/** Reads typed text. Text that is not JSON, or would lose digits, is returned as it is */
export function parseJson(text: string): unknown {
  if (!text.trim()) return null
  try {
    return losesDigits(text) ? text : JSON.parse(text)
  } catch {
    return text
  }
}

/** Whether a name can be a part of a key such as 'address.city' */
const canJoin = (name: string): boolean => name !== '' && !name.includes('.') && !['__proto__', 'constructor', 'prototype'].includes(name)

/** The type that keeps values as they are when they are edited */
function typeFor(values: unknown[]): Column['type'] {
  if (values.some((v) => Array.isArray(v) || isPlain(v))) return 'json'
  if (!values.length) return undefined
  return values.every((v) => typeof v === 'number') ? 'numeric' : values.every((v) => typeof v === 'boolean') ? 'checkbox' : undefined
}

/**
 * Makes columns from rows. Nested objects become one column for each of their properties, below a shared header.
 * skip has the keys of lists shown in the detail, which need no column.
 */
export function columnsFrom(rows: readonly Row[], skip: readonly Key[] = []): Column[] {
  const first = rows.find((r) => Object.keys(r).length)
  if (!first) return []
  if (Array.isArray(first)) return Object.keys(first).map((k) => ({ key: Number(k) }))
  const columns: Column[] = []

  const walk = (objects: Record<string, unknown>[], path: string[]) => {
    for (const name of new Set(objects.flatMap((o) => Object.keys(o)))) {
      const key = [...path, name].join('.')
      const values = objects.map((o) => openJson(o[name])).filter((v) => v !== null && v !== undefined && v !== '')
      // A value that cannot be shown as a list needs a column, or nobody would see it
      if (skip.includes(key) && values.every((v) => typeof v === 'object')) continue
      const add = (type?: Column['type']) => columns.push({ key, ...(path.length && { title: name, group: path.join('.') }), ...(type && { type }) })
      if (!values.length) add()
      else if (values.every(isPlain)) {
        const names = new Set(values.flatMap((v) => Object.keys(v)))
        if (names.size && names.size <= MAX_FIELDS && path.length < MAX_DEPTH && canJoin(name) && [...names].every(canJoin)) walk(values, [...path, name])
        else add('json')
      } else add(typeFor(values))
    }
  }
  walk(rows.slice(0, SAMPLE) as Record<string, unknown>[], [])
  return columns
}

/** The rows to show for a list in a cell, and how to turn them back into the value. An object is shown as one row. null if there is nothing to show */
export function listOf(value: unknown): { rows: Row[]; single: boolean; plain?: boolean; back: (rows: Row[]) => unknown } | null {
  const open = openJson(value)
  const text = typeof value === 'string'
  const pack = (v: unknown) => (text ? JSON.stringify(v) : v)
  if (isPlain(open)) return { rows: [open], single: true, back: (rows) => pack(rows[0] ?? {}) }
  if (!Array.isArray(open)) return null
  if (open.every((x) => Array.isArray(x) || isPlain(x))) return { rows: open as Row[], single: false, back: pack }
  // Plain values, such as names, become rows with one column
  return { rows: open.map((x) => [x]), single: false, plain: true, back: (rows) => pack(rows.map((r) => (r as unknown[])[0] ?? null)) }
}

/** Columns for a list whose rows are arrays, with types so that numbers stay numbers when edited. title names the column of a list of plain values. undefined for objects, which name their own columns */
export function listColumns(list: ReturnType<typeof listOf>, title: string): Column[] | undefined {
  if (!list?.rows.length || !list.rows.every((r) => Array.isArray(r))) return undefined
  const rows = list.rows as unknown[][]
  return Array.from({ length: rows.reduce((n, r) => Math.max(n, r.length), 0) }, (_, key) => {
    const type = typeFor(rows.map((r) => r[key]).filter((v) => v !== null && v !== undefined))
    return { key, ...(list.plain && { title }), ...(type && { type }) }
  })
}
