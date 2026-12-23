import type { Extra } from './grouping'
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
  /** from から count 行を抜き、抜いたあとの to の位置に入れる */
  | { type: 'move'; from: number; count: number; to: number }
  | { type: 'merge'; from: Range[]; to: Range[] }
  | { type: 'format'; source: number; key: Key; from: CellFormat | undefined; to: CellFormat | undefined }
  | { type: 'columns'; from: Column[]; to: Column[]; fromFixed: number; toFixed: number }
  /** 全行の項目を増減する。values は元データの行順で、null なら空 */
  | { type: 'field'; action: 'insert' | 'remove'; key: Key; values: unknown[] | null }

/** dataSource から、まだ届いていない行 */
export const PENDING: Row = Object.freeze({})

const copyRow = (r: Row): Row => (Array.isArray(r) ? r.slice() : { ...r })

type Bag = Record<Key, unknown>

/** 'address.city' のように、入れ子の中を指す key か。その名前の項目がじかにあれば、そちらを使う */
const isPath = (row: Row, key: Key): key is string => typeof key === 'string' && key.includes('.') && !Array.isArray(row) && !Object.hasOwn(row, key)

export function readCell(row: Row, key: Key): unknown {
  if (!isPath(row, key)) return (row as Bag)[key]
  return key.split('.').reduce<unknown>((v, k) => (v === null || v === undefined || !Object.hasOwn(Object(v), k) ? undefined : (v as Bag)[k]), row)
}

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype'])

/** 入れ子の途中は作り直し、渡されたデータの中身を書き換えない */
export function writeCell(row: Row, key: Key, value: unknown): void {
  if (!isPath(row, key)) {
    ;(row as Bag)[key] = value
    return
  }
  const path = key.split('.')
  if (path.some((k) => UNSAFE.has(k))) return
  let at = row as Bag
  for (const k of path.slice(0, -1)) {
    const inner = at[k]
    at = at[k] = (Array.isArray(inner) ? inner.slice() : inner && typeof inner === 'object' ? { ...inner } : {}) as Bag
  }
  at[path[path.length - 1]] = value
}

/** 元データの行と、並べ替え・絞り込み後の見え方の対応を持つ */
export class RowModel {
  rows: Row[] = []
  /** 画面上の順に並べた元データの行番号。null は元データと同じ並び */
  view: number[] | null = null
  /** 見出しや明細など、画面にだけ出す行。view の負の番号が指す */
  extras: Extra[] = []
  private extraAt = new WeakMap<Row, Extra>()
  heights = new Map<number, number>()
  /** 結合セル。行は元データの行番号 */
  merges: Range[] = []
  /** 隠した行と、チェックを付けた行。行そのものを鍵にするので、並びが変わってもずれない */
  hidden = new Set<Row>()
  checked = new Set<Row>()
  /** 中身に合わせて測った高さ */
  autoHeights = new WeakMap<Row, number>()

  load(rows: readonly Row[]): void {
    this.rows = rows.map(copyRow)
    this.view = null
    this.extras = []
    this.heights.clear()
    this.merges = []
    this.hidden.clear()
    this.checked.clear()
    this.autoHeights = new WeakMap()
    this.markSaved()
    this.clearFormats()
  }

  append(rows: readonly Row[]): void {
    for (const r of rows) this.rows.push(copyRow(r))
  }

  /** サーバーから届いた行を置く。足りなければ伸ばす */
  put(start: number, rows: readonly Row[]): void {
    while (this.rows.length < start) this.rows.push(PENDING)
    rows.forEach((r, i) => (this.rows[start + i] = copyRow(r)))
  }

  resize(total: number): void {
    const from = this.rows.length
    this.rows.length = total
    if (total > from) this.rows.fill(PENDING, from)
  }

  /** 編集、書式、チェックのどれかがあり、手放すと失われる行か */
  isTouched(row: Row): boolean {
    return this.originals.has(row) || this.checked.has(row) || this.hidden.has(row) || (this.hasFormats && !!this.formats.get(row)?.size)
  }

  /** 画面の外で値が変わった。利用者が編集中の項目は、起点だけを新しくする。書き換えた項目を返す */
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
      this.autoHeights.delete(row)
      return true
    })
  }

  /** 差分にも履歴にも残さずに消す */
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

  /** 行そのものを鍵にするので、並べ替えや行の増減で番号が変わってもずれない */
  private formats = new WeakMap<Row, Map<Key, CellFormat>>()
  hasFormats = false
  /** 文字サイズを付けたセルがあるか。なければ、行の高さを決めるときに書式を見なくて済む */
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

  /** 変更前の値。行は増減や並べ替えで番号が変わるので、行そのものを鍵にする */
  private originals = new Map<Row, Map<Key, unknown>>()
  private added = new Set<Row>()
  private removed = new Set<Row>()
  /** 列の削除で外した「変更前の値」。削除を元に戻したときに使う */
  private stash = new WeakMap<unknown[], Map<Row, unknown>>()

  /** unsaved に当たる行は、追加したままとして残す */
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
    const s = this.source(visual)
    return s < 0 ? this.extras[-1 - s].row : this.rows[s]
  }

  setExtras(extras: Extra[]): void {
    this.extras = extras
    for (const x of extras) this.extraAt.set(x.row, x)
  }

  /** 画面にだけある行なら、その中身 */
  extra(row: Row): Extra | undefined {
    return this.extras.length ? this.extraAt.get(row) : undefined
  }

  /** fit は、手で変えても測ってもいない行の高さを返す。既定の高さでよければ undefined */
  visualHeights(auto: boolean, fit?: (row: Row, source: number) => number | undefined): Map<number, number> {
    if (!this.view && !this.hidden.size && !auto && !fit) return new Map(this.heights)
    const out = new Map<number, number>()
    if (!this.heights.size && !this.hidden.size && !auto && !fit) return out
    for (let v = 0; v < this.length; v++) {
      const s = this.source(v)
      const h = s < 0 ? undefined : this.hidden.has(this.rows[s]) ? 0 : (this.heights.get(s) ?? (auto ? this.autoHeights.get(this.rows[s]) : undefined) ?? fit?.(this.rows[s], s))
      if (h !== undefined) out.set(v, h)
    }
    return out
  }

  apply(op: Op): void {
    if (op.type === 'set') {
      this.trackSet(this.rows[op.source], op.key)
      this.autoHeights.delete(this.rows[op.source])
      writeCell(this.rows[op.source], op.key, op.to)
    } else if (op.type === 'merge') this.merges = op.to
    else if (op.type === 'move') this.move(op.from, op.count, op.to)
    else if (op.type === 'format') {
      if (op.from?.fontSize !== op.to?.fontSize) this.autoHeights.delete(this.rows[op.source])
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
    for (const { row } of items) if (!this.added.delete(row)) this.removed.add(row)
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
    const old = [...this.heights]
    this.heights.clear()
    for (const [s, h] of old) if (to(s) >= 0) this.heights.set(to(s), h)
  }
}

/** 行をまとめて動かしたあとの番号 */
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
