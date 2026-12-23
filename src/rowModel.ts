import type { Column, Key, Range, Row } from './types'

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
  | { type: 'columns'; from: Column[]; to: Column[]; fromFixed: number; toFixed: number }
  /** 全行の項目を増減する。values は元データの行順で、null なら空 */
  | { type: 'field'; action: 'insert' | 'remove'; key: Key; values: unknown[] | null }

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
    this.rows = rows.map((r) => (Array.isArray(r) ? r.slice() : { ...r }))
    this.view = null
    this.heights.clear()
    this.merges = []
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
    if (op.type === 'set') (this.rows[op.source] as Record<Key, unknown>)[op.key] = op.to
    else if (op.type === 'merge') this.merges = op.to
    else if (op.type === 'field') this.applyField(op.action, op.key, op.values)
    else if (op.type === 'insert') this.insert(op.items)
    else if (op.type === 'remove') this.remove(op.items)
  }

  private applyField(action: 'insert' | 'remove', key: Key, values: unknown[] | null): void {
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
