import { addDays, drawCalendar } from './calendar'
import { Axis } from './axis'
import { cellTypes, isEmpty, safeUrl, sameValue, staticOptions, toOption, valueToText } from './cellTypes'
import { parseTsv, toDelimited } from './clipboard'
import { compileCondition, operatorsFor } from './conditions'
import { createFiller } from './fill'
import { FindBar } from './findBar'
import { labels } from './labels'
import { cleanMerges, covers, expand, intersects, isOneCell, readHtmlMerges, sameRange, shiftMergeColumns, shiftMerges, toHtmlTable } from './merges'
import { Pane, type Span } from './pane'
import { fillChecks, fillFilter, fillMenu, fillNote, fillPrompt, Popup } from './popup'
import { invert, readCell, RowModel, type Op, type RowItem } from './rowModel'
import { summarize } from './summary'
import type {
  CellContext, CellEvent, CellFormat, CellMeta, Change, ChangeSource, Column, ColumnState, DataChanges, EditorContext, Filter, FormattedCell, GridEvents, GridOptions, GridState, InvalidCell, Key, MenuItem, Option, Range, Row, Sort,
} from './types'

interface Pos {
  row: number
  col: number
}
/** anchor は選択を始めた角、head は動いている側の角、active は入力を受けるセル */
interface Selection {
  anchor: Pos
  head: Pos
  active: Pos
  kind: 'cells' | 'rows' | 'cols'
}
interface Command {
  ops: Op[]
  selection: Selection[]
}
interface CellInput {
  row: number
  col: number
  value: unknown
}
/** lettered は、見出しを位置に応じて A, B, C… と付ける列 */
type FullColumn = Column & { key: Key; title: string; lettered?: boolean }

const defaults = {
  colHeaders: true,
  rowHeaders: true,
  rowHeight: 28,
  colWidth: 110,
  headerHeight: 30,
  fixedRows: 0,
  fixedCols: 0,
  readOnly: false,
  contextMenu: true as NonNullable<GridOptions['contextMenu']>,
  columnMenu: true as NonNullable<GridOptions['columnMenu']>,
  allowFormat: true,
  allowComment: true,
  allowInsertRow: true,
  allowRemoveRow: true,
  allowInsertColumn: true,
  allowRemoveColumn: true,
  allowRenameColumn: true,
  allowMerge: true,
  allowColumnLayout: true,
  search: true,
  allowInvalid: true,
  enterKey: 'edit' as 'edit' | 'move',
  theme: 'light' as 'light' | 'dark' | 'auto',
  locale: 'ja' as 'ja' | 'en',
}

/** ブラウザが扱える要素の高さには上限があるため、超える分はスクロール量を縮めて対応する */
const MAX_SCROLL = 15_000_000
/** CSS の座標は大きくなると精度が落ちるため、この単位で原点をずらす */
const ORIGIN_STEP = 100_000
const HISTORY_LIMIT = 200
const RESIZE_ZONE = 5
const FIND_LIMIT = 10_000
const COLS = 1 << 14
const isMac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform)

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
const boxOf = (s: Selection): Range => ({
  top: Math.min(s.anchor.row, s.head.row),
  bottom: Math.max(s.anchor.row, s.head.row),
  left: Math.min(s.anchor.col, s.head.col),
  right: Math.max(s.anchor.col, s.head.col),
})
const NO_MERGES: Range[] = []

export class Grid {
  private opts: GridOptions & typeof defaults
  private cols: FullColumn[] = []
  private widths = new Map<Key, number>()
  private hidden = new Set<Key>()
  /** 列ごとのグループ名（上の段から） */
  private groups: string[][] = []
  /** 見出しの中でつながるマス */
  private headSpans: Range[] = []
  private footAxis!: Axis
  private summaries: string[] | null = null
  private model = new RowModel()
  private rowAxis!: Axis
  private colAxis!: Axis
  private headAxis!: Axis
  private sideAxis!: Axis

  private scroller = document.createElement('div')
  private sizer = document.createElement('div')
  private view = document.createElement('div')
  /** 常にフォーカスを持つ入力欄。日本語入力を1文字目から受け取れるよう、編集前から選択セルに重ねておく */
  private input = document.createElement('textarea')
  private panes: Record<'main' | 'top' | 'left' | 'corner' | 'colhead' | 'colheadFixed' | 'rowhead' | 'rowheadFixed' | 'origin' | 'foot' | 'footFixed' | 'footSide', Pane>
  private marks: Record<'main' | 'top' | 'left' | 'corner', HTMLElement>

  private scrollX = 0
  private scrollY = 0
  private expectedTop = -1
  private originX = 0
  private originY = 0
  private size = { w: 0, h: 0 }
  private frame = 0
  private dirty = { cells: false, heads: false }

  private selections: Selection[] = []
  private editing: { row: number; col: number; mode: 'type' | 'edit'; initial: string } | null = null
  private copied: Range | null = null
  private fillTarget: Range | null = null
  private undoStack: Command[] = []
  private redoStack: Command[] = []
  private sorts: Sort[] = []
  private filters = new Map<Key, Filter>()
  private popup: Popup | null = null
  private picker: { popup: Popup; items: Option[]; index: number; ask: number } | null = null
  private calendar: Popup | null = null
  private find: { query: string; hits: number[]; timer: number; done: boolean } | null = null
  private findBar: FindBar | null = null
  private endDrag: (() => void) | null = null
  private abort = new AbortController()
  private observer: ResizeObserver

  constructor(readonly root: HTMLElement, options: GridOptions = {}) {
    this.opts = { ...defaults, ...stripUndefined(options) }
    root.classList.add('msm')
    this.scroller.className = 'msm-scroll'
    this.sizer.className = 'msm-sizer'
    this.view.className = 'msm-view'
    this.input.className = 'msm-input'
    this.input.rows = 1
    this.input.spellcheck = false
    this.input.autocomplete = 'off'
    this.input.setAttribute('autocapitalize', 'off')

    const cell = (el: HTMLElement, r: number, c: number) => this.paintCell(el, r, c)
    const colhead = (el: HTMLElement, r: number, c: number) => this.paintColHead(el, r, c)
    const foot = (el: HTMLElement, _: number, c: number) => this.paintFoot(el, c)
    const rowhead = (el: HTMLElement, r: number) => this.paintRowHead(el, r)
    this.panes = {
      main: new Pane('main', cell),
      top: new Pane('top', cell),
      left: new Pane('left', cell),
      corner: new Pane('corner', cell),
      colhead: new Pane('colhead', colhead),
      colheadFixed: new Pane('colhead', colhead),
      rowhead: new Pane('rowhead', rowhead),
      rowheadFixed: new Pane('rowhead', rowhead),
      origin: new Pane('origin', (el) => (el.className = 'msm-head')),
      foot: new Pane('foot', foot),
      footFixed: new Pane('foot', foot),
      footSide: new Pane('foot', (el) => {
        el.className = 'msm-head msm-rownum'
        el.textContent = this.t.summary
      }),
    }
    const mark = (pane: Pane) => {
      const el = document.createElement('div')
      el.className = 'msm-marks'
      pane.layer.append(el)
      return el
    }
    this.marks = {
      main: mark(this.panes.main),
      top: mark(this.panes.top),
      left: mark(this.panes.left),
      corner: mark(this.panes.corner),
    }
    this.view.append(...Object.values(this.panes).map((p) => p.el), this.input)
    this.sizer.append(this.view)
    this.scroller.append(this.sizer)
    root.append(this.scroller)

    this.model.load(this.opts.data ?? [])
    this.setupColumns()
    this.fillInitialRows()
    this.resetMerges()
    this.resetFormats()
    this.layout()
    if (this.opts.initialState) this.setState(this.opts.initialState)
    this.clearHistory()
    this.quiet = false
    this.listen()
    this.observer = new ResizeObserver(() => this.layout())
    this.observer.observe(this.scroller)
  }

  // ---------------------------------------------------------------- イベント

  /** 生成中は通知しない。受け手がまだ grid を変数に受け取っていないため */
  private quiet = true
  private listeners = new Map<string, Set<unknown>>()

  /** イベントを受け取る。返り値を呼ぶと解除する */
  on<K extends keyof GridEvents>(name: K, listener: (...args: GridEvents[K]) => void): () => void {
    let set = this.listeners.get(name)
    if (!set) this.listeners.set(name, (set = new Set()))
    set.add(listener)
    return () => this.off(name, listener)
  }

  once<K extends keyof GridEvents>(name: K, listener: (...args: GridEvents[K]) => void): () => void {
    const off = this.on(name, (...args) => {
      off()
      listener(...args)
    })
    return off
  }

  off<K extends keyof GridEvents>(name: K, listener: (...args: GridEvents[K]) => void): void {
    this.listeners.get(name)?.delete(listener)
  }

  private emit<K extends keyof GridEvents>(name: K, ...args: GridEvents[K]): void {
    if (this.quiet) return
    const option = (this.opts as unknown as Record<string, unknown>)[`on${name[0].toUpperCase()}${name.slice(1)}`]
    const all = [...(typeof option === 'function' ? [option] : []), ...(this.listeners.get(name) ?? [])]
    for (const fn of all) {
      try {
        ;(fn as (...a: GridEvents[K]) => void)(...args)
      } catch (e) {
        // 受け手の失敗で、グリッドの処理やほかの受け手を止めない
        reportError(e)
      }
    }
  }

  private emitHistory(): void {
    this.emit('history', { canUndo: this.canUndo, canRedo: this.canRedo })
  }

  // ---------------------------------------------------------------- 公開 API

  /** 並べ替え・絞り込み後の行数 */
  get rowCount(): number {
    return this.model.length
  }

  get colCount(): number {
    return this.cols.length
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  /** 読み込み、または markSaved のあとに変更があるか */
  get isDirty(): boolean {
    const c = this.getChanges()
    return c.added.length + c.updated.length + c.removed.length > 0
  }

  get isEditing(): boolean {
    return !!this.editing || !!this.customEditor
  }

  /** 追加、更新、削除された行だけを返す。サーバーへの差分保存に使う */
  getChanges(): DataChanges {
    return this.model.changes()
  }

  /** いまの内容を保存済みとして、差分の起点にする */
  markSaved(): void {
    this.model.markSaved()
  }

  /** 1 行分のコピー */
  getRow(row: number): Row | undefined {
    if (row < 0 || row >= this.rowCount) return undefined
    const r = this.model.row(row)
    return Array.isArray(r) ? r.slice() : { ...r }
  }

  /** 1 列分の値を、画面の行順で返す */
  getColumnValues(key: Key): unknown[] {
    return Array.from({ length: this.rowCount }, (_, r) => this.getValue(r, key))
  }

  /** 範囲の値。省略時は、最後に選択した範囲 */
  getRange(range: Range | undefined = this.getSelection().at(-1)): unknown[][] {
    if (!range) return []
    const out: unknown[][] = []
    for (let r = Math.max(0, range.top); r <= Math.min(range.bottom, this.rowCount - 1); r++) {
      out.push(this.cols.slice(range.left, range.right + 1).map((c) => this.getValue(r, c.key)))
    }
    return out
  }

  /** 左上を (row, col) として、2 次元配列の値を入れる。表からはみ出す分は捨てる */
  setRange(row: number, col: number, values: unknown[][]): void {
    this.change(values.flatMap((line, i) => line.map((value, j) => ({ row: row + i, col: col + j, value }))), 'api')
  }

  /** 選択に含まれる行（重複なし、画面の順） */
  getSelectedRows(): { row: number; sourceRow: number; data: Row }[] {
    return this.selectedRows().map((row) => ({ row, sourceRow: this.model.source(row), data: this.getRow(row)! }))
  }

  /** 入力を受けるセル。選択がなければ null */
  getActiveCell(): CellEvent | null {
    const a = this.active
    return a && this.cellEvent(a.row, a.col)
  }

  /** 画面に出る文字列（桁区切りや formatter を通したもの） */
  getText(row: number, key: Key): string {
    const col = this.colIndex(key)
    return col < 0 ? '' : this.displayText(this.getValue(row, key), this.cols[col])
  }

  /** 画面の行番号を元データの行番号にする */
  toSourceRow(row: number): number {
    return row >= 0 && row < this.rowCount ? this.model.source(row) : -1
  }

  /** 元データの行番号を画面の行番号にする。絞り込みで隠れていれば -1 */
  toVisualRow(sourceRow: number): number {
    if (sourceRow < 0 || sourceRow >= this.model.rows.length) return -1
    return this.model.view ? this.model.view.indexOf(sourceRow) : sourceRow
  }

  getSort(): Sort[] {
    return this.sorts.map((s) => ({ ...s }))
  }

  getFilters(): [Key, Filter][] {
    return [...this.filters].map(([k, f]) => [k, { ...f }])
  }

  /** 並べ替え、絞り込み、列の見た目、選択をまとめて返す。JSON にして保存できる */
  getState(): GridState {
    return { columns: this.getColumnState(), sort: this.getSort(), filters: this.getFilters(), selection: this.getSelection().at(-1) }
  }

  /** getState の結果を戻す。含まれない項目は変えない */
  setState(state: GridState): void {
    if (state.columns) this.setColumnState(state.columns)
    if (state.filters) {
      this.filters = new Map(state.filters)
      this.emit('filter', this.getFilters())
    }
    if (state.sort) {
      this.sorts = [...state.sort]
      this.emit('sort', this.getSort())
    }
    if (state.filters || state.sort) this.refreshView()
    if (state.selection) this.select(state.selection)
  }

  /** fn の中の変更を、「元に戻す」1 回分にまとめる */
  batch(fn: () => void): void {
    if (this.group) return fn()
    this.commitEdit()
    this.group = { ops: [], selection: this.selections }
    try {
      fn()
    } finally {
      const { group } = this
      this.group = null
      if (group.ops.length) this.record(group)
    }
  }
  private group: Command | null = null

  clearHistory(): void {
    this.undoStack = []
    this.redoStack = []
    this.emitHistory()
  }

  getFormat(row: number, key: Key): CellFormat {
    return row >= 0 && row < this.rowCount ? { ...this.model.format(this.model.row(row), key) } : {}
  }

  /** 書式やコメントのあるセルをすべて返す。formats オプションにそのまま渡せる */
  getFormats(): FormattedCell[] {
    if (!this.model.hasFormats) return []
    return this.model.rows.flatMap((row, sourceRow) => [...(this.model.rowFormats(row) ?? [])].map(([key, format]) => ({ sourceRow, key, format: { ...format } })))
  }

  /** 範囲（省略時は選択範囲）の書式を変える。渡した項目だけが変わり、undefined を渡した項目は消える */
  setFormat(format: CellFormat, ranges: Range | Range[] = this.getSelection(), source: ChangeSource = 'api'): void {
    this.changeFormats(this.cellsIn([ranges].flat()).map((c) => ({ ...c, make: (old) => ({ ...old, ...format }) })), source)
  }

  /** 書式を消す。コメントは残す */
  clearFormat(ranges: Range | Range[] = this.getSelection()): void {
    this.changeFormats(this.cellsIn([ranges].flat()).map((c) => ({ ...c, make: (old) => ({ comment: old?.comment }) })), 'api')
  }

  /** 範囲に罫線を引く。none はその範囲の罫線を消す */
  setBorder(kind: 'outer' | 'all' | 'bottom' | 'none', css = '2px solid currentColor', ranges: Range | Range[] = this.getSelection()): void {
    this.changeFormats([ranges].flat().flatMap((r) => this.cellsIn([r]).map(({ row, col }) => {
      const area = this.areaOf({ row, col })
      const top = kind === 'all' || (kind === 'outer' && area.top === r.top)
      const left = kind === 'all' || (kind === 'outer' && area.left === r.left)
      const bottom = kind === 'all' || (kind !== 'none' && area.bottom === r.bottom)
      const right = kind === 'all' || (kind === 'outer' && area.right === r.right)
      return {
        row, col,
        make: (old: CellFormat | undefined): CellFormat => ({
          ...old,
          border: kind === 'none' ? undefined : { ...old?.border, ...(top && { top: css }), ...(left && { left: css }), ...(bottom && { bottom: css }), ...(right && { right: css }) },
        }),
      }
    })), 'api')
  }

  private cellsIn(ranges: Range[]): Pos[] {
    const out = new Map<number, Pos>()
    for (const r of ranges) {
      for (let row = Math.max(0, r.top); row <= Math.min(r.bottom, this.rowCount - 1); row++) {
        for (let col = Math.max(0, r.left); col <= Math.min(r.right, this.colCount - 1); col++) {
          if (!this.merges.length || !this.isHidden(row, col)) out.set(row * COLS + col, { row, col })
        }
      }
    }
    return [...out.values()]
  }

  private changeFormats(cells: (Pos & { make: (old: CellFormat | undefined) => CellFormat })[], source: ChangeSource): void {
    this.commitEdit()
    const ops = cells.flatMap(({ row, col, make }): Op[] => {
      if (row >= this.rowCount) return []
      const s = this.model.source(row)
      const { key } = this.cols[col]
      const from = this.model.format(this.model.rows[s], key)
      const to = stripUndefined(make(from))
      const next = Object.keys(to).length ? to : undefined
      return JSON.stringify(from) === JSON.stringify(next) ? [] : [{ type: 'format', source: s, key, from, to: next }]
    })
    if (ops.length) this.run(ops, source)
  }

  /** 選択範囲がすべてその書式なら外し、そうでなければ付ける */
  private toggleFormat(name: 'bold' | 'italic' | 'underline' | 'readOnly'): void {
    this.setFormat({ [name]: this.allFormatted(name) ? undefined : true }, undefined, 'edit')
  }

  private allFormatted(name: 'bold' | 'italic' | 'underline' | 'readOnly'): boolean {
    const a = this.active
    return !!a && !!this.model.format(this.model.row(a.row), this.cols[a.col].key)?.[name]
      && this.cellsIn(this.getSelection()).every(({ row, col }) => this.model.format(this.model.row(row), this.cols[col].key)?.[name])
  }

  /** アクティブなセルのコメントを書く欄を開く */
  openComment(): void {
    const a = this.active
    if (!a || this.opts.readOnly || !this.opts.allowComment) return
    this.commitEdit()
    this.scrollTo(a.row, a.col)
    const { x, y, h } = this.screenBox(a)
    const old = this.getFormat(a.row, this.cols[a.col].key).comment ?? ''
    const popup = this.openPopup()
    popup.el.classList.add('msm-note')
    fillNote(popup, old ? this.t.editComment : this.t.comment, this.t.save, old, (text) =>
      this.changeFormats([{ ...a, make: (f) => ({ ...f, comment: text || undefined }) }], 'edit'))
    popup.show(x, y + h + 2, h + 4)
  }

  /** セルの画面上の位置 */
  private screenBox(p: Pos): { x: number; y: number; w: number; h: number } {
    const g = this.geometry()
    const area = this.areaOf(p)
    const v = this.view.getBoundingClientRect()
    const left = this.colAxis.offset(area.left)
    const top = this.rowAxis.offset(area.top)
    return {
      x: v.left + g.sideW + left - (p.col < g.fixedCols ? 0 : this.scrollX),
      y: v.top + g.headH + top - (p.row < g.fixedRows ? 0 : this.scrollY),
      w: this.colAxis.offset(area.right + 1) - left,
      h: this.rowAxis.offset(area.bottom + 1) - top,
    }
  }

  private tip: { el: HTMLElement; at: number } | null = null

  private showTip(p: Pos | null): void {
    const o = p && this.origin(p)
    const text = o && this.model.format(this.model.row(o.row), this.cols[o.col].key)?.comment
    const at = o && text ? o.row * COLS + o.col : -1
    if (at === (this.tip?.at ?? -1)) return
    this.tip?.el.remove()
    this.tip = null
    if (!o || !text) return
    const el = document.createElement('div')
    el.className = 'msm-tip'
    el.textContent = text
    this.root.append(el)
    const { x, y, w } = this.screenBox(o)
    el.style.left = `${x + w + 6 + el.offsetWidth > innerWidth ? Math.max(4, x - el.offsetWidth - 6) : x + w + 6}px`
    el.style.top = `${Math.min(y, innerHeight - el.offsetHeight - 4)}px`
    this.tip = { el, at }
  }

  /** 指定したセル（省略時は選択中のセル）の編集を始める。編集できないセルなら false */
  startEdit(row?: number, key?: Key): boolean {
    this.commitEdit()
    if (row !== undefined && key !== undefined) {
      const col = this.colIndex(key)
      if (col < 0 || row < 0 || row >= this.rowCount) return false
      this.selectOne(row, col)
    }
    this.beginEdit('edit')
    return this.isEditing
  }

  /** 編集を終える。commit に false を渡すと取り消す */
  stopEdit(commit = true): void {
    if (this.customEditor) this.popup?.close(true)
    else if (commit) this.commitEdit()
    else this.cancelEdit()
  }

  /** cells や renderer が参照する外の値が変わったときに、描き直す */
  refresh(): void {
    this.summaries = null
    this.schedule(true, true)
  }

  /** 元データの順の全行（コピー） */
  getData(): Row[] {
    return this.model.rows.map((r) => (Array.isArray(r) ? r.slice() : { ...r }))
  }

  /** データを入れ替える。選択と履歴は消え、並べ替えと絞り込みは残る */
  setData(data: Row[]): void {
    this.cancelEdit()
    this.opts.data = data
    this.model.load(data)
    this.clearHistory()
    this.selections = []
    this.copied = null
    if (!this.opts.columns) this.setupColumns()
    this.resetMerges()
    this.resetFormats()
    this.refreshView()
  }

  updateOptions(options: GridOptions): void {
    // React などで毎回作り直される関数を渡されても、編集中の内容や並びを変えない
    const light = (k: string) => /^(on|before|create|initial)[A-Z]/.test(k)
    const keys = Object.keys(options)
    if (keys.every((k) => light(k) || k === 'cells')) {
      Object.assign(this.opts, options)
      if (keys.includes('cells')) this.refresh()
      return
    }
    this.commitEdit()
    const { data, ...rest } = options
    const formats = 'formats' in rest
    const next: Record<string, unknown> = { ...this.opts, ...rest }
    for (const k of Object.keys(rest)) {
      if (next[k] === undefined) next[k] = (defaults as Record<string, unknown>)[k]
    }
    this.opts = next as unknown as typeof this.opts
    if ('columns' in rest) {
      this.widths.clear()
      this.setupColumns()
      this.sorts = []
      this.filters.clear()
      this.selections = []
    }
    if (data) this.setData(data)
    else {
      if ('columns' in rest || 'merges' in rest) {
        // 履歴には変更前の列番号と結合が入っているので、残すと食い違う
        this.clearHistory()
        this.resetMerges()
      }
      if (formats) this.resetFormats()
      this.refreshView()
    }
  }

  /** いまの列の設定を、画面の順（隠した列も含む）で返す */
  getColumns(): Column[] {
    return this.cols.map(({ lettered, ...c }) => {
      const { title, ...rest } = c
      return lettered ? rest : { ...rest, title }
    })
  }

  /** at の位置に列を挿入する。省略時は右端。行が配列なら、データもその位置に 1 つ増える */
  insertColumns(at = this.colCount, count = 1): void {
    if (count < 1 || at < 0 || at > this.colCount || this.opts.readOnly) return
    this.commitEdit()
    const sample = this.model.rows[0]
    const isArray = sample ? Array.isArray(sample) : typeof this.cols[0]?.key === 'number'
    const ops: Op[] = []
    let cols = this.cols
    for (let i = 0; i < count; i++) {
      const given = this.opts.createColumn?.() ?? {}
      let column: FullColumn
      if (isArray) {
        // 挿入位置の列と同じ番号に入れ、それ以降の番号を後ろへずらす
        const next = cols[at + i]?.key
        const key = typeof next === 'number' ? next : Math.max(Array.isArray(sample) ? sample.length : 0, ...cols.map((c) => Number(c.key) + 1))
        cols = cols.map((c) => (Number(c.key) >= key ? { ...c, key: Number(c.key) + 1 } : c))
        column = { ...given, key, title: given.title ?? '', lettered: given.title === undefined }
        ops.push({ type: 'field', action: 'insert', key, values: this.model.rows.map(() => this.defaultOf(given)) })
      } else {
        const used = new Set<Key>([...cols.map((c) => c.key), ...Object.keys(sample ?? {})])
        const free = (make: (n: number) => string, taken: (s: string) => boolean) => {
          let n = 1
          while (taken(make(n))) n++
          return make(n)
        }
        const key = given.key !== undefined && !used.has(given.key) ? given.key : free((n) => `column${n}`, (k) => used.has(k))
        const title = given.title ?? free((n) => `${this.t.newColumn}${n}`, (x) => cols.some((c) => c.title === x))
        column = { ...given, key, title }
        ops.push({ type: 'field', action: 'insert', key, values: this.model.rows.map(() => this.defaultOf(given)) })
      }
      cols = [...cols.slice(0, at + i), column, ...cols.slice(at + i)]
    }
    const { fixedCols } = this.opts
    ops.push({ type: 'columns', from: this.cols, to: cols, fromFixed: fixedCols, toFixed: at < fixedCols ? fixedCols + count : fixedCols })
    const { merges } = this.model
    if (merges.length) ops.push({ type: 'merge', from: merges, to: shiftMergeColumns(merges, 'insert', Array.from({ length: count }, (_, i) => at + i)) })
    this.run(ops, 'api')
  }

  /** at から count 列を、データごと削除する。見えている列が 1 つも残らない場合は何もせず false を返す */
  removeColumns(at: number, count = 1): boolean {
    return this.dropColumns(Array.from({ length: count }, (_, i) => at + i), 'api')
  }

  renameColumn(key: Key, title: string): void {
    const i = this.colIndex(key)
    if (i < 0 || (this.cols[i].title === title && !this.cols[i].lettered)) return
    this.commitEdit()
    const to = this.cols.map((c, j) => (j === i ? { ...c, title, lettered: false } : c))
    this.run([this.columnsOp(to)], 'api')
  }

  /** 列をまとめて to の位置（移動前の番号）の手前へ動かす。結合が分断される場合は何もせず false を返す */
  moveColumns(from: number, count: number, to: number): boolean {
    this.commitEdit()
    if (count < 1 || from < 0 || from + count > this.colCount || to < 0 || to > this.colCount || (to >= from && to <= from + count)) return false
    const rest = this.cols.filter((_, i) => i < from || i >= from + count)
    rest.splice(to > from ? to - count : to, 0, ...this.cols.slice(from, from + count))
    return this.reorder(rest, 'edit')
  }

  hideColumns(keys: Key[]): void {
    this.commitEdit()
    const next = new Set([...this.hidden, ...keys])
    if (this.cols.every((c) => next.has(c.key))) return
    this.hidden = next
    this.columnsChanged()
  }

  /** 省略時は、隠した列をすべて表示する */
  showColumns(keys: Key[] = [...this.hidden]): void {
    this.commitEdit()
    for (const k of keys) this.hidden.delete(k)
    this.columnsChanged()
  }

  freezeColumns(count: number): void {
    this.commitEdit()
    this.opts.fixedCols = count
    this.columnsChanged()
  }

  getColumnState(): ColumnState {
    return { order: this.cols.map((c) => c.key), hidden: [...this.hidden], widths: [...this.widths], fixedCols: this.opts.fixedCols }
  }

  /** getColumnState の結果を戻す。保存後に増えた列は末尾に付き、なくなった列は無視する */
  setColumnState(state: Partial<ColumnState>): void {
    this.commitEdit()
    if (state.hidden) this.hidden = new Set(state.hidden)
    if (state.widths) this.widths = new Map(state.widths)
    if (state.fixedCols !== undefined) this.opts.fixedCols = state.fixedCols
    if (state.order) {
      const at = new Map(state.order.map((k, i) => [k, i]))
      this.reorder([...this.cols].sort((a, b) => (at.get(a.key) ?? Infinity) - (at.get(b.key) ?? Infinity) || 0), 'api')
    }
    this.columnsChanged()
  }

  /** 表の中を検索して、当たったセルに印を付ける。空文字で解除 */
  search(query: string): void {
    clearTimeout(this.find?.timer)
    this.find = query ? { query: query.toLowerCase(), hits: [], timer: 0, done: false } : null
    this.schedule(true)
    this.scan(0)
  }

  /** 検索で当たった次（-1 で前）のセルへ移る */
  findNext(dir: 1 | -1 = 1): boolean {
    const hits = this.find?.hits ?? []
    if (!hits.length) return false
    const a = this.active
    const here = a ? a.row * COLS + a.col : -1
    const next = dir > 0 ? (hits.find((h) => h > here) ?? hits[0]) : (hits.findLast((h) => h < here) ?? hits[hits.length - 1])
    this.selectOne(Math.floor(next / COLS), next % COLS)
    this.showCount()
    return true
  }

  openSearch(): void {
    this.commitEdit()
    this.findBar ??= new FindBar(this.root, this.t, {
      query: (q) => this.search(q),
      step: (dir) => this.findNext(dir),
      close: () => {
        this.findBar?.remove()
        this.findBar = null
        this.search('')
        this.focus()
      },
    })
    this.findBar.focus()
  }

  getValue(row: number, key: Key): unknown {
    return row >= 0 && row < this.rowCount ? readCell(this.model.row(row), key) : undefined
  }

  setValue(row: number, key: Key, value: unknown): void {
    this.setValues([{ row, key, value }])
  }

  /** まとめて変更する。「元に戻す」では1回分になる */
  setValues(cells: { row: number; key: Key; value: unknown }[]): void {
    this.change(cells.map((c) => ({ row: c.row, col: this.colIndex(c.key), value: c.value })), 'api')
  }

  /** row の位置に行を挿入する。省略時は末尾 */
  insertRows(row = this.rowCount, rows: Row[] = [this.newRow()]): void {
    if (rows.length) this.run([this.insertOp(row, rows)], 'api')
  }

  removeRows(row: number, count = 1): void {
    this.removeVisual(Array.from({ length: count }, (_, i) => row + i), 'api')
  }

  /** いまの結合。行は元データの行番号 */
  getMerges(): Range[] {
    return this.model.merges.map((m) => ({ ...m }))
  }

  /**
   * セルを結合する。最初の空でない値だけが左上に残り、ほかの値は消える。
   * 並べ替え・絞り込み中や、読み取り専用の値が消えてしまう場合は何もせず false を返す。
   */
  merge(range: Range): boolean {
    this.commitEdit()
    if (this.model.view || this.opts.readOnly) return false
    const { merges } = this.model
    const r = expand(range, merges)
    if (!cleanMerges([r], this.rowCount, this.colCount).length || merges.some((m) => sameRange(m, r))) return false
    const cells: CellInput[] = []
    let first: unknown = null
    for (let row = r.top; row <= r.bottom; row++) {
      for (let col = r.left; col <= r.right; col++) {
        const value = this.getValue(row, this.cols[col].key)
        if (isEmpty(value)) continue
        if (isEmpty(first)) first = value
        if (row === r.top && col === r.left) continue
        if (this.isReadOnly(row, col)) return false
        cells.push({ row, col, value: null })
      }
    }
    if (cells.length && !Object.is(first, this.getValue(r.top, this.cols[r.left].key))) {
      if (this.isReadOnly(r.top, r.left)) return false
      cells.push({ row: r.top, col: r.left, value: first })
    }
    return this.change(cells, 'merge', [{ type: 'merge', from: merges, to: [...merges.filter((m) => !intersects(m, r)), r] }])
  }

  /** 範囲に触れている結合をすべて解除する */
  unmerge(range: Range): boolean {
    this.commitEdit()
    const { merges } = this.model
    const to = merges.filter((m) => !intersects(m, range))
    if (this.model.view || this.opts.readOnly || to.length === merges.length) return false
    return this.change([], 'merge', [{ type: 'merge', from: merges, to }])
  }

  /** 選択範囲がちょうど1つの結合なら解除し、そうでなければ結合する */
  toggleMerge(): boolean {
    const s = this.selections[this.selections.length - 1]
    if (!s) return false
    const r = this.rangeOf(s)
    return this.merges.some((m) => sameRange(m, r)) ? this.unmerge(r) : this.merge(r)
  }

  undo(): void {
    this.commitEdit()
    this.travel(this.undoStack, this.redoStack, 'undo')
  }

  redo(): void {
    this.commitEdit()
    this.travel(this.redoStack, this.undoStack, 'redo')
  }

  /** 配列にすると、前の条件で同じ順位の行を次の条件で並べる。null で解除 */
  setSort(sort: Sort | Sort[] | null): void {
    this.commitEdit()
    this.sorts = sort ? [sort].flat() : []
    this.refreshView()
    this.emit('sort', this.getSort())
  }

  /** null で解除。複数列に設定すると、すべてを満たす行だけが残る */
  setFilter(key: Key, filter: Filter | null): void {
    this.commitEdit()
    if (filter) this.filters.set(key, filter)
    else this.filters.delete(key)
    this.refreshView()
    this.emit('filter', this.getFilters())
  }

  select(range: Partial<Range> & { top: number; left: number }): void {
    if (!this.rowCount || !this.colCount) return
    this.commitEdit()
    const head = { row: range.bottom ?? range.top, col: range.right ?? range.left }
    const anchor = this.bound({ row: range.top, col: range.left })
    this.setSelections([{ anchor, active: anchor, head: this.bound(head), kind: 'cells' }])
    this.scrollTo(range.top, range.left)
  }

  getSelection(): Range[] {
    return this.selections.map((s) => this.rangeOf(s))
  }

  focus(): void {
    this.input.focus({ preventScroll: true })
  }

  /** セルが見える位置まで、必要な分だけスクロールする */
  scrollTo(row: number, col: number): void {
    const g = this.geometry()
    if (row >= g.fixedRows && row < this.rowCount) {
      const top = this.rowAxis.offset(row)
      const bottom = top + this.rowAxis.size(row)
      if (top < this.scrollY + g.frozenH) this.moveY(top - g.frozenH)
      else if (bottom > this.scrollY + this.size.h - g.headH - g.footH) this.moveY(Math.min(bottom - this.size.h + g.headH + g.footH, top - g.frozenH))
    }
    if (col >= g.fixedCols && col < this.colCount) {
      const left = this.colAxis.offset(col)
      const right = left + this.colAxis.size(col)
      if (left < this.scrollX + g.frozenW) this.moveX(left - g.frozenW)
      else if (right > this.scrollX + this.size.w - g.sideW) this.moveX(Math.min(right - this.size.w + g.sideW, left - g.frozenW))
    }
    this.render()
  }

  /** 正しくない値を全行から探す（絞り込みで隠れた行も含み、その row は -1） */
  validate(): InvalidCell[] {
    const out: InvalidCell[] = []
    const visual = this.model.view && new Map(this.model.view.map((s, v) => [s, v]))
    this.model.rows.forEach((rowData, sourceRow) => {
      const row = visual ? (visual.get(sourceRow) ?? -1) : sourceRow
      this.cols.forEach((column, col) => {
        if (this.model.merges.some((m) => covers(m, sourceRow, col) && (m.top !== sourceRow || m.left !== col))) return
        const value = readCell(rowData, column.key)
        const message = this.errorOf(value, { row, sourceRow, col, column, rowData })
        if (message) out.push({ row, sourceRow, key: column.key, value, message })
      })
    })
    return out
  }

  /** 画面と同じ並びの CSV（隠した列は含まない）。Excel で開くファイルにするときは先頭に \uFEFF を付ける */
  toCsv(): string {
    const cols = this.cols.filter((c) => !this.hidden.has(c.key))
    const body = Array.from({ length: this.rowCount }, (_, r) => cols.map((c) => valueToText(this.getValue(r, c.key))))
    return toDelimited([cols.map((c) => this.titleOf(this.cols.indexOf(c))), ...body], ',')
  }

  destroy(): void {
    this.endDrag?.()
    this.popup?.close()
    this.picker?.popup.close()
    this.calendar?.close()
    this.findBar?.remove()
    clearTimeout(this.find?.timer)
    this.abort.abort()
    this.observer.disconnect()
    cancelAnimationFrame(this.frame)
    this.tip?.el.remove()
    this.scroller.remove()
    this.root.classList.remove('msm', 'msm-focus')
  }

  // ---------------------------------------------------------------- 列・行・寸法

  private get t() {
    return labels[this.opts.locale]
  }

  /** 移動する前の列の順。設定の merges の列番号はこちらを指す */
  private baseKeys: Key[] = []

  private setupColumns(): void {
    const first = this.model.rows[0]
    const given: Column[] = this.opts.columns ?? (first ? Object.keys(first).map((k) => ({ key: Array.isArray(first) ? Number(k) : k })) : [])
    this.cols = given.map((c, i) => {
      const key = c.key ?? i
      return { ...c, key, title: c.title ?? String(key), lettered: c.title === undefined && typeof key === 'number' }
    })
    this.baseKeys = this.cols.map((c) => c.key)
    this.hidden = new Set(this.cols.filter((c) => c.hidden).map((c) => c.key))
  }

  private columnsChanged(): void {
    this.layout()
    this.rescan()
    this.emit('columnsChange', this.getColumnState())
  }

  /** 並び順を変える。結合している列が離れてしまうなら false */
  private reorder(to: FullColumn[], source: ChangeSource): boolean {
    const from = this.cols
    if (to.every((c, i) => c === from[i])) return false
    const at = new Map(to.map((c, i) => [c, i]))
    const { merges } = this.model
    const moved = merges.map((m) => ({ ...m, left: at.get(from[m.left])!, right: at.get(from[m.right])! }))
    const broken = merges.some((m, i) => {
      for (let c = m.left; c <= m.right; c++) if (at.get(from[c]) !== moved[i].left + c - m.left) return true
      return false
    })
    if (broken) return false
    const ops: Op[] = [this.columnsOp(to)]
    if (merges.length) ops.push({ type: 'merge', from: merges, to: moved })
    this.run(ops, source)
    return true
  }

  /** col から dir の向きに、隠れていない最初の列を探す。なければ逆向き */
  private visibleCol(col: number, dir: number): number {
    const shown = (c: number) => this.colAxis.size(c) > 0
    for (let c = col; c >= 0 && c < this.colCount; c += dir) if (shown(c)) return c
    for (let c = col; c >= 0 && c < this.colCount; c -= dir) if (shown(c)) return c
    return col
  }

  private scan(from: number): void {
    const f = this.find
    if (!f) return this.showCount()
    const until = performance.now() + 12
    let row = from
    for (; row < this.rowCount && f.hits.length < FIND_LIMIT; row++) {
      if (row % 64 === 0 && performance.now() > until) break
      const data = this.model.row(row)
      for (let col = 0; col < this.colCount; col++) {
        if (this.colAxis.size(col) > 0 && this.matches(readCell(data, this.cols[col].key), this.cols[col])) f.hits.push(row * COLS + col)
      }
    }
    f.done = row >= this.rowCount || f.hits.length >= FIND_LIMIT
    this.showCount()
    if (!f.done) f.timer = setTimeout(() => this.scan(row)) as unknown as number
  }

  private matches(value: unknown, column: Column): boolean {
    return !!this.find && !isEmpty(value) && this.displayText(value, column).toLowerCase().includes(this.find.query)
  }

  /** 値や並びが変わったので、検索をやり直す */
  private rescan(): void {
    if (!this.find) return
    clearTimeout(this.find.timer)
    this.find = { ...this.find, hits: [], done: false }
    this.scan(0)
  }

  private showCount(): void {
    const f = this.find
    if (!f) return this.findBar?.setCount('')
    const a = this.active
    const n = a ? f.hits.indexOf(a.row * COLS + a.col) + 1 : 0
    const total = `${f.hits.length.toLocaleString()}${f.done && f.hits.length < FIND_LIMIT ? '' : '+'}`
    this.findBar?.setCount(n ? `${n.toLocaleString()} / ${total}` : total)
  }

  private colIndex(key: Key): number {
    return this.cols.findIndex((c) => c.key === key)
  }

  private newRow(): Row {
    if (this.opts.createRow) return this.opts.createRow()
    const sample = this.model.rows[0] ?? (typeof this.cols[0]?.key === 'number' ? [] : {})
    const row: Row = Array.isArray(sample) ? new Array(Math.max(sample.length, this.colCount)).fill(null) : {}
    for (const c of this.cols) (row as Record<Key, unknown>)[c.key] = this.defaultOf(c)
    return row
  }

  private defaultOf(c: Column): unknown {
    return typeof c.defaultValue === 'function' ? c.defaultValue() : (c.defaultValue ?? null)
  }

  private fillInitialRows(): void {
    if (this.model.rows.length || !this.opts.initialRows) return
    this.model.load(Array.from({ length: this.opts.initialRows }, () => this.newRow()))
  }

  private refreshView(): void {
    const { rows } = this.model
    const keep = [...this.filters].flatMap(([key, f]) => {
      const col = this.cols.find((c) => c.key === key)
      if (!col) return []
      const values = f.values && new Set(f.values)
      const part = f.contains?.toLowerCase()
      const tests = (f.conditions ?? []).map((c) => compileCondition(c, col))
      return [(row: Row) => {
        const value = readCell(row, key)
        const text = this.displayText(value, col)
        if (tests.length && !(f.match === 'any' ? tests.some((t) => t(value, text)) : tests.every((t) => t(value, text)))) return false
        return (!values || values.has(text)) && (!part || text.toLowerCase().includes(part))
      }]
    })
    let view: number[] | null = null
    if (keep.length) {
      view = []
      for (let s = 0; s < rows.length; s++) if (keep.every((f) => f(rows[s]))) view.push(s)
    }
    const { sorts } = this
    if (sorts.length) {
      view ??= rows.map((_, s) => s)
      const collator = new Intl.Collator(this.opts.locale, { numeric: true })
      const levels = sorts.map(({ key, order }) => ({ values: rows.map((r) => readCell(r, key)), sign: order === 'asc' ? 1 : -1 }))
      view.sort((a, b) => {
        for (const { values, sign } of levels) {
          const x = values[a]
          const y = values[b]
          // 空白は昇順でも降順でも最後
          const d = isEmpty(x) || isEmpty(y) ? Number(isEmpty(x)) - Number(isEmpty(y))
            : sign * (typeof x === 'string' && typeof y === 'string' ? collator.compare(x, y)
              : typeof x === typeof y ? Number(x) - Number(y)
              : typeof x === 'number' ? -1 : typeof y === 'number' ? 1 : collator.compare(String(x), String(y)))
          if (d) return d
        }
        return a - b
      })
    }
    this.model.view = view
    this.copied = null
    this.summaries = null
    this.layout()
    this.rescan()
  }

  /** 行列の数や大きさが変わったときに呼ぶ */
  private layout(): void {
    const o = this.opts
    this.root.dataset.theme = o.theme
    this.rowAxis = new Axis(0, o.rowHeight)
    this.rowAxis.reset(this.rowCount, this.model.visualHeights())
    this.colAxis = new Axis(0, o.colWidth)
    this.colAxis.reset(this.colCount, new Map(this.cols.flatMap((c, i) => {
      const w = this.hidden.has(c.key) ? 0 : (this.widths.get(c.key) ?? c.width)
      return w === undefined ? [] : [[i, w] as const]
    })))
    this.setupHeads()
    this.footAxis = new Axis(1, o.rowHeight)
    this.sideAxis = new Axis(1, o.rowHeaders ? Math.max(46, String(this.model.rows.length).length * 9 + 18) : 0)

    this.selections = this.rowCount && this.colCount
      ? this.selections.map((s) => ({
          kind: s.kind,
          anchor: this.bound(s.anchor),
          active: this.origin(this.bound(s.active)),
          head: this.bound({ row: s.kind === 'cols' ? this.rowCount - 1 : s.head.row, col: s.kind === 'rows' ? this.colCount - 1 : s.head.col }),
        }))
      : []

    const g = this.geometry()
    this.sizer.style.width = `${g.sideW + this.colAxis.total}px`
    this.sizer.style.height = `${Math.min(g.headH + this.rowAxis.total + g.footH, MAX_SCROLL)}px`
    this.size = { w: this.scroller.clientWidth, h: this.scroller.clientHeight }
    this.view.style.width = `${this.size.w}px`
    this.view.style.height = `${this.size.h}px`
    this.moveX(this.scrollX)
    this.moveY(this.scrollY)
    this.syncInput()
    this.render(true, true)
  }

  private titleOf(col: number): string {
    return this.cols[col].lettered ? columnName(col) : this.cols[col].title
  }

  private columnsOp(to: FullColumn[]): Op {
    const { fixedCols } = this.opts
    return { type: 'columns', from: this.cols, to, fromFixed: fixedCols, toFixed: fixedCols }
  }

  private dropColumns(at: number[], source: ChangeSource): boolean {
    const gone = [...new Set(at)].filter((c) => c >= 0 && c < this.colCount).sort((a, b) => a - b)
    const left = this.cols.filter((_, i) => !gone.includes(i))
    if (!gone.length || this.opts.readOnly || left.every((c) => this.hidden.has(c.key))) return false
    this.commitEdit()
    if (this.opts.beforeColumnsRemove?.(gone.map((c) => this.cols[c].key), source) === false) return false
    const { merges, rows } = this.model
    const isArray = Array.isArray(rows[0])
    const removed = gone.map((c) => this.cols[c].key)
    // 配列の行では、後ろの番号から消せば手前の番号がずれない
    if (isArray) removed.sort((a, b) => Number(b) - Number(a))
    const newKey = (key: Key): Key => (isArray ? Number(key) - removed.filter((k) => k < key).length : key)
    const ops: Op[] = removed.map((key) => ({ type: 'field', action: 'remove', key, values: rows.map((r) => readCell(r, key)) }))
    const { fixedCols } = this.opts
    ops.push({
      type: 'columns', from: this.cols, to: isArray ? left.map((c) => ({ ...c, key: newKey(c.key) })) : left,
      fromFixed: fixedCols, toFixed: fixedCols - gone.filter((c) => c < fixedCols).length,
    })
    // 結合の左端だけを消したときは、表示されていた値を残った列へ引き継ぐ
    for (const m of merges) {
      if (!gone.includes(m.left)) continue
      let col = m.left
      while (col <= m.right && gone.includes(col)) col++
      if (col > m.right) continue
      const { key } = this.cols[col]
      ops.push({ type: 'set', source: m.top, key: newKey(key), from: readCell(rows[m.top], key), to: readCell(rows[m.top], this.cols[m.left].key) })
    }
    if (merges.length) ops.push({ type: 'merge', from: merges, to: shiftMergeColumns(merges, 'remove', gone) })
    this.run(ops, source)
    return true
  }

  /** 項目の増減に合わせて、列の key で覚えている状態を付け替える。絞り込みや並べ替えが消えたら true */
  private remapKeys(action: 'insert' | 'remove', key: Key): boolean {
    const isArray = Array.isArray(this.model.rows[0]) || (!this.model.rows.length && typeof key === 'number')
    const to = (k: Key): Key | null => {
      if (action === 'remove' && k === key) return null
      if (!isArray) return k
      return action === 'insert' ? (k >= key ? Number(k) + 1 : k) : k > key ? Number(k) - 1 : k
    }
    const keep = <T>(entries: Iterable<[Key, T]>) => [...entries].flatMap(([k, v]): [Key, T][] => {
      const next = to(k)
      return next === null ? [] : [[next, v]]
    })
    const before = this.sorts.length + this.filters.size
    this.widths = new Map(keep(this.widths))
    this.filters = new Map(keep(this.filters))
    this.hidden = new Set(keep([...this.hidden].map((k): [Key, null] => [k, null])).map(([k]) => k))
    this.sorts = keep(this.sorts.map((s): [Key, Sort] => [s.key, s])).map(([k, s]) => ({ ...s, key: k }))
    this.baseKeys = keep(this.baseKeys.map((k): [Key, null] => [k, null])).map(([k]) => k)
    return this.sorts.length + this.filters.size < before
  }

  private setupHeads(): void {
    this.groups = this.cols.map((c) => (c.group === undefined ? [] : [c.group].flat()))
    const depth = Math.max(0, ...this.groups.map((g) => g.length))
    this.headAxis = new Axis(depth + 1, this.opts.headerHeight)
    const spans: Range[] = []
    for (let level = 0; level < depth; level++) {
      for (let c = 0; c < this.colCount; c++) {
        if (this.groups[c].length <= level) continue
        const name = this.groups[c].slice(0, level + 1).join('\n')
        let end = c
        while (end + 1 < this.colCount && this.groups[end + 1].length > level && this.groups[end + 1].slice(0, level + 1).join('\n') === name) end++
        spans.push({ top: level, bottom: level, left: c, right: end })
        c = end
      }
    }
    this.groups.forEach((g, c) => spans.push({ top: g.length, bottom: depth, left: c, right: c }))
    this.headSpans = spans
  }

  private geometry() {
    const headH = this.opts.colHeaders ? this.headAxis.total : 0
    const footH = this.cols.some((c) => c.summary) ? this.footAxis.base : 0
    const sideW = this.sideAxis.base
    // 狭い画面では、固定した行や列が表示領域を埋めないように減らす
    let fixedCols = clamp(this.opts.fixedCols, 0, this.colCount)
    let fixedRows = clamp(this.opts.fixedRows, 0, this.rowCount)
    if (this.size.w) while (fixedCols && this.colAxis.offset(fixedCols) > (this.size.w - sideW) * 0.6) fixedCols--
    if (this.size.h) while (fixedRows && this.rowAxis.offset(fixedRows) > (this.size.h - headH - footH) * 0.6) fixedRows--
    return { headH, footH, sideW, fixedCols, fixedRows, frozenW: this.colAxis.offset(fixedCols), frozenH: this.rowAxis.offset(fixedRows) }
  }

  // ---------------------------------------------------------------- スクロール

  private get maxY(): number {
    const g = this.geometry()
    return Math.max(0, this.rowAxis.total + g.headH + g.footH - this.size.h)
  }

  private moveX(x: number): void {
    const max = Math.max(0, this.colAxis.total + this.sideAxis.base - this.size.w)
    this.scrollX = clamp(x, 0, max)
    this.scroller.scrollLeft = this.scrollX
  }

  private moveY(y: number): void {
    this.scrollY = clamp(y, 0, this.maxY)
    const range = this.scroller.scrollHeight - this.scroller.clientHeight
    this.scroller.scrollTop = this.maxY ? (this.scrollY / this.maxY) * range : 0
    this.expectedTop = this.scroller.scrollTop
  }

  private onScroll(): void {
    this.showTip(null)
    const { scrollTop, scrollLeft, scrollHeight, clientHeight } = this.scroller
    this.scrollX = scrollLeft
    if (scrollTop !== this.expectedTop) {
      const range = scrollHeight - clientHeight
      const scaled = this.rowAxis.total + this.geometry().headH > MAX_SCROLL
      // 縮めているときも、ホイールなどの小さな移動は見た目どおりの量だけ動かす
      const delta = scrollTop - this.expectedTop
      if (scaled && Math.abs(delta) < clientHeight && this.expectedTop >= 0 && scrollTop > 0 && scrollTop < range) {
        this.scrollY = clamp(this.scrollY + delta, 0, this.maxY)
      } else {
        this.scrollY = range > 0 ? (scrollTop / range) * this.maxY : 0
      }
      this.expectedTop = scrollTop
    }
    this.render()
  }

  // ---------------------------------------------------------------- 描画

  private schedule(cells = false, heads = false): void {
    this.dirty.cells ||= cells
    this.dirty.heads ||= heads
    this.frame ||= requestAnimationFrame(() => this.render())
  }

  private render(cells = this.dirty.cells, heads = this.dirty.heads): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.dirty = { cells: false, heads: false }
    const { w, h } = this.size
    if (!w || !h) return
    const g = this.geometry()
    const ox = Math.floor(this.scrollX / ORIGIN_STEP) * ORIGIN_STEP
    const oy = Math.floor(this.scrollY / ORIGIN_STEP) * ORIGIN_STEP
    if (ox !== this.originX || oy !== this.originY) {
      this.originX = ox
      this.originY = oy
      cells = heads = true
    }
    const mainW = w - g.sideW - g.frozenW
    const mainH = h - g.headH - g.frozenH - g.footH
    const rows: Span = { from: Math.max(g.fixedRows, this.rowAxis.indexAt(this.scrollY + g.frozenH)), to: this.rowAxis.indexAt(this.scrollY + g.frozenH + mainH) }
    const cols: Span = { from: Math.max(g.fixedCols, this.colAxis.indexAt(this.scrollX + g.frozenW)), to: this.colAxis.indexAt(this.scrollX + g.frozenW + mainW) }
    if (!this.rowCount) rows.to = -1
    if (!this.colCount) cols.to = -1
    const topRows: Span = { from: 0, to: g.fixedRows - 1 }
    const leftCols: Span = { from: 0, to: g.fixedCols - 1 }
    const one: Span = { from: 0, to: 0 }
    const dx = ox - this.scrollX - g.frozenW
    const dy = oy - this.scrollY - g.frozenH
    const x0 = g.sideW + g.frozenW
    const y0 = g.headH + g.frozenH
    const p = this.panes

    p.main.place(x0, y0, mainW, mainH, dx, dy)
    p.main.draw(rows, cols, this.rowAxis, this.colAxis, ox, oy, cells, this.merges)
    p.top.place(x0, g.headH, mainW, g.frozenH, dx, 0)
    p.top.draw(topRows, cols, this.rowAxis, this.colAxis, ox, 0, cells, this.merges)
    // 行が少ないとき、固定列の区切り線を最終行より下へ伸ばさない
    p.left.place(g.sideW, y0, g.frozenW, Math.min(mainH, this.rowAxis.total - g.frozenH), 0, dy)
    p.left.draw(rows, leftCols, this.rowAxis, this.colAxis, 0, oy, cells, this.merges)
    p.corner.place(g.sideW, g.headH, g.frozenW, g.frozenH, 0, 0)
    p.corner.draw(topRows, leftCols, this.rowAxis, this.colAxis, 0, 0, cells, this.merges)
    p.colhead.place(x0, 0, mainW, g.headH, dx, 0)
    const levels: Span = { from: 0, to: this.headAxis.count - 1 }
    p.colhead.draw(levels, cols, this.headAxis, this.colAxis, ox, 0, heads, this.headSpans)
    p.colheadFixed.place(g.sideW, 0, g.frozenW, g.headH, 0, 0)
    p.colheadFixed.draw(levels, leftCols, this.headAxis, this.colAxis, 0, 0, heads, this.headSpans)
    p.rowhead.place(0, y0, g.sideW, mainH, 0, dy)
    p.rowhead.draw(rows, one, this.rowAxis, this.sideAxis, 0, oy, heads)
    p.rowheadFixed.place(0, g.headH, g.sideW, g.frozenH, 0, 0)
    p.rowheadFixed.draw(topRows, one, this.rowAxis, this.sideAxis, 0, 0, heads)
    p.origin.place(0, 0, g.sideW, g.headH, 0, 0)
    p.origin.draw(levels, one, this.headAxis, this.sideAxis, 0, 0, heads, [{ top: 0, bottom: levels.to, left: 0, right: 0 }])
    const footY = Math.min(h - g.footH, g.headH + this.rowAxis.total)
    p.foot.place(x0, footY, mainW, g.footH, dx, 0)
    p.footFixed.place(g.sideW, footY, g.frozenW, g.footH, 0, 0)
    p.footSide.place(0, footY, g.sideW, g.footH, 0, 0)
    if (g.footH) {
      const repaint = cells || heads || !this.summaries
      p.foot.draw(one, cols, this.footAxis, this.colAxis, ox, 0, repaint)
      p.footFixed.draw(one, leftCols, this.footAxis, this.colAxis, 0, 0, repaint)
      p.footSide.draw(one, one, this.footAxis, this.sideAxis, 0, 0, repaint)
    }

    // 選択枠は、見えている範囲の少し外までで切る（巨大な要素を作らない）
    const seen: Range = {
      left: this.scrollX + g.frozenW - 50, right: this.scrollX + g.frozenW + mainW + 50,
      top: this.scrollY + g.frozenH - 50, bottom: this.scrollY + g.frozenH + mainH + 50,
    }
    const pinX = { left: -50, right: g.frozenW + 50 }
    const pinY = { top: -50, bottom: g.frozenH + 50 }
    this.drawMarks(this.marks.main, seen, ox, oy)
    this.drawMarks(this.marks.top, { ...seen, ...pinY }, ox, 0)
    this.drawMarks(this.marks.left, { ...seen, ...pinX }, 0, oy)
    this.drawMarks(this.marks.corner, { ...pinX, ...pinY }, 0, 0)
    this.placeInput(g)
    if (rows.from !== this.seenRows.first || rows.to !== this.seenRows.last) {
      this.seenRows = { first: rows.from, last: rows.to }
      this.emit('visibleRowsChange', { ...this.seenRows })
    }
  }

  private seenRows = { first: 0, last: -1 }

  /** 画面に見えている行の範囲（固定行を除く） */
  getVisibleRows(): { first: number; last: number } {
    return { ...this.seenRows }
  }

  private drawMarks(host: HTMLElement, clip: Range, ox: number, oy: number): void {
    const boxes: HTMLElement[] = []
    const box = (r: Range, className: string) => {
      const left = Math.max(this.colAxis.offset(r.left) - 1, clip.left)
      const top = Math.max(this.rowAxis.offset(r.top) - 1, clip.top)
      const right = Math.min(this.colAxis.offset(r.right + 1), clip.right)
      const bottom = Math.min(this.rowAxis.offset(r.bottom + 1), clip.bottom)
      if (right <= left || bottom <= top) return
      const el = document.createElement('div')
      el.className = className
      el.style.cssText = `left:${left - ox}px;top:${top - oy}px;width:${right - left}px;height:${bottom - top}px`
      boxes.push(el)
    }
    const last = this.selections[this.selections.length - 1]
    for (const s of this.selections) box(this.rangeOf(s), 'msm-area')
    if (this.copied) box(this.copied, 'msm-copied')
    if (this.fillTarget) box(this.fillTarget, 'msm-filling')
    if (last) {
      box(this.areaOf(last.active), 'msm-active')
      const r = this.rangeOf(last)
      const x = this.colAxis.offset(r.right + 1)
      const y = this.rowAxis.offset(r.bottom + 1)
      if (this.selections.length === 1 && !this.editing && !this.opts.readOnly && x <= clip.right && x >= clip.left && y <= clip.bottom && y >= clip.top) {
        const el = document.createElement('div')
        el.className = 'msm-handle'
        // 端の行・列でも切れないように内側へ寄せる
        el.style.cssText = `left:${Math.min(x, this.colAxis.total - 4) - ox - 4}px;top:${Math.min(y, this.rowAxis.total - 4) - oy - 4}px`
        boxes.push(el)
      }
    }
    host.replaceChildren(...boxes)
  }

  private context(row: number, col: number): CellContext {
    return { row, sourceRow: this.model.source(row), col, column: this.cols[col], rowData: this.model.row(row) }
  }

  private displayText(value: unknown, column: Column): string {
    return column.formatter ? column.formatter(value) : cellTypes[column.type ?? 'text'].format(value, column)
  }

  private parseText(text: string, column: Column): unknown {
    return column.parser ? column.parser(text) : cellTypes[column.type ?? 'text'].parse(text, column)
  }

  private cellEvent(row: number, col: number): CellEvent {
    return { ...this.context(row, col), value: this.getValue(row, this.cols[col].key) }
  }

  private errorOf(value: unknown, ctx: CellContext): string {
    if (ctx.column.required && isEmpty(value)) return this.t.required
    if (!cellTypes[ctx.column.type ?? 'text'].validate(value, ctx.column)) return this.t.invalid
    const result = ctx.column.validator?.(value, ctx) ?? true
    return result === true ? '' : result || this.t.invalid
  }

  private isReadOnly(row: number, col: number, meta?: CellMeta): boolean {
    if (this.opts.readOnly || this.cols[col].readOnly) return true
    if (this.model.format(this.model.row(row), this.cols[col].key)?.readOnly) return true
    return !!(meta ?? this.opts.cells?.(this.context(row, col)))?.readOnly
  }

  private paintCell(el: HTMLElement, row: number, col: number): void {
    const ctx = this.context(row, col)
    const { column } = ctx
    const type = column.type ?? 'text'
    const value = readCell(ctx.rowData, this.cols[col].key)
    const meta = this.opts.cells?.(ctx) ?? {}
    const error = this.errorOf(value, ctx)
    const own = this.model.format(ctx.rowData, this.cols[col].key)
    const format: CellFormat = meta.format ? { ...meta.format, ...own } : (own ?? {})
    const align = format.align ?? column.align ?? cellTypes[type].align ?? 'left'
    let cls = `msm-cell msm-${align}`
    if (column.wrap) cls += ' msm-wrap'
    if (format.comment) cls += ' msm-commented'
    if (format.className) cls += ` ${format.className}`
    applyFormat(el, format)
    if (type === 'select' || type === 'multiselect') cls += ' msm-select'
    if (this.isReadOnly(row, col, meta)) cls += ' msm-readonly'
    if (error) {
      cls += ' msm-invalid'
      el.title = error
    }
    if (this.matches(value, column)) cls += ' msm-match'
    if (meta.className) cls += ` ${meta.className}`
    el.className = cls
    if (column.renderer) {
      el.textContent = ''
      const text = column.renderer(el, value, ctx)
      if (typeof text === 'string') el.textContent = text
    } else if (isEmpty(value) && column.placeholder && type !== 'checkbox') {
      el.textContent = column.placeholder
      el.classList.add('msm-placeholder')
    } else if (type === 'link' && safeUrl(value)) {
      const a = document.createElement('a')
      a.href = safeUrl(value)!
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.tabIndex = -1
      a.textContent = this.displayText(value, column)
      el.replaceChildren(a)
    } else if (type === 'checkbox' && !(error && !isEmpty(value))) {
      el.textContent = ''
      const box = document.createElement('span')
      box.className = this.isChecked(value, column) ? 'msm-check msm-on' : 'msm-check'
      el.append(box)
    } else {
      el.textContent = this.displayText(value, column)
    }
  }

  private isChecked(value: unknown, column: Column): boolean {
    return value === (column.checkedValue ?? true)
  }

  private paintFoot(el: HTMLElement, col: number): void {
    this.summaries ??= this.cols.map((c) => {
      if (!c.summary) return ''
      const result = summarize(c.summary, Array.from({ length: this.rowCount }, (_, r) => readCell(this.model.row(r), c.key)))
      return typeof result === 'number' && c.summary !== 'count' ? this.displayText(result, c) : valueToText(result)
    })
    const c = this.cols[col]
    el.className = `msm-head msm-total msm-${c.align ?? cellTypes[c.type ?? 'text'].align ?? 'left'}`
    el.textContent = this.summaries[col]
  }

  private paintColHead(el: HTMLElement, level: number, col: number): void {
    const c = this.cols[col]
    if (level < this.groups[col].length) {
      el.className = 'msm-head msm-group'
      el.textContent = this.groups[col][level]
      return
    }
    const hit = this.selections.some((s) => col >= this.rangeOf(s).left && col <= this.rangeOf(s).right)
    const full = this.selections.some((s) => s.kind === 'cols' && col >= this.rangeOf(s).left && col <= this.rangeOf(s).right)
    el.className = `msm-head msm-colname${hit ? ' msm-hit' : ''}${full ? ' msm-full' : ''}`
    if (col + 1 < this.colCount && this.hidden.has(this.cols[col + 1].key)) el.classList.add('msm-gap')
    const title = document.createElement('span')
    title.textContent = this.titleOf(col)
    el.replaceChildren(title)
    const rank = this.sorts.findIndex((s) => s.key === c.key)
    if (rank >= 0) {
      el.append(icon(this.sorts[rank].order === 'asc' ? 'up' : 'down', 'msm-sorted'))
      if (this.sorts.length > 1) el.append(String(rank + 1))
    }
    if (this.opts.columnMenu) {
      const b = document.createElement('button')
      b.type = 'button'
      b.tabIndex = -1
      b.className = `msm-menu${this.filters.has(c.key) ? ' msm-on' : ''}`
      b.setAttribute('aria-label', `${this.titleOf(col)} ${this.t.columnMenu}`)
      b.append(icon(this.filters.has(c.key) ? 'filter' : 'menu'))
      el.append(b)
    }
  }

  private paintRowHead(el: HTMLElement, row: number): void {
    const hit = this.selections.some((s) => row >= this.rangeOf(s).top && row <= this.rangeOf(s).bottom)
    const full = this.selections.some((s) => s.kind === 'rows' && row >= this.rangeOf(s).top && row <= this.rangeOf(s).bottom)
    el.className = `msm-head msm-rownum${hit ? ' msm-hit' : ''}${full ? ' msm-full' : ''}`
    el.textContent = String(this.model.source(row) + 1)
  }

  // ---------------------------------------------------------------- 選択

  private get active(): Pos | null {
    return this.selections[this.selections.length - 1]?.active ?? null
  }

  private bound(p: Pos): Pos {
    return { row: clamp(p.row, 0, this.rowCount - 1), col: clamp(p.col, 0, this.colCount - 1) }
  }

  // 並べ替え・絞り込み中は行の並びが変わるので、結合していないものとして扱う
  private get merges(): Range[] {
    return this.model.view ? NO_MERGES : this.model.merges
  }

  private resetMerges(): void {
    const given = cleanMerges(this.opts.merges ?? [], this.model.rows.length, this.colCount)
    this.model.merges = given.flatMap((m) => {
      const at = this.baseKeys.slice(m.left, m.right + 1).map((k) => this.colIndex(k))
      return at[0] >= 0 && at.length === m.right - m.left + 1 && at.every((c, i) => c === at[0] + i) ? [{ ...m, left: at[0], right: at[at.length - 1] }] : []
    })
  }

  private resetFormats(): void {
    this.model.clearFormats()
    for (const { sourceRow, key, format } of this.opts.formats ?? []) {
      const row = this.model.rows[sourceRow]
      if (row) this.model.setFormat(row, key, format)
    }
  }

  private rangeCache = { merges: NO_MERGES, ranges: new WeakMap<Selection, Range>() }

  /** 選択の範囲。結合セルに少しでも触れていたら全体を含める。行・列全体の選択は広げない */
  private rangeOf(s: Selection): Range {
    const { merges } = this
    if (s.kind !== 'cells' || !merges.length) return boxOf(s)
    if (this.rangeCache.merges !== merges) this.rangeCache = { merges, ranges: new WeakMap() }
    let r = this.rangeCache.ranges.get(s)
    if (!r) this.rangeCache.ranges.set(s, (r = expand(boxOf(s), merges)))
    return r
  }

  /** そのセルが占める範囲。結合していなければ1セル */
  private areaOf(p: Pos): Range {
    return this.merges.find((m) => covers(m, p.row, p.col)) ?? { top: p.row, left: p.col, bottom: p.row, right: p.col }
  }

  /** 結合に隠れたセルなら左上のセルを返す */
  private origin(p: Pos): Pos {
    const a = this.areaOf(p)
    return { row: a.top, col: a.left }
  }

  private isHidden(row: number, col: number): boolean {
    const o = this.origin({ row, col })
    return o.row !== row || o.col !== col
  }

  /** 1セル（または1つの結合セル）だけの選択か */
  private isSingle(s: Selection): boolean {
    return sameRange(this.rangeOf(s), this.areaOf(s.active))
  }

  private setSelections(next: Selection[]): void {
    const before = this.selections
    this.selections = next.map((s) => ({ ...s, active: this.origin(s.active) }))
    this.syncInput()
    this.schedule(false, true)
    const same = before.length === this.selections.length && this.selections.every((s, i) =>
      sameRange(this.rangeOf(s), this.rangeOf(before[i])) && s.active.row === before[i].active.row && s.active.col === before[i].active.col)
    if (!same) this.emit('select', this.getSelection())
  }

  private selectOne(row: number, col: number): void {
    if (!this.rowCount || !this.colCount) return
    const p = this.bound({ row, col })
    p.col = this.visibleCol(p.col, 1)
    this.setSelections([{ anchor: p, active: p, head: p, kind: 'cells' }])
    this.scrollTo(p.row, p.col)
  }

  private rowsSelection(from: number, to: number): Selection {
    return { anchor: { row: from, col: 0 }, active: { row: from, col: 0 }, head: { row: to, col: this.colCount - 1 }, kind: 'rows' }
  }

  private colsSelection(from: number, to: number): Selection {
    return { anchor: { row: 0, col: from }, active: { row: 0, col: from }, head: { row: this.rowCount - 1, col: to }, kind: 'cols' }
  }

  private selectAll(): void {
    if (this.rowCount && this.colCount) {
      this.setSelections([{ anchor: { row: 0, col: 0 }, active: this.active ?? { row: 0, col: 0 }, head: { row: this.rowCount - 1, col: this.colCount - 1 }, kind: 'cells' }])
    }
  }

  /** Ctrl+矢印。データの切れ目まで進む */
  private jump(from: Pos, dr: number, dc: number): Pos {
    const inside = (p: Pos) => p.row >= 0 && p.col >= 0 && p.row < this.rowCount && p.col < this.colCount
    const filled = (p: Pos) => {
      if (!inside(p)) return false
      const o = this.origin(p)
      return !isEmpty(this.getValue(o.row, this.cols[o.col].key))
    }
    const step = (p: Pos): Pos => ({ row: p.row + dr, col: p.col + dc })
    let p = step(from)
    if (!inside(p)) return from
    const run = filled(from) && filled(p)
    while (inside(step(p)) && (run ? filled(step(p)) : !filled(p))) p = step(p)
    return p
  }

  private move(dr: number, dc: number, extend: boolean, far: boolean): void {
    const s = this.selections[this.selections.length - 1]
    if (!s) return this.selectOne(0, 0)
    if (!extend) {
      // 結合セルからは、進む向きの端を起点にする
      const a = this.areaOf(s.active)
      const from = { row: dr > 0 ? a.bottom : a.top, col: dc > 0 ? a.right : a.left }
      const to = this.bound(far ? this.jump(from, dr, dc) : { row: from.row + dr, col: from.col + dc })
      return this.go({ row: to.row, col: this.visibleCol(to.col, dc || 1) }, false)
    }
    let to = this.bound(far ? this.jump(s.head, dr, dc) : { row: s.head.row + dr, col: s.head.col + dc })
    if (dc) to.col = this.visibleCol(to.col, dc)
    // 結合の中を動くだけで範囲が変わらないうちは、続けて進める
    const now = this.rangeOf(s)
    while (this.merges.length && sameRange(this.rangeOf({ ...s, head: to }), now)) {
      const next = this.bound({ row: to.row + dr, col: to.col + dc })
      if (next.row === to.row && next.col === to.col) break
      to = next
    }
    this.go(to, true)
  }

  private go(to: Pos, extend: boolean): void {
    const s = this.selections[this.selections.length - 1]
    if (!extend || !s) return this.selectOne(to.row, to.col)
    this.setSelections([...this.selections.slice(0, -1), { ...s, active: s.anchor, head: to }])
    this.scrollTo(to.row, to.col)
  }

  /** Tab / Enter。複数セルを選んでいるときは、その中だけを順に回る */
  private advance(dr: number, dc: number): void {
    const s = this.selections[this.selections.length - 1]
    if (!s) return
    const r = this.rangeOf(s)
    const { row, col } = s.active
    if (this.isSingle(s)) {
      const a = this.areaOf(s.active)
      const to = { row: dr > 0 ? a.bottom + 1 : row + dr, col: dc > 0 ? a.right + 1 : col + dc }
      while (dc && to.col >= 0 && to.col < this.colCount && !this.colAxis.size(to.col)) to.col += dc
      if (to.col >= this.colCount && row + 1 < this.rowCount) return this.selectOne(row + 1, 0)
      if (to.col < 0 && row > 0) return this.selectOne(row - 1, this.colCount - 1)
      return this.selectOne(to.row, to.col)
    }
    const h = r.bottom - r.top + 1
    const w = r.right - r.left + 1
    let n = dc ? (row - r.top) * w + (col - r.left) : (col - r.left) * h + (row - r.top)
    let next: Pos
    const unseen = (p: Pos) => {
      const a = this.areaOf(p)
      return this.isHidden(p.row, p.col) || this.colAxis.offset(a.right + 1) === this.colAxis.offset(a.left)
    }
    let left = h * w
    do {
      n = (n + dr + dc + h * w) % (h * w)
      next = dc ? { row: r.top + Math.floor(n / w), col: r.left + (n % w) } : { row: r.top + (n % h), col: r.left + Math.floor(n / h) }
    } while (unseen(next) && --left > 0)
    this.setSelections([...this.selections.slice(0, -1), { ...s, active: next }])
    this.scrollTo(next.row, next.col)
  }

  // ---------------------------------------------------------------- 値の変更と履歴

  private change(cells: CellInput[], source: ChangeSource, before: Op[] = []): boolean {
    // before に行の追加があると、対象の行はまだ存在しない。先に反映してから値を入れる
    for (const op of before) this.model.apply(op)
    let changes: (Change & { col: number })[] = []
    for (const { row, col, value } of cells) {
      if (row < 0 || row >= this.rowCount || col < 0 || col >= this.colCount) continue
      if (source !== 'api' && this.isReadOnly(row, col)) continue
      // 結合に隠れるセルへ値を入れると、見えないデータが残ってしまう
      if (source !== 'api' && source !== 'merge' && this.isHidden(row, col)) continue
      const { key } = this.cols[col]
      const oldValue = this.getValue(row, key)
      if (sameValue(oldValue, value)) continue
      changes.push({ row, sourceRow: this.model.source(row), key, oldValue, newValue: value, col })
    }
    const refused = changes.length > 0 && this.opts.beforeChange?.(changes, source) === false
    if (refused) changes = []
    const rejected: InvalidCell[] = []
    if (!this.opts.allowInvalid && source !== 'api' && source !== 'merge') {
      changes = changes.filter((c) => {
        const message = this.errorOf(c.newValue, this.context(c.row, c.col))
        if (message) rejected.push({ row: c.row, sourceRow: c.sourceRow, key: c.key, value: c.newValue, message })
        return !message
      })
    }
    for (const op of invert(before)) this.model.apply(op)
    if (rejected.length) this.emit('invalid', rejected, source)
    // 値も結合も変わらないなら、そのための行も増やさない
    if (refused || (!changes.length && !before.some((op) => op.type === 'merge'))) return false
    const ops: Op[] = changes.map((c) => ({ type: 'set', source: c.sourceRow, key: c.key, from: c.oldValue, to: c.newValue }))
    this.run([...before, ...ops], source)
    return true
  }

  private run(given: Op[], source: ChangeSource): void {
    const ops: Op[] = []
    let { merges } = this.model
    for (const op of given) {
      ops.push(op)
      if (op.type === 'merge') merges = op.to
      if (op.type !== 'insert' && op.type !== 'remove') continue
      const to = shiftMerges(merges, op.type, op.items)
      if (to.length === merges.length && to.every((m, i) => sameRange(m, merges[i]))) continue
      if (op.type === 'remove' && !this.model.view) ops.push(...this.keepMergedValues(merges, op.items))
      ops.push({ type: 'merge', from: merges, to })
      merges = to
    }
    if (this.group) this.group.ops.push(...ops)
    else this.record({ ops, selection: this.selections })
    this.perform(ops, source)
  }

  private record(command: Command): void {
    this.undoStack.push(command)
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift()
    this.redoStack = []
    this.emitHistory()
  }

  /** 結合の先頭行だけを消したとき、表示されていた値を残った行へ引き継ぐ */
  private keepMergedValues(merges: Range[], items: RowItem[]): Op[] {
    const gone = new Set(items.map((i) => i.source))
    return merges.flatMap((m): Op[] => {
      if (!gone.has(m.top)) return []
      let row = m.top
      while (row <= m.bottom && gone.has(row)) row++
      if (row > m.bottom) return []
      const { key } = this.cols[m.left]
      const source = row - items.filter((i) => i.source < row).length
      return [{ type: 'set', source, key, from: readCell(this.model.rows[row], key), to: readCell(this.model.rows[m.top], key) }]
    })
  }

  private perform(ops: Op[], source: ChangeSource): void {
    this.copied = null
    // 通知は反映した順に送る。受け手が同じ順で適用すれば、手元のデータを同じ状態に保てる
    const events: (() => void)[] = []
    let sets: Change[] = []
    const flush = () => {
      if (!sets.length) return
      const { view } = this.model
      const visual = view && new Map(view.map((s, v) => [s, v]))
      const batch = visual ? sets.map((c) => ({ ...c, row: visual.get(c.sourceRow) ?? -1 })) : sets
      events.push(() => this.emit('change', batch, source))
      sets = []
    }
    let structural = false
    let stale = false
    const formatted: FormattedCell[] = []
    for (const op of ops) {
      if (op.type === 'set') {
        sets.push({ row: op.source, sourceRow: op.source, key: op.key, oldValue: op.from, newValue: op.to })
        this.model.apply(op)
        continue
      }
      flush()
      if (op.type !== 'format') structural = true
      this.model.apply(op)
      if (op.type === 'format') {
        formatted.push({ sourceRow: op.source, key: op.key, format: op.to ?? {} })
        continue
      }
      if (op.type === 'merge') {
        events.push(() => this.emit('mergesChange', op.to.map((m) => ({ ...m })), source))
        continue
      }
      if (op.type === 'field') {
        if (this.remapKeys(op.action, op.key)) stale = true
        events.push(() => this.emit('fieldsChange', { type: op.action, key: op.key, source }))
        continue
      }
      if (op.type === 'columns') {
        this.cols = op.to as FullColumn[]
        this.opts.fixedCols = op.toFixed
        events.push(() => this.emit('columnsChange', this.getColumnState()))
        continue
      }
      events.push(() => this.emit('rowsChange', { type: op.type, sourceRows: op.items.map((i) => i.source), source }))
    }
    flush()
    if (formatted.length) events.push(() => this.emit('formatChange', formatted, source))
    this.summaries = null
    if (stale) this.refreshView()
    else if (structural) this.layout()
    else this.schedule(true)
    this.syncInput()
    this.rescan()
    for (const fire of events) fire()
    if (this.quiet || source === 'undo' || source === 'redo') return
    const invalid = ops.flatMap((op): InvalidCell[] => {
      if (op.type !== 'set') return []
      const col = this.colIndex(op.key)
      const rowData = this.model.rows[op.source]
      if (col < 0 || !rowData) return []
      const row = op.source
      const message = this.errorOf(op.to, { row, sourceRow: row, col, column: this.cols[col], rowData })
      return message ? [{ row, sourceRow: row, key: op.key, value: op.to, message }] : []
    })
    if (!invalid.length) return
    const at = this.model.view && new Map(this.model.view.map((x, v) => [x, v]))
    this.emit('invalid', at ? invalid.map((c) => ({ ...c, row: at.get(c.sourceRow) ?? -1 })) : invalid, source)
  }

  private travel(from: Command[], to: Command[], source: 'undo' | 'redo'): void {
    if (this.group) throw new Error('batch の中では undo / redo を使えません')
    const cmd = from.pop()
    if (!cmd) return
    const back = invert(cmd.ops)
    to.push({ ops: back, selection: this.selections })
    this.perform(back, source)
    this.emitHistory()
    if (cmd.selection.length && this.rowCount) {
      this.setSelections(cmd.selection.map((s) => ({ ...s, anchor: this.bound(s.anchor), head: this.bound(s.head), active: this.bound(s.active) })))
      const a = this.active!
      this.scrollTo(a.row, a.col)
    }
  }

  private insertOp(row: number, rows: Row[]): Op {
    const { view } = this.model
    const at = clamp(row, 0, this.rowCount)
    // 並べ替え・絞り込み中は、画面で直前にある行のすぐ後ろへ入れる
    const source = !view ? at : at < this.rowCount ? view[at] : this.model.rows.length
    return { type: 'insert', items: rows.map((r, i) => ({ source: source + i, visual: at + i, row: r })) }
  }

  private removeVisual(rows: number[], source: ChangeSource): void {
    this.commitEdit()
    const items: RowItem[] = rows
      .filter((r) => r >= 0 && r < this.rowCount)
      .map((visual) => {
        const s = this.model.source(visual)
        return { source: s, visual, row: this.model.rows[s], height: this.model.heights.get(s) }
      })
    if (!items.length || this.opts.beforeRowsRemove?.(items.map((i) => i.source), source) === false) return
    this.run([{ type: 'remove', items }], source)
  }

  private selectedCols(): number[] {
    const set = new Set<number>()
    for (const s of this.selections) for (let c = this.rangeOf(s).left; c <= this.rangeOf(s).right; c++) set.add(c)
    return [...set].sort((a, b) => a - b)
  }

  private insertBesideRows(after: boolean): void {
    const rows = this.selectedRows()
    const at = !rows.length ? 0 : after ? rows[rows.length - 1] + 1 : rows[0]
    const n = Math.max(1, rows.length)
    this.insertRows(at, Array.from({ length: n }, () => this.newRow()))
    this.setSelections([this.rowsSelection(at, at + n - 1)])
  }

  private insertBesideCols(after: boolean): void {
    const cols = this.selectedCols()
    const at = after ? cols[cols.length - 1] + 1 : cols[0]
    this.insertColumns(at, cols.length)
    if (this.rowCount) this.setSelections([this.colsSelection(at, at + cols.length - 1)])
  }

  /** 読み取り専用の列は、画面からは消せない */
  private get canRemoveCols(): boolean {
    return this.selectedCols().every((c) => !this.cols[c].readOnly)
  }

  /** 行・列全体を選んでいるときの Ctrl++ と Ctrl+-。それ以外はブラウザの拡大・縮小に任せる */
  private resizeTable(grow: boolean): boolean {
    const kind = this.selections[this.selections.length - 1]?.kind
    const o = this.opts
    if (o.readOnly) return false
    if (kind === 'rows' && (grow ? o.allowInsertRow : o.allowRemoveRow)) {
      if (grow) this.insertBesideRows(false)
      else this.removeVisual(this.selectedRows(), 'edit')
      return true
    }
    if (kind === 'cols' && (grow ? o.allowInsertColumn : o.allowRemoveColumn)) {
      if (grow) this.insertBesideCols(false)
      else if (this.canRemoveCols) this.dropColumns(this.selectedCols(), 'edit')
      return true
    }
    return false
  }

  private startRename(col: number): void {
    if (this.opts.readOnly || !this.opts.allowRenameColumn || this.cols[col].readOnly) return
    const { key } = this.cols[col]
    const g = this.geometry()
    const v = this.view.getBoundingClientRect()
    const x = v.left + g.sideW + this.colAxis.offset(col) - (col < g.fixedCols ? 0 : this.scrollX)
    const popup = this.openPopup()
    fillPrompt(popup, this.t.rename, this.titleOf(col), (title) => this.renameColumn(key, title))
    popup.show(Math.max(v.left, x), v.top + g.headH + 2)
  }

  private selectedRows(): number[] {
    const set = new Set<number>()
    for (const s of this.selections) for (let r = this.rangeOf(s).top; r <= this.rangeOf(s).bottom; r++) set.add(r)
    return [...set].sort((a, b) => a - b)
  }

  private clearSelection(source: ChangeSource): void {
    const cells: CellInput[] = []
    for (const s of this.selections) {
      const r = this.rangeOf(s)
      for (let row = r.top; row <= r.bottom; row++) {
        for (let col = r.left; col <= r.right; col++) cells.push({ row, col, value: this.cols[col].type === 'checkbox' ? (this.cols[col].uncheckedValue ?? false) : null })
      }
    }
    this.change(cells, source)
  }

  private toggled(row: number, col: number): unknown {
    const c = this.cols[col]
    return this.isChecked(this.getValue(row, c.key), c) ? (c.uncheckedValue ?? false) : (c.checkedValue ?? true)
  }

  private toggle(row: number, col: number): void {
    this.change([{ row, col, value: this.toggled(row, col) }], 'edit')
  }

  // ---------------------------------------------------------------- 編集

  private isTypable(p: Pos): boolean {
    const { type, editor } = this.cols[p.col]
    return type !== 'checkbox' && type !== 'multiselect' && !editor && !this.isReadOnly(p.row, p.col)
  }

  /** 入力欄を選択中のセルに合わせる。編集中は触らない */
  private syncInput(): void {
    if (this.editing) return
    const a = this.active
    this.input.value = ''
    this.input.readOnly = !a || !this.isTypable(a)
    const name = a ? `${this.titleOf(a.col)} ${this.model.source(a.row) + 1}: ${this.displayText(this.getValue(a.row, this.cols[a.col].key), this.cols[a.col])}` : ''
    this.input.setAttribute('aria-label', `${this.t.cell} ${name}`)
  }

  private placeInput(g = this.geometry()): void {
    const a = this.editing ?? this.active
    const s = this.input.style
    if (!a) {
      s.cssText = 'left:0;top:0;width:1px;height:1px'
      return
    }
    const fixedCol = a.col < g.fixedCols
    const fixedRow = a.row < g.fixedRows
    let x = g.sideW + this.colAxis.offset(a.col) - (fixedCol ? 0 : this.scrollX)
    let y = g.headH + this.rowAxis.offset(a.row) - (fixedRow ? 0 : this.scrollY)
    const area = this.areaOf(a)
    const w = this.colAxis.offset(area.right + 1) - this.colAxis.offset(area.left)
    const h = this.rowAxis.offset(area.bottom + 1) - this.rowAxis.offset(area.top)
    if (!this.editing) {
      x = clamp(x, 0, Math.max(0, this.size.w - w))
      y = clamp(y, 0, Math.max(0, this.size.h - h))
    }
    const maxW = Math.max(w, this.size.w - x - 4)
    const maxH = Math.max(h, this.size.h - y - 4)
    const box = this.editing
      ? `min-width:${w + 1}px;max-width:${maxW}px;min-height:${h + 1}px;max-height:${maxH}px`
      : `width:${w}px;height:${h}px`
    // 固定領域の下に潜り込むよう、重なり順を場所で変える
    s.cssText = `left:${x - 1}px;top:${y - 1}px;${box};z-index:${fixedCol && fixedRow ? 5 : fixedCol || fixedRow ? 4 : 2}`
    const drop = this.picker?.popup ?? this.calendar
    if (drop && this.editing) {
      const v = this.view.getBoundingClientRect()
      drop.show(v.left + x, v.top + y + h + 2, h + 4)
    }
  }

  /** mode 'type' は文字を打ち始めた編集で、矢印キーで確定して隣へ動ける */
  private beginEdit(mode: 'type' | 'edit'): void {
    const a = this.active
    if (!a || this.editing) return
    const column = this.cols[a.col]
    const custom = column.editor ?? (column.type === 'multiselect' ? this.multiselectEditor : undefined)
    if (custom ? this.isReadOnly(a.row, a.col) : !this.isTypable(a)) return
    if (this.opts.beforeEdit?.(this.context(a.row, a.col)) === false) {
      this.input.value = ''
      return
    }
    this.scrollTo(a.row, a.col)
    if (custom) return this.openEditor(a, custom)
    const value = this.getValue(a.row, column.key)
    const initial = column.type === 'select' ? this.displayText(value, column) : valueToText(value)
    if (column.maxLength === undefined) this.input.removeAttribute('maxlength')
    else this.input.maxLength = column.maxLength
    this.input.classList.toggle('msm-secret', column.type === 'password')
    this.editing = { ...a, mode, initial }
    this.root.classList.add('msm-editing')
    if (mode === 'edit') {
      this.input.value = initial
      this.input.setSelectionRange(initial.length, initial.length)
    }
    this.focus()
    if (column.type === 'select') this.openPicker(column, mode === 'type')
    if (column.type === 'date' && mode === 'edit') {
      this.calendar = new Popup(this.root, () => {})
      this.calendar.el.classList.add('msm-calendar')
      this.updateCalendar()
    }
    this.placeInput()
    this.schedule()
    this.emit('editStart', this.cellEvent(a.row, a.col))
  }

  private customEditor = false

  private multiselectEditor = (host: HTMLElement, ctx: EditorContext): void => {
    const now = Array.isArray(ctx.value) ? ctx.value : isEmpty(ctx.value) ? [] : [ctx.value]
    fillChecks(host, staticOptions(ctx.column), now, (v) => ctx.setValue(v.length ? v : null))
  }

  private openEditor(p: Pos, open: NonNullable<Column['editor']>): void {
    const { x, y, h } = this.screenBox(p)
    const ctx = this.cellEvent(p.row, p.col)
    let cleanup: (() => void) | void
    let committed = false
    let pending: { value: unknown } | null = null
    const popup = this.openPopup(() => {
      this.customEditor = false
      cleanup?.()
      if (pending && !committed) {
        committed = true
        this.change([{ row: p.row, col: p.col, value: pending.value }], 'edit')
      }
      this.emit('editEnd', this.cellEvent(p.row, p.col), committed)
    })
    popup.el.classList.add('msm-editor')
    popup.el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') pending = null
      if (e.key !== 'Enter' || !pending || e.isComposing) return
      e.preventDefault()
      popup.close(true)
      this.advance(1, 0)
    }, true)
    this.customEditor = true
    cleanup = open(popup.el, {
      ...ctx,
      commit: (value) => {
        committed = true
        this.change([{ row: p.row, col: p.col, value }], 'edit')
        popup.close(true)
      },
      setValue: (value) => (pending = { value }),
      cancel: () => {
        pending = null
        popup.close(true)
      },
    })
    popup.show(x, y + h + 2, h + 4)
    this.emit('editStart', ctx)
  }

  private endEdit(): void {
    this.editing = null
    this.root.classList.remove('msm-editing')
    this.picker?.popup.close()
    this.picker = null
    this.calendar?.close()
    this.calendar = null
    this.syncInput()
    this.schedule()
  }

  private cancelEdit(): void {
    const e = this.editing
    if (!e) return
    this.endEdit()
    if (e.row < this.rowCount) this.emit('editEnd', this.cellEvent(e.row, e.col), false)
  }

  /** 編集中の値を、選択範囲のすべてのセルに入れる */
  private commitToAll(picked?: { value: unknown }): void {
    const text = this.input.value
    const { row, col } = this.editing!
    this.endEdit()
    this.change(this.cellsIn(this.getSelection()).map((c) => ({ ...c, value: picked ? picked.value : this.parseText(text, this.cols[c.col]) })), 'edit')
    this.emit('editEnd', this.cellEvent(row, col), true)
  }

  private commitEdit(picked?: { value: unknown }): void {
    const e = this.editing
    if (!e) return
    const text = this.input.value
    this.endEdit()
    if (!picked && text === e.initial) return this.emit('editEnd', this.cellEvent(e.row, e.col), true)
    const column = this.cols[e.col]
    this.change([{ row: e.row, col: e.col, value: picked ? picked.value : this.parseText(text, column) }], 'edit')
    this.emit('editEnd', this.cellEvent(e.row, e.col), true)
  }

  private updateCalendar(): void {
    if (!this.calendar) return
    const value = cellTypes.date.parse(this.input.value, {})
    drawCalendar(this.calendar.el, String(value ?? ''), this.opts.locale, (iso) => {
      this.commitEdit({ value: iso })
      this.focus()
    })
  }

  private openPicker(column: Column, filtered: boolean): void {
    const popup = new Popup(this.root, () => {})
    popup.el.classList.add('msm-options')
    this.picker = { popup, items: [], index: -1, ask: 0 }
    this.updatePicker(column, filtered)
  }

  private updatePicker(column: Column, filtered: boolean): void {
    const p = this.picker
    if (!p) return
    const query = filtered ? this.input.value : ''
    if (typeof column.options !== 'function') {
      const q = query.toLowerCase()
      const all = staticOptions(column)
      return this.showOptions(column, q ? all.filter((o) => o.label.toLowerCase().includes(q)) : all, filtered)
    }
    const load = column.options
    const e = this.editing!
    clearTimeout(p.ask)
    p.items = []
    p.popup.el.replaceChildren(Object.assign(document.createElement('div'), { className: 'msm-wait', textContent: this.t.loading }))
    p.popup.el.hidden = false
    // 打つたびに問い合わせず、手が止まってから 1 回だけ呼ぶ
    const ask = (p.ask = setTimeout(async () => {
      let found: Option[] = []
      try {
        found = (await load(query, this.context(e.row, e.col))).map(toOption)
      } catch (error) {
        reportError(error)
      }
      // 待っている間に打ち直したり閉じたりしていたら、古い結果は捨てる
      if (this.picker === p && p.ask === ask) this.showOptions(column, found, filtered)
    }, filtered ? 200 : 0) as unknown as number)
  }

  private showOptions(column: Column, hits: Option[], filtered: boolean): void {
    const p = this.picker!
    const q = this.input.value
    p.items = hits
    // 自由入力の列では、打った文字をそのまま確定できるよう候補を選んでおかない
    p.index = filtered ? (q && hits.length && column.strict !== false ? 0 : -1) : hits.findIndex((o) => o.label === q)
    p.popup.el.replaceChildren(
      ...hits.map((o, i) => {
        const b = document.createElement('div')
        b.className = 'msm-item'
        b.textContent = o.label || this.t.blank
        b.addEventListener('mousedown', (e) => {
          e.preventDefault()
          e.stopPropagation()
          this.commitEdit(p.items[i])
          this.focus()
        })
        return b
      }),
    )
    p.popup.el.hidden = !hits.length
    this.markPicker()
    this.placeInput()
  }

  private markPicker(): void {
    const p = this.picker
    if (!p) return
    ;[...p.popup.el.children].forEach((el, i) => el.classList.toggle('msm-current', i === p.index))
    p.popup.el.children[p.index]?.scrollIntoView({ block: 'nearest' })
  }

  // ---------------------------------------------------------------- コピー、貼り付け、フィル

  private copy(e: ClipboardEvent, cut: boolean): void {
    const s = this.selections[this.selections.length - 1]
    if (this.editing || !s || !e.clipboardData) return
    e.preventDefault()
    const r = this.rangeOf(s)
    let rows: string[][] = []
    for (let row = r.top; row <= r.bottom; row++) {
      const line: string[] = []
      for (let col = r.left; col <= r.right; col++) line.push(this.copyText(row, col))
      rows.push(line)
    }
    const custom = this.opts.beforeCopy?.(rows, r)
    if (custom === false) return
    if (custom) rows = custom
    e.clipboardData.setData('text/plain', toDelimited(rows))
    const joined = custom ? [] : this.merges.filter((m) => intersects(m, r))
    if (joined.length) {
      const local = joined.map((m) => ({ top: Math.max(0, m.top - r.top), left: Math.max(0, m.left - r.left), bottom: Math.min(r.bottom, m.bottom) - r.top, right: Math.min(r.right, m.right) - r.left }))
      e.clipboardData.setData('text/html', toHtmlTable(rows, local))
    }
    if (cut) {
      this.selections = [s]
      this.clearSelection('cut')
    }
    this.copied = r
    this.copiedFormats = this.model.hasFormats && !custom ? { text: toDelimited(rows), cells: this.formatsIn(r) } : null
    this.schedule()
    this.emit('copy', rows, r, cut)
  }

  private copiedFormats: { text: string; cells: (CellFormat | undefined)[][] } | null = null

  private formatsIn(r: Range): (CellFormat | undefined)[][] {
    return Array.from({ length: r.bottom - r.top + 1 }, (_, i) =>
      this.cols.slice(r.left, r.right + 1).map((c) => this.model.format(this.model.row(r.top + i), c.key)))
  }

  private copyText(row: number, col: number): string {
    const c = this.cols[col]
    const value = this.getValue(row, c.key)
    if (c.type === 'password') return ''
    return c.type === 'select' || c.type === 'multiselect' ? this.displayText(value, c) : valueToText(value)
  }

  private paste(e: ClipboardEvent): void {
    const s = this.selections[this.selections.length - 1]
    if (this.editing || !s) return
    e.preventDefault()
    const text = e.clipboardData?.getData('text/plain') ?? ''
    if (text) this.pasteText(text, e.clipboardData?.getData('text/html'))
  }

  /** タブ区切りテキストを、選択範囲の左上から貼り付ける。html に表があれば、その結合も再現する */
  pasteText(text: string, html = ''): void {
    const s = this.selections[this.selections.length - 1]
    if (!s) return
    const r = this.rangeOf(s)
    let data = parseTsv(text)
    const custom = this.opts.beforePaste?.(data, r)
    if (custom === false || custom?.length === 0) return
    if (custom) data = custom
    const h = data.length
    const w = data.reduce((n, line) => Math.max(n, line.length), 1)
    // 選択範囲がコピー元の整数倍なら、範囲いっぱいに繰り返す
    const across = r.right - r.left + 1
    const down = r.bottom - r.top + 1
    const tile = across % w === 0 && down % h === 0
    const height = tile ? down : h
    const width = Math.min(tile ? across : w, this.colCount - r.left)
    const missing = r.top + height - this.rowCount
    const before: Op[] = missing > 0 && this.opts.allowInsertRow && !this.opts.readOnly
      ? [this.insertOp(this.rowCount, Array.from({ length: missing }, () => this.newRow()))]
      : []
    // 複数セルを貼る場所の結合は、値を落とさないよう貼り付ける側の形に置き換える
    if (!this.model.view && !this.opts.readOnly && this.opts.allowMerge && !(h === 1 && w === 1)) {
      const area = { top: r.top, left: r.left, bottom: r.top + height - 1, right: r.left + width - 1 }
      const total = this.rowCount + (before.length ? missing : 0)
      const pasted: Range[] = []
      for (const m of readHtmlMerges(html, h, w)) {
        for (let y = area.top; y <= area.bottom; y += h) {
          for (let x = area.left; x <= area.right; x += w) pasted.push({ top: y + m.top, left: x + m.left, bottom: y + m.bottom, right: x + m.right })
        }
      }
      const { merges } = this.model
      const kept = merges.filter((m) => !intersects(m, area))
      if (pasted.length || kept.length < merges.length) {
        before.push({ type: 'merge', from: merges, to: cleanMerges([...kept, ...pasted], total, this.colCount) })
      }
    }
    const cells: CellInput[] = []
    for (let i = 0; i < height; i++) {
      const line = data[i % h]
      for (let j = 0; j < width; j++) {
        const cell = line[j % w]
        if (cell === undefined) continue
        const column = this.cols[r.left + j]
        cells.push({ row: r.top + i, col: r.left + j, value: this.parseText(cell, column) })
      }
    }
    // 同じグリッドからのコピーなら、書式も一緒に貼る（コメントは除く）
    const formats = this.copiedFormats?.text === text.replace(/\r?\n/g, '\r\n') && !custom && this.opts.allowFormat ? this.copiedFormats.cells : null
    this.batch(() => {
      this.change(cells, 'paste', before)
      if (!formats) return
      this.changeFormats(cells.map(({ row, col }) => {
        const { comment, ...style } = formats[(row - r.top) % h]?.[(col - r.left) % w] ?? {}
        return { row, col, make: (old) => ({ ...style, ...(old?.comment && { comment: old.comment }) }) }
      }), 'paste')
    })
    this.emit('paste', data, { top: r.top, left: r.left, bottom: Math.min(this.rowCount, r.top + height) - 1, right: r.left + width - 1 })
    const anchor = { row: r.top, col: r.left }
    this.setSelections([{ anchor, active: anchor, head: this.bound({ row: r.top + height - 1, col: r.left + width - 1 }), kind: 'cells' }])
  }

  /** from の値を target まで延ばす。target は from を含み、縦横どちらかにだけ広い */
  private fill(from: Range, target: Range): void {
    const cells: CellInput[] = []
    const vertical = target.top !== from.top || target.bottom !== from.bottom
    const lines = vertical ? [from.left, from.right] : [from.top, from.bottom]
    const [start, end] = vertical ? [from.top, from.bottom] : [from.left, from.right]
    const [first, last] = vertical ? [target.top, target.bottom] : [target.left, target.right]
    const { merges } = this
    const joined = merges.filter((m) => intersects(m, from))
    const before: Op[] = []
    if (joined.length && this.opts.allowMerge) {
      // 結合を含む範囲は、連番にせず結合ごと繰り返す
      const size = end - start + 1
      const kept = merges.filter((m) => !intersects(m, target) || joined.includes(m))
      const copies: Range[] = []
      for (let at = start - Math.floor((start - first) / size) * size; at + size - 1 <= last; at += size) {
        if (at === start) continue
        const d = at - start
        for (const m of joined) {
          copies.push(vertical ? { ...m, top: m.top + d, bottom: m.bottom + d } : { ...m, left: m.left + d, right: m.right + d })
        }
      }
      before.push({ type: 'merge', from: merges, to: cleanMerges([...kept, ...copies], this.rowCount, this.colCount) })
    }
    for (let line = lines[0]; line <= lines[1]; line++) {
      const at = (i: number) => (vertical ? { row: i, col: line } : { row: line, col: i })
      const source: unknown[] = []
      for (let i = start; i <= end; i++) source.push(this.getValue(at(i).row, this.cols[at(i).col].key))
      const type = vertical ? this.cols[line].type : undefined
      const next = createFiller(source, !joined.length && type !== 'select' && type !== 'checkbox')
      for (let i = first; i <= last; i++) {
        if (i < start) cells.push({ ...at(i), value: next(i - start) })
        else if (i > end) cells.push({ ...at(i), value: next(i - end) })
      }
    }
    this.change(cells, 'fill', before)
    const anchor = { row: target.top, col: target.left }
    this.setSelections([{ anchor, active: anchor, head: { row: target.bottom, col: target.right }, kind: 'cells' }])
  }

  /** Ctrl+D / Ctrl+R。先頭の行（列）を選択範囲へ複製する */
  private duplicate(down: boolean): void {
    const s = this.selections[this.selections.length - 1]
    if (!s) return
    const r = this.rangeOf(s)
    const cells: CellInput[] = []
    for (let row = r.top; row <= r.bottom; row++) {
      for (let col = r.left; col <= r.right; col++) {
        if (down ? row === r.top : col === r.left) continue
        cells.push({ row, col, value: this.getValue(down ? r.top : row, this.cols[down ? col : r.left].key) })
      }
    }
    this.change(cells, 'fill')
  }

  /** フィルハンドルのダブルクリック。左隣（なければ右隣）の列のデータが続く所まで延ばす */
  private fillDown(): void {
    const r = this.rangeOf(this.selections[0])
    const has = (row: number, col: number) => col >= 0 && col < this.colCount && !isEmpty(this.getValue(row, this.cols[col].key))
    const side = [r.left - 1, r.right + 1].find((c) => has(r.bottom + 1, c))
    if (side === undefined) return
    let bottom = r.bottom
    while (bottom + 1 < this.rowCount && has(bottom + 1, side)) bottom++
    this.fill(r, { ...r, bottom })
  }

  // ---------------------------------------------------------------- 入力イベント

  private listen(): void {
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
      el.addEventListener(type, fn as EventListener, { signal: this.abort.signal })

    on(this.scroller, 'scroll', () => this.onScroll())
    on(this.view, 'mousedown', (e) => {
      if (e.target === this.input) return
      e.preventDefault()
      this.focus()
    })
    on(this.view, 'pointerdown', (e) => {
      if (e.target === this.input) return
      // 指では押したまま動かすとスクロールになるので、離したときに選ぶ
      if (e.pointerType === 'touch') return
      this.press(e)
    })
    on(this.view, 'click', (e) => {
      if ((e as PointerEvent).pointerType === 'touch' && e.target !== this.input) this.tap(e as PointerEvent)
    })
    on(this.view, 'pointermove', (e) => {
      if (this.endDrag) return
      const hover = this.locate(e)
      this.showTip(hover.inside && !hover.inHead && !hover.inSide && !hover.inFoot && !this.popup ? hover : null)
      const edge = this.edgeAt(e)
      this.view.style.cursor = edge ? (edge.axis === 'col' ? 'col-resize' : 'row-resize') : ''
    })
    on(this.view, 'click', (e) => this.reportClick(e))
    on(this.view, 'pointerleave', () => this.showTip(null))
    on(this.view, 'dblclick', (e) => this.doubleClick(e))
    on(this.view, 'contextmenu', (e) => this.openContextMenu(e))
    on(this.root, 'keydown', (e) => {
      if (e.target === this.input) this.onKey(e)
    })
    on(this.root, 'copy', (e) => e.target === this.input && this.copy(e, false))
    on(this.root, 'cut', (e) => e.target === this.input && this.copy(e, true))
    on(this.root, 'paste', (e) => e.target === this.input && this.paste(e))
    on(this.input, 'compositionstart', () => this.beginEdit('type'))
    on(this.input, 'input', () => {
      if (!this.editing) this.beginEdit('type')
      else if (this.picker) this.updatePicker(this.cols[this.editing.col], true)
      else this.updateCalendar()
    })
    on(this.input, 'focus', () => {
      this.root.classList.add('msm-focus')
      if (!this.active) this.selectOne(0, 0)
      this.emit('focus')
    })
    on(this.input, 'blur', () => {
      this.root.classList.remove('msm-focus')
      this.commitEdit()
      this.emit('blur')
    })
  }

  private reportClick(e: MouseEvent): void {
    if (e.target === this.input || (e.target as HTMLElement).closest('.msm-menu, .msm-handle')) return
    const p = this.locate(e)
    if (p.inSide || p.inFoot || !this.colCount || p.cx >= this.colAxis.total) return
    if (p.inHead) {
      if (p.level >= this.groups[p.col].length && !this.edgeAt(e)) this.emit('headerClick', this.cols[p.col].key, e)
      return
    }
    // ドラッグで範囲を選んだときの click は含めない
    const s = this.selections[this.selections.length - 1]
    const o = this.origin(p)
    if (p.inside && s && this.isSingle(s) && s.active.row === o.row && s.active.col === o.col) this.emit('cellClick', this.cellEvent(o.row, o.col), e)
  }

  private onKey(e: KeyboardEvent): void {
    // 変換中のキーは日本語入力のもの。確定の Enter でセルを確定させない（229 は Safari 向け）
    if (e.isComposing || e.keyCode === 229) return
    if (this.opts.beforeKeyDown?.(e) === false) {
      e.preventDefault()
      return
    }
    const ctrl = isMac ? e.metaKey : e.ctrlKey
    if (this.editing) {
      if (!this.editKey(e, ctrl)) return
    } else if (!this.selectKey(e, ctrl)) return
    e.preventDefault()
    e.stopPropagation()
  }

  /** 処理したら true */
  private editKey(e: KeyboardEvent, ctrl: boolean): boolean {
    const p = this.picker
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    const dir = arrows[e.key]
    if (p && dir?.[0] && p.items.length) {
      p.index = p.index < 0 && dir[0] < 0 ? p.items.length - 1 : (p.index + dir[0] + p.items.length) % p.items.length
      this.markPicker()
      return true
    }
    if (this.calendar && dir?.[0]) {
      this.input.value = addDays(String(cellTypes.date.parse(this.input.value, {}) ?? ''), dir[0])
      this.updateCalendar()
      return true
    }
    switch (e.key) {
      case 'Escape':
        this.cancelEdit()
        return true
      case 'Enter':
        if (ctrl && this.cellsIn(this.getSelection()).length > 1) {
          this.commitToAll(p?.items[p.index])
          return true
        }
        if (e.altKey || ctrl) {
          this.input.setRangeText('\n', this.input.selectionStart, this.input.selectionEnd, 'end')
          return true
        }
        this.commitEdit(p?.items[p.index])
        this.advance(e.shiftKey ? -1 : 1, 0)
        return true
      case 'Tab':
        this.commitEdit(p?.items[p.index])
        this.advance(0, e.shiftKey ? -1 : 1)
        return true
    }
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      this.commitEdit()
      return this.selectKey(e, false)
    }
    if (dir && this.editing?.mode === 'type' && !e.shiftKey && !ctrl) {
      this.commitEdit()
      this.move(dir[0], dir[1], false, false)
      return true
    }
    return false
  }

  private selectKey(e: KeyboardEvent, ctrl: boolean): boolean {
    if (ctrl && !e.altKey) {
      // 行をすべて消して選択がなくなっていても、元に戻せるようにする
      const k = e.key.toLowerCase()
      if (k === 'z' || k === 'y') {
        if (k === 'y' || e.shiftKey) this.redo()
        else this.undo()
        return true
      }
    }
    const a = this.active
    if (!a) return false
    const head = this.selections[this.selections.length - 1].head
    const from = e.shiftKey ? head : a
    const g = this.geometry()
    const page = Math.max(1, Math.floor((this.size.h - g.headH - g.footH - g.frozenH) / this.opts.rowHeight) - 1)
    switch (e.key) {
      case 'ArrowUp': this.move(-1, 0, e.shiftKey, ctrl); return true
      case 'ArrowDown':
        if (e.altKey && e.shiftKey && this.opts.columnMenu) {
          this.scrollTo(a.row, a.col)
          const b = this.screenBox({ row: a.row, col: a.col })
          const v = this.view.getBoundingClientRect()
          this.openColumnMenu(a.col, new DOMRect(b.x, v.top, b.w, g.headH))
        } else if (e.altKey && ['select', 'multiselect', 'date'].includes(this.cols[a.col].type ?? '')) this.beginEdit('edit')
        else this.move(1, 0, e.shiftKey, ctrl)
        return true
      case 'ArrowLeft': this.move(0, -1, e.shiftKey, ctrl); return true
      case 'ArrowRight': this.move(0, 1, e.shiftKey, ctrl); return true
      case 'PageUp': this.go(this.bound({ row: from.row - page, col: from.col }), e.shiftKey); return true
      case 'PageDown': this.go(this.bound({ row: from.row + page, col: from.col }), e.shiftKey); return true
      case 'Home': this.go({ row: ctrl ? 0 : from.row, col: this.visibleCol(0, 1) }, e.shiftKey); return true
      case 'End': this.go({ row: ctrl ? this.rowCount - 1 : from.row, col: this.visibleCol(this.colCount - 1, -1) }, e.shiftKey); return true
      case 'Tab': {
        // 端のセルではブラウザに任せ、キーボードだけでグリッドの外へ出られるようにする
        const area = this.areaOf(a)
        const atEnd = e.shiftKey ? a.row === 0 && a.col === 0 : area.bottom === this.rowCount - 1 && area.right === this.colCount - 1
        if (atEnd && this.isSingle(this.selections[this.selections.length - 1])) return false
        this.advance(0, e.shiftKey ? -1 : 1)
        return true
      }
      case 'Enter':
        if (this.cols[a.col].type === 'checkbox' && this.opts.enterKey === 'edit') this.toggle(a.row, a.col)
        else if (this.opts.enterKey === 'edit' && !this.isReadOnly(a.row, a.col) && !e.shiftKey) this.beginEdit('edit')
        else this.advance(e.shiftKey ? -1 : 1, 0)
        return true
      case 'F2': this.beginEdit('edit'); return true
      case 'Delete':
      case 'Backspace':
        if (ctrl && e.key === 'Backspace') this.scrollTo(a.row, a.col)
        else this.clearSelection('clear'); return true
      case 'Escape':
        if (!this.copied) return false
        this.copied = null
        this.schedule()
        return true
      case ' ': {
        const r = this.rangeOf(this.selections[this.selections.length - 1])
        if (e.ctrlKey && e.shiftKey) this.selectAll()
        else if (e.ctrlKey) this.setSelections([this.colsSelection(r.left, r.right)])
        else if (e.shiftKey) this.setSelections([this.rowsSelection(r.top, r.bottom)])
        else if (this.cols[a.col].type === 'checkbox') this.toggle(a.row, a.col)
        else return false
        return true
      }
      case 'F10':
      case 'ContextMenu': {
        if (e.key === 'F10' && !e.shiftKey) return false
        this.scrollTo(a.row, a.col)
        const b = this.screenBox(a)
        this.showContextMenu(b.x + 8, b.y + b.h, true)
        return true
      }
    }
    if (ctrl && e.altKey && e.code === 'KeyM') {
      this.openComment()
      return true
    }
    if (!ctrl || e.altKey) return false
    // 日本語配列では Shift+; が +
    if (e.key === '+' || e.key === '-') return this.resizeTable(e.key === '+')
    switch (e.key.toLowerCase()) {
      case 'a': this.selectAll(); return true
      case 'b':
      case 'i':
      case 'u':
        if (!this.opts.allowFormat || this.opts.readOnly) return false
        this.toggleFormat(e.key.toLowerCase() === 'b' ? 'bold' : e.key.toLowerCase() === 'i' ? 'italic' : 'underline')
        return true
      case 'd': this.duplicate(true); return true
      case 'f':
        if (!this.opts.search) return false
        this.openSearch()
        return true
      case 'm':
        if (!this.opts.allowMerge) return false
        this.toggleMerge()
        return true
      case 'r':
        // 1列だけのときは、再読み込みの Ctrl+R を奪わない
        if (this.rangeOf(this.selections[this.selections.length - 1]).left === this.rangeOf(this.selections[this.selections.length - 1]).right) return false
        this.duplicate(false)
        return true
    }
    return false
  }

  private locate(e: { clientX: number; clientY: number }) {
    const v = this.view.getBoundingClientRect()
    const g = this.geometry()
    const x = e.clientX - v.left - g.sideW
    const y = e.clientY - v.top - g.headH
    const cx = x < g.frozenW ? Math.max(0, x) : x + this.scrollX
    const cy = y < g.frozenH ? Math.max(0, y) : y + this.scrollY
    return {
      x, y, cx, cy,
      row: this.rowAxis.indexAt(cy),
      col: this.colAxis.indexAt(cx),
      inHead: y < 0,
      level: Math.floor((y + g.headH) / this.headAxis.base),
      inFoot: g.footH > 0 && y >= Math.min(this.size.h - g.headH - g.footH, this.rowAxis.total),
      inSide: x < 0,
      inside: this.rowCount > 0 && this.colCount > 0 && cx < this.colAxis.total && cy < this.rowAxis.total,
    }
  }

  /** 見出しの境目にいれば、大きさを変える対象を返す */
  private edgeAt(e: MouseEvent): { axis: 'col' | 'row'; index: number } | null {
    const p = this.locate(e)
    if (p.inHead === p.inSide || p.inFoot) return null
    const axis = p.inHead ? this.colAxis : this.rowAxis
    const i = p.inHead ? p.col : p.row
    const at = p.inHead ? p.cx : p.cy
    if (!axis.count) return null
    const name = p.inHead ? 'col' : 'row'
    if (Math.abs(axis.offset(i + 1) - at) <= RESIZE_ZONE) return { axis: name, index: i }
    if (i > 0 && at - axis.offset(i) <= RESIZE_ZONE) return { axis: name, index: p.inHead ? this.visibleCol(i - 1, -1) : i - 1 }
    return null
  }

  private press(e: PointerEvent): void {
    const target = e.target as HTMLElement
    const p = this.locate(e)
    const menu = target.closest<HTMLElement>('.msm-menu')
    if (e.button === 0 && menu) return this.openColumnMenu(p.col, menu.getBoundingClientRect())
    this.commitEdit()
    if (e.button === 0) {
      const edge = this.edgeAt(e)
      if (edge) return this.dragResize(e, edge.axis, edge.index)
      if (target.classList.contains('msm-handle')) return this.dragFill()
    }
    if (!this.rowCount || !this.colCount || p.inFoot) return
    if (e.button === 2) {
      const inside = this.selections.some((s) => {
        const r = this.rangeOf(s)
        return p.inHead ? s.kind === 'cols' && p.col >= r.left && p.col <= r.right
          : p.inSide ? s.kind === 'rows' && p.row >= r.top && p.row <= r.bottom
          : covers(r, p.row, p.col)
      })
      if (inside) return
    } else if (e.button !== 0) return
    if (p.inHead && p.inSide) return this.selectAll()
    if (!p.inside) return

    if (p.inHead && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && this.opts.allowColumnLayout) {
      const s = this.selections.find((x) => x.kind === 'cols' && covers(this.rangeOf(x), 0, p.col))
      if (s) return this.dragColumns(this.rangeOf(s), p.col)
    }
    const group = p.inHead && p.level < this.groups[p.col].length
      ? this.headSpans.find((r) => covers(r, p.level, p.col))
      : undefined
    if (group) {
      this.setSelections([this.colsSelection(group.left, group.right)])
      return
    }

    const kind = p.inHead ? 'cols' : p.inSide ? 'rows' : 'cells'
    const make = (from: Pos, to: Pos): Selection =>
      kind === 'cols' ? this.colsSelection(from.col, to.col)
        : kind === 'rows' ? this.rowsSelection(from.row, to.row)
        : { anchor: from, active: from, head: to, kind }
    const last = this.selections[this.selections.length - 1]
    const add = isMac ? e.metaKey : e.ctrlKey
    const from = e.shiftKey && last ? last.anchor : { row: p.row, col: p.col }
    const rest = add || (e.shiftKey && last) ? (e.shiftKey ? this.selections.slice(0, -1) : this.selections) : []
    this.setSelections([...rest, make(from, p)])
    if (e.button === 2) return
    if (target.closest('.msm-check') && !e.shiftKey && !add) {
      const o = this.origin(p)
      if (!this.isReadOnly(o.row, o.col)) return this.toggle(o.row, o.col)
    }

    this.drag((m) => {
      const to = this.locate(m)
      const head = make(from, { row: to.row, col: to.col })
      const now = this.selections[this.selections.length - 1].head
      if (head.head.row !== now.row || head.head.col !== now.col) this.setSelections([...rest, head])
    }, { x: kind !== 'rows', y: kind !== 'cols' })
  }

  private tap(e: PointerEvent): void {
    const hit = this.locate(e)
    const p = hit.inHead || hit.inSide || !hit.inside ? hit : { ...hit, ...this.origin(hit) }
    const menu = (e.target as HTMLElement).closest<HTMLElement>('.msm-menu')
    if (menu) return this.openColumnMenu(p.col, menu.getBoundingClientRect())
    if (!p.inside || p.inFoot) return
    const a = this.active
    this.commitEdit()
    if (p.inHead) return this.setSelections([this.colsSelection(p.col, p.col)])
    if (p.inSide) return this.setSelections([this.rowsSelection(p.row, p.row)])
    if ((e.target as HTMLElement).closest('.msm-check') && !this.isReadOnly(p.row, p.col)) {
      this.selectOne(p.row, p.col)
      return this.toggle(p.row, p.col)
    }
    // 選択済みのセルをもう一度触ると編集に入る
    if (a?.row === p.row && a.col === p.col) this.beginEdit('edit')
    else this.selectOne(p.row, p.col)
  }

  private doubleClick(e: MouseEvent): void {
    if (e.target === this.input) return
    const target = e.target as HTMLElement
    if (target.classList.contains('msm-handle')) return this.fillDown()
    if (target.closest('.msm-menu')) return
    const edge = this.edgeAt(e)
    if (edge) {
      if (edge.axis === 'col') this.autoWidth(edge.index)
      else {
        this.model.heights.delete(this.model.source(edge.index))
        this.layout()
      }
      return
    }
    const p = this.locate(e)
    if (p.inHead && !p.inSide && this.colCount && p.cx < this.colAxis.total && p.level >= this.groups[p.col].length) return this.startRename(p.col)
    if (!p.inside || p.inHead || p.inSide || p.inFoot) return
    const o = this.origin(p)
    this.emit('cellDoubleClick', this.cellEvent(o.row, o.col), e)
    this.beginEdit('edit')
  }

  /** ドラッグ中の動きを追う。端を越えたら自動でスクロールする */
  private drag(move: (e: PointerEvent) => void, scroll: { x: boolean; y: boolean }, done?: () => void, cancel?: () => void): void {
    this.endDrag?.()
    const abort = new AbortController()
    let last: PointerEvent | null = null
    let timer = 0
    const tick = () => {
      timer = 0
      if (!last) return
      const v = this.view.getBoundingClientRect()
      const g = this.geometry()
      const past = (at: number, min: number, max: number) => (at < min ? at - min : at > max ? at - max : 0)
      const dx = scroll.x ? past(last.clientX, v.left + g.sideW, v.left + this.size.w) : 0
      const dy = scroll.y ? past(last.clientY, v.top + g.headH, v.top + this.size.h - g.footH) : 0
      if (dx || dy) {
        this.moveX(this.scrollX + clamp(dx, -60, 60))
        this.moveY(this.scrollY + clamp(dy, -60, 60))
        this.render()
        timer = requestAnimationFrame(tick)
      }
      move(last)
    }
    const stop = () => {
      abort.abort()
      cancelAnimationFrame(timer)
      this.endDrag = null
    }
    this.endDrag = stop
    const { signal } = abort
    document.addEventListener('pointermove', (e) => {
      last = e
      timer ||= requestAnimationFrame(tick)
    }, { signal })
    document.addEventListener('pointerup', (e) => {
      if (last) move(e)
      stop()
      done?.()
    }, { signal })
    document.addEventListener('pointercancel', () => {
      stop()
      cancel?.()
      this.fillTarget = null
      this.schedule()
    }, { signal })
  }

  /** 選択済みの列見出しをつかんで動かす。動かさずに離したら、その列だけを選び直す */
  private dragColumns(r: Range, pressed: number): void {
    let target = -1
    const line = document.createElement('div')
    line.className = 'msm-drop'
    this.view.append(line)
    this.view.style.cursor = 'grabbing'
    const finish = () => {
      line.remove()
      this.view.style.cursor = ''
    }
    this.drag((e) => {
      const p = this.locate(e)
      const c = p.col
      target = p.cx - this.colAxis.offset(c) > this.colAxis.size(c) / 2 ? c + 1 : c
      const g = this.geometry()
      line.hidden = target >= r.left && target <= r.right + 1
      const x = g.sideW + this.colAxis.offset(target) - (target < g.fixedCols || p.x < g.frozenW ? 0 : this.scrollX)
      line.style.left = `${clamp(x - 1, g.sideW, this.size.w - 2)}px`
    }, { x: true, y: false }, () => {
      finish()
      if (target < 0) return this.setSelections([this.colsSelection(pressed, pressed)])
      const n = r.right - r.left + 1
      if (!this.moveColumns(r.left, n, target)) return
      const at = target > r.left ? target - n : target
      this.setSelections([this.colsSelection(at, at + n - 1)])
    }, finish)
  }

  private dragFill(): void {
    const from = this.rangeOf(this.selections[0])
    this.drag((e) => {
      const p = this.locate(e)
      const dy = p.row > from.bottom ? p.row - from.bottom : Math.min(0, p.row - from.top)
      const dx = p.col > from.right ? p.col - from.right : Math.min(0, p.col - from.left)
      // 縦横のうち、マス目で遠くまで動いた方向にだけ延ばす
      this.fillTarget = !dx && !dy ? null
        : Math.abs(dy) >= Math.abs(dx)
          ? { ...from, top: Math.min(from.top, p.row), bottom: Math.max(from.bottom, p.row) }
          : { ...from, left: Math.min(from.left, p.col), right: Math.max(from.right, p.col) }
      this.schedule()
    }, { x: true, y: true }, () => {
      const target = this.fillTarget
      this.fillTarget = null
      if (target) this.fill(from, target)
      this.schedule()
    })
  }

  private dragResize(e: PointerEvent, axis: 'col' | 'row', index: number): void {
    const start = axis === 'col' ? e.clientX : e.clientY
    const size = (axis === 'col' ? this.colAxis : this.rowAxis).size(index)
    this.drag((m) => {
      const next = Math.round(size + (axis === 'col' ? m.clientX : m.clientY) - start)
      if (axis === 'row') this.model.heights.set(this.model.source(index), Math.max(18, next))
      else {
        // 選択中の列の境目を動かしたら、選択した列をまとめて同じ幅にする
        const together = this.selections.filter((s) => s.kind === 'cols').map((s) => this.rangeOf(s))
        const cols = together.some((r) => index >= r.left && index <= r.right)
          ? together.flatMap((r) => Array.from({ length: r.right - r.left + 1 }, (_, i) => r.left + i))
          : [index]
        for (const c of cols) this.widths.set(this.cols[c].key, Math.max(30, next))
      }
      this.layout()
    }, { x: false, y: false }, () => axis === 'col' && this.emit('columnsChange', this.getColumnState()))
  }

  /** 見えている行の中身に合わせて列幅を決める */
  private autoWidth(col: number): void {
    const ctx = document.createElement('canvas').getContext('2d')!
    const font = getComputedStyle(this.view)
    ctx.font = `${font.fontSize} ${font.fontFamily}`
    const column = this.cols[col]
    const first = this.rowAxis.indexAt(this.scrollY)
    const last = Math.min(this.rowCount, first + 200)
    let w = ctx.measureText(this.titleOf(col)).width + 44
    for (let r = first; r < last; r++) {
      const area = this.areaOf({ row: r, col })
      if (area.left !== area.right) continue
      const text = this.displayText(this.getValue(r, column.key), column)
      for (const line of text.split('\n')) w = Math.max(w, ctx.measureText(line).width + (column.type === 'select' ? 34 : 18))
    }
    this.widths.set(column.key, Math.ceil(clamp(w, 40, 600)))
    this.columnsChanged()
  }

  // ---------------------------------------------------------------- メニュー

  private openPopup(closed?: () => void): Popup {
    this.popup?.close()
    const popup = new Popup(this.root, (byKeyboard) => {
      this.popup = null
      closed?.()
      if (byKeyboard) this.focus()
    })
    this.popup = popup
    return popup
  }

  private openContextMenu(e: MouseEvent): void {
    if (!this.opts.contextMenu || e.target === this.input) return
    e.preventDefault()
    this.showContextMenu(e.clientX, e.clientY)
  }

  private showContextMenu(x: number, y: number, byKeyboard = false): void {
    if (!this.opts.contextMenu || (!this.selections.length && this.rowCount)) return
    this.showTip(null)
    const { t } = this
    const key = isMac ? '⌘' : 'Ctrl+'
    const { kind } = this.selections[this.selections.length - 1] ?? { kind: 'rows' }
    const none = !this.selections.length
    const o = this.opts
    const locked = o.readOnly
    const exec = (name: 'copy' | 'cut') => () => {
      this.focus()
      document.execCommand(name)
    }
    const items: (MenuItem | null)[] = [
      { id: 'undo', label: t.undo, hint: `${key}Z`, disabled: !this.undoStack.length, run: () => this.undo() },
      { id: 'redo', label: t.redo, hint: isMac ? '⇧⌘Z' : 'Ctrl+Y', disabled: !this.redoStack.length, run: () => this.redo() },
      null,
      { id: 'cut', label: t.cut, hint: `${key}X`, disabled: locked || none, run: exec('cut') },
      { id: 'copy', label: t.copy, hint: `${key}C`, disabled: none, run: exec('copy') },
      { id: 'clear', label: t.clear, hint: 'Delete', disabled: locked || none, run: () => this.clearSelection('clear') },
    ]
    if (!locked && kind !== 'cols' && (o.allowInsertRow || o.allowRemoveRow)) {
      items.push(null)
      if (o.allowInsertRow) {
        items.push({ id: 'insertAbove', label: t.insertAbove, run: () => this.insertBesideRows(false) }, { id: 'insertBelow', label: t.insertBelow, run: () => this.insertBesideRows(true) })
      }
      if (o.allowRemoveRow) {
        items.push({ id: 'removeRows', label: t.removeRows, hint: kind === 'rows' ? `${key}-` : '', disabled: none, run: () => this.removeVisual(this.selectedRows(), 'edit') })
      }
    }
    if (!locked && !none && kind !== 'rows' && (o.allowInsertColumn || o.allowRemoveColumn)) {
      items.push(null)
      if (o.allowInsertColumn) {
        items.push({ id: 'insertLeft', label: t.insertLeft, run: () => this.insertBesideCols(false) }, { id: 'insertRight', label: t.insertRight, run: () => this.insertBesideCols(true) })
      }
      if (o.allowRemoveColumn) {
        items.push({ id: 'removeColumns', label: t.removeCols, hint: kind === 'cols' ? `${key}-` : '', disabled: !this.canRemoveCols, run: () => this.dropColumns(this.selectedCols(), 'edit') })
      }
    }
    if (!locked && !none && o.allowMerge) {
      const r = this.rangeOf(this.selections[this.selections.length - 1])
      const off = !!this.model.view || this.selections.length > 1
      items.push(null,
        { id: 'merge', label: t.merge, hint: `${key}M`, disabled: off || isOneCell(r) || this.merges.some((m) => sameRange(m, r)), run: () => this.merge(r) },
        { id: 'unmerge', label: t.unmerge, disabled: off || !this.merges.some((m) => intersects(m, r)), run: () => this.unmerge(r) })
    }
    if (!locked && !none && o.allowFormat) items.push(null, ...this.formatItems())
    const at = this.active
    if (!locked && at && o.allowComment) {
      const has = !!this.getFormat(at.row, this.cols[at.col].key).comment
      items.push(null, { id: 'comment', label: has ? t.editComment : t.comment, hint: isMac ? '⌥⌘M' : 'Ctrl+Alt+M', run: () => this.openComment() })
      if (has) items.push({ id: 'removeComment', label: t.removeComment, run: () => this.changeFormats(this.cellsIn(this.getSelection()).map((c) => ({ ...c, make: (f) => ({ ...f, comment: undefined }) })), 'edit') })
    }
    const custom = typeof o.contextMenu === 'function' ? o.contextMenu(items, this.getActiveCell()) : items
    if (!custom.length) return
    const popup = this.openPopup()
    fillMenu(popup, custom)
    popup.show(x, y)
    if (byKeyboard) popup.el.querySelector<HTMLElement>('.msm-item:enabled')?.focus()
  }

  private formatItems(): MenuItem[] {
    const { t } = this
    const key = isMac ? '⌘' : 'Ctrl+'
    const now = this.active ? this.getFormat(this.active.row, this.cols[this.active.col].key) : {}
    const set = (f: CellFormat) => () => this.setFormat(f, undefined, 'edit')
    const c = t.colors
    const none = { value: undefined, label: t.none }
    const palette = (all: [string, string][]) => [none, ...all.map(([value, label]) => ({ value, label }))]
    return [
      {
        id: 'format', label: t.format, items: [
          { id: 'bold', label: t.bold, hint: `${key}B`, checked: now.bold, run: () => this.toggleFormat('bold') },
          { id: 'italic', label: t.italic, hint: `${key}I`, checked: now.italic, run: () => this.toggleFormat('italic') },
          { id: 'underline', label: t.underline, hint: `${key}U`, checked: now.underline, run: () => this.toggleFormat('underline') },
          { id: 'readOnly', label: t.lockCells, checked: now.readOnly, run: () => this.toggleFormat('readOnly') },
          { id: 'clearFormat', label: t.clearFormat, run: () => this.clearFormat() },
        ],
      },
      {
        id: 'align', label: t.align, items: [
          ...(['left', 'center', 'right'] as const).map((v) => ({ id: v, label: t[v], checked: now.align === v, run: set({ align: v }) })),
          null,
          ...(['top', 'middle', 'bottom'] as const).map((v) => ({ id: v, label: t[v], checked: now.valign === v, run: set({ valign: v }) })),
        ],
      },
      { id: 'color', label: t.color, items: [{ label: t.color, colors: palette([['#d32f2f', c.red], ['#c25e00', c.orange], ['#2e7d32', c.green], ['#1a5fd0', c.blue], ['#7b1fa2', c.purple], ['#757575', c.gray]]), run: (v) => set({ color: v })() }] },
      { id: 'background', label: t.background, items: [{ label: t.background, colors: palette([['#f8c9c4', c.red], ['#ffd8a8', c.orange], ['#fff1a8', c.yellow], ['#cdebc5', c.green], ['#c9defb', c.blue], ['#e3d0f5', c.purple], ['#dfe2e6', c.gray]]), run: (v) => set({ background: v })() }] },
      {
        id: 'border', label: t.border, items: [
          { id: 'borderOuter', label: t.borderOuter, run: () => this.setBorder('outer') },
          { id: 'borderAll', label: t.borderAll, run: () => this.setBorder('all', '1px solid currentColor') },
          { id: 'borderBottom', label: t.borderBottom, run: () => this.setBorder('bottom') },
          { id: 'borderNone', label: t.none, run: () => this.setBorder('none') },
        ],
      },
    ]
  }

  private openColumnMenu(col: number, box: DOMRect): void {
    this.commitEdit()
    const { t } = this
    const column = this.cols[col]
    const { key } = column
    const mine = this.sorts.find((s) => s.key === key)
    const order = mine?.order ?? null
    const others = this.sorts.filter((s) => s.key !== key)
    const whole = this.selections.find((s) => s.kind === 'cols' && covers(this.rangeOf(s), 0, col))
    const span = whole ? this.rangeOf(whole) : { left: col, right: col }
    const selected = this.cols.slice(span.left, span.right + 1).map((c) => c.key)
    const popup = this.openPopup()
    popup.el.classList.add('msm-filter')
    const items: (MenuItem | null)[] = [
      { id: 'sortAsc', label: t.sortAsc, checked: order === 'asc', run: () => this.setSort({ key, order: 'asc' }) },
      { id: 'sortDesc', label: t.sortDesc, checked: order === 'desc', run: () => this.setSort({ key, order: 'desc' }) },
      ...(others.length ? [
        { id: 'thenAsc', label: t.thenAsc, run: () => this.setSort([...others, { key, order: 'asc' }]) },
        { id: 'thenDesc', label: t.thenDesc, run: () => this.setSort([...others, { key, order: 'desc' }]) },
      ] : []),
      { id: 'sortNone', label: t.sortNone, disabled: !order, run: () => this.setSort(others.length ? others : null) },
      null,
      ...(this.opts.allowColumnLayout ? [
        ...(this.opts.readOnly || column.readOnly || !this.opts.allowRenameColumn ? [] : [{ id: 'rename', label: t.rename, run: () => this.startRename(col) }]),
        { id: 'hide', label: t.hide, run: () => this.hideColumns(selected) },
        ...(this.hidden.size ? [{ id: 'showHidden', label: t.showHidden, hint: String(this.hidden.size), run: () => this.showColumns() }] : []),
        ...(this.opts.fixedCols === col + 1 ? [] : [{ id: 'freeze', label: t.freeze, run: () => this.freezeColumns(col + 1) }]),
        ...(this.opts.fixedCols ? [{ id: 'unfreeze', label: t.unfreeze, run: () => this.freezeColumns(0) }] : []),
        null,
      ] : []),
    ]
    fillMenu(popup, typeof this.opts.columnMenu === 'function' ? this.opts.columnMenu(items, key) : items)
    const values = new Set<string>()
    for (const r of this.model.rows) values.add(this.displayText(readCell(r, key), column))
    const sorted = [...values].sort(new Intl.Collator(this.opts.locale, { numeric: true }).compare)
    const current = this.filters.get(key)
    const part = current?.contains?.toLowerCase()
    const checked = new Set(sorted.filter((v) => (!current?.values || current.values.includes(v)) && (!part || v.toLowerCase().includes(part))))
    const [condition] = current?.conditions ?? []
    fillFilter(popup, t, sorted, checked, operatorsFor(column), condition, (picked, c) =>
      this.setFilter(key, picked || c ? { ...(picked && { values: picked }), ...(c && { conditions: [c] }) } : null))
    popup.show(box.left, box.bottom + 2, box.height + 4)
  }
}

function icon(name: 'up' | 'down' | 'menu' | 'filter', className = ''): SVGElement {
  const paths = { up: 'M8 13V3M4 7l4-4 4 4', down: 'M8 3v10M4 9l4 4 4-4', menu: 'M4 6l4 4 4-4', filter: 'M2 3h12L9.5 8.5V13l-3-1.5v-3z' }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('class', `msm-icon ${className}`)
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}

function applyFormat(el: HTMLElement, f: CellFormat): void {
  const s = el.style
  if (f.bold) s.fontWeight = '700'
  if (f.italic) s.fontStyle = 'italic'
  if (f.underline) s.textDecoration = 'underline'
  if (f.background) {
    s.background = f.background
    // 背景は明るい色が前提なので、暗いテーマでも文字を読めるようにする
    s.color = '#1b1e24'
  }
  if (f.color) s.color = f.color
  if (f.valign) s.alignContent = f.valign === 'top' ? 'start' : f.valign === 'bottom' ? 'end' : 'center'
  if (f.border?.top) s.borderTop = f.border.top
  if (f.border?.right) s.borderRight = f.border.right
  if (f.border?.bottom) s.borderBottom = f.border.bottom
  if (f.border?.left) s.borderLeft = f.border.left
}

/** 0 → A、26 → AA */
function columnName(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}
