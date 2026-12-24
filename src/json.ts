import type { Column, Key, Row } from './types'
import { isPlain } from './same'

/** Rows read to find out which properties there are */
const SAMPLE = 1000
/** Objects with more properties than this are most likely lists by id, not records */
const MAX_FIELDS = 100
const MAX_DEPTH = 6

const CACHE_LIMIT = 5000
const parsed = new Map<string, unknown>()

/** Opens text that holds a JSON object or array. Everything else is returned as it is. The result is shared, so copy it before changing it */
export function openJson(value: unknown): unknown {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value
  let out = parsed.get(value)
  if (out !== undefined) return out
  try {
    out = JSON.parse(value)
  } catch {
    out = value
  }
  if (parsed.size >= CACHE_LIMIT) parsed.clear()
  parsed.set(value, out)
  return out
}

/** Whether text starts like a JSON object or array, but cannot be read as one */
export const isBroken = (value: unknown): boolean => typeof value === 'string' && /^\s*[[{]/.test(value) && openJson(value) === value

/** Text in a cell. A list of plain values reads better without the marks of JSON, which come back while editing */
export const jsonShown = (value: unknown): string => {
  const open = openJson(value)
  return Array.isArray(open) && open.every((x) => x !== null && typeof x !== 'object') ? open.join(', ') : jsonText(value)
}

export const jsonText = (value: unknown): string => (value === null || value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value))

/** Reads typed text. Text that is not JSON is returned as it is */
export function parseJson(text: string): unknown {
  if (!text.trim()) return null
  try {
    return JSON.parse(text)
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
 * With lists, the first property that holds lists of objects gets no column, and is returned as rows, to be shown in the detail. skip is left out in the same way.
 */
export function columnsFrom(rows: readonly Row[], { lists = false, skip }: { lists?: boolean; skip?: Key } = {}): { columns: Column[]; rows?: Key } {
  const first = rows.find((r) => Object.keys(r).length)
  if (!first) return { columns: [] }
  if (Array.isArray(first)) return { columns: Object.keys(first).map((k) => ({ key: Number(k) })) }
  const columns: Column[] = []
  let found: Key | undefined

  const walk = (objects: Record<string, unknown>[], path: string[]) => {
    for (const name of new Set(objects.flatMap((o) => Object.keys(o)))) {
      const key = [...path, name].join('.')
      if (key === skip) continue
      const values = objects.map((o) => openJson(o[name])).filter((v) => v !== null && v !== undefined && v !== '')
      const add = (type?: Column['type']) => columns.push({ key, ...(path.length && { title: name, group: path.join('.') }), ...(type && { type }) })
      if (!values.length) add()
      else if (values.every(isPlain)) {
        const names = new Set(values.flatMap((v) => Object.keys(v)))
        if (names.size && names.size <= MAX_FIELDS && path.length < MAX_DEPTH && canJoin(name) && [...names].every(canJoin)) walk(values, [...path, name])
        else add('json')
      } else if (lists && found === undefined && (canJoin(name) || !path.length) && values.every((v) => Array.isArray(v) && v.every(isPlain)) && values.some((v) => (v as unknown[]).length)) found = key
      else add(typeFor(values))
    }
  }
  walk(rows.slice(0, SAMPLE) as Record<string, unknown>[], [])
  return { columns, rows: found }
}

/** The rows to show for a list in a cell, and how to turn them back into the value. An object is shown as one row. null if there is nothing to show */
export function listOf(value: unknown): { rows: Row[]; single: boolean; type?: Column['type']; plain?: boolean; back: (rows: Row[]) => unknown } | null {
  const open = openJson(value)
  const text = typeof value === 'string'
  const pack = (v: unknown) => (text ? JSON.stringify(v) : v)
  if (isPlain(open)) return { rows: [open], single: true, back: (rows) => pack(rows[0] ?? {}) }
  if (!Array.isArray(open)) return null
  if (open.every((x) => Array.isArray(x) || isPlain(x))) return { rows: open as Row[], single: false, back: pack }
  // Plain values, such as names, become rows with one column
  return { rows: open.map((x) => [x]), single: false, plain: true, type: typeFor(open.filter((x) => x !== null)), back: (rows) => pack(rows.map((r) => (r as unknown[])[0] ?? null)) }
}
