import type { Extra } from './grouping'
import { openJson } from './json'
import type { CellFormat, Column, DataChanges, Key, Range, Row } from './types'

export interface RowItem {
  source: number
  visual: number
  row: Row
  height?: number
}

export type Op =
  | { type: 'set'; source: number; key: Key; from: unknown; to: unknown }
  | { type: 'insert' | 'remove'; items: RowItem[] }
  /** Takes out count rows from from, and inserts them at to as counted after taking them out */
  | { type: 'move'; from: number; count: number; to: number }
  | { type: 'merge'; from: Range[]; to: Range[] }
  | { type: 'format'; source: number; key: Key; from: CellFormat | undefined; to: CellFormat | undefined }
  | { type: 'columns'; from: Column[]; to: Column[]; fromFixed: number; toFixed: number }
  /** Adds or removes a field in all rows. values are in the order of the source data, and null means empty */
  | { type: 'field'; action: 'insert' | 'remove'; key: Key; values: unknown[] | null }

/** A row that has not arrived from dataSource yet */
export const PENDING: Row = Object.freeze({})

export const copyRow = (r: Row): Row => (Array.isArray(r) ? r.slice() : { ...r })

type Bag = Record<Key, unknown>

/** Whether the key points inside nested data, like 'address.city'. A field with that exact name takes priority */
const isPath = (row: Row, key: Key): key is string => typeof key === 'string' && key.includes('.') && !Array.isArray(row) && !Object.hasOwn(row, key)

/** Reads a value. The path of a key also leads through text that holds JSON */
export function readCell(row: Row, key: Key): unknown {
  if (!isPath(row, key)) return (row as Bag)[key]
  return key.split('.').reduce<unknown>((v, k) => {
    const at = openJson(v)
    return at === null || at === undefined || !Object.hasOwn(Object(at), k) ? undefined : (at as Bag)[k]
  }, row)
}

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype'])

/** Whether a value can be put at the key. Text on the way that cannot be opened, because it is cut short or would lose digits, has to stay as it is */
export function canWrite(row: Row, key: Key): boolean {
  if (!isPath(row, key)) return true
  let at: unknown = row
  return key.split('.').slice(0, -1).every((k) => {
    at = openJson(Object.hasOwn(Object(at), k) ? (at as Bag)[k] : undefined)
    return typeof at !== 'string' || !/^\s*[[{]/.test(at)
  })
}

/** Copies the objects on the way to a nested value, so that the given data is not changed. Text that holds JSON stays text */
export function writeCell(row: Row, key: Key, value: unknown): void {
  if (!isPath(row, key)) {
    ;(row as Bag)[key] = value
    return
  }
  const path = key.split('.')
  if (path.some((k) => UNSAFE.has(k)) || !canWrite(row, key)) return
  const put = (at: Bag, i: number): void => {
    const k = path[i]
    if (i === path.length - 1) {
      at[k] = value
      return
    }
    const inner = openJson(at[k])
    const copy = (Array.isArray(inner) ? inner.slice() : inner && typeof inner === 'object' ? { ...inner } : {}) as Bag
    put(copy, i + 1)
    at[k] = typeof at[k] === 'string' && inner !== at[k] ? JSON.stringify(copy) : copy
  }
  put(row as Bag, 0)
}

/** Holds the rows of the source data and how they map to the view after sorting and filtering */
export class RowModel {
  rows: Row[] = []
  /** Row numbers in the source data, in the order on screen. null means the same order as the source data */
  view: number[] | null = null
  /** Rows that are only on screen, such as headings and details. Negative numbers in view refer to them */
  extras: Extra[] = []
  private extraAt = new WeakMap<Row, Extra>()
  heights = new Map<number, number>()
  /** Merged cells. Rows are row numbers in the source data */
  merges: Range[] = []
  /** Hidden rows and checked rows. The row itself is the key, so changes in order do not affect them */
  hidden = new Set<Row>()
  checked = new Set<Row>()
  /** Heights found from the content, by row number in the source data. Rows of the default height are left out, so that rows seen while scrolling do not add up */
  fitted = new Map<number, number>()
  /** Rows whose content was measured and has not changed since */
  measured = new WeakSet<Row>()

  load(rows: readonly Row[]): void {
    this.rows = rows.map(copyRow)
    this.view = null
    this.extras = []
    this.heights.clear()
    this.merges = []
    this.hidden.clear()
    this.checked.clear()
    this.unfit()
    this.markSaved()
    this.clearFormats()
  }

  /** Forgets the heights found from the content */
  /** keep leaves the old heights as estimates until each row is measured again, so that the rows in view stay in place */
  unfit(keep = false): void {
    if (!keep) this.fitted.clear()
    this.measured = new WeakSet()
  }

  append(rows: readonly Row[]): void {
    for (const r of rows) this.rows.push(copyRow(r))
  }

  /** Stores rows that arrived from the server, growing the list if needed */
  put(start: number, rows: readonly Row[]): void {
    while (this.rows.length < start) this.rows.push(PENDING)
    rows.forEach((r, i) => (this.rows[start + i] = copyRow(r)))
  }

  resize(total: number): void {
    const from = this.rows.length
    this.rows.length = total
    if (total > from) this.rows.fill(PENDING, from)
  }

  /** Whether the row has edits, formats or a check that would be lost if it were released */
  isTouched(row: Row): boolean {
    return this.originals.has(row) || this.checked.has(row) || this.hidden.has(row) || (this.hasFormats && !!this.formats.get(row)?.size)
  }

  /** A value changed outside the grid. For fields the user has edited, only the baseline is updated. Returns the fields that were written */
  merge(row: Row, next: Row): Key[] {
    const old = this.originals.get(row)
    const keys: Key[] = Array.isArray(next) ? next.map((_, i) => i) : Object.keys(next)
    return keys.filter((k) => {
      const value = (next as Bag)[k]
      if (old?.has(k)) {
        old.set(k, value)
        return false
      }
      if (Object.is(readCell(row, k), value)) return false
      writeCell(row, k, value)
      this.measured.delete(row)
      return true
    })
  }

  /** Removes rows without leaving them in the changes or the history */
  drop(gone: Set<Row>): void {
    const moved: number[] = []
    let n = 0
    this.rows.forEach((r, s) => (moved[s] = gone.has(r) ? -1 : n++))
    this.rows = this.rows.filter((r) => !gone.has(r))
    this.moveHeights((s) => moved[s])
    for (const r of gone) {
      this.originals.delete(r)
      this.added.delete(r)
      this.hidden.delete(r)
      this.checked.delete(r)
    }
  }

  /** The row itself is the key, so sorting or adding and removing rows does not affect it */
  private formats = new WeakMap<Row, Map<Key, CellFormat>>()
  hasFormats = false
  /** Whether any cell has a font size. If not, formats need not be read to find row heights */
  hasSizes = false

  format(row: Row, key: Key): CellFormat | undefined {
    return this.hasFormats ? this.formats.get(row)?.get(key) : undefined
  }

  rowFormats(row: Row): Map<Key, CellFormat> | undefined {
    return this.formats.get(row)
  }

  setFormat(row: Row, key: Key, format: CellFormat | undefined): void {
    let map = this.formats.get(row)
    if (!map) this.formats.set(row, (map = new Map()))
    if (format) map.set(key, format)
    else map.delete(key)
    this.hasFormats = true
    if (format?.fontSize) this.hasSizes = true
  }

  clearFormats(): void {
    this.formats = new WeakMap()
    this.hasFormats = false
    this.hasSizes = false
  }

  /** Values before changes. Row numbers change by adding, removing and sorting, so the row itself is the key */
  private originals = new Map<Row, Map<Key, unknown>>()
  private added = new Set<Row>()
  private removed = new Set<Row>()
  /** Values before changes that were taken out when a column was removed. Used when the removal is undone */
  private stash = new WeakMap<unknown[], Map<Row, unknown>>()

  /** Rows that match unsaved stay marked as added */
  markSaved(unsaved: (row: Row) => boolean = () => false): void {
    this.originals.clear()
    this.added = new Set([...this.added].filter(unsaved))
    this.removed.clear()
  }

  changes(): DataChanges {
    const index = new Map<Row, number>()
    if (this.originals.size) this.rows.forEach((r, i) => this.originals.has(r) && index.set(r, i))
    const updated: DataChanges['updated'] = []
    for (const [row, sourceRow] of index) {
      if (this.added.has(row)) continue
      const changes = [...this.originals.get(row)!]
        .map(([key, oldValue]) => ({ key, oldValue, newValue: readCell(row, key) }))
        .filter((c) => !Object.is(c.oldValue, c.newValue))
      if (changes.length) updated.push({ sourceRow, row: copyRow(row), changes })
    }
    return { added: this.rows.filter((r) => this.added.has(r)).map(copyRow), updated, removed: [...this.removed].map(copyRow) }
  }

  private trackSet(row: Row, key: Key): void {
    let old = this.originals.get(row)
    if (!old) this.originals.set(row, (old = new Map()))
    if (!old.has(key)) old.set(key, readCell(row, key))
  }

  private formatStash = new WeakMap<unknown[], Map<Row, CellFormat>>()

  /** Moves formats to the right columns when columns are added or removed */
  private moveFormats(action: 'insert' | 'remove', key: Key, values: unknown[] | null): void {
    if (!this.hasFormats) return
    const dropped = new Map<Row, CellFormat>()
    const kept = action === 'insert' && values ? this.formatStash.get(values) : undefined
    for (const row of this.rows) {
      const old = this.formats.get(row)
      if (old) {
        const next = new Map<Key, CellFormat>()
        for (const [k, f] of old) {
          if (action === 'remove' && k === key) dropped.set(row, f)
          else if (!Array.isArray(row) || k < key) next.set(k, f)
          else next.set(action === 'insert' ? Number(k) + 1 : Number(k) - 1, f)
        }
        this.formats.set(row, next)
      }
      const back = kept?.get(row)
      if (back) this.setFormat(row, key, back)
    }
    if (action === 'remove' && values) this.formatStash.set(values, dropped)
  }

  private trackField(action: 'insert' | 'remove', key: Key, values: unknown[] | null): void {
    const kept = (action === 'insert' && values && this.stash.get(values)) || new Map<Row, unknown>()
    const dropped = new Map<Row, unknown>()
    for (const [row, old] of this.originals) {
      const next = new Map<Key, unknown>()
      for (const [k, v] of old) {
        if (action === 'remove' && k === key) dropped.set(row, v)
        else if (!Array.isArray(row) || k < key) next.set(k, v)
        else next.set(action === 'insert' ? Number(k) + 1 : Number(k) - 1, v)
      }
      this.originals.set(row, next)
    }
    for (const [row, v] of kept) this.originals.set(row, (this.originals.get(row) ?? new Map<Key, unknown>()).set(key, v))
    if (action === 'remove' && values) this.stash.set(values, dropped)
  }

  get length(): number {
    return this.view ? this.view.length : this.rows.length
  }

  source(visual: number): number {
    return this.view ? this.view[visual] : visual
  }

  row(visual: number): Row {
    const s = this.source(visual)
    return s < 0 ? this.extras[-1 - s].row : this.rows[s]
  }

  setExtras(extras: Extra[]): void {
    this.extras = extras
    for (const x of extras) this.extraAt.set(x.row, x)
  }

  /** The content, if the row is only on screen */
  extra(row: Row): Extra | undefined {
    return this.extras.length ? this.extraAt.get(row) : undefined
  }

  /** fit returns the height of a row that was neither resized nor measured, or undefined for the default height */
  visualHeights(auto: boolean, fit?: (row: Row, source: number) => number | undefined): Map<number, number> {
    const own = auto && this.fitted.size ? new Map([...this.fitted, ...this.heights]) : this.heights
    if (!this.view && !this.hidden.size && !fit) return new Map(own)
    const out = new Map<number, number>()
    if (!own.size && !this.hidden.size && !fit) return out
    for (let v = 0; v < this.length; v++) {
      const s = this.source(v)
      const h = s < 0 ? undefined : this.hidden.has(this.rows[s]) ? 0 : (own.get(s) ?? (auto && this.measured.has(this.rows[s]) ? undefined : fit?.(this.rows[s], s)))
      if (h !== undefined) out.set(v, h)
    }
    return out
  }

  apply(op: Op): void {
    if (op.type === 'set') {
      this.trackSet(this.rows[op.source], op.key)
      this.measured.delete(this.rows[op.source])
      writeCell(this.rows[op.source], op.key, op.to)
    } else if (op.type === 'merge') this.merges = op.to
    else if (op.type === 'move') this.move(op.from, op.count, op.to)
    else if (op.type === 'format') {
      if (op.from?.fontSize !== op.to?.fontSize) this.measured.delete(this.rows[op.source])
      this.setFormat(this.rows[op.source], op.key, op.to)
    }
    else if (op.type === 'field') this.applyField(op.action, op.key, op.values)
    else if (op.type === 'insert') this.insert(op.items)
    else if (op.type === 'remove') this.remove(op.items)
  }

  private applyField(action: 'insert' | 'remove', key: Key, values: unknown[] | null): void {
    this.trackField(action, key, values)
    this.moveFormats(action, key, values)
    this.rows.forEach((row, i) => {
      const value = values ? values[i] : null
      if (Array.isArray(row)) {
        const at = Number(key)
        if (action === 'remove') row.splice(at, 1)
        else if (at < row.length || (at === row.length && value !== undefined)) row.splice(at, 0, value)
      } else if (action === 'insert') {
        if (value !== undefined) writeCell(row, key, value)
      } else if (isPath(row, key)) writeCell(row, key, undefined)
      else delete (row as Bag)[key]
    })
  }

  private insert(items: RowItem[]): void {
    for (const { row } of items) if (!this.removed.delete(row)) this.added.add(row)
    const bySource = [...items].sort((a, b) => a.source - b.source)
    const total = this.rows.length + items.length
    const next: Row[] = new Array(total)
    const moved: number[] = new Array(this.rows.length)
    for (let p = 0, from = 0, k = 0; p < total; p++) {
      if (bySource[k]?.source === p) next[p] = bySource[k++].row
      else {
        moved[from] = p
        next[p] = this.rows[from++]
      }
    }
    this.rows = next
    this.moveHeights((s) => moved[s])
    for (const it of items) if (it.height !== undefined) this.heights.set(it.source, it.height)
    if (!this.view) return
    const shift = (s: number) => (s < 0 ? s : moved[s])
    const old = this.view
    const byVisual = [...items].sort((a, b) => a.visual - b.visual)
    const view: number[] = []
    for (let from = 0, k = 0; from < old.length || k < byVisual.length; ) {
      if (k < byVisual.length && (byVisual[k].visual <= view.length || from >= old.length)) view.push(byVisual[k++].source)
      else view.push(shift(old[from++]))
    }
    this.view = view
  }

  private remove(items: RowItem[]): void {
    for (const { row } of items) {
      if (!this.added.delete(row)) this.removed.add(row)
      this.measured.delete(row)
    }
    const gone = new Set(items.map((it) => it.source))
    const moved: number[] = new Array(this.rows.length)
    let n = 0
    for (let s = 0; s < moved.length; s++) moved[s] = gone.has(s) ? -1 : n++
    this.rows = this.rows.filter((_, s) => moved[s] >= 0)
    this.view = this.view && this.view.filter((s) => s < 0 || moved[s] >= 0).map((s) => (s < 0 ? s : moved[s]))
    this.moveHeights((s) => moved[s])
  }

  private move(from: number, count: number, to: number): void {
    const rest = [...this.rows.slice(0, from), ...this.rows.slice(from + count)]
    this.rows = [...rest.slice(0, to), ...this.rows.slice(from, from + count), ...rest.slice(to)]
    this.view = this.view && this.view.map((s) => (s < 0 ? s : movedTo(s, from, count, to)))
    this.moveHeights((s) => movedTo(s, from, count, to))
  }

  private moveHeights(to: (source: number) => number): void {
    for (const sizes of [this.heights, this.fitted]) {
      const old = [...sizes]
      sizes.clear()
      for (const [s, h] of old) if (to(s) >= 0) sizes.set(to(s), h)
    }
  }
}

/** Row number after several rows were moved together */
export function movedTo(i: number, from: number, count: number, to: number): number {
  if (i >= from && i < from + count) return i - from + to
  const rest = i < from ? i : i - count
  return rest < to ? rest : rest + count
}

export function invert(ops: Op[]): Op[] {
  return ops
    .map((op): Op => {
      if ('items' in op) return { type: op.type === 'insert' ? 'remove' : 'insert', items: op.items }
      if (op.type === 'move') return { ...op, from: op.to, to: op.from }
      if (op.type === 'field') return { ...op, action: op.action === 'insert' ? 'remove' : 'insert' }
      if (op.type === 'columns') return { ...op, from: op.to, to: op.from, fromFixed: op.toFixed, toFixed: op.fromFixed }
      return { ...op, from: op.to, to: op.from } as Op
    })
    .reverse()
}
