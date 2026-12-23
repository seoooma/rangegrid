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
  | { type: 'merge'; from: Range[]; to: Range[] }
  | { type: 'format'; source: number; key: Key; from: CellFormat | undefined; to: CellFormat | undefined }
  | { type: 'columns'; from: Column[]; to: Column[]; fromFixed: number; toFixed: number }
  /** 全行の項目を増減する。values は元データの行順で、null なら空 */
  | { type: 'field'; action: 'insert' | 'remove'; key: Key; values: unknown[] | null }

const copyRow = (r: Row): Row => (Array.isArray(r) ? r.slice() : { ...r })

export const readCell = (row: Row, key: Key): unknown => (row as Record<Key, unknown>)[key]

/** 元データの行と、並べ替え・絞り込み後の見え方の対応を持つ */
export class RowModel {
  rows: Row[] = []
  /** 画面上の順に並べた元データの行番号。null は元データと同じ並び */
  view: number[] | null = null
  heights = new Map<number, number>()
  /** 結合セル。行は元データの行番号 */
  merges: Range[] = []

  load(rows: readonly Row[]): void {
    this.rows = rows.map(copyRow)
    this.view = null
    this.heights.clear()
    this.merges = []
    this.markSaved()
    this.clearFormats()
  }

  /** 行そのものを鍵にするので、並べ替えや行の増減で番号が変わってもずれない */
  private formats = new WeakMap<Row, Map<Key, CellFormat>>()
  hasFormats = false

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
  }

  clearFormats(): void {
    this.formats = new WeakMap()
    this.hasFormats = false
  }

  /** 変更前の値。行は増減や並べ替えで番号が変わるので、行そのものを鍵にする */
  private originals = new Map<Row, Map<Key, unknown>>()
  private added = new Set<Row>()
  private removed = new Set<Row>()
  /** 列の削除で外した「変更前の値」。削除を元に戻したときに使う */
  private stash = new WeakMap<unknown[], Map<Row, unknown>>()

  markSaved(): void {
    this.originals.clear()
    this.added.clear()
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

  /** 列の増減に合わせて、書式の列を付け替える */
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
    return this.rows[this.source(visual)]
  }

  visualHeights(): Map<number, number> {
    if (!this.view || !this.heights.size) return new Map(this.heights)
    const out = new Map<number, number>()
    this.view.forEach((s, v) => {
      const h = this.heights.get(s)
      if (h !== undefined) out.set(v, h)
    })
    return out
  }

  apply(op: Op): void {
    if (op.type === 'set') {
      this.trackSet(this.rows[op.source], op.key)
      ;(this.rows[op.source] as Record<Key, unknown>)[op.key] = op.to
    } else if (op.type === 'merge') this.merges = op.to
    else if (op.type === 'format') this.setFormat(this.rows[op.source], op.key, op.to)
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
      } else if (action === 'remove') delete (row as Record<Key, unknown>)[key]
      else if (value !== undefined) (row as Record<Key, unknown>)[key] = value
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
    const old = this.view
    const byVisual = [...items].sort((a, b) => a.visual - b.visual)
    const view: number[] = []
    for (let from = 0, k = 0; from < old.length || k < byVisual.length; ) {
      if (k < byVisual.length && (byVisual[k].visual <= view.length || from >= old.length)) view.push(byVisual[k++].source)
      else view.push(moved[old[from++]])
    }
    this.view = view
  }

  private remove(items: RowItem[]): void {
    for (const { row } of items) if (!this.added.delete(row)) this.removed.add(row)
    const gone = new Set(items.map((it) => it.source))
    const moved: number[] = new Array(this.rows.length)
    let n = 0
    for (let s = 0; s < moved.length; s++) moved[s] = gone.has(s) ? -1 : n++
    this.rows = this.rows.filter((_, s) => moved[s] >= 0)
    this.view = this.view && this.view.filter((s) => moved[s] >= 0).map((s) => moved[s])
    this.moveHeights((s) => moved[s])
  }

  private moveHeights(to: (source: number) => number): void {
    const old = [...this.heights]
    this.heights.clear()
    for (const [s, h] of old) if (to(s) >= 0) this.heights.set(to(s), h)
  }
}

export function invert(ops: Op[]): Op[] {
  return ops
    .map((op): Op => {
      if ('items' in op) return { type: op.type === 'insert' ? 'remove' : 'insert', items: op.items }
      if (op.type === 'field') return { ...op, action: op.action === 'insert' ? 'remove' : 'insert' }
      if (op.type === 'columns') return { ...op, from: op.to, to: op.from, fromFixed: op.toFixed, toFixed: op.fromFixed }
      return { ...op, from: op.to, to: op.from } as Op
    })
    .reverse()
}
