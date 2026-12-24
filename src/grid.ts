import { addDays, drawCalendar } from './calendar'
import { Axis } from './axis'
import { canFormat, cellTypes, formatValue, isEmpty, isNumbers, parseNumber, safeUrl, sameValue, staticOptions, toOption, valueToText } from './cellTypes'
import { choicesFrom, convertValue, formatFits, hasChoices, readChoices, typeOf, USER_TYPES, withType, type OwnType } from './columnType'
import { parseTsv, toDelimited } from './clipboard'
import { compileCondition, operatorsFor } from './conditions'
import { createFiller } from './fill'
import { FindBar } from './findBar'
import { FormulaBar, type BarContent } from './formulaBar'
import { arrangeGroups, groupId, type Extra } from './grouping'
import { columnName, FormulaEngine, fromSerial, isFormula, mapSpan, rewriteRefs, shiftFormula } from './formula'
import { columnsFrom, jsonText, listColumns, listOf } from './json'
import { languageOf, type Labels, type Language } from './labels'
import { cleanMerges, covers, expand, intersects, isOneCell, readHtmlMerges, sameRange, shiftMergeColumns, shiftMerges, toHtmlTable } from './merges'
import { currencyCode, currencyOf, dateChoices, dateCode, dateTimeChoices, fixDecimals, formatCode, isDateCode, isGroupedCode, isPercentCode, numberCode, stepDecimals, timeChoices, toggleGrouping, toSerial } from './numberFormat'
import { Pager } from './pager'
import { Pane, type Band, type Span } from './pane'
import { fillChecks, fillFilter, fillMenu, fillNote, fillPrompt, Popup } from './popup'
import { BlockLoader } from './remote'
import { canWrite, copyRow, invert, movedTo, PENDING, readCell, writeCell, RowModel, type Op, type RowItem } from './rowModel'
import { same } from './same'
import { SidePanel, type PanelName } from './sidePanel'
import { StatusBar } from './statusBar'
import { summarize } from './summary'
import { Toolbar, TOOLBAR_ITEMS, type ToolState } from './toolbar'
import { arrangeTree, type TreeInfo } from './tree'
import { barOptions, barScale, drawBar, drawIcon, drawLine, FONT_SIZE, heatOptions, heatScale, iconOptions, inkOn, paintHeat, rgbOf } from './visuals'
import type {
  CellContext, CellEvent, CellFormat, CellMeta, Change, ChangeSource, Column, ColumnLook, ColumnState, ColumnType, ColumnTypeState, CsvOptions, DataChanges, DetailOptions, DetailRows, EditorContext, Filter, FormattedCell, GridEvents, GridOptions, GridState, HeatmapOptions, GroupInfo, HeaderStyle, LineStyle, RowsSync, SelectionStats, InvalidCell, Key, MenuItem, Option, PageState, Range, Row, Sort, ToolbarItem,
} from './types'

interface Pos {
  row: number
  col: number
}
/** anchor is the corner where the selection started, head is the corner that moves, and active is the cell that takes input */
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
/** lettered marks columns whose headers are named A, B, C... by position. first holds the settings that a format chosen by the user replaced, and own those that another type replaced */
type FullColumn = Column & { key: Key; title: string; lettered?: boolean; own?: OwnType; first?: Pick<Column, 'format' | 'formatter' | 'heatmap' | 'bar' | 'icons'> }

/** A list in a detail, shown as a grid. follow takes over a value that changed elsewhere, such as by undo. It returns false if the list has to be opened again */
interface DetailList {
  /** Heading and grid */
  el: HTMLElement
  box: HTMLElement
  grid: Grid
  follow: () => boolean
}

/** The parts of detail that decide which list is shown, and in which columns */
const listSettings = (d: GridOptions['detail']) => (!d ? [] : d.render ? ['own'] : [undefined, d.rows])

/** Options that the lists in a detail take over from their grid */
const LIST_OPTIONS = ['readOnly', 'theme', 'locale', 'labels', 'currency', 'gridLines', 'stripes', 'headerStyle', 'cellPadding', 'rowHeight', 'enterKey', 'allowInvalid', 'allowInsertRow', 'allowRemoveRow', 'allowRowLayout'] as const satisfies (keyof GridOptions)[]

/** The lists of a detail in their long form */
const listsOf = (d: DetailOptions | undefined): DetailRows[] =>
  !d || d.render || d.rows === undefined ? [] : (Array.isArray(d.rows) ? d.rows : [d.rows]).map((x) => (typeof x === 'object' ? x : { key: x }))

type ColorName = keyof Labels['colors']

const COLS = 1 << 14

const defaults = {
  colHeaders: true,
  rowHeaders: true as NonNullable<GridOptions['rowHeaders']>,
  rowHeight: 28,
  colWidth: 'auto' as NonNullable<GridOptions['colWidth']>,
  headerHeight: 30,
  stripes: false as boolean | string,
  fixedRows: 0,
  fixedCols: 0,
  fixedRowsBottom: 0,
  fixedColsEnd: 0,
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
  allowColumnType: true as NonNullable<GridOptions['allowColumnType']>,
  allowMerge: true,
  allowColumnLayout: true,
  allowRowLayout: true,
  allowMoveCells: true,
  fillHandle: true as NonNullable<GridOptions['fillHandle']>,
  touchBar: true,
  selectionMode: 'multiple' as 'single' | 'range' | 'multiple',
  outsideClickDeselects: false,
  rowCheck: false,
  autoRowHeight: true,
  remoteData: false,
  loading: false as boolean | string,
  foldGroups: false,
  flashChanges: false,
  sidePanel: false as NonNullable<GridOptions['sidePanel']>,
  statusBar: false as NonNullable<GridOptions['statusBar']>,
  toolbar: true as NonNullable<GridOptions['toolbar']>,
  formulaBar: true,
  groupBy: [] as Key[],
  groupFooter: false,
  groupCollapsed: false,
  allowGrouping: true,
  formulas: false,
  pagination: false as NonNullable<GridOptions['pagination']>,
  minSpareRows: 0,
  minRows: 0,
  maxRows: Infinity,
  maxCols: COLS - 1,
  search: true,
  allowInvalid: true,
  enterKey: 'edit' as 'edit' | 'move',
  theme: 'light' as 'light' | 'dark' | 'auto',
  locale: 'auto' as string,
}

/** Browsers limit the height of an element, so beyond this the scroll distance is scaled down */
const MAX_SCROLL = 15_000_000
/** CSS coordinates lose precision as they grow, so the origin is shifted in steps of this size */
const ORIGIN_STEP = 100_000
/** Width by which an icon pushes the text. Must match rg-marked in style.css */
const MARK = 20
/** Font sizes listed in the menu */
const FONT_SIZES = [8, 10, 11, 12, 14, 18, 24, 36]
/** Width of columns that have nothing to measure */
const COL_WIDTH = 110
/** Limits of automatic widths */
const AUTO_MIN = 50
const AUTO_MAX = 400
const AUTO_WRAP = 300
/** Rows measured for each column, and cells measured in all */
const SAMPLE_ROWS = 500
const SAMPLE_CELLS = 40_000
/** Settings in ColumnLook */
const LOOKS = ['format', 'heatmap', 'bar', 'icons']
/** Colors to choose from for heatmaps, from low to high */
const SCALES: [ColorName[], [string, string] | [string, string, string]][] = [
  [['green'], ['#ffffff', '#63be7b']], [['blue'], ['#ffffff', '#5a8ac6']], [['orange'], ['#ffffff', '#ffa94d']],
  [['green', 'yellow', 'red'], ['#63be7b', '#ffeb84', '#f8696b']], [['red', 'yellow', 'green'], ['#f8696b', '#ffeb84', '#63be7b']], [['blue', 'gray', 'red'], ['#5a8ac6', '#fcfcff', '#f8696b']],
]
/** Lines to choose from in the menu, as CSS */
const LINES = { thin: '1px solid', medium: '2px solid', thick: '3px solid', dashed: '1px dashed', dotted: '1px dotted', double: '3px double' } as const
const HISTORY_LIMIT = 200
/** Space around the lists in a detail, with the line below it, and between two of them. Heights of a heading. Must match rg-sublist in style.css */
const LIST_SPACE = 23
const LIST_GAP = 10
const LIST_TITLE = 24
const RESIZE_ZONE = 5
const BORDER_ZONE = 3
const EDGE_ZONE = 28
const FIND_LIMIT = 10_000
/** Lower grids leave out the toolbar and formula bar, which would hide the rows */
const BARS_MIN = 240
const isMac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform)

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
const boxOf = (s: Selection): Range => ({
  top: Math.min(s.anchor.row, s.head.row),
  bottom: Math.max(s.anchor.row, s.head.row),
  left: Math.min(s.anchor.col, s.head.col),
  right: Math.max(s.anchor.col, s.head.col),
})
const NO_MERGES: Range[] = []

const ROW_BANDS = ['head', 'top', 'main', 'bottom', 'foot'] as const
const COL_BANDS = ['side', 'left', 'main', 'right'] as const
type RowBand = (typeof ROW_BANDS)[number]
type ColBand = (typeof COL_BANDS)[number]

export class Grid {
  private opts: GridOptions & typeof defaults
  private cols: FullColumn[] = []
  /** Widths set by hand */
  private widths = new Map<Key, number>()
  /** Widths measured from the content. blankWidths are the ones that had no values to measure yet */
  private autoWidths = new Map<Key, number>()
  private blankWidths = new Set<Key>()
  /** Whether the width of each column is automatic, and widths found too narrow while drawing */
  private autoCols: boolean[] = []
  private grown = new Map<number, number>()
  /** Height of rows with one line of normal text */
  private rowBase = defaults.rowHeight
  private lineWidth = 1
  private pad: { x: number; y: number | null } = { x: 8, y: null }
  /** Screen rows that are hidden, in order. Skipped when coloring every other row */
  private gaps: number[] = []
  private hidden = new Set<Key>()
  /** Group names of each column, from the top level */
  private groups: string[][] = []
  /** Header cells joined into one */
  private headSpans: Range[] = []
  private footAxis!: Axis
  private summaries: string[] | null = null
  /** Values at the two ends of the bars. They depend on the values of the column, so they are found again when values change */
  private scales = new Map<Key, [number, number]>()
  /** Values for the first, middle and last colors of heatmaps. Found again in the same way as bars */
  private heats = new Map<Key, [number, number, number]>()
  /** Smallest and largest values for icons that split them into three parts */
  private marks = new Map<Key, [number, number, number]>()
  private model = new RowModel()
  private rowAxis!: Axis
  private colAxis!: Axis
  private headAxis!: Axis
  private sideAxis!: Axis

  private scroller = document.createElement('div')
  private sizer = document.createElement('div')
  private view = document.createElement('div')
  /** Input that always has the focus. It lies over the selected cell even before editing, so that IME input works from the first character */
  private input = document.createElement('textarea')
  /** Drawn in separate areas: header, frozen rows, body, frozen bottom rows and totals from the top; row numbers, frozen columns, body and frozen right columns from the left */
  private panes: { pane: Pane; row: RowBand; col: ColBand; marks: HTMLElement | null }[]

  private scrollX = 0
  private scrollY = 0
  private expectedTop = -1
  private expectedLeft = 0
  private originX = 0
  private originY = 0
  /** Size of the area that scrolls, without its scroll bars */
  private size = { w: 0, h: 0 }
  /** Size of the whole grid. 0 while it is hidden */
  private box = { w: 0, h: 0 }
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
  /** Whether the last touch was by finger or pen. Decides whether to show the on-screen keyboard */
  private touch = !!globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches
  private refocusing = false
  private find: { query: string; hits: number[]; timer: number; done: boolean } | null = null
  private findBar: FindBar | null = null
  private endDrag: (() => void) | null = null
  private abort = new AbortController()
  private observer: ResizeObserver

  constructor(readonly root: HTMLElement, options: GridOptions = {}) {
    this.opts = { ...defaults, ...stripUndefined(options) }
    root.classList.add('rg')
    this.scroller.className = 'rg-scroll'
    this.sizer.className = 'rg-sizer'
    this.view.className = 'rg-view'
    this.input.className = 'rg-input'
    this.input.rows = 1
    this.input.spellcheck = false
    this.input.autocomplete = 'off'
    this.input.setAttribute('autocapitalize', 'off')
    if (this.touch) this.input.inputMode = 'none'

    const painter = (row: RowBand, col: ColBand): [string, (el: HTMLElement, r: number, c: number) => void] => {
      if (row === 'head') return col === 'side' ? ['origin', (el) => this.paintOrigin(el)] : ['colhead', (el, r, c) => this.paintColHead(el, r, c)]
      if (row === 'foot') return ['foot', col === 'side' ? (el) => this.paintFootSide(el) : (el, _, c) => this.paintFoot(el, c)]
      if (col === 'side') return ['rowhead', (el, r) => this.paintRowHead(el, r)]
      return [row === 'main' && col === 'main' ? 'main' : 'fixed', (el, r, c) => this.paintCell(el, r, c)]
    }
    this.panes = ROW_BANDS.flatMap((row) => COL_BANDS.map((col) => {
      const [name, paint] = painter(row, col)
      const pane = new Pane(name, paint)
      pane.el.dataset.row = row
      pane.el.dataset.col = col
      let marks: HTMLElement | null = null
      if (row !== 'head' && row !== 'foot' && col !== 'side') {
        marks = document.createElement('div')
        marks.className = 'rg-marks'
        pane.layer.append(marks)
      }
      return { pane, row, col, marks }
    }))
    this.view.append(...this.panes.map((p) => p.pane.el), this.input)
    this.sizer.append(this.view)
    this.scroller.append(this.sizer)
    this.live.className = 'rg-live'
    this.live.setAttribute('aria-live', 'assertive')
    this.live.setAttribute('aria-atomic', 'true')
    root.append(this.scroller, this.live)
    root.setAttribute('role', 'group')

    this.model.load(this.opts.data ?? [])
    this.setupColumns()
    this.fillInitialRows()
    this.resetMerges()
    this.resetFormats()
    if (this.opts.tree?.collapsed || this.opts.groupCollapsed) this.collapsed = this.branchIds()
    this.restrictRemote()
    this.refreshView()
    if (typeof this.opts.sidePanel === 'string') this.openPanel(this.opts.sidePanel)
    if (this.opts.initialState) this.setState(this.opts.initialState)
    this.connect()
    this.clearHistory()
    this.quiet = false
    this.listen()
    this.box = { w: root.clientWidth, h: root.clientHeight }
    // Watch the outer element, whose size the grid never changes. The area that scrolls also changes with its scroll bars
    // and the toolbar, and changing it from its own notification is reported as an error by the browser
    this.observer = new ResizeObserver(() => this.resized())
    this.observer.observe(root)
    document.fonts?.addEventListener('loadingdone', (e) => {
      // Text was measured with another font until now
      if (!(e as FontFaceSetLoadEvent).fontfaces?.some((f) => this.font.includes(f.family.replace(/["']/g, '')))) return
      this.font = ''
      this.layout()
    }, { signal: this.abort.signal })
  }

  // ---------------------------------------------------------------- Events

  /** No events while the grid is being created, because the caller does not have it in a variable yet */
  private quiet = true
  private listeners = new Map<string, Set<unknown>>()

  /** Listens to an event. Call the returned function to stop */
  on<K extends keyof GridEvents>(name: K, listener: (...args: GridEvents[K]) => void): () => void {
    let set = this.listeners.get(name)
    if (!set) this.listeners.set(name, (set = new Set()))
    set.add(listener)
    return () => this.off(name, listener)
  }

  /** Listens to an event once */
  once<K extends keyof GridEvents>(name: K, listener: (...args: GridEvents[K]) => void): () => void {
    const off = this.on(name, (...args) => {
      off()
      listener(...args)
    })
    return off
  }

  /** Stops a listener */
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
        // An error in a listener must not stop the grid or the other listeners
        reportError(e)
      }
    }
  }

  private emitHistory(): void {
    this.schedule()
    this.emit('history', { canUndo: this.canUndo, canRedo: this.canRedo })
  }

  // ---------------------------------------------------------------- Public API

  /** Number of rows after sorting and filtering */
  get rowCount(): number {
    return this.model.length
  }

  /** Number of columns, including hidden ones */
  get colCount(): number {
    return this.cols.length
  }

  /** Whether there is something to undo */
  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  /** Whether there is something to redo */
  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  /** Whether anything changed since loading or markSaved */
  get isDirty(): boolean {
    const c = this.getChanges()
    return c.added.length + c.updated.length + c.removed.length > 0
  }

  /** Whether a cell is being edited */
  get isEditing(): boolean {
    return !!this.editing || !!this.customEditor
  }

  /** Returns only the rows that were added, updated or removed, for saving to a server */
  getChanges(): DataChanges {
    const changes = this.model.changes()
    // Empty rows added automatically do not count until something is entered
    if (this.opts.minSpareRows || this.opts.minRows) changes.added = changes.added.filter((r) => !this.isEmptyRow(r))
    return changes
  }

  /** Marks the current content as saved, and starts the next difference here */
  markSaved(): void {
    this.model.markSaved((r) => this.opts.minSpareRows + this.opts.minRows > 0 && this.isEmptyRow(r))
  }

  /** Copy of one row */
  getRow(row: number): Row | undefined {
    if (this.toSourceRow(row) < 0) return undefined
    const r = this.model.row(row)
    return Array.isArray(r) ? r.slice() : { ...r }
  }

  /** Values of one column, in screen order */
  getColumnValues(key: Key): unknown[] {
    return Array.from({ length: this.rowCount }, (_, r) => this.getValue(r, key))
  }

  /** Values in a range. Defaults to the last selected range */
  getRange(range: Range | undefined = this.getSelection().at(-1)): unknown[][] {
    if (!range) return []
    const out: unknown[][] = []
    for (let r = Math.max(0, range.top); r <= Math.min(range.bottom, this.rowCount - 1); r++) {
      out.push(this.cols.slice(range.left, range.right + 1).map((c) => this.getValue(r, c.key)))
    }
    return out
  }

  /** Writes a 2D array with its top left at (row, col). Values outside the grid are dropped */
  setRange(row: number, col: number, values: unknown[][]): void {
    this.change(values.flatMap((line, i) => line.map((value, j) => ({ row: row + i, col: col + j, value }))), 'api')
  }

  /** Rows in the selection, without duplicates, in screen order */
  getSelectedRows(): { row: number; sourceRow: number; data: Row }[] {
    return this.selectedRows().filter((row) => this.model.source(row) >= 0).map((row) => ({ row, sourceRow: this.model.source(row), data: this.getRow(row)! }))
  }

  /** The cell that receives typing, or null */
  getActiveCell(): CellEvent | null {
    const a = this.active
    return a && this.cellEvent(a.row, a.col)
  }

  /** Text shown on screen, after number formats and formatter */
  getText(row: number, key: Key): string {
    const col = this.colIndex(key)
    return col < 0 ? '' : this.displayText(this.getValue(row, key), this.cols[col], this.codeAt(row, col))
  }

  /** Converts a screen row number to a source row number. -1 for rows that are not in the data, such as group headings */
  toSourceRow(row: number): number {
    return row >= 0 && row < this.rowCount ? Math.max(-1, this.model.source(row)) : -1
  }

  /** Converts a source row number to a screen row number. -1 if hidden by a filter */
  toVisualRow(sourceRow: number): number {
    if (sourceRow < 0 || sourceRow >= this.model.rows.length) return -1
    return this.model.view ? this.model.view.indexOf(sourceRow) : sourceRow
  }

  /** Current sorting */
  getSort(): Sort[] {
    return this.sorts.map((s) => ({ ...s }))
  }

  /** Current filters */
  getFilters(): [Key, Filter][] {
    return [...this.filters].map(([k, f]) => [k, { ...f }])
  }

  /** Sorting, filters, column layout and selection in one object that can be saved as JSON */
  getState(): GridState {
    return {
      columns: this.getColumnState(), sort: this.getSort(), filters: this.getFilters(), selection: this.getSelection().at(-1),
      hiddenRows: this.getHiddenRows(), checkedRows: this.getCheckedRows().map((r) => r.sourceRow), rowHeights: [...this.model.heights], ...(this.opts.pagination && { page: this.page }), ...(this.nested && { collapsedRows: [...this.collapsed] }), ...(this.opts.groupBy.length && { groupBy: [...this.opts.groupBy] }),
    }
  }

  /** Restores the result of getState. Missing parts are left as they are */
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
    if (state.rowHeights) this.model.heights = new Map(state.rowHeights)
    if (state.hiddenRows) this.model.hidden = this.rowsAt(state.hiddenRows)
    if (state.checkedRows) this.setCheckedRows(state.checkedRows)
    if (state.groupBy) this.opts.groupBy = [...state.groupBy]
    if (state.collapsedRows) this.collapsed = new Set(state.collapsedRows)
    if (state.filters || state.sort || state.collapsedRows || state.groupBy) this.refreshView()
    else if (state.rowHeights || state.hiddenRows) this.layout()
    if (state.sort || state.filters) this.reloadRows()
    if (state.page) this.setPage(state.page)
    if (state.selection) this.select(state.selection)
  }

  /** Makes the changes inside fn a single undo step */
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

  /** Clears undo and redo */
  clearHistory(): void {
    this.undoStack = []
    this.redoStack = []
    this.emitHistory()
  }

  /** Format of one cell */
  getFormat(row: number, key: Key): CellFormat {
    return row >= 0 && row < this.rowCount ? { ...this.model.format(this.model.row(row), key) } : {}
  }

  /** Every cell with a format or comment. Can be passed to the formats option */
  getFormats(): FormattedCell[] {
    if (!this.model.hasFormats) return []
    return this.model.rows.flatMap((row, sourceRow) => [...(this.model.rowFormats(row) ?? [])].map(([key, format]) => ({ sourceRow, key, format: { ...format } })))
  }

  /** Changes the format of ranges, or of the selection. Only the given properties change, and undefined removes one */
  setFormat(format: CellFormat, ranges: Range | Range[] = this.getSelection(), source: ChangeSource = 'api'): void {
    this.changeFormats(this.cellsIn([ranges].flat()).map((c) => ({ ...c, make: (old) => ({ ...old, ...format }) })), source)
  }

  /** Removes formats but keeps comments */
  clearFormat(ranges: Range | Range[] = this.getSelection()): void {
    this.changeFormats(this.cellsIn([ranges].flat()).map((c) => ({ ...c, make: (old) => ({ comment: old?.comment }) })), 'api')
  }

  /** Draws borders on ranges. css is a CSS border, such as '1px dashed #d32f2f'. 'inside' draws only between the cells of a range, and 'none' removes all borders */
  setBorder(kind: 'outer' | 'all' | 'inside' | 'top' | 'bottom' | 'left' | 'right' | 'none', css = '2px solid currentColor', ranges: Range | Range[] = this.getSelection()): void {
    this.changeFormats([ranges].flat().flatMap((r) => this.cellsIn([r]).map(({ row, col }) => {
      const area = this.areaOf({ row, col })
      const at = (side: 'top' | 'bottom' | 'left' | 'right') => kind === 'all' || ((kind === 'outer' || kind === side) && area[side] === r[side])
      const top = at('top') || (kind === 'inside' && area.top > r.top)
      const left = at('left') || (kind === 'inside' && area.left > r.left)
      const bottom = at('bottom')
      const right = at('right')
      return {
        row, col,
        make: (old: CellFormat | undefined): CellFormat => ({
          ...old,
          border: kind === 'none' ? undefined : !top && !left && !bottom && !right ? old?.border : { ...old?.border, ...(top && { top: css }), ...(left && { left: css }), ...(bottom && { bottom: css }), ...(right && { right: css }) },
        }),
      }
    })), 'api')
  }

  /** Line chosen in the menu, used for the next borders */
  private borderPen: { line: keyof typeof LINES; color: string } | null = null

  /** Remembers the line for the next borders, and changes the borders that the selection already has */
  private pickLine(to: { line?: keyof typeof LINES; color?: string }): void {
    this.borderPen = { line: 'thin', color: 'currentColor', ...this.borderPen, ...to }
    const edit = (css: string) => {
      const [, line, color] = /^(\S+\s+\S+)\s*(.*)$/.exec(css) ?? [css, css, '']
      return `${to.line ? LINES[to.line] : line} ${to.color ?? (color || 'currentColor')}`
    }
    this.changeFormats(this.cellsIn(this.getSelection()).map((c) => ({
      ...c,
      make: (old) => ({ ...old, border: old?.border && Object.fromEntries(Object.entries(old.border).map(([side, css]) => [side, edit(css)])) }),
    })), 'edit')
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
      const s = this.toSourceRow(row)
      if (s < 0 || !this.isRowLoaded(row)) return []
      const { key } = this.cols[col]
      const from = this.model.format(this.model.rows[s], key)
      const to = stripUndefined(make(from))
      const next = Object.keys(to).length ? to : undefined
      return JSON.stringify(from) === JSON.stringify(next) ? [] : [{ type: 'format', source: s, key, from, to: next }]
    })
    if (ops.length) this.run(ops, source)
  }

  /** Removes the format if the whole selection has it, or else applies it */
  private toggleFormat(name: 'bold' | 'italic' | 'underline' | 'readOnly'): void {
    this.setFormat({ [name]: this.allFormatted(name) ? undefined : true }, undefined, 'edit')
  }

  private allFormatted(name: 'bold' | 'italic' | 'underline' | 'readOnly'): boolean {
    const a = this.active
    return !!a && !!this.model.format(this.model.row(a.row), this.cols[a.col].key)?.[name]
      && this.cellsIn(this.getSelection()).every(({ row, col }) => this.model.format(this.model.row(row), this.cols[col].key)?.[name])
  }

  /** Opens the comment box for the active cell */
  openComment(): void {
    const a = this.active
    if (!a || this.opts.readOnly || !this.opts.allowComment) return
    this.commitEdit()
    this.scrollTo(a.row, a.col)
    const { x, y, h } = this.screenBox(a)
    const old = this.getFormat(a.row, this.cols[a.col].key).comment ?? ''
    const popup = this.openPopup()
    popup.el.classList.add('rg-note')
    fillNote(popup, old ? this.t.editComment : this.t.comment, this.t.save, old, (text) =>
      this.changeFormats([{ ...a, make: (f) => ({ ...f, comment: text || undefined }) }], 'edit'))
    popup.show(x, y + h + 2, h + 4)
  }

  /** Position of a cell on screen */
  private screenBox(p: Pos): { x: number; y: number; w: number; h: number } {
    const g = this.geometry()
    const area = this.areaOf(p)
    const v = this.view.getBoundingClientRect()
    return {
      x: v.left + this.screenX(area.left, g),
      y: v.top + this.screenY(area.top, g),
      w: this.colAxis.offset(area.right + 1) - this.colAxis.offset(area.left),
      h: this.rowAxis.offset(area.bottom + 1) - this.rowAxis.offset(area.top),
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
    el.className = 'rg-tip'
    el.textContent = text
    this.root.append(el)
    const { x, y, w } = this.screenBox(o)
    el.style.left = `${x + w + 6 + el.offsetWidth > innerWidth ? Math.max(4, x - el.offsetWidth - 6) : x + w + 6}px`
    el.style.top = `${Math.min(y, innerHeight - el.offsetHeight - 4)}px`
    this.tip = { el, at }
  }

  /** Starts editing a cell, or the selected one. Returns false if it cannot be edited */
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

  /** Ends editing. false cancels it */
  stopEdit(commit = true): void {
    if (this.customEditor) this.popup?.close(true)
    else if (commit) this.commitEdit()
    else this.cancelEdit()
  }

  /** Draws again, for when outside values used by cells or renderer change */
  refresh(): void {
    this.staleFormulas()
    this.staleTotals()
    this.schedule(true, true)
  }

  private staleTotals(): void {
    this.summaries = null
    this.scales.clear()
    this.heats.clear()
    this.marks.clear()
  }

  /** Copy of all rows in source order */
  getData(): Row[] {
    return this.model.rows.map((r) => (Array.isArray(r) ? r.slice() : { ...r }))
  }

  /** Replaces the data. Selection and undo history are cleared, sorting and filters stay */
  setData(data: Row[]): void {
    this.cancelEdit()
    this.opts.data = data
    this.autoWidths.clear()
    this.model.load(data)
    this.staleFormulas()
    this.clearHistory()
    this.selections = []
    this.copied = null
    if (!this.opts.columns) this.setupColumns()
    this.fillInitialRows()
    this.resetMerges()
    this.resetFormats()
    this.refreshView()
  }

  /** Changes options after creation */
  updateOptions(options: GridOptions): void {
    // Functions that are recreated on every render, as in React, must not change what is being edited or the order of rows
    const light = (k: string) => /^(on|before|create|initial)[A-Z]/.test(k)
    const keys = Object.keys(options)
    if (keys.every((k) => light(k) || k === 'cells')) {
      Object.assign(this.opts, options)
      if (keys.includes('cells')) this.refresh()
      return
    }
    this.commitEdit()
    for (const { lists } of [...this.detailEls.values()]) for (const list of lists ?? []) list.grid.commitEdit()
    const { data, ...rest } = options
    if ('pagination' in rest) {
      this.pager?.el.remove()
      this.pager = null
      if (typeof rest.pagination === 'object' && rest.pagination.pageSize) this.pageSize = rest.pagination.pageSize
    }
    const formats = 'formats' in rest
    const next: Record<string, unknown> = { ...this.opts, ...rest }
    for (const k of Object.keys(rest)) {
      if (next[k] === undefined) next[k] = (defaults as Record<string, unknown>)[k]
    }
    const old = this.opts
    const was = old.detail
    this.opts = next as unknown as typeof this.opts
    if ('locale' in rest || 'labels' in rest) {
      // Rebuild the parts that show text in the language they were created with
      for (const part of [this.pager, this.status, this.panel, this.toolbar, this.bar]) part?.el.remove()
      if (this.findBar) this.search('')
      this.findBar?.remove()
      this.pager = this.status = this.panel = this.toolbar = this.bar = this.findBar = this.words = this.statusFor = null
      this.described = ''
    }
    this.restrictRemote()
    if (LIST_OPTIONS.some((k) => !same(old[k], this.opts[k]))) for (const [d, { lists }] of [...this.detailEls]) if (lists) this.dropDetail(d)
    if ('detail' in rest && !same(listSettings(was), listSettings(this.opts.detail), true)) {
      for (const d of [...this.details]) this.closeDetail(d)
      // The list in the detail has no column of its own
      if (!this.opts.columns && !('columns' in rest)) this.setupColumns()
    }
    if ('columns' in rest) {
      this.widths.clear()
      this.autoWidths.clear()
      this.setupColumns()
      this.sorts = []
      this.filters.clear()
      this.selections = []
    }
    if (data) this.setData(data)
    else {
      if ('columns' in rest || 'merges' in rest) {
        // The history holds the old column numbers and merges, so keeping it would cause mismatches
        this.clearHistory()
        this.resetMerges()
      }
      if (formats) this.resetFormats()
      this.refreshView()
      const spare = 'minSpareRows' in rest || 'minRows' in rest ? this.spareOp() : null
      if (spare) this.run([spare], 'auto')
    }
    if (typeof rest.sidePanel === 'string') this.openPanel(rest.sidePanel)
    if ('dataSource' in rest) {
      if (!data) this.setData([])
      this.connect()
    }
  }

  /**
   * Takes over only the functions of columns and rowHeaders, and keeps everything else as it is.
   * For the React and Vue wrappers, where functions written inside a component are new on every render.
   * @internal
   */
  swapFunctions(options: Pick<GridOptions, 'columns' | 'rowHeaders'>): void {
    Object.assign(this.opts, options)
    if (options.columns) {
      const given = new Map(options.columns.map((c, i) => [c.key ?? i, c as unknown as Record<string, unknown>]))
      for (const c of this.cols as unknown as Record<string, unknown>[]) {
        const next = given.get(c.key as Key)
        // own keeps functions that are not in use while another type is chosen
        for (const at of [c, c.own as Record<string, unknown> | undefined]) {
          if (next && at) for (const k of Object.keys(next)) if (k in at && !same(at[k], next[k]) && same(at[k], next[k], true)) at[k] = next[k]
        }
      }
      this.indexComputed()
    }
    this.refresh()
  }

  /** Current column settings in screen order, including hidden columns */
  getColumns(): Column[] {
    return this.cols.map(({ lettered, first, own, ...c }) => {
      const { title, ...rest } = c
      return lettered ? rest : { ...rest, title }
    })
  }

  /** Adds columns at a position, or at the end. For array rows, the data grows too */
  insertColumns(at = this.colCount, count = 1): void {
    count = Math.min(count, this.opts.maxCols - this.colCount)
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
        // Insert at the number of the column at that position, and shift later numbers back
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
    if (this.opts.formulas) {
      const before = this.cols
      const moved = new Map(before.map((c, i) => [c.key, cols[i < at ? i : i + count].key]))
      ops.push(...this.refit((r) => r, (c) => (c < at ? c : c + count), (k) => moved.get(k)!))
    }
    this.run(ops, 'api')
  }

  /** Removes columns with their data. Returns false if no visible column would be left */
  removeColumns(at: number, count = 1): boolean {
    return this.dropColumns(Array.from({ length: count }, (_, i) => at + i), 'api')
  }

  /** Title shown on screen. A, B, C… for columns without one */
  getColumnTitle(key: Key): string {
    const i = this.colIndex(key)
    return i < 0 ? '' : this.titleOf(i)
  }

  /** Changes a column title */
  renameColumn(key: Key, title: string): void {
    const i = this.colIndex(key)
    if (i < 0 || (this.cols[i].title === title && !this.cols[i].lettered)) return
    this.commitEdit()
    const to = this.cols.map((c, j) => (j === i ? { ...c, title, lettered: false } : c))
    this.run([this.columnsOp(to)], 'api')
  }

  /** Moves columns to just before to, in the numbering before the move. Returns false if it would split a merged cell */
  moveColumns(from: number, count: number, to: number): boolean {
    this.commitEdit()
    if (count < 1 || from < 0 || from + count > this.colCount || to < 0 || to > this.colCount || (to >= from && to <= from + count)) return false
    const rest = this.cols.filter((_, i) => i < from || i >= from + count)
    rest.splice(to > from ? to - count : to, 0, ...this.cols.slice(from, from + count))
    return this.reorder(rest, 'edit')
  }

  /** Hides columns */
  hideColumns(keys: Key[]): void {
    this.commitEdit()
    const next = new Set([...this.hidden, ...keys])
    if (this.cols.every((c) => next.has(c.key))) return
    this.hidden = next
    this.columnsChanged()
  }

  /** Shows hidden columns, or all of them */
  showColumns(keys: Key[] = [...this.hidden]): void {
    this.commitEdit()
    for (const k of keys) this.hidden.delete(k)
    this.columnsChanged()
  }

  /** Freezes columns at the left */
  freezeColumns(count: number): void {
    this.commitEdit()
    this.opts.fixedCols = count
    this.columnsChanged()
  }

  /** Order, visibility, widths and freezing of columns */
  getColumnState(): ColumnState {
    return { order: this.cols.map((c) => c.key), hidden: [...this.hidden], widths: [...this.widths], fixedCols: this.opts.fixedCols, ...this.pickedLooks(), ...this.pickedTypes(), ...(this.folds.size && { folded: [...this.folds].map((f) => f.split('\n')) }) }
  }

  /** Restores the result of getColumnState. New columns go to the end, and missing ones are ignored. Types are restored without converting values */
  setColumnState(state: Partial<ColumnState>): void {
    this.commitEdit()
    if (state.hidden) this.hidden = new Set(state.hidden)
    if (state.folded) this.folds = new Set(state.folded.map((f) => f.join('\n')))
    if (state.widths) this.widths = new Map(state.widths)
    if (state.fixedCols !== undefined) this.opts.fixedCols = state.fixedCols
    if (state.types) {
      const types = new Map(state.types)
      const to = this.cols.map((c) => {
        const { type, options } = types.get(c.key) ?? {}
        return type && type in cellTypes && !c.compute ? withType(c, type, options) : c.own ? withType(c, null) : c
      })
      if (!same(to, this.cols)) this.run([this.columnsOp(to)], 'api')
    }
    if (state.looks) {
      const looks = new Map(state.looks)
      this.lookColumns((c) => ({ format: null, heatmap: null, bar: null, icons: null, ...looks.get(c.key) }), 'api')
    }
    if (state.order) {
      const at = new Map(state.order.map((k, i) => [k, i]))
      this.reorder([...this.cols].sort((a, b) => (at.get(a.key) ?? Infinity) - (at.get(b.key) ?? Infinity) || 0), 'api')
    }
    this.columnsChanged()
  }

  /** Changes the number format, heatmap, bars or icons of a column. Only the given ones change, and null returns to the settings of the column. A format also replaces those set on single cells of the column. Can be undone, and is part of getColumnState */
  setColumnLook(key: Key, look: ColumnLook): void {
    this.lookColumns((c) => (c.key === key ? look : undefined), 'api')
  }

  private lookColumns(lookFor: (c: FullColumn) => ColumnLook | undefined, source: ChangeSource): void {
    this.commitEdit()
    const formatted = new Set<Key>()
    const to = this.cols.map((c): FullColumn => {
      const look = lookFor(c)
      if (!look) return c
      if (look.format !== undefined) formatted.add(c.key)
      if (look.bar) this.autoWidths.delete(c.key)
      const { first: old, ...next } = c
      const first: Record<string, unknown> = { ...old }
      const now = next as Record<string, unknown>
      for (const [name, value] of Object.entries(look)) {
        if (value === undefined || !LOOKS.includes(name)) continue
        // A formatter would come before the format
        for (const k of name === 'format' ? ['format', 'formatter'] : [name]) {
          if (value === null) {
            if (k in first) now[k] = first[k]
            delete first[k]
          } else {
            if (!(k in first)) first[k] = now[k]
            now[k] = k === 'formatter' ? undefined : value
          }
        }
      }
      return JSON.stringify(c) === JSON.stringify({ ...next, first }) ? c : { ...next, ...(Object.keys(first).length && { first }) }
    })
    const ops: Op[] = to.some((c, i) => c !== this.cols[i]) ? [this.columnsOp(to)] : []
    if (this.model.hasFormats && formatted.size) {
      this.model.rows.forEach((row, s) => {
        for (const [key, from] of this.model.rowFormats(row) ?? []) {
          if (!from.numberFormat || !formatted.has(key)) continue
          const { numberFormat, ...rest } = from
          ops.push({ type: 'format', source: s, key, from, to: Object.keys(rest).length ? rest : undefined })
        }
      })
    }
    if (ops.length) this.run(ops, source)
  }

  private pickedLooks(): Pick<ColumnState, 'looks'> {
    const looks = this.cols.flatMap((c): [Key, ColumnLook][] =>
      (c.first ? [[c.key, Object.fromEntries(LOOKS.filter((k) => k in c.first!).map((k) => [k, c[k as keyof ColumnLook] ?? false]))]] : []))
    return looks.length ? { looks } : {}
  }

  /** Changes the type of a column and converts its values, as one undo step. Values that cannot be read as the new type stay as they are and are marked as errors. null returns to the type in the settings. Without options, 'select' and 'multiselect' use those of the column, or else its values. Returns false if nothing changed. Is part of getColumnState */
  setColumnType(key: Key, type: ColumnType | null, options?: (string | Option)[]): boolean {
    return this.retype(new Set([key]), type, options, 'api')
  }

  private retype(keys: Set<Key>, type: ColumnType | null, options: Column['options'], source: ChangeSource): boolean {
    this.commitEdit()
    const { rows } = this.model
    const { decimal } = this.lang
    const formats: Op[] = []
    const changes: Change[] = []
    let misfits = 0
    const visual = this.model.view && new Map(this.model.view.map((s, v) => [s, v]))
    const to = this.cols.map((c, col) => {
      if (!keys.has(c.key) || c.compute) return c
      let next = withType(c, type, options)
      const kind = typeOf(next)
      if (hasChoices(kind) && !next.options) next = withType(c, type, choicesFrom(this.rawValues(c.key), c, kind, decimal))
      if (same(next, c)) return c
      this.autoWidths.delete(c.key)
      // With rows on a server, the ones that load later would not be converted
      if (this.opts.remoteData) return next
      rows.forEach((rowData, s) => {
        const own = this.model.format(rowData, c.key)
        if (own?.numberFormat && !formatFits(own.numberFormat, typeOf(c), kind)) {
          const { numberFormat, ...rest } = own
          formats.push({ type: 'format', source: s, key: c.key, from: own, to: Object.keys(rest).length ? rest : undefined })
        }
        const oldValue = readCell(rowData, c.key)
        if (isEmpty(oldValue) || (this.opts.formulas && isFormula(oldValue))) return
        const row = visual ? (visual.get(s) ?? -1) : s
        const locked = source !== 'api' && (own?.readOnly || this.opts.cells?.({ row, sourceRow: s, col, column: c, rowData })?.readOnly)
        const newValue = locked ? oldValue : convertValue(oldValue, c, next, decimal)
        if (!cellTypes[kind].validate(newValue, next)) misfits++
        if (!sameValue(oldValue, newValue)) changes.push({ row, sourceRow: s, key: c.key, oldValue, newValue })
      })
      return next
    })
    if (to.every((c, i) => c === this.cols[i])) return false
    if (misfits && !this.opts.allowInvalid && source !== 'api') {
      this.notify(this.t.typeRefused(this.t.number(misfits)))
      return false
    }
    if (changes.length && this.opts.beforeChange?.(changes, source) === false) return false
    this.run([this.columnsOp(to), ...changes.map((c): Op => ({ type: 'set', source: c.sourceRow, key: c.key, from: c.oldValue, to: c.newValue })), ...formats], source)
    if (misfits && source !== 'api') this.notify(this.t.typeMisfits(this.t.number(misfits)))
    return true
  }

  /** Values of a column in the source data, without formulas */
  private rawValues(key: Key): unknown[] {
    return this.model.rows.map((r) => (r === PENDING ? null : readCell(r, key))).filter((v) => !this.opts.formulas || !isFormula(v))
  }

  private pickedTypes(): Pick<ColumnState, 'types'> {
    const types = this.cols.flatMap((c): [Key, ColumnTypeState][] => {
      if (!c.own) return []
      const type = typeOf(c)
      return [[c.key, { type, ...(hasChoices(type) && Array.isArray(c.options) && c.options !== c.own.options && { options: c.options }) }]]
    })
    return types.length ? { types } : {}
  }

  /** Finds text in the grid and marks the cells. An empty string clears it */
  search(query: string): void {
    clearTimeout(this.find?.timer)
    this.find = query ? { query: query.toLowerCase(), hits: [], timer: 0, done: false } : null
    this.schedule(true)
    this.scan(0)
  }

  /** Goes to the next match, or the previous one with -1 */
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

  /** Opens the search box */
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

  /** Value of a cell. Formulas and computed columns return the result */
  getValue(row: number, key: Key): unknown {
    return row >= 0 && row < this.rowCount ? this.read(this.model.row(row), key) : undefined
  }

  /** Value before calculation, such as '=A1*2' */
  getRawValue(row: number, key: Key): unknown {
    return row >= 0 && row < this.rowCount ? readCell(this.model.row(row), key) : undefined
  }

  private computed = new Map<Key, FullColumn>()
  private engine: FormulaEngine | null = null
  private rowNumbers: Map<Row, number> | null = null

  /** Value to display. Computed columns and formulas are calculated */
  private read(row: Row, key: Key): unknown {
    if (row === PENDING) return undefined
    const extra = this.model.extra(row)
    if (extra) return this.extraValue(extra, key)
    const column = this.computed.size ? this.computed.get(key) : undefined
    if (column) {
      try {
        return column.compute!(row)
      } catch (e) {
        reportError(e)
        return null
      }
    }
    const raw = readCell(row, key)
    if (!this.opts.formulas || !isFormula(raw)) return raw
    this.engine ??= this.newEngine()
    this.rowNumbers ??= new Map(this.model.rows.map((r, s) => [r, s]))
    const col = this.colIndex(key)
    const value = col < 0 ? raw : this.engine.value(this.rowNumbers.get(row)!, col)
    const type = this.cols[col]?.type
    return typeof value === 'number' && (type === 'date' || type === 'time' || type === 'datetime') ? fromSerial(value, type) : value
  }

  private newEngine(): FormulaEngine {
    const grid = this
    return new FormulaEngine({
      get rowCount() {
        return grid.model.rows.length
      },
      get colCount() {
        return grid.colCount
      },
      raw: (r, c) => {
        const { key, compute } = this.cols[c]
        return compute ? this.read(this.model.rows[r], key) : readCell(this.model.rows[r], key)
      },
    })
  }

  /** Calculates formulas again, because values or the order of rows and columns changed */
  private staleFormulas(): void {
    this.engine?.clear()
    this.rowNumbers = null
  }

  /**
   * Adjusts references in formulas when rows or columns are added, removed or moved.
   * toRow and toCol return -1 for removed numbers. keyOf returns the key of a column after the change.
   */
  private refit(toRow: (r: number) => number, toCol: (c: number) => number, keyOf: (key: Key) => Key = (k) => k): Op[] {
    if (!this.opts.formulas) return []
    const ops: Op[] = []
    this.model.rows.forEach((row, s) => {
      const source = toRow(s)
      if (source < 0) return
      this.cols.forEach((c, i) => {
        const from = readCell(row, c.key)
        if (!isFormula(from) || toCol(i) < 0) return
        const to = rewriteRefs(from, (r) => {
          const y = mapSpan(r.top, r.bottom, toRow)
          const x = mapSpan(r.left, r.right, toCol)
          return y && x && { top: y[0], bottom: y[1], left: x[0], right: x[1] }
        })
        if (to !== from) ops.push({ type: 'set', source, key: keyOf(c.key), from, to })
      })
    })
    return ops
  }

  /** Changes one cell. Also works on read-only cells */
  setValue(row: number, key: Key, value: unknown): void {
    this.setValues([{ row, key, value }])
  }

  /** Changes several cells as one undo step */
  setValues(cells: { row: number; key: Key; value: unknown }[]): void {
    this.change(cells.map((c) => ({ row: c.row, col: this.colIndex(c.key), value: c.value })), 'api')
  }

  /** Inserts rows at a position, or at the end */
  insertRows(row = this.rowCount, rows: Row[] = [this.newRow()]): void {
    // The server decides the order. After a change, load the rows again with reloadRows
    if (this.opts.dataSource) return
    const given = rows.slice(0, Math.max(0, this.opts.maxRows - this.model.rows.length))
    if (given.length) this.run([this.insertOp(row, given)], 'api')
  }

  /** Removes rows */
  removeRows(row: number, count = 1): void {
    // The server decides the order. After a change, load the rows again with reloadRows
    if (this.opts.dataSource) return
    this.removeVisual(Array.from({ length: count }, (_, i) => row + i), 'api')
  }

  /** Moves rows to just before to, in the numbering before the move, and reorders the data. Returns false while sorted or filtered, or if it would split a merged cell */
  moveRows(from: number, count: number, to: number): boolean {
    this.commitEdit()
    if (this.model.view || this.opts.readOnly || count < 1 || from < 0 || from + count > this.rowCount || to < 0 || to > this.rowCount || (to >= from && to <= from + count)) return false
    const at = to > from ? to - count : to
    const { merges } = this.model
    const moved = merges.map((m) => ({ ...m, top: movedTo(m.top, from, count, at), bottom: movedTo(m.bottom, from, count, at) }))
    if (merges.some((m, i) => {
      for (let r = m.top; r <= m.bottom; r++) if (movedTo(r, from, count, at) !== moved[i].top + r - m.top) return true
      return false
    })) return false
    if (this.opts.beforeRowsMove?.(from, count, at) === false) return false
    const ops: Op[] = [{ type: 'move', from, count, to: at }, ...this.refit((r) => movedTo(r, from, count, at), (c) => c)]
    if (merges.length) ops.push({ type: 'merge', from: merges, to: moved })
    this.run(ops, 'move')
    return true
  }

  /** Hides rows */
  hideRows(rows: number[]): void {
    this.commitEdit()
    for (const r of rows) if (this.toSourceRow(r) >= 0 && this.isRowLoaded(r)) this.model.hidden.add(this.model.row(r))
    this.rowsHidden()
  }

  /** Shows hidden rows given as source row numbers, or all of them */
  showRows(sourceRows?: number[]): void {
    this.commitEdit()
    if (sourceRows) for (const row of this.rowsAt(sourceRows)) this.model.hidden.delete(row)
    else this.model.hidden.clear()
    this.rowsHidden()
  }

  /** Source row numbers of hidden rows */
  getHiddenRows(): number[] {
    return this.indexesOf(this.model.hidden)
  }

  private rowsHidden(): void {
    this.layout()
    this.rescan()
    this.emit('hiddenRowsChange', this.getHiddenRows())
  }

  /** Number of rows frozen at the top */
  get fixedRows(): number {
    return this.opts.fixedRows
  }

  /** Freezes rows at the top */
  freezeRows(count: number): void {
    this.commitEdit()
    this.opts.fixedRows = count
    this.layout()
  }

  /** Sets a row height. null returns to the automatic or default height */
  setRowHeight(row: number, height: number | null): void {
    const s = this.toSourceRow(row)
    if (s < 0 || !this.isRowLoaded(row)) return
    if (height === null) this.model.heights.delete(s)
    else this.model.heights.set(s, Math.max(18, height))
    this.layout()
    this.emit('rowResize', s, height === null ? null : this.model.heights.get(s)!)
  }

  private resetHeights(rows: number[]): void {
    const sources = rows.map((r) => this.model.source(r)).filter((s) => this.model.heights.delete(s))
    this.layout()
    for (const s of sources) this.emit('rowResize', s, null)
  }

  /** Sets a column width. null returns to the width in the settings, measuring the content again if it is automatic */
  setColumnWidth(key: Key, width: number | null): void {
    const column = this.cols[this.colIndex(key)]
    if (width !== null) this.widths.set(key, this.boundWidth(width, column))
    else if (column) this.resetWidths([key])
    this.columnsChanged()
  }

  /** Width of a column in pixels, without what stretchCols adds. Hidden columns also have one */
  getColumnWidth(key: Key): number {
    const column = this.cols[this.colIndex(key)]
    return column ? this.widthOf(column) : 0
  }

  private boundWidth(width: number, column?: Column): number {
    return Math.max(column?.minWidth ?? 30, Math.min(width, column?.maxWidth ?? Infinity))
  }

  private isAuto(c: FullColumn): boolean {
    return !this.widths.has(c.key) && (c.width ?? this.opts.colWidth) === 'auto'
  }

  private widthOf(c: FullColumn): number {
    const given = this.widths.get(c.key) ?? c.width ?? this.opts.colWidth
    return given === 'auto' ? (this.autoWidths.get(c.key) ?? COL_WIDTH) : given
  }

  private resetWidths(keys: Key[]): void {
    for (const key of keys) {
      this.widths.delete(key)
      this.autoWidths.delete(key)
    }
  }

  /** Fits columns to their content, from the menu or by double-clicking the edge. Automatic columns go back to being automatic */
  private fitOrReset(keys: Key[]): void {
    const auto = keys.filter((k) => (this.cols[this.colIndex(k)]?.width ?? this.opts.colWidth) === 'auto')
    this.resetWidths(auto)
    const rest = keys.filter((k) => !auto.includes(k))
    if (rest.length) this.fitColumns(rest)
    else this.columnsChanged()
  }

  /** Checked rows (rowCheck), including those hidden by a filter */
  getCheckedRows(): { sourceRow: number; data: Row }[] {
    const all = this.getSourceCopy
    return this.indexesOf(this.model.checked).map((sourceRow) => ({ sourceRow, data: all(this.model.rows[sourceRow]) }))
  }

  /** Sets the checked rows */
  setCheckedRows(sourceRows: number[]): void {
    this.model.checked = this.rowsAt(sourceRows)
    this.checksChanged()
  }

  private getSourceCopy = (r: Row): Row => (Array.isArray(r) ? r.slice() : { ...r })

  private checksChanged(): void {
    this.allChecked = null
    this.updateParts()
    this.schedule(true, true)
    this.emit('checkedRowsChange', this.indexesOf(this.model.checked))
  }

  private allChecked: 'all' | 'some' | 'none' | null = null

  /** State of the checks of the visible rows, for the checkbox in the header */
  private checkState(): 'all' | 'some' | 'none' {
    const { checked } = this.model
    if (!checked.size || !this.rowCount) return 'none'
    let on = 0
    let all = 0
    for (let r = 0; r < this.rowCount; r++) {
      if (!this.rowAxis.size(r) || this.model.source(r) < 0) continue
      all++
      if (checked.has(this.model.row(r))) on++
    }
    return !on ? 'none' : on === all ? 'all' : 'some'
  }

  private checkRows(rows: number[], on?: boolean): void {
    const { checked } = this.model
    const targets = new Set(rows.flatMap((r) => this.dataRows(r)).filter((r) => r !== PENDING))
    const add = on ?? ![...targets].every((r) => checked.has(r))
    for (const r of targets) {
      if (add) checked.add(r)
      else checked.delete(r)
    }
    this.checksChanged()
  }

  /** Data rows that one row on screen stands for. For a group heading, all rows inside it */
  private dataRows(row: number): Row[] {
    const extra = this.model.extra(this.model.row(row))
    if (!extra) return [this.model.row(row)]
    return extra.kind === 'group' ? extra.members.map((s) => this.model.rows[s]) : []
  }

  private rowsAt(sourceRows: number[]): Set<Row> {
    return new Set(sourceRows.flatMap((s) => this.model.rows[s] ?? []) as Row[])
  }

  private indexesOf(rows: Set<Row>): number[] {
    const out: number[] = []
    if (rows.size) this.model.rows.forEach((r, s) => rows.has(r) && out.push(s))
    return out
  }

  /** Moves values, formats and merges of a range to (row, col). copy keeps the original. Returns false if it does not fit, or touches read-only or partly merged cells */
  moveCells(from: Range, row: number, col: number, copy = false): boolean {
    this.commitEdit()
    const [dr, dc] = [row - from.top, col - from.left]
    const to = { top: row, left: col, bottom: from.bottom + dr, right: from.right + dc }
    if (this.opts.readOnly || (!dr && !dc) || row < 0 || col < 0 || to.bottom >= this.rowCount || to.right >= this.colCount) return false
    const { merges } = this
    const joined = merges.filter((m) => intersects(m, from))
    const rest = merges.filter((m) => !joined.includes(m))
    if (rest.some((m) => intersects(m, to)) || (copy && joined.some((m) => intersects(m, to)))) return false
    const cells: CellInput[] = []
    const looks: { row: number; col: number; format: CellFormat | undefined }[] = []
    for (let r = from.top; r <= from.bottom; r++) {
      for (let c = from.left; c <= from.right; c++) {
        if (this.isReadOnly(r + dr, c + dc) || (!copy && this.isReadOnly(r, c))) return false
        const value = this.getRawValue(r, this.cols[c].key)
        const same = (this.cols[c].type ?? 'text') === (this.cols[c + dc].type ?? 'text')
        cells.push({ row: r + dr, col: c + dc, value: same || isEmpty(value) ? value : this.parseText(this.copyText(r, c), this.cols[c + dc]) })
        looks.push({ row: r + dr, col: c + dc, format: this.model.format(this.model.row(r), this.cols[c].key) })
        if (!copy && !covers(to, r, c)) {
          cells.push({ row: r, col: c, value: null })
          looks.push({ row: r, col: c, format: undefined })
        }
      }
    }
    const before: Op[] = joined.length
      ? [{ type: 'merge', from: merges, to: [...rest, ...(copy ? joined : []), ...joined.map((m) => ({ top: m.top + dr, left: m.left + dc, bottom: m.bottom + dr, right: m.right + dc }))] }]
      : []
    if (this.opts.formulas) {
      if (copy) {
        for (const c of cells) if (isFormula(c.value)) c.value = shiftFormula(c.value, this.model.source(row) - this.model.source(from.top), dc)
      } else if (!this.model.view) cells.push(...this.followMoved(from, dr, dc, new Set(cells.map((c) => c.row * COLS + c.col))))
    }
    this.batch(() => {
      this.change(cells, 'move', before)
      if (this.model.hasFormats) this.changeFormats(looks.map((l) => ({ ...l, make: () => ({ ...l.format }) })), 'move')
    })
    this.select(to)
    return true
  }

  /** Makes references in other formulas follow, if they refer only to the cells being moved */
  private followMoved(from: Range, dr: number, dc: number, skip: Set<number>): CellInput[] {
    const out: CellInput[] = []
    this.model.rows.forEach((data, row) => this.cols.forEach((c, col) => {
      const text = readCell(data, c.key)
      if (!isFormula(text) || skip.has(row * COLS + col)) return
      const value = rewriteRefs(text, (r) => (r.top >= from.top && r.bottom <= from.bottom && r.left >= from.left && r.right <= from.right
        ? { top: r.top + dr, bottom: r.bottom + dr, left: r.left + dc, right: r.right + dc } : r))
      if (value !== text) out.push({ row, col, value })
    }))
    return out
  }

  /** Current merged cells, with source row numbers */
  getMerges(): Range[] {
    return this.model.merges.map((m) => ({ ...m }))
  }

  /** Merges cells. Only the first value that is not empty is kept. Returns false while sorted or filtered, or if a read-only value would be lost */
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
        const value = this.getRawValue(row, this.cols[col].key)
        if (isEmpty(value)) continue
        if (isEmpty(first)) first = value
        if (row === r.top && col === r.left) continue
        if (this.isReadOnly(row, col)) return false
        cells.push({ row, col, value: null })
      }
    }
    if (cells.length && !Object.is(first, this.getRawValue(r.top, this.cols[r.left].key))) {
      if (this.isReadOnly(r.top, r.left)) return false
      cells.push({ row: r.top, col: r.left, value: first })
    }
    return this.change(cells, 'merge', [{ type: 'merge', from: merges, to: [...merges.filter((m) => !intersects(m, r)), r] }])
  }

  /** Unmerges every merged cell that touches the range */
  unmerge(range: Range): boolean {
    this.commitEdit()
    const { merges } = this.model
    const to = merges.filter((m) => !intersects(m, range))
    if (this.model.view || this.opts.readOnly || to.length === merges.length) return false
    return this.change([], 'merge', [{ type: 'merge', from: merges, to }])
  }

  /** Unmerges if the selection is exactly one merged cell, otherwise merges */
  toggleMerge(): boolean {
    const s = this.selections[this.selections.length - 1]
    if (!s) return false
    const r = this.rangeOf(s)
    return this.merges.some((m) => sameRange(m, r)) ? this.unmerge(r) : this.merge(r)
  }

  /** Undoes the last change */
  undo(): void {
    this.commitEdit()
    this.travel(this.undoStack, this.redoStack, 'undo')
  }

  /** Redoes the last undone change */
  redo(): void {
    this.commitEdit()
    this.travel(this.redoStack, this.undoStack, 'redo')
  }

  /** Sorts by one or more columns. Later ones break ties. null clears it */
  setSort(sort: Sort | Sort[] | null): void {
    this.commitEdit()
    this.sorts = sort ? [sort].flat() : []
    this.page = 1
    this.refreshView()
    this.reloadRows()
    this.announce(this.t.sortedBy(this.sorts.map((s) => `${this.getColumnTitle(s.key)} ${this.t[s.order]}`).join(', ')))
    this.emit('sort', this.getSort())
  }

  private askSort(sort: Sort | Sort[] | null): void {
    if (this.opts.beforeSort?.(sort ? [sort].flat() : []) !== false) this.setSort(sort)
  }

  /** Filters by a column. Rows must pass the filters of all columns. null clears it */
  setFilter(key: Key, filter: Filter | null): void {
    this.commitEdit()
    if (filter) this.filters.set(key, filter)
    else this.filters.delete(key)
    this.page = 1
    this.refreshView()
    this.reloadRows()
    if (!this.opts.remoteData) this.announce(this.t.rowsOf(this.t.number(this.model.rows.length), this.t.number(this.dataTotal)))
    this.emit('filter', this.getFilters())
  }

  /** Selects a cell or range */
  select(range: Partial<Range> & { top: number; left: number }): void {
    if (!this.rowCount || !this.colCount) return
    this.commitEdit()
    const head = { row: range.bottom ?? range.top, col: range.right ?? range.left }
    const anchor = this.bound({ row: range.top, col: range.left })
    this.setSelections([{ anchor, active: anchor, head: this.bound(head), kind: 'cells' }])
    this.scrollTo(range.top, range.left)
  }

  /** Selects whole rows */
  selectRows(from: number, to = from): void {
    if (!this.rowCount || !this.colCount) return
    this.commitEdit()
    this.setSelections([this.rowsSelection(this.bound({ row: from, col: 0 }).row, this.bound({ row: to, col: 0 }).row)])
  }

  /** Selects whole columns */
  selectColumns(from: number, to = from): void {
    if (!this.rowCount || !this.colCount) return
    this.commitEdit()
    this.setSelections([this.colsSelection(this.bound({ row: 0, col: from }).col, this.bound({ row: 0, col: to }).col)])
  }

  /** Clears the selection */
  deselect(): void {
    this.commitEdit()
    this.setSelections([])
  }

  /** Selected ranges */
  getSelection(): Range[] {
    return this.selections.map((s) => this.rangeOf(s))
  }

  /** Gives the grid focus */
  focus(): void {
    this.input.focus({ preventScroll: true })
  }

  /** Shows the on-screen keyboard only while typing text, not when just selecting or over the calendar and lists of choices */
  private showKeyboard(on: boolean): void {
    const mode = on || !this.touch ? '' : 'none'
    if (this.input.inputMode === mode) return
    this.input.inputMode = mode
    if (!on || !this.touch || document.activeElement !== this.input) return
    // It does not open while the input keeps the focus, so focus it again
    this.refocusing = true
    this.input.blur()
    this.focus()
    this.refocusing = false
  }

  /** Scrolls just enough to show a cell */
  scrollTo(row: number, col: number): void {
    const g = this.geometry()
    if (row >= g.fixedRows && row < g.rowTail) {
      const top = this.rowAxis.offset(row)
      const bottom = top + this.rowAxis.size(row)
      if (top < this.scrollY + g.frozenH) this.moveY(top - g.frozenH)
      else if (bottom > this.scrollY + g.bodyH - g.tailH) this.moveY(Math.min(bottom - g.bodyH + g.tailH, top - g.frozenH))
    }
    if (col >= g.fixedCols && col < g.colTail) {
      const left = this.colAxis.offset(col)
      const right = left + this.colAxis.size(col)
      if (left < this.scrollX + g.frozenW) this.moveX(left - g.frozenW)
      else if (right > this.scrollX + g.bodyW - g.tailW) this.moveX(Math.min(right - g.bodyW + g.tailW, left - g.frozenW))
    }
    this.render()
  }

  /** Error message of a cell, or an empty string */
  getError(row: number, key: Key): string {
    const col = this.colIndex(key)
    return col < 0 || !this.isRowLoaded(row) || this.model.source(row) < 0 ? '' : this.errorOf(this.getValue(row, key), this.context(row, col))
  }

  /** Position and size of a cell from the top left of the window, for placing your own popups */
  getCellRect(row: number, key: Key): { x: number; y: number; width: number; height: number } | null {
    const col = this.colIndex(key)
    if (col < 0 || row < 0 || row >= this.rowCount) return null
    const { x, y, w, h } = this.screenBox({ row, col })
    return { x, y, width: w, height: h }
  }

  /** Sets column widths to fit the visible rows, as if set by hand. Defaults to all columns */
  fitColumns(keys: Key[] = this.cols.map((c) => c.key)): void {
    for (const k of keys) {
      const col = this.colIndex(k)
      if (col >= 0 && this.colAxis.size(col)) this.widths.set(k, this.idealWidth(col))
    }
    this.columnsChanged()
  }

  /** Appends rows while scrolling. Not part of undo or the difference */
  appendData(rows: Row[]): void {
    this.commitEdit()
    this.model.append(rows)
    this.staleFormulas()
    this.refreshKeepingPlace()
  }

  // ---------------------------------------------------------------- Loading from a server, and applying incoming data

  private remote: BlockLoader | null = null
  private remoteSummary: Record<Key, unknown> | null = null
  /** The end found from loaded rows, when the total is not known */
  private remoteEnd = Infinity
  private touched = new Set<Row>()

  /** The server decides the order of rows, so features that change the order here are turned off */
  private restrictRemote(): void {
    if (!this.opts.dataSource) return
    Object.assign(this.opts, {
      remoteData: true, allowInsertRow: false, allowRemoveRow: false, allowRowLayout: false, allowMerge: false, allowGrouping: false,
      groupBy: [], tree: undefined, pagination: false, formulas: false, minRows: 0, minSpareRows: 0, initialRows: 0,
    })
  }

  private connect(): void {
    this.remote?.stop()
    this.remote = null
    this.remoteSummary = null
    this.remoteEnd = Infinity
    const { dataSource } = this.opts
    if (!dataSource) return
    const loader = new BlockLoader(dataSource, {
      query: () => ({ sort: this.getSort(), filters: this.getFilters() }),
      loaded: (start, { rows, total, summary }, first) => {
        const before = this.model.rows.length
        this.model.put(start, rows.slice(0, loader.size))
        // When the total is not known, assume that more rows follow only if the block came back full
        const end = start + rows.length
        if (rows.length < loader.size) this.remoteEnd = Math.min(this.remoteEnd, end)
        const size = total ?? Math.min(this.remoteEnd, Math.max(before, end + 1))
        this.model.resize(size)
        if (summary) this.remoteSummary = summary
        if (first && !this.opts.columns && !this.cols.length) this.setupColumns()
        this.staleTotals()
        if (size !== before || first) this.layout()
        else this.schedule(true, true)
        this.rescan()
      },
      drop: (start, end) => {
        const part = this.model.rows.slice(start, end)
        if (part.some((r) => this.touched.has(r) || this.model.isTouched(r) || this.details.has(r))) return false
        for (let s = start; s < end && s < this.model.rows.length; s++) this.model.rows[s] = PENDING
        return true
      },
      failed: (start, end, error) => {
        this.updateCover()
        this.emit('loadError', error, { start, end })
      },
    })
    this.remote = loader
    loader.want(0, Math.max(0, Math.ceil(this.size.h / this.rowBase)), true)
    this.updateCover()
  }

  /** Loads all dataSource rows again. Unsaved edits are lost */
  reloadRows(): void {
    if (!this.remote) return
    this.cancelEdit()
    this.touched.clear()
    this.model.load([])
    this.clearHistory()
    this.remoteSummary = null
    this.remoteEnd = Infinity
    this.selections = []
    this.moveY(0)
    this.refreshView()
    this.remote.reset(0, Math.max(0, Math.ceil(this.size.h / this.rowBase)))
    this.updateCover()
  }

  /** Whether a row has arrived. Always true without dataSource */
  isRowLoaded(row: number): boolean {
    return row >= 0 && row < this.rowCount && this.model.row(row) !== PENDING
  }

  /** Loads rows from first to last even if they are not visible */
  async loadRows(first: number, last: number): Promise<void> {
    await this.remote?.ensure(Math.max(0, first), Math.min(last, this.rowCount - 1))
  }

  private queue: Required<RowsSync> = { upsert: [], remove: [] }
  private queueTimer = 0
  private queueCost = 0
  private ids: Map<unknown, Row> | null = null
  private idRows: Row[] | null = null

  /** Applies rows changed elsewhere. Needs rowId. Calls close together are drawn once. Selection, scrolling and unsaved edits stay, and it is not part of undo or the difference */
  syncRows({ upsert = [], remove = [] }: RowsSync): void {
    if (this.opts.rowId === undefined) throw new Error('syncRows needs the rowId option')
    if (remove.length && this.queue.upsert.length) this.flushSync()
    for (const r of upsert) this.queue.upsert.push(r)
    for (const r of remove) this.queue.remove.push(r)
    // When there are many rows and applying them takes long, leave gaps so that the grid stays responsive
    this.queueTimer ||= setTimeout(() => this.flushSync(), Math.max(16, this.queueCost * 3)) as unknown as number
  }

  /** Applies waiting syncRows calls now */
  flushSync(): void {
    clearTimeout(this.queueTimer)
    this.queueTimer = 0
    const { upsert, remove } = this.queue
    if (!upsert.length && !remove.length) return
    this.queue = { upsert: [], remove: [] }
    const start = performance.now()
    const id = this.opts.rowId!
    const { model } = this
    if (this.idRows !== model.rows || !this.ids || this.ids.size !== model.rows.length) this.ids = new Map(model.rows.map((r) => [readCell(r, id), r]))
    const { ids } = this
    if (remove.length) {
      const gone = new Set(remove.flatMap((v) => ids.get(v) ?? []) as Row[])
      for (const v of remove) ids.delete(v)
      // Row numbers in the history would shift, so undo is no longer possible
      if (gone.size) {
        model.drop(gone)
        this.clearHistory()
      }
    }
    const flash = new Map<Row, Set<Key>>()
    const fresh: Row[] = []
    const changed = new Set<Key>()
    for (const next of upsert) {
      const key = readCell(next, id)
      const row = ids.get(key)
      if (!row) {
        const copy = this.getSourceCopy(next)
        ids.set(key, copy)
        fresh.push(copy)
        continue
      }
      const keys = model.merge(row, next)
      if (!keys.length) continue
      for (const k of keys) changed.add(k)
      if (this.opts.flashChanges) flash.set(row, new Set([...(flash.get(row) ?? []), ...keys]))
    }
    for (const r of fresh) model.rows.push(r)
    this.idRows = model.rows
    this.staleFormulas()
    const ordered = this.computed.size > 0 || this.opts.formulas || [...this.sorts.map((s) => s.key), ...this.filters.keys(), ...this.groupKeys].some((k) => changed.has(k))
      || (!!this.opts.tree && (changed.has(this.opts.tree.id) || changed.has(this.opts.tree.parent)))
    if (fresh.length || remove.length || (changed.size && ordered && (this.model.view || this.nested))) this.refreshKeepingPlace()
    else if (changed.size) {
      this.staleTotals()
      for (const x of model.extras) x.values.clear()
      this.schedule(true)
      this.syncInput()
    }
    if (flash.size) this.flash(flash)
    this.queueCost = performance.now() - start
  }

  /** Keeps the rows in view and the selection in place, even if the order changes */
  private refreshKeepingPlace(): void {
    const { first } = this.seenRows
    // Heading rows are rebuilt, so tell them apart by name
    const same = (r: number): unknown => {
      const x = this.extraAt(r)
      return x ? `${x.kind} ${x.id}` : this.model.row(r)
    }
    const seen = this.scrollY > 0 && first < this.rowCount ? same(first) : undefined
    const shift = this.scrollY - (first < this.rowAxis.count ? this.rowAxis.offset(first) : 0)
    const { selections, editing, copied } = this
    const keep = selections.map((s) => [s.anchor, s.head, s.active].map((p) => same(p.row)))
    const edited = editing && this.model.row(editing.row)
    this.refreshView(true)
    const at = new Map<unknown, number>()
    if (seen || keep.length) for (let r = 0; r < this.rowCount; r++) at.set(same(r), r)
    this.selections = selections.flatMap((s, i) => {
      if (s.kind === 'cols') return this.rowCount ? [{ ...s, head: { ...s.head, row: this.rowCount - 1 } }] : []
      const [a, h, c] = keep[i].map((r) => at.get(r))
      // For a range whose shape changes because rows came in between, keep only the cell that takes input
      if (a !== undefined && h !== undefined && c !== undefined && h - a === s.head.row - s.anchor.row) return [{ ...s, anchor: { ...s.anchor, row: a }, head: { ...s.head, row: h }, active: { ...s.active, row: c } }]
      return c === undefined ? [] : [{ kind: 'cells' as const, anchor: { ...s.active, row: c }, head: { ...s.active, row: c }, active: { ...s.active, row: c } }]
    })
    if (editing) {
      const row = edited ? at.get(edited) : undefined
      if (row === undefined) this.cancelEdit()
      else editing.row = row
    }
    this.copied = this.model.view ? null : copied
    const to = seen === undefined ? undefined : at.get(seen)
    if (to !== undefined) this.moveY(this.rowAxis.offset(to) + shift)
    this.syncInput()
    this.render(true, true)
  }

  private flashing = new Map<Row, { keys: Set<Key>; until: number }>()

  private flash(cells: Map<Row, Set<Key>>): void {
    const until = performance.now() + 700
    for (const [row, keys] of cells) this.flashing.set(row, { keys, until })
    this.schedule(true)
    setTimeout(() => {
      const now = performance.now()
      for (const [row, f] of this.flashing) if (f.until <= now + 20) this.flashing.delete(row)
      this.schedule(true)
    }, 720)
  }

  /** Appends rows as they arrive. Takes readNdjson, or any async iterable of rows. Returns the number of rows added */
  async stream(source: AsyncIterable<Row | Row[]>, { signal }: { signal?: AbortSignal } = {}): Promise<number> {
    let waiting: Row[] = []
    let timer = 0
    let cost = 0
    let count = 0
    const flush = () => {
      clearTimeout(timer)
      timer = 0
      if (!waiting.length || this.abort.signal.aborted) return
      const start = performance.now()
      for (const r of waiting) this.model.rows.push(this.getSourceCopy(r))
      waiting = []
      if (!this.opts.columns && !this.cols.length) this.setupColumns()
      this.staleFormulas()
      this.refreshKeepingPlace()
      cost = performance.now() - start
    }
    try {
      for await (const part of source) {
        if (signal?.aborted || this.abort.signal.aborted) break
        // In a grid whose rows are arrays, only an array of arrays counts as several rows
        const rows = (Array.isArray(part) && (!part.length || typeof part[0] === 'object') ? part : [part]) as Row[]
        for (const r of rows) waiting.push(r)
        count += rows.length
        timer ||= setTimeout(flush, Math.max(50, cost * 3)) as unknown as number
      }
    } finally {
      flush()
    }
    return count
  }

  /** Finds invalid values in all rows. Rows hidden by a filter have row -1 */
  validate(): InvalidCell[] {
    const out: InvalidCell[] = []
    const visual = this.model.view && new Map(this.model.view.map((s, v) => [s, v]))
    this.model.rows.forEach((rowData, sourceRow) => {
      if (rowData === PENDING) return
      const row = visual ? (visual.get(sourceRow) ?? -1) : sourceRow
      this.cols.forEach((column, col) => {
        if (this.model.merges.some((m) => covers(m, sourceRow, col) && (m.top !== sourceRow || m.left !== col))) return
        const value = this.read(rowData, column.key)
        const message = this.errorOf(value, { row, sourceRow, col, column, rowData })
        if (message) out.push({ row, sourceRow, key: column.key, value, message })
      })
    })
    return out
  }

  /** All rows after sorting and filtering. With pages, the rows of every page */
  private sourceRows(): Row[] {
    const view = this.whole()
    return view ? view.map((s) => this.model.rows[s]) : this.model.rows
  }

  /** Source row numbers after sorting and filtering, across all pages */
  getRowOrder(): number[] {
    return this.whole()?.slice() ?? this.model.rows.map((_, s) => s)
  }

  /** Number of rows, including those hidden by a filter */
  getSourceRowCount(): number {
    return this.model.rows.length
  }

  /** Reads one cell by source row number, even if it is not on screen */
  getSourceCell(sourceRow: number, key: Key): { value: unknown; text: string; format: CellFormat; formula?: string } | undefined {
    const row = this.model.rows[sourceRow]
    const col = this.colIndex(key)
    if (!row || col < 0) return undefined
    const value = this.read(row, key)
    const raw = readCell(row, key)
    return { value, text: this.rowText(row, this.cols[col]), format: { ...this.model.format(row, key) }, ...(this.opts.formulas && isFormula(raw) && { formula: raw }) }
  }

  /** Throws if some dataSource rows have not arrived, to avoid exporting blanks */
  assertLoaded(): void {
    if (this.remote && this.model.rows.includes(PENDING)) throw new Error(this.t.notLoaded)
  }

  /** CSV in screen order, without hidden columns. For a file opened in Excel, put \uFEFF at the start */
  toCsv({ separator = ',', headers = true, sanitize = false }: CsvOptions = {}): string {
    this.assertLoaded()
    const cols = this.cols.filter((c) => !this.hidden.has(c.key))
    const text = (v: unknown, c?: Column) => {
      const s = c?.type === 'json' ? jsonText(v) : valueToText(v)
      return sanitize && typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
    }
    const body = this.sourceRows().map((r) => cols.map((c) => text(this.read(r, c.key), c)))
    return toDelimited(headers ? [cols.map((c) => text(this.titleOf(this.cols.indexOf(c)))), ...body] : body, separator)
  }

  /** Removes the grid from the page */
  destroy(): void {
    this.remote?.stop()
    clearTimeout(this.queueTimer)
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
    for (const d of [...this.detailEls.keys()]) this.closeDetail(d)
    clearTimeout(this.noticeTimer)
    clearTimeout(this.statsTimer)
    clearTimeout(this.liveTimer)
    this.notice?.remove()
    this.live.remove()
    this.status?.el.remove()
    this.panel?.el.remove()
    this.toolbar?.el.remove()
    this.bar?.el.remove()
    for (const name of ['--rg-top', '--rg-row-line', '--rg-col-line', '--rg-pad', '--rg-pad-y', '--rg-stripe-now']) this.root.style.removeProperty(name)
    for (const a of ['role', 'aria-label', 'aria-busy']) this.root.removeAttribute(a)
    this.pager?.el.remove()
    this.cover?.remove()
    this.scroller.remove()
    this.root.classList.remove('rg', 'rg-focus')
  }

  // ---------------------------------------------------------------- Columns, rows and sizes

  private words: { locale: string; own: Partial<Labels> | undefined; is: Language } | null = null

  private get lang(): Language {
    const { locale, labels: own } = this.opts
    if (this.words?.locale !== locale || this.words.own !== own) this.words = { locale, own, is: languageOf(locale, own) }
    return this.words.is
  }

  private get t(): Language['t'] {
    return this.lang.t
  }

  /** Text for the editor and for copying. Numbers use the decimal separator of the language */
  private plainText(value: unknown, column: Column): string {
    if (column.type === 'json') return jsonText(value)
    const text = valueToText(value)
    return column.type === 'numeric' && typeof value === 'number' && this.lang.decimal === ',' ? text.replace('.', ',') : text
  }

  /** Order of columns before moving. Column numbers in the merges option refer to this */
  private baseKeys: Key[] = []

  private setupColumns(): void {
    this.staleFormulas()
    const { columns, detail } = this.opts
    const made = columns ? null : columnsFrom(this.model.rows, listsOf(detail).map((x) => x.key))
    // The columns come from the first rows, so check that the type suits the others too
    for (const c of made ?? []) {
      if ((c.type === 'numeric' || c.type === 'checkbox') && !this.model.rows.every((r) => cellTypes[c.type!].validate(readCell(r, c.key!), c))) delete c.type
    }
    const given = columns ?? made!
    this.cols = given.map((c, i) => {
      const key = c.key ?? i
      return { ...c, key, title: c.title ?? String(key), lettered: c.title === undefined && typeof key === 'number' }
    })
    this.baseKeys = this.cols.map((c) => c.key)
    this.hidden = new Set(this.cols.filter((c) => c.hidden).map((c) => c.key))
    this.indexComputed()
  }

  private indexComputed(): void {
    this.computed = new Map(this.cols.filter((c) => c.compute).map((c) => [c.key, c]))
  }

  private columnsChanged(): void {
    this.layout()
    this.rescan()
    this.emit('columnsChange', this.getColumnState())
  }

  /** Changes the order. Returns false if merged columns would be separated */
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
    const ops: Op[] = [this.columnsOp(to), ...this.refit((r) => r, (c) => at.get(from[c])!)]
    if (merges.length) ops.push({ type: 'merge', from: merges, to: moved })
    this.run(ops, source)
    return true
  }

  /** Finds the first row (column) that is not hidden from i in the direction of dir, or else in the other direction */
  private shown(axis: Axis, i: number, dir: number, skip: (n: number) => boolean = () => false): number {
    for (let n = i; n >= 0 && n < axis.count; n += dir) if (axis.size(n) > 0 && !skip(n)) return n
    for (let n = i; n >= 0 && n < axis.count; n -= dir) if (axis.size(n) > 0 && !skip(n)) return n
    return i
  }

  private visibleCol(col: number, dir: number): number {
    return this.shown(this.colAxis, col, dir)
  }

  private visibleRow(row: number, dir: number): number {
    return this.shown(this.rowAxis, row, dir, this.details.size ? (n) => this.extraAt(n)?.kind === 'detail' : undefined)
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
        if (this.colAxis.size(col) > 0 && this.matches(this.read(data, this.cols[col].key), this.cols[col], this.model.format(data, this.cols[col].key)?.numberFormat)) f.hits.push(row * COLS + col)
      }
    }
    f.done = row >= this.rowCount || f.hits.length >= FIND_LIMIT
    this.showCount()
    if (!f.done) f.timer = setTimeout(() => this.scan(row)) as unknown as number
  }

  private matches(value: unknown, column: Column, code?: string): boolean {
    return !!this.find && !isEmpty(value) && this.displayText(value, column, code).toLowerCase().includes(this.find.query)
  }

  /** Searches again, because values or the order changed */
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
    const total = `${this.t.number(f.hits.length)}${f.done && f.hits.length < FIND_LIMIT ? '' : '+'}`
    this.findBar?.setCount(n ? `${this.t.number(n)} / ${total}` : total)
  }

  private colIndex(key: Key): number {
    return this.cols.findIndex((c) => c.key === key)
  }

  private newRow(): Row {
    if (this.opts.createRow) return this.opts.createRow()
    const sample = this.model.rows[0] ?? (typeof this.cols[0]?.key === 'number' ? [] : {})
    const row: Row = Array.isArray(sample) ? new Array(Math.max(sample.length, this.colCount)).fill(null) : {}
    for (const c of this.cols) if (!c.compute) writeCell(row, c.key, this.defaultOf(c))
    return row
  }

  private defaultOf(c: Column): unknown {
    return typeof c.defaultValue === 'function' ? c.defaultValue() : (c.defaultValue ?? null)
  }

  private fillInitialRows(): void {
    if (!this.model.rows.length && this.opts.initialRows) this.model.load(Array.from({ length: this.opts.initialRows }, () => this.newRow()))
    const op = this.spareOp()
    if (!op) return
    this.model.apply(op)
  }

  /** A row in which nothing was entered. Includes rows that hold only default values */
  private isEmptyRow(row: Row): boolean {
    return this.cols.every((c) => {
      if (c.compute) return true
      const v = readCell(row, c.key)
      return isEmpty(v) || v === (c.uncheckedValue ?? false) || (typeof c.defaultValue !== 'function' && sameValue(v, c.defaultValue))
    })
  }

  /** Operation that adds rows at the end to satisfy minRows and minSpareRows */
  private spareOp(): Op | null {
    const { minRows, minSpareRows, maxRows } = this.opts
    const { rows } = this.model
    let spare = 0
    while (spare < minSpareRows && spare < rows.length && this.isEmptyRow(rows[rows.length - 1 - spare])) spare++
    const missing = Math.min(Math.max(minRows - rows.length, minSpareRows - spare), maxRows - rows.length)
    return missing > 0 ? { type: 'insert', items: Array.from({ length: missing }, (_, i) => ({ source: rows.length + i, visual: this.rowCount + i, row: this.newRow() })) } : null
  }

  private page = 1
  private pageSize = 0
  private pager: Pager | null = null
  /** All rows before paging or collapsing. null means the same order as the source data */
  private wholeView: number[] | null = null
  private wholeStale = false
  private shownTotal = 0
  private kept = 0

  /** All rows, including those on other pages and in collapsed groups (row numbers in the source data) */
  private whole(): number[] | null {
    if (!this.nested && !this.details.size && (!this.opts.pagination || this.opts.remoteData)) return this.model.view
    if (this.wholeStale) {
      this.wholeView = this.computeView(true)
      this.wholeStale = false
    }
    return this.wholeView
  }

  /** Current page, page size and totals */
  getPage(): PageState {
    const { pagination: p, remoteData } = this.opts
    const total = p && remoteData ? ((p !== true && p.total) || this.model.rows.length) : this.nested ? this.shownTotal : (this.whole()?.length ?? this.model.rows.length)
    const pageSize = p ? this.pageSize : Math.max(1, total)
    return { page: this.page, pageCount: Math.max(1, Math.ceil(total / pageSize)), pageSize, total }
  }

  /** Goes to a page, counted from 1 */
  setPage(page: number): void {
    this.commitEdit()
    const to = clamp(Math.round(page), 1, this.getPage().pageCount)
    if (!this.opts.pagination || to === this.page) return
    this.page = to
    this.turned()
  }

  /** Changes the number of rows per page */
  setPageSize(size: number): void {
    this.commitEdit()
    if (!this.opts.pagination || size < 1 || size === this.pageSize) return
    // Go to the page that keeps the current first row in view
    this.page = Math.floor(((this.page - 1) * this.pageSize) / size) + 1
    this.pageSize = size
    this.turned()
  }

  private turned(): void {
    if (!this.opts.remoteData) this.refreshView()
    this.moveY(0)
    this.setSelections([])
    this.updatePager()
    this.emit('page', this.getPage())
  }

  /** Matches the page navigation bar to the current options and number of rows */
  private updatePager(): void {
    const p = this.opts.pagination
    if (!p) {
      this.pager?.el.remove()
      this.pager = null
    } else {
      const given = p === true ? {} : p
      this.pageSize ||= given.pageSize ?? 100
      this.pager ??= new Pager(this.root, this.t, given.pageSizes ?? [], (n) => this.setPage(n), (n) => this.setPageSize(n))
      this.pager.update(this.getPage())
    }
    this.updateParts()
  }

  // ---------------------------------------------------------------- Parts around the grid

  private status: StatusBar | null = null
  private statusFor: unknown = null
  private panel: SidePanel | null = null
  private statsTimer = 0

  /** Sets up the parts around the grid from the options, and gives the remaining space to the grid */
  private updateParts(): void {
    const { statusBar, sidePanel, pagination, ariaLabel } = this.opts
    this.root.setAttribute('aria-label', ariaLabel ?? this.t.table)
    if (this.statusFor !== statusBar) {
      this.status?.el.remove()
      this.status = statusBar ? new StatusBar(this.root, this.t, statusBar === true ? undefined : statusBar) : null
      this.statusFor = statusBar
    }
    if (!sidePanel) {
      this.panel?.el.remove()
      this.panel = null
    } else this.panel ??= this.makePanel()
    this.updateBars()
    const s = this.scroller.style
    const below = [...(pagination ? ['var(--rg-pager, 38px)'] : []), ...(statusBar ? ['var(--rg-status, 28px)'] : [])]
    const bottom = below.length ? `calc(${below.join(' + ')})` : ''
    s.bottom = bottom
    s.right = this.panel ? `${this.panel.el.offsetWidth}px` : ''
    if (this.pager) this.pager.el.style.bottom = statusBar ? 'var(--rg-status, 28px)' : ''
    if (this.panel) this.panel.el.style.bottom = bottom
    this.panel?.update()
    if (!this.status) return
    const total = this.dataTotal
    this.status.showRows(total, this.opts.remoteData ? total : this.model.rows.length, this.model.checked.size)
    this.updateStats()
  }

  /** Whether there is room for the toolbar and formula bar */
  private tall = false
  private toolbar: Toolbar | null = null
  private toolbarFor = ''
  private bar: FormulaBar | null = null

  /** Adds or removes the toolbar and formula bar to match the options, and moves the grid down to make room */
  private updateBars(): void {
    const { toolbar, formulaBar, readOnly, allowFormat, allowMerge, allowColumnType, remoteData } = this.opts
    // While hidden, keep what was there before
    if (this.root.clientHeight) this.tall = this.root.clientHeight >= BARS_MIN
    const { tall } = this
    const given = !tall || !toolbar || readOnly ? [] : toolbar === true ? TOOLBAR_ITEMS : toolbar
    const items = given.filter((x) => !x || x === 'undo' || x === 'redo' || (x === 'merge' ? allowMerge : x === 'columnType' ? allowColumnType && !remoteData : allowFormat))
      .filter((x, i, all) => x || (i > 0 && all[i - 1] && all.slice(i).some(Boolean)))
    const now = items.join()
    if (!this.toolbar || this.toolbarFor !== now) {
      this.toolbar?.el.remove()
      this.toolbar = items.length ? new Toolbar(this.bar?.el ?? this.scroller, this.t, items, (item, b, byKeyboard) => this.useTool(item, b, byKeyboard)) : null
      this.toolbarFor = now
    }
    // Keep the box while typing, even if the on-screen keyboard makes the grid lower
    if (formulaBar && (tall || this.bar?.focused)) this.bar ??= this.makeBar()
    else {
      this.bar?.el.remove()
      this.bar = null
    }
    const above = [...(this.toolbar ? ['var(--rg-toolbar, 36px)'] : []), ...(this.bar ? ['var(--rg-formula, 32px)'] : [])]
    this.root.style.setProperty('--rg-top', above.length ? `calc(${above.join(' + ')})` : '0px')
    if (this.bar) this.bar.el.style.top = this.toolbar ? 'var(--rg-toolbar, 36px)' : '0'
    this.toolbar?.fade()
    this.syncBars()
  }

  /** Shows the state of the selected cell in the toolbar and formula bar */
  private syncBars(): void {
    this.toolbar?.update((item) => this.toolState(item))
    this.bar?.show(this.barContent())
  }

  private toolState(item: ToolbarItem): ToolState {
    if (this.opts.loading) return { disabled: true }
    if (item === 'undo') return { disabled: !this.canUndo }
    if (item === 'redo') return { disabled: !this.canRedo }
    const a = this.active
    if (!a) return { disabled: true }
    if (item === 'merge') {
      const r = this.rangeOf(this.selections[this.selections.length - 1])
      const pressed = this.merges.some((m) => sameRange(m, r))
      return { pressed, disabled: !!this.model.view || this.selections.length > 1 || (isOneCell(r) && !pressed) }
    }
    const column = this.cols[a.col]
    const f = this.model.format(this.model.row(a.row), column.key)
    if (item === 'bold' || item === 'italic' || item === 'underline') return { pressed: !!f?.[item] }
    if (item === 'columnType') return { text: this.typeName(typeOf(column)), disabled: !this.typesFor(column).length }
    if (item === 'numberFormat') return { disabled: !canFormat(column) }
    if (item === 'visuals') return { disabled: column.type !== 'numeric' || !!column.renderer }
    if (item === 'percent' || item === 'comma' || item === 'decimalLess' || item === 'decimalMore') {
      const code = this.currentCode(a.row, a.col)
      const disabled = !canFormat(column) || column.type === 'date' || column.type === 'time' || column.type === 'datetime' || (!!code && isDateCode(code))
      return { disabled, ...(item === 'percent' && { pressed: !!code && isPercentCode(code) }), ...(item === 'comma' && { pressed: !!code && !isDateCode(code) && isGroupedCode(code) }) }
    }
    if (item === 'fontSize') return { text: this.t.number(f?.fontSize ?? FONT_SIZE) }
    if (item === 'color' || item === 'background') return { color: f?.[item] }
    if (item === 'align') return { align: f?.align ?? column.align ?? cellTypes[column.type ?? 'text'].align }
    return {}
  }

  private useTool(item: ToolbarItem, button: HTMLElement, byKeyboard: boolean): void {
    this.commitEdit()
    this.showKeyboard(false)
    if (item === 'undo') this.undo()
    else if (item === 'redo') this.redo()
    else if (item === 'bold' || item === 'italic' || item === 'underline') this.toggleFormat(item)
    else if (item === 'merge') this.toggleMerge()
    else if (item === 'clearFormat') this.clearLook()
    else if (item === 'percent' || item === 'comma' || item === 'decimalLess' || item === 'decimalMore') this.stepFormat(item)
    else {
      const popup = this.openPopup(() => {
        // Wait until the press ends, so that the button can tell that it closed its own list
        setTimeout(() => button.setAttribute('aria-expanded', 'false'))
      })
      button.setAttribute('aria-expanded', 'true')
      fillMenu(popup, (item === 'columnType' ? this.typeChoices(this.selectedCols().map((c) => this.cols[c].key))! : this.formatItems().find((x) => x.id === item)!).items!)
      const box = button.getBoundingClientRect()
      popup.show(box.left, box.bottom + 2, box.height + 4)
      if (byKeyboard) popup.el.querySelector<HTMLElement>('.rg-item:enabled, .rg-color')?.focus()
    }
    // With the keyboard, stay on the toolbar to move on to other buttons
    if (!byKeyboard) this.focus()
  }

  private makeBar(): FormulaBar {
    const finish = () => {
      this.showKeyboard(false)
      this.focus()
    }
    const start = (bar: FormulaBar) => {
      if (this.editing) return
      bar.starting = true
      this.beginEdit('edit', true)
      bar.starting = false
    }
    return new FormulaBar(this.scroller, this.t, {
      input: () => {
        const { bar } = this
        if (!bar) return
        start(bar)
        if (this.editing) this.input.value = bar.field.value
        else bar.show(this.barContent(), true)
      },
      key: (e) => {
        if (e.isComposing || e.keyCode === 229) return
        if (this.opts.beforeKeyDown?.(e) === false) return e.preventDefault()
        const ctrl = isMac ? e.metaKey : e.ctrlKey
        if (e.key === 'Enter' && (e.altKey || ctrl)) start(this.bar!)
        if (!this.editing) {
          if (e.key !== 'Enter' && e.key !== 'Escape') return
        } else if (!this.editKey(e, ctrl)) return
        e.preventDefault()
        e.stopPropagation()
        if (this.editing) this.input.value = this.bar!.field.value
        else finish()
      },
      focus: (e) => {
        if (this.editing) {
          // Choices and the calendar are only for typing in the cell
          this.closeDrops()
          this.editing.mode = 'edit'
        }
        this.entered(e)
      },
      blur: (e) => this.left(e),
      done: (commit) => {
        if (commit) this.commitEdit()
        else this.cancelEdit()
        finish()
      },
    }, this.abort.signal)
  }

  private barContent(): BarContent {
    const a = this.active
    if (!a) return { name: '', text: '', readOnly: true, editing: false }
    const column = this.cols[a.col]
    const extra = this.extraAt(a.row)
    const secret = column.type === 'password'
    const at = this.model.source(a.row) + 1
    return {
      name: extra ? '' : this.opts.formulas || !this.titleOf(a.col) || column.lettered ? `${columnName(a.col)}${at}` : `${this.titleOf(a.col)} ${at}`,
      text: extra ? valueToText(this.extraValue(extra, column.key))
        : !this.isRowLoaded(a.row) ? ''
        : secret ? (isEmpty(this.getValue(a.row, column.key)) ? '' : '•••')
        : this.editing ? this.input.value : this.editText(a),
      readOnly: secret || !this.isTypable(a) || !!this.opts.loading,
      editing: !!this.editing,
      maxLength: column.maxLength,
    }
  }

  /** Text to start editing with. Formulas are not calculated */
  private editText({ row, col }: Pos): string {
    const column = this.cols[col]
    const raw = this.getRawValue(row, column.key)
    const value = this.opts.formulas && isFormula(raw) && !column.compute ? raw : this.getValue(row, column.key)
    if (typeof value === 'number' && !column.parser && isPercentCode(this.currentCode(row, col) ?? '')) return `${this.plainText(Number((value * 100).toPrecision(15)), column)}%`
    return column.type === 'select' || column.type === 'multiselect' ? this.displayText(value, column) : this.plainText(value, column)
  }

  private makePanel(): SidePanel {
    return new SidePanel(this.root, this.t, {
      state: () => ({
        columns: this.cols.map((c, i) => ({ key: c.key, title: this.titleOf(i), hidden: this.hidden.has(c.key), filtered: this.filters.has(c.key) })),
        groupBy: this.getGroupBy(),
        layout: this.opts.allowColumnLayout,
        grouping: this.opts.allowGrouping && !this.opts.tree,
      }),
      show: (key, on) => (on ? this.showColumns([key]) : this.hideColumns([key])),
      showAll: (on) => (on ? this.showColumns() : this.hideColumns(this.cols.slice(1).map((c) => c.key))),
      move: (key, by) => {
        const i = this.colIndex(key)
        this.moveColumns(i, 1, by < 0 ? i - 1 : i + 2)
      },
      group: (keys) => this.setGroupBy(keys),
      fillFilter: (host, key) => this.fillFilterFor(host, key),
      toggled: () => {
        // When called while being built, the caller arranges the parts again
        if (this.panel) this.layout()
      },
    })
  }

  /** Opens the side panel. null closes it */
  openPanel(name: PanelName | null): void {
    this.panel?.show(name)
  }

  /** Number of rows after filtering. Headings and details do not count */
  private get dataTotal(): number {
    return this.nested || this.details.size ? this.kept : this.getPage().total
  }

  /** Count, sum, average, minimum and maximum of the selection */
  getSelectionStats(): SelectionStats {
    const s = newStats()
    for (const _ of this.statSteps(s)) void _
    return s
  }

  /** Totals the selection row by row. Overlapping ranges are counted only once */
  private *statSteps(s: SelectionStats): Generator<void> {
    const ranges = this.getSelection()
    for (const [i, r] of ranges.entries()) {
      const before = ranges.slice(0, i)
      for (let row = r.top; row <= r.bottom && row < this.rowCount; row++) {
        yield
        if (!this.rowAxis.size(row) || this.model.source(row) < 0) continue
        const data = this.model.row(row)
        for (let col = r.left; col <= r.right; col++) {
          if (!this.colAxis.size(col) || before.some((b) => covers(b, row, col)) || (this.merges.length && this.isHidden(row, col))) continue
          s.cells++
          const v = this.read(data, this.cols[col].key)
          if (isEmpty(v)) continue
          s.count++
          if (typeof v !== 'number' || !Number.isFinite(v)) continue
          s.numbers++
          s.sum += v
          if (s.min === null || v < s.min) s.min = v
          if (s.max === null || v > s.max) s.max = v
        }
      }
    }
    s.sum = Number(s.sum.toPrecision(14))
    if (s.numbers) s.avg = s.sum / s.numbers
  }

  /** Counts a little at a time, so that a large range does not block the grid */
  private updateStats(): void {
    if (!this.status) return
    clearTimeout(this.statsTimer)
    const stats = newStats()
    const steps = this.statSteps(stats)
    const work = () => {
      const until = performance.now() + 10
      for (let n = 0; ; n++) {
        if (steps.next().done) return this.status?.showStats(stats)
        if (n % 64 === 0 && performance.now() > until) break
      }
      this.statsTimer = setTimeout(work) as unknown as number
    }
    this.statsTimer = setTimeout(work, 40) as unknown as number
  }

  // ---------------------------------------------------------------- Announcements

  private uid = `rg-${Math.random().toString(36).slice(2, 9)}`
  private live = document.createElement('div')
  private liveTimer = 0
  private described = ''

  /** Tells screen readers. When the selection moves repeatedly, only the last position is read */
  private announce(text: string): void {
    if (!this.root.classList.contains('rg-focus')) return
    clearTimeout(this.liveTimer)
    this.liveTimer = setTimeout(() => (this.live.textContent = text), 80) as unknown as number
  }

  private describe(): string {
    const { t } = this
    const s = this.selections[this.selections.length - 1]
    if (!s) return ''
    if (!this.isSingle(s)) {
      const r = this.rangeOf(s)
      return t.areaOf(this.t.number(r.bottom - r.top + 1), this.t.number(r.right - r.left + 1))
    }
    const { row, col } = s.active
    const column = this.cols[col]
    const x = this.extraAt(row)
    if (x) return [valueToText(this.extraValue(x, column.key)) || t.blank, this.titleOf(col), ...(x.kind === 'group' ? [x.open ? t.opened : t.closed] : [])].join(', ')
    if (!this.isRowLoaded(row)) return t.pending
    const value = this.getValue(row, column.key)
    const error = this.errorOf(value, this.context(row, col))
    const source = this.model.source(row)
    const open = this.opts.tree && col === this.treeCol && this.treeInfo?.branch[source] ? !this.collapsed.has(this.treeId(source)) : null
    return [
      column.type === 'password' && !isEmpty(value) ? '•••' : this.displayText(value, column, this.codeAt(row, col)) || t.blank,
      this.titleOf(col),
      t.rowAt(this.t.number(source + 1)),
      ...(open === null ? [] : [open ? t.opened : t.closed]),
      ...(error ? [error] : []),
      ...(this.isReadOnly(row, col) ? [t.readOnly] : []),
      ...(this.model.format(this.model.row(row), column.key)?.comment ? [t.commented] : []),
    ].join(', ')
  }

  // ---------------------------------------------------------------- Tree rows

  private treeInfo: TreeInfo | null = null
  /** ids of collapsed rows */
  private collapsed = new Set<unknown>()

  private treeId(sourceRow: number): unknown {
    return this.opts.tree && this.model.rows[sourceRow] ? readCell(this.model.rows[sourceRow], this.opts.tree.id) : undefined
  }

  /** Opens or closes a tree row, group or detail. Leave out open to switch */
  toggleRow(row: number, open?: boolean): void {
    if (row < 0 || row >= this.rowCount) return
    const s = this.model.source(row)
    const extra = this.extraAt(row)
    if (extra ? extra.kind !== 'group' : !this.opts.tree) return this.toggleDetail(row, open)
    const id = extra ? extra.id : this.treeId(s)
    const now = !this.collapsed.has(id)
    if ((!extra && !this.treeInfo?.branch[s]) || open === now) return
    this.commitEdit()
    if (now) this.collapsed.add(id)
    else this.collapsed.delete(id)
    this.treeChanged()
  }

  /** Opens every row and group */
  expandAll(): void {
    this.commitEdit()
    this.collapsed.clear()
    this.treeChanged()
  }

  /** Closes every row and group */
  collapseAll(): void {
    this.commitEdit()
    this.collapsed = this.branchIds()
    this.treeChanged()
  }

  private branchIds(): Set<unknown> {
    const { tree } = this.opts
    if (!tree) return new Set(this.grouped ? this.groupIds() : [])
    const parents = new Set(this.model.rows.map((r) => readCell(r, tree.parent)))
    return new Set(this.model.rows.map((r) => readCell(r, tree.id)).filter((id) => parents.has(id)))
  }

  private treeChanged(): void {
    this.refreshKeepingRow()
    this.emit('collapse', [...this.collapsed])
  }

  /** Rebuilds the order. The same rows stay selected even if they move */
  private refreshKeepingRow(): void {
    const at = this.active && this.model.source(this.active.row)
    const extra = this.active && this.extraAt(this.active.row)
    this.refreshView()
    if (at === null) return
    const to = extra ? (this.model.view?.findIndex((s) => s < 0 && this.model.extras[-1 - s].id === extra.id && this.model.extras[-1 - s].kind === extra.kind) ?? -1) : this.toVisualRow(at)
    if (to < 0 || !this.active) return
    const p = { row: to, col: this.active.col }
    this.setSelections([{ kind: 'cells', anchor: p, active: p, head: p }])
  }

  // ---------------------------------------------------------------- Groups and details

  /** Whether rows can be expanded and collapsed in this order. Merging and moving rows are not available then */
  private get nested(): boolean {
    return !!this.opts.tree || this.grouped
  }

  private get grouped(): boolean {
    return !this.opts.tree && this.groupKeys.length > 0
  }

  private get groupKeys(): Key[] {
    const { groupBy } = this.opts
    return groupBy.length ? groupBy.filter((k) => this.colIndex(k) >= 0) : groupBy
  }

  private extraAt(row: number): Extra | undefined {
    const s = this.model.view?.[row] ?? 0
    return s < 0 ? this.model.extras[-1 - s] : undefined
  }

  /** Columns used for grouping */
  getGroupBy(): Key[] {
    return [...this.groupKeys]
  }

  /** Groups rows by columns. An empty array clears it */
  setGroupBy(keys: Key[]): void {
    if (this.opts.dataSource) return
    this.commitEdit()
    this.opts.groupBy = [...new Set(keys)]
    this.collapsed.clear()
    if (this.opts.groupCollapsed) this.collapsed = this.branchIds()
    this.page = 1
    this.refreshKeepingRow()
    this.emit('group', this.getGroupBy())
  }

  /** Information about a group heading row */
  getGroup(row: number): GroupInfo | undefined {
    const x = this.extraAt(row)
    return x?.kind === 'group' ? { key: x.key!, path: JSON.parse(x.id), level: x.level, open: x.open, sourceRows: [...x.members] } : undefined
  }

  /** Changes how a column is totalled. null removes it */
  setSummary(key: Key, summary: Column['summary'] | null): void {
    const col = this.colIndex(key)
    if (col < 0) return
    this.commitEdit()
    this.cols[col].summary = summary ?? undefined
    this.refreshView()
  }

  private groupText(row: Row, key: Key): string {
    const column = this.cols[this.colIndex(key)]
    const value = this.read(row, key)
    return column.groupText ? column.groupText(value) : isEmpty(value) ? '' : this.displayText(value, column)
  }

  private groupIds(): Set<string> {
    const out = new Set<string>()
    for (const row of this.model.rows) {
      const path: string[] = []
      for (const k of this.groupKeys) out.add(groupId([...path, path[path.length] = this.groupText(row, k)]))
    }
    return out
  }

  private arrangeGroups(order: number[]): ReturnType<typeof arrangeGroups> {
    const { rows } = this.model
    const compare = this.comparator()
    return arrangeGroups(order, {
      keys: this.groupKeys,
      text: (s, key) => this.groupText(rows[s], key),
      closed: this.collapsed,
      footer: this.opts.groupFooter,
      compare: (a, b) => {
        for (const { key, order } of this.sorts) {
          const c = this.cols[this.colIndex(key)]
          if (key !== a.key && !c?.summary) continue
          const d = key === a.key ? compare(this.read(rows[a.members[0]], key), this.read(rows[b.members[0]], key), order) : compare(this.subtotal(a, c), this.subtotal(b, c), order)
          if (d) return d
        }
        return compare(this.read(rows[a.members[0]], a.key!), this.read(rows[b.members[0]], a.key!), 'asc')
      },
    })
  }

  private subtotal(x: Extra, c: Column & { key: Key }): unknown {
    if (!c.summary) return undefined
    if (!x.values.has(c.key)) x.values.set(c.key, summarize(c.summary, x.members.map((s) => this.read(this.model.rows[s], c.key))))
    return x.values.get(c.key)
  }

  /** Values of heading and subtotal rows. The leftmost column holds the heading */
  private extraValue(x: Extra, key: Key): unknown {
    if (x.kind === 'detail') return undefined
    const col = this.colIndex(key)
    if (col < 0) return undefined
    if (col === this.treeCol) return x.kind === 'footer' ? `${x.text || this.t.blank} ${this.t.subtotal}` : `${x.text || this.t.blank} (${this.t.number(x.members.length)})`
    return x.kind === 'group' && x.open && this.opts.groupFooter ? undefined : this.subtotal(x, this.cols[col])
  }

  /** Rows whose detail is open */
  private details = new Set<Row>()
  private detailEls = new Map<Row, { el: HTMLElement; clean: (() => void) | void; lists?: DetailList[] }>()
  private detailLayer: HTMLElement | null = null

  private canDetail(row: Row): boolean {
    const { detail } = this.opts
    if (!detail || this.opts.tree || row === PENDING || this.model.extra(row)) return false
    if (this.details.has(row)) return true
    if (detail.canOpen) return detail.canOpen(row) !== false
    return !!detail.render || listsOf(detail).some((x) => listOf(readCell(row, x.key))?.rows.length)
  }

  /** Opens or closes the detail of a row. Leave out open to switch */
  toggleDetail(row: number, open?: boolean): void {
    if (this.toSourceRow(row) < 0) return
    const data = this.model.row(row)
    const now = this.details.has(data)
    if (!this.canDetail(data) || open === now) return
    this.commitEdit()
    if (now) this.closeDetail(data)
    else this.details.add(data)
    this.refreshKeepingRow()
    this.emit('detail', this.indexesOf(this.details))
  }

  private closeDetail(data: Row): void {
    this.details.delete(data)
    this.dropDetail(data)
  }

  /** Removes the content of a detail. If the detail is still open, it is made again when drawn */
  private dropDetail(data: Row): void {
    const shown = this.detailEls.get(data)
    this.detailEls.delete(data)
    shown?.el.remove()
    shown?.clean?.()
    for (const list of shown?.lists ?? []) list.grid.destroy()
  }

  private detailHeight(data: Row): number {
    const { detail } = this.opts
    const h = detail?.height ?? (listsOf(detail).length ? this.listHeight(data) : 200)
    return typeof h === 'function' ? h(data) : h
  }

  /** Places visible details at their rows. Content that was created stays until the detail is closed */
  private placeDetails(g = this.geometry()): void {
    if (!this.details.size && !this.detailLayer) return
    if (!this.detailLayer) {
      const el = (this.detailLayer = document.createElement('div'))
      el.className = 'rg-details'
      // Do not treat actions inside as actions on the grid
      for (const type of ['mousedown', 'pointerdown', 'pointermove', 'click', 'dblclick', 'contextmenu']) el.addEventListener(type, (e) => e.stopPropagation())
      this.view.append(el)
    }
    const top = g.headH + g.frozenH
    this.detailLayer.style.cssText = `top:${top}px;left:${g.sideW}px;right:0;height:${Math.max(0, g.bodyH - g.frozenH - g.tailH)}px`
    const at = new Map<Row, number>()
    if (this.details.size) {
      const { first, last } = this.seenRows
      for (let r = Math.max(0, first); r <= last && r < this.rowCount; r++) {
        const x = this.extraAt(r)
        if (x?.kind === 'detail') at.set(this.model.rows[x.members[0]], r)
      }
    }
    for (const [data, { el }] of this.detailEls) if (!at.has(data)) el.style.display = 'none'
    for (const [data, r] of at) {
      let shown = this.detailEls.get(data)
      if (shown?.lists && !shown.lists.every((list) => list.follow())) {
        for (const list of shown.lists) list.grid.cancelEdit()
        this.dropDetail(data)
        shown = undefined
      }
      if (!shown) {
        const el = document.createElement('div')
        el.className = 'rg-detail'
        this.detailLayer.append(el)
        shown = { el, clean: undefined }
        this.detailEls.set(data, shown)
        el.style.height = `${this.rowAxis.size(r)}px`
        const sourceRow = this.model.rows.indexOf(data)
        const { render } = this.opts.detail!
        if (render) shown.clean = render(el, { sourceRow, rowData: this.getSourceCopy(data), close: () => this.toggleDetail(this.toVisualRow(this.model.rows.indexOf(data)), false) })
        else shown.lists = listsOf(this.opts.detail).map((x, _, all) => this.openList(el, data, x, all.length > 1))
      }
      shown.el.style.cssText = `top:${this.screenY(r, g) - top}px;height:${this.rowAxis.size(r)}px`
    }
    this.fitDetails()
  }

  /** Height that shows all lists. Each one gets the height it needs, and scrolls if that is more than a part of the grid */
  private listHeight(data: Row): number {
    const { detail } = this.opts
    const specs = listsOf(detail)
    const title = specs.length > 1 ? LIST_TITLE : 0
    const given = typeof detail?.height === 'function' ? detail.height(data) : detail?.height
    const most = given ?? clamp(Math.floor(this.size.h * 0.6), 120, 400)
    const room = Math.max(this.rowBase * 2, most - LIST_SPACE - title)
    const heights = this.detailEls.get(data)?.lists?.filter((x) => !x.el.hidden).map(({ box, grid }) => {
      const height = `${Math.min(room, grid.fullHeight())}px`
      if (box.style.height !== height) box.style.height = height
      return parseFloat(height)
    }) ?? specs.flatMap((x) => {
      const n = listOf(readCell(data, x.key))?.rows.length
      return n ? [(n + 2) * this.rowBase] : []
    })
    const total = heights.reduce((sum, h) => sum + h + title, LIST_SPACE + Math.max(0, heights.length - 1) * LIST_GAP)
    return given ?? total
  }

  /** Changes the height of open lists to what they need now */
  private fitDetails(): void {
    if (this.fitting || !this.size.h) return
    for (const [data, { lists, el }] of this.detailEls) {
      if (!lists || el.style.display === 'none' || (this.listHeight(data) === parseFloat(el.style.height) || this.opts.detail?.height !== undefined)) continue
      this.fitting = true
      this.layout()
      this.fitting = false
      return
    }
  }
  private fitting = false
  /** For a grid inside a detail: tells the outer grid that the layout changed */
  private outer: (() => void) | null = null

  /** Height without a vertical scroll bar */
  private fullHeight(): number {
    const { headH, footH } = this.geometry()
    return headH + footH + Math.max(this.rowAxis.total, this.rowBase) + this.scroller.offsetHeight - this.scroller.clientHeight
  }

  /** Shows a list as a grid. Edits in it become changes of the row, so that undo, events and getChanges work as for a cell */
  private openList(host: HTMLElement, data: Row, { key, title, columns }: DetailRows, several: boolean): DetailList {
    const o = this.opts
    let value = readCell(data, key)
    let list = listOf(value)
    const root = document.createElement('div')
    root.className = 'rg-rows'
    const el = document.createElement('section')
    el.className = 'rg-sublist'
    if (several) {
      const head = document.createElement('div')
      head.className = 'rg-listname'
      head.textContent = title ?? String(key)
      el.append(head)
    }
    el.append(root)
    // With several lists, empty ones would only take up room
    el.hidden = several && !list?.rows.length
    host.append(el)
    // The grid needs a height to draw its rows. The right one is set once its content is known
    root.style.height = `${((list?.rows.length ?? 0) + 2) * this.rowBase}px`
    const col = this.colIndex(key)
    const isLocked = () => (col < 0 ? o.readOnly : this.isReadOnly(this.toVisualRow(this.model.rows.indexOf(data)), col))
    const locked = isLocked()
    const name = String(key).split('.').pop()!
    // What the grid was made for. A value of another shape needs another grid
    const shape = () => [!list, list?.single, list?.plain, columns ? null : listColumns(list, name)]
    const made = shape()
    const growing = !!list && !list.single
    const grid = new Grid(root, {
      data: list?.rows ?? [], columns: columns ?? listColumns(list, name), readOnly: locked, rowHeaders: false, toolbar: false, formulaBar: false, search: false,
      theme: o.theme, locale: o.locale, labels: o.labels, currency: o.currency, gridLines: o.gridLines, stripes: o.stripes, headerStyle: o.headerStyle, cellPadding: o.cellPadding, rowHeight: o.rowHeight,
      enterKey: o.enterKey, allowInvalid: o.allowInvalid, allowInsertRow: growing && o.allowInsertRow, allowRemoveRow: growing && o.allowRemoveRow, allowRowLayout: growing && o.allowRowLayout,
      // The row has no place to keep these
      allowFormat: false, allowComment: false, allowMerge: false, allowColumnType: false, allowInsertColumn: false, allowRemoveColumn: false, allowRenameColumn: false,
    })
    const save = () => {
      const sourceRow = this.model.rows.indexOf(data)
      const next = list?.back(grid.getData())
      if (!list || sourceRow < 0 || same(next, value)) return
      const change = { row: this.toVisualRow(sourceRow), sourceRow, key, oldValue: value, newValue: next }
      if (this.opts.beforeChange?.([change], 'edit') === false) {
        grid.setData(list.rows)
        return
      }
      list = listOf((value = next))
      this.run([{ type: 'set', source: sourceRow, key, from: change.oldValue, to: next }], 'edit')
    }
    grid.on('change', save)
    grid.on('rowsChange', save)
    grid.on('rowsMove', save)
    grid.outer = () => this.fitDetails()
    return {
      el, box: root, grid,
      follow: () => {
        if (isLocked() !== locked) return false
        const now = readCell(data, key)
        if (now === value) return true
        const changed = !same(now, value)
        value = now
        list = listOf(now)
        if (!changed) return true
        if (!same(shape(), made)) return false
        el.hidden = several && !list?.rows.length
        grid.setData(list?.rows ?? [])
        return true
      },
    }
  }

  /** Column that shows the mark for expanding and collapsing */
  private get treeCol(): number {
    const { tree, detail } = this.opts
    if (!tree) return this.grouped || detail ? this.visibleCol(0, 1) : -1
    const i = tree.column === undefined ? -1 : this.colIndex(tree.column)
    return i >= 0 ? i : this.visibleCol(0, 1)
  }

  /** Returns the given rows and all rows below them in the tree (row numbers in the source data) */
  private withDescendants(sources: number[]): number[] {
    const { tree } = this.opts
    if (!tree) return sources
    const kids = new Map<unknown, number[]>()
    this.model.rows.forEach((r, s) => {
      const p = readCell(r, tree.parent)
      if (isEmpty(p)) return
      const list = kids.get(p)
      if (list) list.push(s)
      else kids.set(p, [s])
    })
    const out = new Set(sources)
    for (const s of out) for (const k of kids.get(this.treeId(s)) ?? []) out.add(k)
    return [...out]
  }

  private addChild(): void {
    const { tree } = this.opts
    const at = this.active
    if (!tree || !at) return
    const s = this.model.source(at.row)
    const id = this.treeId(s)
    const row = this.newRow()
    writeCell(row, tree.parent, id)
    this.collapsed.delete(id)
    // Insert after the last descendant, so that the row becomes the last sibling
    const source = Math.max(...this.withDescendants([s])) + 1
    this.run([{ type: 'insert', items: [{ source, visual: at.row + 1, row }] }], 'edit')
    const to = this.toVisualRow(source)
    if (to >= 0) this.selectOne(to, at.col)
  }

  private cover: HTMLElement | null = null

  /** Shown while loading and when there are no rows */
  private updateCover(): void {
    const { emptyText } = this.opts
    const loading = this.opts.loading || (!!this.remote?.starting && !this.model.rows.length)
    const text = loading ? (typeof loading === 'string' ? loading : this.t.loading)
      : this.rowCount || emptyText === false ? ''
      : (emptyText ?? (this.model.rows.length ? this.t.noMatch : this.t.empty))
    this.root.setAttribute('aria-busy', String(!!loading))
    if (!text) {
      this.cover?.remove()
      this.cover = null
      return
    }
    if (!this.cover) {
      this.cover = document.createElement('div')
      this.cover.setAttribute('role', 'status')
      this.root.append(this.cover)
    }
    this.cover.className = loading ? 'rg-cover rg-loading' : 'rg-cover'
    this.cover.textContent = text
  }

  /** Shows or hides the loading message */
  setLoading(loading: boolean | string): void {
    if (loading) this.commitEdit()
    this.opts.loading = loading
    this.updateCover()
  }

  private refreshView(quiet = false): void {
    let view = this.computeView()
    this.wholeView = view
    this.wholeStale = this.nested || this.details.size > 0
    this.shownTotal = view?.length ?? this.model.rows.length
    if (this.opts.pagination && !this.opts.remoteData) {
      const given = this.opts.pagination
      this.pageSize ||= (given !== true && given.pageSize) || 100
      const total = view?.length ?? this.model.rows.length
      this.page = clamp(this.page, 1, Math.max(1, Math.ceil(total / this.pageSize)))
      const from = (this.page - 1) * this.pageSize
      view = view ? view.slice(from, from + this.pageSize) : Array.from({ length: Math.min(this.pageSize, total - from) }, (_, i) => from + i)
    }
    if (this.details.size) {
      const { rows, extras } = this.model
      const alive = new Set(rows)
      for (const d of [...this.details]) if (!alive.has(d) || !this.opts.detail) this.closeDetail(d)
      const added: Extra[] = []
      view = (view ?? rows.map((_, s) => s)).flatMap((s) => {
        if (s < 0 || !this.details.has(rows[s])) return s
        added.push({ kind: 'detail', row: {}, id: String(s), level: 0, text: '', open: true, members: [s], values: new Map() })
        return [s, -(extras.length + added.length)]
      })
      this.model.setExtras([...extras, ...added])
    }
    this.model.view = view
    this.copied = null
    this.staleTotals()
    if (quiet) this.keepSelections = true
    this.layout()
    this.keepSelections = false
    this.rescan()
  }
  private keepSelections = false

  /** Order of rows after sorting and filtering, or null if there is neither */
  private computeView(all = false): number[] | null {
    const { rows } = this.model
    const order = this.opts.remoteData ? null : this.computeOrder()
    if (!all) {
      this.model.setExtras([])
      this.kept = order?.length ?? rows.length
    }
    if (this.grouped) {
      const { view, extras, flat } = this.arrangeGroups(order ?? rows.map((_, s) => s))
      if (all) return flat
      this.model.setExtras(extras)
      return view
    }
    if (!this.opts.tree) return order
    const { view, info } = arrangeTree(rows, order ?? rows.map((_, s) => s), this.opts.tree, all ? new Set() : this.collapsed)
    this.treeInfo = info
    return view
  }

  private computeOrder(): number[] | null {
    const { rows } = this.model
    const keep = [...this.filters].flatMap(([key, f]) => {
      const col = this.cols.find((c) => c.key === key)
      if (!col) return []
      const values = f.values && new Set(f.values)
      const part = f.contains?.toLowerCase()
      const tests = (f.conditions ?? []).map((c) => compileCondition(c, col, this.lang.decimal))
      return [(row: Row) => {
        const value = this.read(row, key)
        const text = this.rowText(row, col)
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
      const compare = this.comparator()
      const levels = sorts.map(({ key, order }) => ({ values: rows.map((r) => this.read(r, key)), order }))
      view.sort((a, b) => {
        for (const { values, order } of levels) {
          const d = compare(values[a], values[b], order)
          if (d) return d
        }
        return a - b
      })
    }
    return view
  }

  private comparator(): (x: unknown, y: unknown, order: Sort['order']) => number {
    const collator = new Intl.Collator(this.lang.tag, { numeric: true })
    return (x, y, order) => {
      // Blanks come last in both ascending and descending order
      if (isEmpty(x) || isEmpty(y)) return Number(isEmpty(x)) - Number(isEmpty(y))
      if (typeof x === 'object') x = valueToText(x)
      if (typeof y === 'object') y = valueToText(y)
      return (order === 'asc' ? 1 : -1) * (typeof x === 'string' && typeof y === 'string' ? collator.compare(x, y)
        : typeof x === typeof y ? Number(x) - Number(y)
        : typeof x === 'number' ? -1 : typeof y === 'number' ? 1 : collator.compare(String(x), String(y)))
    }
  }

  /** Called when the grid itself was resized, shown or hidden */
  private resized(): void {
    const was = this.box
    this.box = { w: this.root.clientWidth, h: this.root.clientHeight }
    const { w, h } = this.box
    // Nothing to draw while hidden. Leaving everything as it is also keeps the scroll position and the text being typed
    if (!w || !h || (w === was.w && h === was.h)) return
    const { editing } = this
    const seen = editing && this.isInView(editing)
    // Text cannot be measured while hidden
    if (!was.w || !was.h) this.layout()
    else this.fitView()
    // For example, when the on-screen keyboard leaves less room
    if (editing && seen && editing === this.editing) this.scrollTo(editing.row, editing.col)
    this.popup?.follow()
  }

  /** Fits the grid to a new size. Cells that stay in view are not drawn again, unless the columns fill the width */
  private fitView(): void {
    this.updateBars()
    if (this.panel) this.scroller.style.right = `${this.panel.el.offsetWidth}px`
    this.fitSizer()
    const changed = this.restretch()
    this.moveX(this.scrollX)
    this.moveY(this.scrollY)
    this.render(changed || this.dirty.cells, changed || this.dirty.heads)
    this.outer?.()
  }

  /** Fits the columns again if the width they filled has changed. Returns true if it had */
  private restretch(): boolean {
    let changed = false
    for (let i = 0; i < 3 && this.isUnstretched(); i++) {
      this.fitCols()
      this.checkWraps()
      this.fitSizer()
      changed = true
    }
    return changed
  }

  private isInView(p: Pos): boolean {
    const g = this.geometry()
    const y = this.screenY(p.row, g)
    return y + this.rowAxis.size(p.row) > g.headH && y < g.headH + g.bodyH
  }

  /** Called when the number or size of rows or columns changes */
  private layout(): void {
    const o = this.opts
    this.root.dataset.theme = o.theme
    this.applyLook()
    this.sideAxis = new Axis(1, o.rowHeaders ? (o.rowHeaderWidth ?? Math.max(46, String(this.model.rows.length).length * 9 + 18)) + (o.rowCheck ? 24 : 0) : o.rowCheck ? 34 : 0)
    this.setupHeads()
    this.measureCols()
    this.fitCols()
    this.fitRows()
    this.footAxis = new Axis(1, this.rowBase)

    this.selections = this.rowCount && this.colCount
      ? this.selections.map((s) => ({
          kind: s.kind,
          anchor: this.bound(s.anchor),
          active: this.origin(this.bound(s.active)),
          head: this.bound({ row: s.kind === 'cols' ? this.rowCount - 1 : s.head.row, col: s.kind === 'rows' ? this.colCount - 1 : s.head.col }),
        }))
      : []

    this.allChecked = null
    this.updatePager()
    this.updateCover()
    this.fitSizer()
    // A scroll bar that appeared or went away leaves another width to fill. Settle it here, not in a later notification
    this.restretch()
    this.moveX(this.scrollX)
    this.moveY(this.scrollY)
    // The caller updates the selection and then draws
    if (this.keepSelections) return
    this.syncInput()
    this.render(true, true)
    // If it is shown again before the browser reports the change, there will be no notification
    if (!this.size.w || !this.size.h) this.schedule()
    this.outer?.()
  }

  private fitCols(): void {
    const o = this.opts
    this.colAxis = new Axis(0, o.colWidth === 'auto' ? COL_WIDTH : o.colWidth)
    this.colAxis.reset(this.colCount, new Map(this.cols.map((c, i) => [i, this.hidden.has(c.key) || this.foldedKeys.has(c.key) ? 0 : this.widthOf(c)] as const).filter(([, w]) => w !== this.colAxis.base)))
    this.stretch()
  }

  /** Widths affect how text wraps, so this comes after fitCols */
  private fitRows(): void {
    const o = this.opts
    this.rowAxis = new Axis(0, this.rowBase)
    this.rowAxis.reset(this.rowCount, this.heightsNow())
    this.gaps = o.stripes && this.model.hidden.size ? Array.from({ length: this.rowCount }, (_, r) => r).filter((r) => !this.rowAxis.size(r)) : []
  }

  /** Width that stretch filled */
  private filled = 0

  /** Whether columns that fill the width were fitted to a width that is no longer right */
  private isUnstretched(): boolean {
    return !!this.opts.stretchCols && this.filled !== this.size.w
  }

  /** Fills the space at the side by widening columns */
  private stretch(): void {
    const mode = this.opts.stretchCols
    if (!mode) return
    const shown = this.cols.map((_, i) => i).filter((i) => this.colAxis.size(i) > 0)
    const targets = mode === 'last' ? shown.slice(-1) : shown.filter((i) => !this.widths.has(this.cols[i].key))
    // With a vertical scroll bar, this is the clientWidth without its width
    this.filled = this.scroller.clientWidth
    const room = this.filled - this.sideAxis.total - this.colAxis.total
    if (room <= 0 || !targets.length) return
    const each = Math.floor(room / targets.length)
    this.colAxis.resize(new Map(targets.map((i, n) => [i, this.colAxis.size(i) + each + (n === 0 ? room - each * targets.length : 0)])))
  }

  /** Sets the distance that can be scrolled, and reads the size left by the scroll bars */
  private fitSizer(): void {
    const g = this.geometry()
    this.sizer.style.width = `${g.sideW + this.colAxis.total}px`
    this.sizer.style.height = `${Math.min(g.headH + this.rowAxis.total + g.footH, MAX_SCROLL)}px`
    // The view still has its old size, which can itself cause a scroll bar, so repeat until nothing changes
    for (let i = 0; i < 4; i++) {
      const { clientWidth: w, clientHeight: h } = this.scroller
      if (w === this.size.w && h === this.size.h) return
      this.size = { w, h }
      this.view.style.width = `${w}px`
      this.view.style.height = `${h}px`
    }
  }

  private wrapWidths = ''
  private wrapShape = ''

  /** The width of columns that wrap affects the height, so rows are measured again after it changes */
  private checkWraps(): void {
    if (!this.opts.autoRowHeight) return
    const widths = this.cols.map((c, i) => (c.wrap ? this.colAxis.size(i) : this.colAxis.size(i) ? 'x' : 0)).join()
    const shape = this.cols.map((c, i) => (this.colAxis.size(i) ? (c.wrap ? 'w' : 'x') : 0)).join()
    if (widths !== this.wrapWidths) this.model.unfit(shape === this.wrapShape)
    this.wrapWidths = widths
    this.wrapShape = shape
  }

  private heightsNow(): Map<number, number> {
    this.checkWraps()
    const out = this.model.visualHeights(this.opts.autoRowHeight, this.model.hasSizes ? this.sizedHeights() : undefined)
    if (this.details.size) {
      this.model.view?.forEach((s, v) => {
        const x = s < 0 && this.model.extras[-1 - s]
        if (x && x.kind === 'detail') out.set(v, this.detailHeight(this.model.rows[x.members[0]]))
      })
    }
    return out
  }

  /** Height that fits one line of text at scale times the normal size */
  private lineHeights(): (scale: number) => number {
    const font = getComputedStyle(this.view)
    const line = parseFloat(font.lineHeight) || (parseFloat(font.fontSize) || 13) * 1.4
    const room = this.pad.y === null ? 4 : this.pad.y * 2
    return (scale) => Math.ceil(line * scale + room)
  }

  /** Returns a function giving the height of rows with a cell whose font does not fit the default height. As in Excel, vertically merged cells do not count */
  private sizedHeights(): (row: Row, source: number) => number | undefined {
    const shown = new Map(this.cols.flatMap((c, i) => (this.hidden.has(c.key) || this.foldedKeys.has(c.key) ? [] : [[c.key, i] as const])))
    const tall = this.merges.filter((m) => m.top !== m.bottom)
    const heightOf = this.lineHeights()
    return (row, source) => {
      let max = 0
      for (const [key, { fontSize = 0 }] of this.model.rowFormats(row) ?? []) {
        const col = shown.get(key)
        if (fontSize > max && col !== undefined && !tall.some((m) => covers(m, source, col))) max = fontSize
      }
      const height = heightOf(max / FONT_SIZE)
      return height > this.rowBase ? height : undefined
    }
  }

  /** How many times larger the text of the cell is than normal text in the grid */
  private fontScale(row: number, col: number): number {
    if (this.model.source(row) < 0 || this.model.row(row) === PENDING) return 1
    const own = this.model.format(this.model.row(row), this.cols[col].key)?.fontSize
    return (own || this.opts.cells?.(this.context(row, col))?.format?.fontSize || FONT_SIZE) / FONT_SIZE
  }

  private pen: CanvasRenderingContext2D | null = null
  private font = ''
  private penFont = ''
  /** Widths of text without its digits */
  private measured = new Map<string, number>()

  /** Width of a digit in normal and bold text. Cells use digits of equal width, which a canvas cannot measure */
  private digit: [number, number] = [0, 0]

  /** Width of one line of text at the normal size */
  private textWidth(text: string, bold = false): number {
    this.pen ??= document.createElement('canvas').getContext('2d')!
    const font = `${bold ? '700 ' : ''}${this.font}`
    if (this.penFont !== font) this.pen.font = this.penFont = font
    const rest = text.replace(/\d/g, '')
    // Numbers and dates of a column mostly differ only in their digits
    const id = `${Number(bold)}${rest}`
    let width = rest ? this.measured.get(id) : 0
    if (width === undefined) {
      width = this.pen.measureText(rest).width
      if (this.measured.size > 2000) this.measured.clear()
      this.measured.set(id, width)
    }
    return width + (text.length - rest.length) * (this.digit[Number(bold)] || this.pen.measureText('0').width)
  }

  /** Applies the options for lines, padding and fonts */
  private applyLook(): void {
    const { cellPadding, stripes, rowHeight, autoRowHeight } = this.opts
    const set = (name: string, value: string | null) => (value === null ? this.root.style.removeProperty(name) : this.root.style.setProperty(name, value))
    const { rows, cols } = this.lines()
    set('--rg-row-line', rows && lineCss(rows))
    set('--rg-col-line', cols && lineCss(cols))
    this.lineWidth = cols ? (cols.width ?? (cols.style === 'double' ? 3 : 1)) : 1
    const given = typeof cellPadding === 'number' ? { x: cellPadding } : cellPadding
    this.pad = { x: Math.max(0, given?.x ?? 8), y: given?.y === undefined ? null : Math.max(0, given.y) }
    set('--rg-pad', given?.x === undefined ? null : `${this.pad.x}px`)
    set('--rg-pad-y', this.pad.y === null ? null : `${this.pad.y}px`)
    set('--rg-stripe-now', typeof stripes === 'string' ? stripes : null)
    const css = getComputedStyle(this.view)
    // A grid that is not on the page yet has no font, and is measured again once it is
    const font = `${css.fontSize || '13px'} ${css.fontFamily || 'sans-serif'}`
    // The same goes for a grid that was hidden, where a digit has no width
    if (font !== this.font || (!this.digit[0] && this.root.clientWidth)) {
      this.font = font
      this.digit = [400, 700].map((weight) => {
        const el = document.createElement('span')
        el.style.cssText = `position:absolute;visibility:hidden;font-variant-numeric:tabular-nums;font-weight:${weight}`
        el.textContent = '0'.repeat(10)
        this.view.append(el)
        const { width } = el.getBoundingClientRect()
        el.remove()
        return width / 10
      }) as [number, number]
      this.measured.clear()
      this.autoWidths.clear()
      this.model.unfit()
    }
    this.rowBase = autoRowHeight && this.pad.y !== null ? Math.max(rowHeight, this.lineHeights()(1)) : rowHeight
  }

  /** Lines between rows and between columns. null for the default, and a width of 0 for none */
  private lines(): { rows: LineStyle | null; cols: LineStyle | null } {
    const { gridLines: g } = this.opts
    if (g === undefined || g === true) return { rows: null, cols: null }
    const off = { width: 0 }
    if (typeof g !== 'object') return { rows: g === 'horizontal' ? null : off, cols: g === 'vertical' ? null : off }
    const { horizontal, vertical, ...both } = g
    const one = (own: boolean | LineStyle | undefined) => (own === false ? off : { ...both, ...(typeof own === 'object' && own) })
    return { rows: one(horizontal), cols: one(vertical) }
  }

  /** Settings that writeXlsx needs to keep the look. Lines are null where they are the default */
  getLook(): { rowLine: LineStyle | null; colLine: LineStyle | null; stripes: boolean | string; headerStyle: HeaderStyle; locale: string; decimal: string } {
    const { rows, cols } = this.lines()
    return { rowLine: rows, colLine: cols, stripes: this.opts.stripes, headerStyle: { ...this.opts.headerStyle }, locale: this.lang.tag, decimal: this.lang.decimal }
  }

  /** Measures automatic columns that have no width yet */
  private measureCols(): void {
    this.autoCols = this.cols.map((c) => this.isAuto(c))
    const todo = this.cols.flatMap((c, i) => (this.autoCols[i] && (!this.autoWidths.has(c.key) || this.blankWidths.has(c.key)) ? [i] : []))
    if (!todo.length) return
    const { rows, view } = this.model
    const count = clamp(Math.floor(SAMPLE_CELLS / todo.length), 20, SAMPLE_ROWS)
    const sample = new Set<number>()
    if (rows.length <= count) rows.forEach((_, s) => sample.add(s))
    else {
      // The rows in view, the first rows, and rows spread over the rest
      for (let r = this.seenRows.first; r <= this.seenRows.last && r < this.rowCount && sample.size < count; r++) sample.add(view ? view[r] : r)
      for (let s = 0; s < count / 3; s++) sample.add(s)
      for (let i = 0; i < count / 2; i++) sample.add(Math.floor((i * (rows.length - 1)) / (count / 2)))
    }
    const at = [...sample].filter((s) => s >= 0)
    for (const i of todo) {
      const c = this.cols[i]
      const { width, blank } = this.contentWidth(i, at)
      const room = clamp(blank ? Math.max(width, COL_WIDTH) : width, c.minWidth ?? AUTO_MIN, this.autoMax(c))
      // A column that was empty only grows when it gets values, so that it does not shrink while typing
      this.autoWidths.set(c.key, Math.max(room, this.blankWidths.has(c.key) ? (this.autoWidths.get(c.key) ?? 0) : 0))
      if (blank) this.blankWidths.add(c.key)
      else this.blankWidths.delete(c.key)
    }
  }

  private autoMax(c: Column): number {
    return Math.max(c.maxWidth ?? (c.wrap ? AUTO_WRAP : AUTO_MAX), c.minWidth ?? 0)
  }

  /** Width needed by one text in a column, with the space around it */
  private neededWidth(text: string, c: Column, scale = 1, bold = false): number {
    const around = this.pad.x * 2 + 1 + this.lineWidth
    const extra = (c.type === 'select' || c.type === 'multiselect' ? 14 : 0) + (c.type === 'numeric' && c.icons ? MARK : 0)
    let w = 0
    for (const line of text.split('\n')) w = Math.max(w, this.textWidth(line, bold))
    return Math.ceil(w * scale + around + extra)
  }

  /** Width that fits the header and the given rows of the source data */
  private contentWidth(col: number, sources: number[]): { width: number; blank: boolean } {
    const c = this.cols[col]
    const head = this.headerStyleOf(col)
    // Leave room for the menu button and the sort arrow
    let width = this.opts.colHeaders ? Math.ceil(this.textWidth(this.titleOf(col), head.bold !== false) * ((head.fontSize ?? FONT_SIZE) / FONT_SIZE)) + this.pad.x + (this.opts.columnMenu ? 48 : 26) : 0
    if (this.opts.formulas && !c.lettered) width += Math.ceil(this.textWidth(columnName(col))) + 4
    if (c.type === 'sparkline' || c.renderer) return { width: Math.max(width, COL_WIDTH), blank: false }
    if (c.type === 'checkbox') return { width: Math.max(width, 16 + this.pad.x * 2), blank: false }
    // Shorter bars would be hard to compare
    if (c.type === 'numeric' && c.bar) width = Math.max(width, COL_WIDTH)
    const { rows, merges, view } = this.model
    const named = this.opts.tree?.column
    const tree = !this.nested && !this.opts.detail ? -1 : named !== undefined ? this.colIndex(named) : this.cols.findIndex((x) => !this.hidden.has(x.key) && !this.foldedKeys.has(x.key))
    let blank = true
    let most = 0
    for (const s of sources) {
      const row = rows[s]
      if (!row || row === PENDING || merges.some((m) => m.left !== m.right && covers(m, s, col))) continue
      const value = this.read(row, c.key)
      if (isEmpty(value)) continue
      blank = false
      const own = this.model.format(row, c.key)
      const format = view || !this.opts.cells ? own : { ...this.opts.cells({ row: s, sourceRow: s, col, column: c, rowData: row })?.format, ...own }
      const text = this.displayText(value, c, format?.numberFormat)
      const scale = (format?.fontSize ?? FONT_SIZE) / FONT_SIZE
      // Measuring is slow, so skip text that is clearly shorter than the longest one so far
      let size = 0
      for (let i = 0; i < text.length && i < 400; i++) size += text.charCodeAt(i) > 0x2e7f ? 2 : 1
      size *= scale
      if (size < most * 0.6) continue
      most = Math.max(most, size)
      const indent = col === tree ? 26 - this.pad.x + (this.treeInfo?.level[s] ?? this.groupKeys.length) * 18 : 0
      width = Math.max(width, this.neededWidth(text, c, scale, format?.bold) + indent)
    }
    return { width, blank }
  }

  /** Called while drawing. Remembers automatic columns that are too narrow for a number or date, which must not be cut off */
  private checkWidth(col: number, text: string, scale = 1, bold = false, indent = 0): void {
    if (!this.autoCols[col] || !text) return
    const c = this.cols[col]
    const now = this.colAxis.size(col)
    // Even the widest digits are narrower than this, so most cells need no measuring
    if (text.length * parseFloat(this.font) * 0.75 * scale + this.pad.x * 2 + 24 + indent < now && /^[\x20-\x7e]*$/.test(text)) return
    const width = Math.min(this.neededWidth(text, c, scale, bold) + indent, this.autoMax(c))
    if (width > now && width > (this.grown.get(col) ?? 0)) this.grown.set(col, width)
  }

  /** Widens the columns found while drawing. Returns true if there were any */
  private growCols(): boolean {
    if (!this.grown.size) return false
    for (const [col, width] of this.grown) this.autoWidths.set(this.cols[col].key, width)
    const wraps = [...this.grown.keys()].some((col) => this.cols[col].wrap)
    this.colAxis.resize(this.grown)
    this.grown = new Map()
    if (this.opts.stretchCols || wraps) this.layout()
    else this.fitSizer()
    return true
  }

  /** Widens automatic columns for values that were just entered */
  private growFor(ops: Op[]): boolean {
    let grew = false
    for (const op of ops.slice(0, SAMPLE_ROWS)) {
      if (op.type !== 'set' || isEmpty(op.to)) continue
      const col = this.colIndex(op.key)
      const c = this.cols[col]
      const row = this.model.rows[op.source]
      if (!c || !row || !this.autoCols[col] || c.renderer || c.type === 'checkbox' || c.type === 'sparkline') continue
      const f = this.model.format(row, c.key)
      if (this.model.merges.some((m) => m.left !== m.right && covers(m, op.source, col))) continue
      const width = Math.min(this.neededWidth(this.rowText(row, c), c, (f?.fontSize ?? FONT_SIZE) / FONT_SIZE, f?.bold), this.autoMax(c))
      if (width <= this.widthOf(c)) continue
      this.autoWidths.set(c.key, width)
      grew = true
    }
    return grew
  }

  /** Finds the height of rows not measured yet from their content. Returns true if any height changed */
  private measureRows(spans: Span[]): boolean {
    const jobs: { row: number; els: HTMLElement[]; line: number }[] = []
    const { model } = this
    const sized = model.hasSizes || !!this.opts.cells
    for (const { from, to } of spans) {
      for (let row = from; row <= to; row++) {
        const data = model.row(row)
        const source = model.source(row)
        if (source < 0 || data === PENDING || model.measured.has(data) || model.heights.has(source) || !this.rowAxis.size(row)) continue
        const els: HTMLElement[] = []
        let large = 1
        this.cols.forEach((c, col) => {
          const width = this.colAxis.size(col)
          if (!width || c.renderer || c.type === 'checkbox' || c.type === 'password' || c.type === 'sparkline') return
          const value = this.read(data, c.key)
          const single = !c.wrap && !c.formatter && (typeof value !== 'string' || !value.includes('\n'))
          if ((single && !sized) || (this.merges.length && !isOneCell(this.areaOf({ row, col })))) return
          const scale = sized ? this.fontScale(row, col) : 1
          large = Math.max(large, scale)
          if (single) return
          const text = this.displayText(value, c, this.codeAt(row, col))
          if (!text.includes('\n') && (!c.wrap || this.textWidth(text) * scale < width - this.pad.x * 2 - 4)) return
          const el = document.createElement('div')
          el.className = `rg-cell${c.wrap ? ' rg-wrap' : ''}`
          el.style.cssText = `width:${width}px;visibility:hidden;font-size:${scale}em`
          el.textContent = text
          els.push(el)
        })
        jobs.push({ row, els, line: large })
      }
    }
    if (!jobs.length) return false
    const heightOf = jobs.some((j) => j.line > 1) ? this.lineHeights() : () => 0
    const all = jobs.flatMap((j) => j.els)
    if (all.length) this.view.append(...all)
    // With cellPadding, the space above and below is part of the element
    const room = this.pad.y === null ? 8 : 0
    const sizes = jobs.map((j) => Math.max(this.rowBase, j.line > 1 ? heightOf(j.line) : 0, ...j.els.map((el) => el.offsetHeight + room)))
    const changed = new Map<number, number>()
    for (const el of all) el.remove()
    jobs.forEach(({ row }, i) => {
      const source = model.source(row)
      model.measured.add(model.row(row))
      if (sizes[i] === this.rowBase) model.fitted.delete(source)
      else model.fitted.set(source, sizes[i])
      if (sizes[i] !== this.rowAxis.size(row)) changed.set(row, sizes[i])
    })
    if (changed.size) this.rowAxis.resize(changed)
    return changed.size > 0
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
    // When rows are arrays, removing from the highest number keeps the lower ones in place
    if (isArray) removed.sort((a, b) => Number(b) - Number(a))
    const newKey = (key: Key): Key => (isArray ? Number(key) - removed.filter((k) => k < key).length : key)
    const ops: Op[] = removed.map((key) => ({ type: 'field', action: 'remove', key, values: rows.map((r) => readCell(r, key)) }))
    const { fixedCols } = this.opts
    ops.push({
      type: 'columns', from: this.cols, to: isArray ? left.map((c) => ({ ...c, key: newKey(c.key) })) : left,
      fromFixed: fixedCols, toFixed: fixedCols - gone.filter((c) => c < fixedCols).length,
    })
    // If only the left end of a merge was removed, pass the displayed value to the remaining column
    for (const m of merges) {
      if (!gone.includes(m.left)) continue
      let col = m.left
      while (col <= m.right && gone.includes(col)) col++
      if (col > m.right) continue
      const { key } = this.cols[col]
      ops.push({ type: 'set', source: m.top, key: newKey(key), from: readCell(rows[m.top], key), to: readCell(rows[m.top], this.cols[m.left].key) })
    }
    if (merges.length) ops.push({ type: 'merge', from: merges, to: shiftMergeColumns(merges, 'remove', gone) })
    ops.push(...this.refit((r) => r, (c) => (gone.includes(c) ? -1 : c - gone.filter((x) => x < c).length), newKey))
    this.run(ops, source)
    return true
  }

  /** Moves state stored by column key to match added or removed fields. Returns true if a filter or sort was lost */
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
    this.autoWidths = new Map(keep(this.autoWidths))
    this.blankWidths = new Set(keep([...this.blankWidths].map((k): [Key, null] => [k, null])).map(([k]) => k))
    this.filters = new Map(keep(this.filters))
    this.hidden = new Set(keep([...this.hidden].map((k): [Key, null] => [k, null])).map(([k]) => k))
    this.sorts = keep(this.sorts.map((s): [Key, Sort] => [s.key, s])).map(([k, s]) => ({ ...s, key: k }))
    this.baseKeys = keep(this.baseKeys.map((k): [Key, null] => [k, null])).map(([k]) => k)
    return this.sorts.length + this.filters.size < before
  }

  /** Collapsed groups. The names from the top level down, joined with line breaks */
  private folds = new Set<string>()
  private foldedKeys = new Set<Key>()

  /** Folds or unfolds a header group (foldGroups). path lists the names from the top level. Leave out fold to switch */
  toggleGroup(path: string[], fold?: boolean): void {
    const name = path.join('\n')
    if (fold === this.folds.has(name)) return
    this.commitEdit()
    if (!this.folds.delete(name)) this.folds.add(name)
    this.columnsChanged()
  }

  private headerStyleOf(col: number): HeaderStyle {
    return { ...this.opts.headerStyle, ...this.cols[col].headerStyle }
  }

  private setupHeads(): void {
    this.groups = this.cols.map((c) => (c.group === undefined ? [] : [c.group].flat()))
    const depth = Math.max(0, ...this.groups.map((g) => g.length))
    const size = Math.max(FONT_SIZE, ...this.cols.map((_, i) => this.headerStyleOf(i).fontSize ?? 0))
    this.headAxis = new Axis(depth + 1, size > FONT_SIZE ? Math.max(this.opts.headerHeight, this.lineHeights()(size / FONT_SIZE) + 4) : this.opts.headerHeight)
    this.foldedKeys.clear()
    const spans: Range[] = []
    for (let level = 0; level < depth; level++) {
      for (let c = 0; c < this.colCount; c++) {
        if (this.groups[c].length <= level) continue
        const name = this.groups[c].slice(0, level + 1).join('\n')
        let end = c
        while (end + 1 < this.colCount && this.groups[end + 1].length > level && this.groups[end + 1].slice(0, level + 1).join('\n') === name) end++
        spans.push({ top: level, bottom: level, left: c, right: end })
        if (this.opts.foldGroups && this.folds.has(name)) {
          const all = this.cols.slice(c, end + 1).filter((x) => !this.hidden.has(x.key))
          for (const x of all.slice(1)) this.foldedKeys.add(x.key)
        }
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
    const bodyW = Math.max(0, Math.min(this.size.w - sideW, this.colAxis.total))
    const bodyH = Math.max(0, Math.min(this.size.h - headH - footH, this.rowAxis.total))
    const [fixedCols, colTail] = pinned(this.colAxis, this.opts.fixedCols, this.opts.fixedColsEnd, this.size.w - sideW)
    const [fixedRows, rowTail] = pinned(this.rowAxis, this.opts.fixedRows, this.opts.fixedRowsBottom, this.size.h - headH - footH)
    return {
      headH, footH, sideW, bodyW, bodyH, fixedCols, fixedRows, colTail, rowTail,
      frozenW: this.colAxis.offset(fixedCols), frozenH: this.rowAxis.offset(fixedRows),
      tailW: this.colAxis.total - this.colAxis.offset(colTail), tailH: this.rowAxis.total - this.rowAxis.offset(rowTail),
    }
  }

  /** Position of the left edge of a column in the viewport */
  private screenX(col: number, g = this.geometry()): number {
    const x = this.colAxis.offset(col)
    return g.sideW + (col < g.fixedCols ? x : col >= g.colTail ? x - this.colAxis.total + g.bodyW : x - this.scrollX)
  }

  private screenY(row: number, g = this.geometry()): number {
    const y = this.rowAxis.offset(row)
    return g.headH + (row < g.fixedRows ? y : row >= g.rowTail ? y - this.rowAxis.total + g.bodyH : y - this.scrollY)
  }

  // ---------------------------------------------------------------- Scrolling

  private get maxY(): number {
    const g = this.geometry()
    return Math.max(0, this.rowAxis.total + g.headH + g.footH - this.size.h)
  }

  private moveX(x: number): void {
    const max = Math.max(0, this.colAxis.total + this.sideAxis.base - this.size.w)
    this.scrollX = clamp(x, 0, max)
    this.scroller.scrollLeft = this.scrollX
    this.expectedLeft = this.scroller.scrollLeft
  }

  private moveY(y: number): void {
    this.scrollY = clamp(y, 0, this.maxY)
    const range = this.scroller.scrollHeight - this.scroller.clientHeight
    this.scroller.scrollTop = this.maxY ? (this.scrollY / this.maxY) * range : 0
    this.expectedTop = this.scroller.scrollTop
  }

  private onScroll(): void {
    this.showTip(null)
    const { scrollTop, scrollLeft, scrollHeight, clientWidth, clientHeight } = this.scroller
    const resized = clientWidth !== this.size.w || clientHeight !== this.size.h
    // Moves made by the grid itself are drawn already
    if (!clientHeight || (!resized && scrollTop === this.expectedTop && scrollLeft === this.expectedLeft)) return
    if (scrollLeft !== this.expectedLeft) this.scrollX = this.expectedLeft = scrollLeft
    if (scrollTop !== this.expectedTop) {
      const range = scrollHeight - clientHeight
      const scaled = this.rowAxis.total + this.geometry().headH > MAX_SCROLL
      // Even when scaled down, small moves such as those of the wheel scroll by the distance seen
      const delta = scrollTop - this.expectedTop
      if (scaled && Math.abs(delta) < clientHeight && this.expectedTop >= 0 && scrollTop > 0 && scrollTop < range) {
        this.scrollY = clamp(this.scrollY + delta, 0, this.maxY)
      } else {
        this.scrollY = range > 0 ? (scrollTop / range) * this.maxY : 0
      }
      this.expectedTop = scrollTop
    }
    // The height of the toolbar and other parts can change by CSS alone
    if (resized) this.fitView()
    else this.render()
  }

  // ---------------------------------------------------------------- Drawing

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
    if (!w || !h) {
      if (this.scroller.clientWidth && this.scroller.clientHeight) this.layout()
      return
    }
    const g = this.geometry()
    const ox = Math.floor(this.scrollX / ORIGIN_STEP) * ORIGIN_STEP
    const oy = Math.floor(this.scrollY / ORIGIN_STEP) * ORIGIN_STEP
    if (ox !== this.originX || oy !== this.originY) {
      this.originX = ox
      this.originY = oy
      cells = heads = true
    }
    const mainW = Math.max(0, g.bodyW - g.frozenW - g.tailW)
    const mainH = Math.max(0, g.bodyH - g.frozenH - g.tailH)
    const span = (axis: Axis, from: number, size: number, min: number, end: number): Span =>
      size > 0 && end > min ? { from: Math.max(min, axis.indexAt(from)), to: Math.min(end - 1, axis.indexAt(from + size)) } : { from: 0, to: -1 }
    const rows = span(this.rowAxis, this.scrollY + g.frozenH, mainH, g.fixedRows, g.rowTail)
    const cols = span(this.colAxis, this.scrollX + g.frozenW, mainW, g.fixedCols, g.colTail)
    if (this.opts.autoRowHeight) {
      const { first } = this.seenRows
      const before = this.rowAxis.offset(first)
      if (this.measureRows([{ from: 0, to: g.fixedRows - 1 }, rows, { from: g.rowTail, to: this.rowCount - 1 }])) {
        // Keep the rows in view in place, even if rows that appear when scrolling up become taller
        const drift = first > rows.from && first <= rows.to ? this.rowAxis.offset(first) - before : 0
        this.fitSizer()
        if (this.isUnstretched() && this.depth < 3) {
          // Taller rows brought a scroll bar, which narrows the columns
          this.scrollY += drift
          this.depth++
          this.fitView()
          this.depth--
          return
        }
        this.moveY(this.scrollY + drift)
        return this.render(true, true)
      }
    }
    const one: Span = { from: 0, to: 0 }
    const x0 = g.sideW + g.frozenW
    const y0 = g.headH + g.frozenH
    const tailX = this.colAxis.offset(g.colTail)
    const tailY = this.rowAxis.offset(g.rowTail)
    const levels: Span = { from: 0, to: this.headAxis.count - 1 }
    // Cut the selection frame a little outside the visible area, so that no huge element is made
    const rowBands: Record<RowBand, Band> = {
      head: { at: 0, size: g.headH, span: levels, axis: this.headAxis, shift: 0, origin: 0, clip: [0, 0] },
      top: { at: g.headH, size: g.frozenH, span: { from: 0, to: g.fixedRows - 1 }, axis: this.rowAxis, shift: 0, origin: 0, clip: [-50, g.frozenH + 50] },
      main: { at: y0, size: mainH, span: rows, axis: this.rowAxis, shift: oy - this.scrollY - g.frozenH, origin: oy, clip: [this.scrollY + g.frozenH - 50, this.scrollY + g.frozenH + mainH + 50] },
      bottom: { at: g.headH + g.bodyH - g.tailH, size: g.tailH, span: { from: g.rowTail, to: this.rowCount - 1 }, axis: this.rowAxis, shift: 0, origin: tailY, clip: [tailY - 50, tailY + g.tailH + 50] },
      foot: { at: Math.min(h - g.footH, g.headH + this.rowAxis.total), size: g.footH, span: one, axis: this.footAxis, shift: 0, origin: 0, clip: [0, 0] },
    }
    const colBands: Record<ColBand, Band> = {
      side: { at: 0, size: g.sideW, span: one, axis: this.sideAxis, shift: 0, origin: 0, clip: [0, 0] },
      left: { at: g.sideW, size: g.frozenW, span: { from: 0, to: g.fixedCols - 1 }, axis: this.colAxis, shift: 0, origin: 0, clip: [-50, g.frozenW + 50] },
      main: { at: x0, size: mainW, span: cols, axis: this.colAxis, shift: ox - this.scrollX - g.frozenW, origin: ox, clip: [this.scrollX + g.frozenW - 50, this.scrollX + g.frozenW + mainW + 50] },
      right: { at: g.sideW + g.bodyW - g.tailW, size: g.tailW, span: { from: g.colTail, to: this.colCount - 1 }, axis: this.colAxis, shift: 0, origin: tailX, clip: [tailX - 50, tailX + g.tailW + 50] },
    }
    const side = [{ top: 0, bottom: levels.to, left: 0, right: 0 }]
    for (const { pane, row, col, marks } of this.panes) {
      const r = rowBands[row]
      const c = colBands[col]
      pane.place(r, c)
      if (marks) {
        pane.draw(r, c, cells, this.merges)
        this.drawMarks(marks, r, c)
      } else {
        const repaint = row === 'foot' ? cells || heads || !this.summaries : heads
        pane.draw(r, c, repaint, row === 'head' ? (col === 'side' ? side : this.headSpans) : NO_MERGES)
      }
    }
    if (this.growCols()) return this.render(true, true)
    this.placeInput(g)
    this.placeTouch(g)
    this.syncBars()
    if (rows.from !== this.seenRows.first || rows.to !== this.seenRows.last) {
      this.seenRows = { first: rows.from, last: rows.to }
      this.remote?.want(rows.from, rows.to)
      this.emit('visibleRowsChange', { ...this.seenRows })
    }
    this.placeDetails(g)
  }

  private depth = 0
  private seenRows = { first: 0, last: -1 }

  /** Rows visible on screen, without frozen rows */
  getVisibleRows(): { first: number; last: number } {
    return { ...this.seenRows }
  }

  private drawMarks(host: HTMLElement, r: Band, c: Band): void {
    const boxes: HTMLElement[] = []
    const [ox, oy] = [c.origin, r.origin]
    const clip: Range = r.size && c.size ? { top: r.clip[0], bottom: r.clip[1], left: c.clip[0], right: c.clip[1] } : { top: 0, bottom: 0, left: 0, right: 0 }
    const box = (r: Range, className: string) => {
      const left = Math.max(this.colAxis.offset(r.left) - 1, clip.left)
      const top = Math.max(this.rowAxis.offset(r.top) - 1, clip.top)
      const right = Math.min(this.colAxis.offset(r.right + 1), clip.right)
      const bottom = Math.min(this.rowAxis.offset(r.bottom + 1), clip.bottom)
      if (right <= left || bottom <= top) return
      // Draw no frame for a range of only collapsed columns or hidden rows
      if (this.colAxis.offset(r.right + 1) === this.colAxis.offset(r.left) || this.rowAxis.offset(r.bottom + 1) === this.rowAxis.offset(r.top)) return
      const el = document.createElement('div')
      el.className = className
      el.style.cssText = `left:${left - ox}px;top:${top - oy}px;width:${right - left}px;height:${bottom - top}px`
      boxes.push(el)
    }
    const last = this.selections[this.selections.length - 1]
    for (const s of this.selections) box(this.rangeOf(s), 'rg-area')
    if (this.copied) box(this.copied, 'rg-copied')
    if (this.fillTarget) box(this.fillTarget, 'rg-filling')
    if (last) {
      box(this.areaOf(last.active), 'rg-active')
      const r = this.rangeOf(last)
      const x = this.colAxis.offset(r.right + 1)
      const y = this.rowAxis.offset(r.bottom + 1)
      if (this.selections.length === 1 && !this.editing && !this.opts.readOnly && this.opts.fillHandle && !this.touch && x <= clip.right && x >= clip.left && y <= clip.bottom && y >= clip.top) {
        const el = document.createElement('div')
        el.className = 'rg-handle'
        // Move the frame inward, so that it is not cut off at the outer rows and columns
        el.style.cssText = `left:${Math.min(x, this.colAxis.total - 4) - ox - 4}px;top:${Math.min(y, this.rowAxis.total - 4) - oy - 4}px`
        boxes.push(el)
      }
    }
    host.replaceChildren(...boxes)
  }

  private context(row: number, col: number): CellContext {
    return { row, sourceRow: Math.max(-1, this.model.source(row)), col, column: this.cols[col], rowData: this.model.row(row) }
  }

  private displayText(value: unknown, column: Column, code?: string): string {
    return this.shownAs(value, column, code).text
  }

  /** Text of a value, with the color if the format sets one. code is the format of the cell itself, which comes before the settings of the column */
  private shownAs(value: unknown, column: Column, code?: string): NonNullable<ReturnType<typeof formatValue>> {
    const { format, formatter, type } = column
    if (code && canFormat(column)) return this.withCode(value, column, code)
    if (formatter) return { text: formatter(value) }
    if (typeof format === 'string' && canFormat(column)) return this.withCode(value, column, format)
    if (type === 'numeric' && !format) return { text: this.plainText(value, column) }
    return { text: cellTypes[type ?? 'text'].format(value, column, this.lang.tag) }
  }

  private withCode(value: unknown, column: Column, code: string): NonNullable<ReturnType<typeof formatValue>> {
    return formatValue(value, code, column, this.lang.tag, this.lang.decimal) ?? { text: this.plainText(value, column) }
  }

  /** Text of a value in the source data, as filters and exports see it */
  private rowText(row: Row, column: FullColumn): string {
    return this.displayText(this.read(row, column.key), column, this.model.format(row, column.key)?.numberFormat)
  }

  /** Format set on the cell itself, by the user or by the cells option */
  private codeAt(row: number, col: number): string | undefined {
    if (row < 0 || row >= this.rowCount || this.model.source(row) < 0 || this.model.row(row) === PENDING) return undefined
    return this.model.format(this.model.row(row), this.cols[col].key)?.numberFormat ?? this.opts.cells?.(this.context(row, col))?.format?.numberFormat
  }

  /** The format in use for a cell, written as in Excel. undefined if there is none */
  private currentCode(row: number, col: number): string | undefined {
    const { format, formatter, type } = this.cols[col]
    const own = this.codeAt(row, col)
    if (own || formatter || !format) return own
    if (typeof format === 'string') return format
    if (type === 'numeric') return numberCode(format as Intl.NumberFormatOptions, this.lang.tag)
    return type === 'date' || type === 'time' || type === 'datetime' ? dateCode(format as Intl.DateTimeFormatOptions, this.lang.tag) : undefined
  }

  private parseText(text: string, column: Column): unknown {
    if (this.opts.formulas && isFormula(text.trim())) return text.trim()
    return column.parser ? column.parser(text) : cellTypes[column.type ?? 'text'].parse(text, column, this.lang.decimal)
  }

  /** Value for text typed into a cell. In cells shown as percentages, 7 means 7%, as in Excel */
  private typedValue(text: string, row: number, col: number): unknown {
    const column = this.cols[col]
    const value = this.parseText(text, column)
    const code = column.parser || !canFormat(column) ? undefined : this.currentCode(row, col)
    if (!code || !isPercentCode(code) || /[%％]/.test(text)) return value
    const n = typeof value === 'string' && (column.type ?? 'text') === 'text' ? parseNumber(value, this.lang.decimal) : value
    if (typeof n !== 'number' || Math.abs(n) < 1) return value
    return typeof value === 'number' ? Number((n / 100).toPrecision(15)) : `${text.trim()}%`
  }

  private cellEvent(row: number, col: number): CellEvent {
    return { ...this.context(row, col), value: this.getValue(row, this.cols[col].key) }
  }

  private errorOf(value: unknown, ctx: CellContext): string {
    const { required } = ctx.column
    if (isEmpty(value) && (typeof required === 'function' ? required(ctx) : required)) return this.t.required
    if (!cellTypes[ctx.column.type ?? 'text'].validate(value, ctx.column)) return this.t.invalid
    const result = ctx.column.validator?.(value, ctx) ?? true
    return result === true ? '' : result || this.t.invalid
  }

  private isReadOnly(row: number, col: number, meta?: CellMeta): boolean {
    if (this.opts.readOnly || this.cols[col].compute || this.model.source(row) < 0 || this.model.row(row) === PENDING) return true
    const { readOnly } = this.cols[col]
    if (typeof readOnly === 'function' ? readOnly(this.context(row, col)) : readOnly) return true
    if (!canWrite(this.model.row(row), this.cols[col].key)) return true
    if (this.model.format(this.model.row(row), this.cols[col].key)?.readOnly) return true
    return !!(meta ?? this.opts.cells?.(this.context(row, col)))?.readOnly
  }

  private paintCell(el: HTMLElement, row: number, col: number): void {
    const ctx = this.context(row, col)
    const { column } = ctx
    const type = column.type ?? 'text'
    const extra = this.extraAt(row)
    if (extra) return this.paintExtra(el, extra, col)
    const stripe = this.opts.stripes && this.isStriped(row) ? ' rg-stripe' : ''
    if (ctx.rowData === PENDING) {
      el.className = `rg-cell rg-pending${stripe}`
      el.replaceChildren(document.createElement('i'))
      return
    }
    const value = this.read(ctx.rowData, this.cols[col].key)
    const meta = this.opts.cells?.(ctx) ?? {}
    const error = this.errorOf(value, ctx)
    const own = this.model.format(ctx.rowData, this.cols[col].key)
    const format: CellFormat = meta.format ? { ...meta.format, ...own } : (own ?? {})
    const code = format.numberFormat
    const shown = column.renderer || !canFormat(column) ? null : this.shownAs(value, column, code)
    const align = format.align ?? column.align ?? cellTypes[type].align ?? (shown?.numeric ? 'right' : 'left')
    let cls = `rg-cell rg-${align}${stripe}`
    if (column.wrap) cls += ' rg-wrap'
    if (format.comment) cls += ' rg-commented'
    if (format.className) cls += ` ${format.className}`
    const heat = type === 'numeric' && !column.renderer && !error && typeof value === 'number' && Number.isFinite(value) ? heatOptions(column.heatmap) : null
    // As with color scales in Excel, this takes priority over the background color set on the cell
    applyFormat(el, heat ? { ...format, background: undefined } : format)
    if (shown?.color && !format.color) el.style.color = shown.color
    if (heat) {
      const { key } = this.cols[col]
      let scale = this.heats.get(key)
      if (!scale) this.heats.set(key, (scale = heatScale(heat, () => this.columnValues(key))))
      paintHeat(el, value as number, heat, scale)
      cls += ' rg-heat'
    }
    if (type === 'select' || type === 'multiselect') cls += ' rg-select'
    if (this.isReadOnly(row, col, meta)) cls += ' rg-readonly'
    if (error) {
      cls += ' rg-invalid'
      el.title = error
    }
    if (this.matches(value, column, code)) cls += ' rg-match'
    if (meta.className) cls += ` ${meta.className}`
    if (this.flashing.size && this.flashing.get(ctx.rowData)?.keys.has(this.cols[col].key)) cls += ' rg-flash'
    el.className = cls
    if (column.renderer) {
      el.textContent = ''
      const text = column.renderer(el, value, ctx)
      if (typeof text === 'string') el.textContent = text
    } else if (isEmpty(value) && column.placeholder && type !== 'checkbox') {
      el.textContent = column.placeholder
      el.classList.add('rg-placeholder')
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
      el.append(checkMark(this.isChecked(value, column)))
    } else if (type === 'sparkline' && isNumbers(value) && value.length) {
      el.replaceChildren(drawLine(value, column.sparkline))
      if (!error) el.title = this.displayText(value, column)
    } else {
      const text = shown ? shown.text : this.displayText(value, column)
      el.textContent = text
      if (this.autoCols[col] && (type !== 'text' || shown?.numeric) && type !== 'select' && type !== 'multiselect' && (!this.merges.length || isOneCell(this.areaOf({ row, col })))) this.checkWidth(col, text, (format.fontSize ?? FONT_SIZE) / FONT_SIZE, format.bold)
      if (type === 'numeric' && typeof value === 'number' && Number.isFinite(value)) this.paintVisuals(el, value, this.cols[col], !!error)
    }
    if (col === this.treeCol) this.paintTree(el, row)
  }

  /** Every other row, not counting hidden ones */
  private isStriped(row: number): boolean {
    let before = 0
    if (this.gaps.length) {
      let to = this.gaps.length
      while (before < to) {
        const mid = (before + to) >> 1
        if (this.gaps[mid] < row) before = mid + 1
        else to = mid
      }
    }
    return (row - before) % 2 === 1
  }

  /** Values of the whole column, including rows hidden by a filter */
  private columnValues(key: Key): unknown[] {
    return this.model.rows.map((r) => this.read(r, key))
  }

  /** Adds an icon and a bar for the value to the text of the value */
  private paintVisuals(el: HTMLElement, value: number, column: FullColumn, error: boolean): void {
    const icons = column.icons ? iconOptions(column.icons) : null
    const bar = barOptions(column.bar)
    if (!icons && !bar) return
    const alone = icons?.showValue === false || bar?.showValue === false
    if (alone) {
      if (!error) el.title = el.textContent!
      el.textContent = ''
    }
    if (icons) {
      let scale = this.marks.get(column.key)
      if (icons.limits === 'auto' && !scale) this.marks.set(column.key, (scale = heatScale({}, () => this.columnValues(column.key))))
      el.prepend(drawIcon(value, icons, alone, scale))
      if (!alone) el.classList.add('rg-marked')
    }
    if (!bar) return
    let scale = this.scales.get(column.key)
    if (!scale) this.scales.set(column.key, (scale = barScale(bar, () => this.columnValues(column.key))))
    el.classList.add('rg-barred')
    el.prepend(...drawBar(value, bar, scale))
  }

  private paintExtra(el: HTMLElement, x: Extra, col: number): void {
    const c = this.cols[col]
    const value = this.extraValue(x, c.key)
    const label = col === this.treeCol
    el.className = `rg-cell rg-extra rg-${x.kind}row rg-${label ? 'left' : (c.align ?? cellTypes[c.type ?? 'text'].align ?? 'left')}`
    el.textContent = typeof value === 'number' && c.summary !== 'count' ? this.displayText(value, c) : valueToText(value)
    if (x.kind !== 'detail') this.checkWidth(col, el.textContent, 1, true, label ? 18 + x.level * 18 : 0)
    if (this.matches(value, c)) el.classList.add('rg-match')
    if (!label || x.kind === 'detail') return
    el.title = el.textContent
    this.addToggle(el, x.level, x.kind === 'group' ? x.open : null)
  }

  private paintTree(el: HTMLElement, row: number): void {
    const s = this.model.source(row)
    if (this.opts.tree) return this.addToggle(el, this.treeInfo?.level[s] ?? 0, this.treeInfo?.branch[s] ? !this.collapsed.has(this.treeId(s)) : null)
    const data = this.model.row(row)
    this.addToggle(el, this.groupKeys.length, this.canDetail(data) ? this.details.has(data) : null)
  }

  /** Indents by the depth of the level, and adds the mark for expanding and collapsing. No mark if open is null */
  private addToggle(el: HTMLElement, level: number, open: boolean | null): void {
    const left = 26 + level * 18
    const mark = el.querySelector<SVGElement>('.rg-mark:not(.rg-alone)')
    if (mark) mark.style.left = `${left}px`
    el.style.paddingLeft = `${left + (mark ? MARK : 0)}px`
    if (open === null) return
    const b = document.createElement('span')
    b.className = `rg-toggle${open ? ' rg-open' : ''}`
    b.title = open ? this.t.collapse : this.t.expand
    b.style.left = `${6 + level * 18}px`
    el.prepend(b)
  }

  private isChecked(value: unknown, column: Column): boolean {
    return value === (column.checkedValue ?? true)
  }

  private paintOrigin(el: HTMLElement): void {
    el.className = 'rg-head rg-rownum rg-origin'
    applyHeader(el, { background: this.opts.headerStyle?.background })
    if (!this.opts.rowCheck) return el.replaceChildren()
    this.allChecked ??= this.checkState()
    const box = checkMark(this.allChecked === 'all')
    box.classList.toggle('rg-part', this.allChecked === 'some')
    box.title = this.t.checkAll
    el.replaceChildren(box)
  }

  private paintFootSide(el: HTMLElement): void {
    el.className = 'rg-head rg-rownum'
    el.textContent = this.t.summary
  }

  private paintFoot(el: HTMLElement, col: number): void {
    this.summaries ??= this.cols.map((c) => {
      if (this.remoteSummary && c.key in this.remoteSummary) return this.displayText(this.remoteSummary[c.key], c)
      if (!c.summary || this.remote) return ''
      const result = summarize(c.summary, this.sourceRows().map((r) => this.read(r, c.key)))
      return typeof result === 'number' && c.summary !== 'count' ? this.displayText(result, c) : valueToText(result)
    })
    const c = this.cols[col]
    el.className = `rg-head rg-total rg-${c.align ?? cellTypes[c.type ?? 'text'].align ?? 'left'}`
    el.textContent = this.summaries[col]
    this.checkWidth(col, this.summaries[col], 1, true)
  }

  private paintColHead(el: HTMLElement, level: number, col: number): void {
    const c = this.cols[col]
    applyHeader(el, level < this.groups[col].length ? { ...this.opts.headerStyle } : this.headerStyleOf(col))
    if (level < this.groups[col].length) {
      el.className = 'rg-head rg-group'
      el.textContent = this.groups[col][level]
      const span = this.headSpans.find((r) => r.top === level && r.left === col)
      if (this.opts.foldGroups && span && span.right > span.left) {
        const closed = this.folds.has(this.groups[col].slice(0, level + 1).join('\n'))
        const b = document.createElement('span')
        b.className = `rg-fold${closed ? '' : ' rg-open'}`
        b.title = closed ? this.t.expand : this.t.collapse
        el.prepend(b)
      }
      return
    }
    const hit = this.selections.some((s) => col >= this.rangeOf(s).left && col <= this.rangeOf(s).right)
    const full = this.selections.some((s) => s.kind === 'cols' && col >= this.rangeOf(s).left && col <= this.rangeOf(s).right)
    el.className = `rg-head rg-colname${hit ? ' rg-hit' : ''}${full ? ' rg-full' : ''}`
    if (col + 1 < this.colCount && this.hidden.has(this.cols[col + 1].key)) el.classList.add('rg-gap')
    const title = document.createElement('span')
    title.textContent = this.titleOf(col)
    el.replaceChildren(title)
    if (this.opts.formulas && !c.lettered) {
      const letter = document.createElement('small')
      letter.textContent = columnName(col)
      el.prepend(letter)
    }
    const rank = this.sorts.findIndex((s) => s.key === c.key)
    if (rank >= 0) {
      el.append(icon(this.sorts[rank].order === 'asc' ? 'up' : 'down', 'rg-sorted'))
      if (this.sorts.length > 1) el.append(String(rank + 1))
    }
    if (this.opts.columnMenu) {
      const b = document.createElement('button')
      b.type = 'button'
      b.tabIndex = -1
      b.className = `rg-menu${this.filters.has(c.key) ? ' rg-on' : ''}`
      b.setAttribute('aria-label', `${this.titleOf(col)} ${this.t.columnMenu}`)
      b.append(icon(this.filters.has(c.key) ? 'filter' : 'menu'))
      el.append(b)
    }
  }

  private paintRowHead(el: HTMLElement, row: number): void {
    const hit = this.selections.some((s) => row >= this.rangeOf(s).top && row <= this.rangeOf(s).bottom)
    const full = this.selections.some((s) => s.kind === 'rows' && row >= this.rangeOf(s).top && row <= this.rangeOf(s).bottom)
    el.className = `rg-head rg-rownum${hit ? ' rg-hit' : ''}${full ? ' rg-full' : ''}`
    if (row + 1 < this.rowCount && !this.rowAxis.size(row + 1)) el.classList.add('rg-rowgap')
    const { rowHeaders } = this.opts
    const sourceRow = this.model.source(row)
    const rowData = this.model.row(row)
    const extra = this.extraAt(row)
    if (extra) {
      el.replaceChildren()
      if (extra.kind !== 'group' || !this.opts.rowCheck) return
      const on = extra.members.filter((s) => this.model.checked.has(this.model.rows[s])).length
      const box = checkMark(on === extra.members.length)
      box.classList.toggle('rg-part', on > 0 && on < extra.members.length)
      el.append(box)
      return
    }
    const label = rowData === PENDING ? String(sourceRow + 1) : typeof rowHeaders === 'function' ? rowHeaders({ row, sourceRow, rowData }) : rowHeaders ? String(sourceRow + 1) : ''
    if (!this.opts.rowCheck) el.textContent = label
    else el.replaceChildren(checkMark(this.model.checked.has(rowData)), label)
  }

  // ---------------------------------------------------------------- Selection

  private get active(): Pos | null {
    return this.selections[this.selections.length - 1]?.active ?? null
  }

  private bound(p: Pos): Pos {
    return { row: clamp(p.row, 0, this.rowCount - 1), col: clamp(p.col, 0, this.colCount - 1) }
  }

  // The order of rows changes while sorted or filtered, so treat cells as not merged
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

  /** Range of the selection. A merged cell that is touched is included whole. Selections of whole rows or columns are not expanded */
  private rangeOf(s: Selection): Range {
    const { merges } = this
    if (s.kind !== 'cells' || !merges.length) return boxOf(s)
    if (this.rangeCache.merges !== merges) this.rangeCache = { merges, ranges: new WeakMap() }
    let r = this.rangeCache.ranges.get(s)
    if (!r) this.rangeCache.ranges.set(s, (r = expand(boxOf(s), merges)))
    return r
  }

  /** Range the cell covers. One cell if it is not merged */
  private areaOf(p: Pos): Range {
    return this.merges.find((m) => covers(m, p.row, p.col)) ?? { top: p.row, left: p.col, bottom: p.row, right: p.col }
  }

  /** Returns the top left cell for a cell hidden by a merge */
  private origin(p: Pos): Pos {
    const a = this.areaOf(p)
    return { row: a.top, col: a.left }
  }

  private isHidden(row: number, col: number): boolean {
    const o = this.origin({ row, col })
    return o.row !== row || o.col !== col
  }

  /** Whether only one cell (or one merged cell) is selected */
  private isSingle(s: Selection): boolean {
    return sameRange(this.rangeOf(s), this.areaOf(s.active))
  }

  private setSelections(next: Selection[]): void {
    const before = this.selections
    const { selectionMode } = this.opts
    if (selectionMode !== 'multiple') next = next.slice(-1)
    if (selectionMode === 'single') next = next.map((s) => ({ kind: 'cells', anchor: s.head, active: s.head, head: s.head }))
    this.selections = next.map((s) => ({ ...s, active: this.origin(s.active) }))
    this.syncInput()
    this.schedule(false, true)
    const same = before.length === this.selections.length && this.selections.every((s, i) =>
      sameRange(this.rangeOf(s), this.rangeOf(before[i])) && s.active.row === before[i].active.row && s.active.col === before[i].active.col)
    if (same) return
    this.updateStats()
    this.emit('select', this.getSelection())
  }

  private selectOne(row: number, col: number): void {
    if (!this.rowCount || !this.colCount) return
    const p = this.bound({ row, col })
    p.col = this.visibleCol(p.col, 1)
    p.row = this.visibleRow(p.row, 1)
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

  /** Ctrl+arrow. Moves to where the data starts or ends */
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
      // From a merged cell, start at its edge in the direction of movement
      const a = this.areaOf(s.active)
      const from = { row: dr > 0 ? a.bottom : a.top, col: dc > 0 ? a.right : a.left }
      const to = this.bound(far ? this.jump(from, dr, dc) : { row: from.row + dr, col: from.col + dc })
      return this.go({ row: this.visibleRow(to.row, dr || 1), col: this.visibleCol(to.col, dc || 1) }, false)
    }
    let to = this.bound(far ? this.jump(s.head, dr, dc) : { row: s.head.row + dr, col: s.head.col + dc })
    if (dc) to.col = this.visibleCol(to.col, dc)
    if (dr) to.row = this.visibleRow(to.row, dr)
    // Keep going while the move stays inside a merge and does not change the range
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

  /** Tab / Enter. When several cells are selected, moves only among them */
  private advance(dr: number, dc: number): void {
    const s = this.selections[this.selections.length - 1]
    if (!s) return
    const r = this.rangeOf(s)
    const { row, col } = s.active
    if (this.isSingle(s)) {
      const a = this.areaOf(s.active)
      const to = { row: dr > 0 ? a.bottom + 1 : row + dr, col: dc > 0 ? a.right + 1 : col + dc }
      while (dc && to.col >= 0 && to.col < this.colCount && !this.colAxis.size(to.col)) to.col += dc
      if (dr) to.row = this.visibleRow(clamp(to.row, 0, this.rowCount - 1), dr)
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
      return this.isHidden(p.row, p.col) || this.colAxis.offset(a.right + 1) === this.colAxis.offset(a.left) || this.rowAxis.offset(a.bottom + 1) === this.rowAxis.offset(a.top)
    }
    let left = h * w
    do {
      n = (n + dr + dc + h * w) % (h * w)
      next = dc ? { row: r.top + Math.floor(n / w), col: r.left + (n % w) } : { row: r.top + (n % h), col: r.left + Math.floor(n / h) }
    } while (unseen(next) && --left > 0)
    this.setSelections([...this.selections.slice(0, -1), { ...s, active: next }])
    this.scrollTo(next.row, next.col)
  }

  // ---------------------------------------------------------------- Changing values, and history

  private change(cells: CellInput[], source: ChangeSource, before: Op[] = []): boolean {
    // If before adds rows, the target rows do not exist yet, so apply it before setting values
    for (const op of before) this.model.apply(op)
    let changes: (Change & { col: number })[] = []
    for (const { row, col, value } of cells) {
      if (row < 0 || row >= this.rowCount || col < 0 || col >= this.colCount) continue
      if (source !== 'api' && this.isReadOnly(row, col)) continue
      // Setting a value in a cell hidden by a merge would leave data that cannot be seen
      if (source !== 'api' && source !== 'merge' && this.isHidden(row, col)) continue
      const { key, compute, type } = this.cols[col]
      if (compute || this.model.source(row) < 0 || this.model.row(row) === PENDING || !canWrite(this.model.row(row), key)) continue
      const oldValue = this.getRawValue(row, key)
      const newValue = type === 'json' && source !== 'api' && value && typeof value === 'object' && this.keepsText(oldValue, key) ? JSON.stringify(value) : value
      if (sameValue(oldValue, newValue)) continue
      changes.push({ row, sourceRow: this.model.source(row), key, oldValue, newValue, col })
    }
    const refused = changes.length > 0 && this.opts.beforeChange?.(changes, source) === false
    if (refused) changes = []
    const rejected: InvalidCell[] = []
    if (!this.opts.allowInvalid && source !== 'api' && source !== 'merge') {
      // Rules can look at other cells, so check each row as it will be after the change. Refusing one value can break the rule of another, so repeat until all are accepted
      let count: number
      do {
        count = changes.length
        const rows = new Map<number, Row>()
        for (const c of changes) {
          if (!rows.has(c.sourceRow)) rows.set(c.sourceRow, copyRow(this.model.rows[c.sourceRow]))
          writeCell(rows.get(c.sourceRow)!, c.key, c.newValue)
        }
        changes = changes.filter((c) => {
          if (this.opts.formulas && isFormula(c.newValue)) return true
          const message = this.errorOf(c.newValue, { ...this.context(c.row, c.col), rowData: rows.get(c.sourceRow) })
          if (message) rejected.push({ row: c.row, sourceRow: c.sourceRow, key: c.key, value: c.newValue, message })
          return !message
        })
      } while (changes.length && changes.length < count)
    }
    for (const op of invert(before)) this.model.apply(op)
    if (rejected.length) this.emit('invalid', rejected, source)
    // If no value or merge changes, do not add rows for it either
    if (refused || (!changes.length && !before.some((op) => op.type === 'merge'))) return false
    const ops: Op[] = changes.map((c) => ({ type: 'set', source: c.sourceRow, key: c.key, from: c.oldValue, to: c.newValue }))
    this.run([...before, ...ops], source)
    return true
  }

  /** Whether a JSON column holds text instead of objects. An empty cell follows the first value of the column */
  private keepsText(value: unknown, key: Key): boolean {
    if (!isEmpty(value)) return typeof value === 'string'
    const row = this.model.rows.find((r) => !isEmpty(readCell(r, key)))
    return !!row && typeof readCell(row, key) === 'string'
  }

  private run(given: Op[], source: ChangeSource): void {
    const ops: Op[] = []
    let { merges } = this.model
    for (const op of given) {
      ops.push(op)
      if (op.type === 'merge') merges = op.to
      if (op.type !== 'insert' && op.type !== 'remove') continue
      if (this.opts.formulas) {
        const at = op.items.map((i) => i.source).sort((a, b) => a - b)
        const gone = new Set(at)
        ops.push(...this.refit((r) => {
          if (op.type === 'insert') return at.reduce((n, p) => (p <= n ? n + 1 : n), r)
          return gone.has(r) ? -1 : r - at.filter((p) => p < r).length
        }, (c) => c))
      }
      const to = shiftMerges(merges, op.type, op.items)
      if (to.length === merges.length && to.every((m, i) => sameRange(m, merges[i]))) continue
      if (op.type === 'remove' && !this.model.view) ops.push(...this.keepMergedValues(merges, op.items))
      ops.push({ type: 'merge', from: merges, to })
      merges = to
    }
    if (this.group) for (const op of ops) this.group.ops.push(op)
    else this.record({ ops, selection: this.selections })
    this.perform(ops, source)
    const spare = this.spareOp()
    if (!spare) return
    // Include this in the current operation, so that undo removes it too
    ;(this.group ?? this.undoStack[this.undoStack.length - 1]).ops.push(spare)
    this.perform([spare], 'auto')
  }

  private record(command: Command): void {
    this.undoStack.push(command)
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift()
    this.redoStack = []
    this.emitHistory()
  }

  /** When only the first row of a merge is removed, passes the displayed value to the remaining row */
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

  /** Filters keep the text shown in the cells, so a new number format would hide rows that were chosen. Returns a function that updates the filters after the change, or null if there is nothing to do */
  private keepFiltered(ops: Op[]): (() => boolean) | null {
    if (!this.filters.size) return null
    const keys = new Set<Key>()
    for (const op of ops) {
      if (op.type === 'format' && op.from?.numberFormat !== op.to?.numberFormat) keys.add(op.key)
      if (op.type !== 'columns') continue
      const before = new Map((op.from as FullColumn[]).map((c) => [c.key, c]))
      for (const c of op.to as FullColumn[]) if (before.has(c.key) && !sameText(before.get(c.key)!, c)) keys.add(c.key)
    }
    const jobs = [...keys].flatMap((key) => {
      const values = this.filters.get(key)?.values
      const column = this.cols[this.colIndex(key)]
      if (!values || !column) return []
      const chosen = new Set(values)
      return [{ key, rows: this.model.rows.filter((r) => chosen.has(this.rowText(r, column))) }]
    })
    if (!jobs.length) return null
    return () => {
      let changed = false
      for (const { key, rows } of jobs) {
        const column = this.cols[this.colIndex(key)]
        const filter = this.filters.get(key)
        if (!column || !filter) continue
        const values = [...new Set(rows.map((r) => this.rowText(r, column)))]
        if (values.join('\n') === filter.values?.join('\n')) continue
        this.filters.set(key, { ...filter, values })
        changed = true
      }
      return changed
    }
  }

  private perform(ops: Op[], source: ChangeSource): void {
    this.copied = null
    // Send events in the order changes were applied. A listener that applies them in the same order keeps its data in the same state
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
    let resized = false
    let stale = false
    const formatted: FormattedCell[] = []
    const refilter = this.keepFiltered(ops)
    for (const op of ops) {
      if (op.type === 'set') {
        if (this.remote) this.touched.add(this.model.rows[op.source])
        sets.push({ row: op.source, sourceRow: op.source, key: op.key, oldValue: op.from, newValue: op.to })
        this.model.apply(op)
        if (this.opts.autoRowHeight && !resized) {
          const c = this.cols[this.colIndex(op.key)]
          resized = !!c && (!!c.wrap || !!c.formatter || [op.from, op.to].some((v) => typeof v === 'string' && v.includes('\n')))
        }
        if (this.grouped && (this.opts.groupBy.includes(op.key) || this.groupKeys.some((k) => this.computed.has(k)))) stale = true
        if (this.opts.tree && (op.key === this.opts.tree.id || op.key === this.opts.tree.parent)) stale = true
        continue
      }
      flush()
      if (op.type !== 'format') structural = true
      this.model.apply(op)
      if (op.type === 'format') {
        formatted.push({ sourceRow: op.source, key: op.key, format: op.to ?? {} })
        if (op.from?.fontSize !== op.to?.fontSize) resized = true
        continue
      }
      if (op.type === 'merge') {
        events.push(() => this.emit('mergesChange', op.to.map((m) => ({ ...m })), source))
        continue
      }
      if (op.type === 'move') {
        const { from, count, to } = op
        events.push(() => this.emit('rowsMove', { from, count, to, source }))
        continue
      }
      if (op.type === 'field') {
        if (this.remapKeys(op.action, op.key)) stale = true
        events.push(() => this.emit('fieldsChange', { type: op.action, key: op.key, source }))
        continue
      }
      if (op.type === 'columns') {
        const before = new Map(this.cols.map((c) => [c.key, c]))
        this.cols = op.to as FullColumn[]
        if (this.grouped && this.groupKeys.some((k) => before.has(k) && !sameText(before.get(k)!, this.cols[this.colIndex(k)]))) stale = true
        this.indexComputed()
        this.opts.fixedCols = op.toFixed
        events.push(() => this.emit('columnsChange', this.getColumnState()))
        continue
      }
      events.push(() => this.emit('rowsChange', { type: op.type, sourceRows: op.items.map((i) => i.source), source }))
    }
    flush()
    if (this.growFor(ops)) resized = true
    if (refilter?.()) events.push(() => this.emit('filter', this.getFilters()))
    if (formatted.length) events.push(() => this.emit('formatChange', formatted, source))
    this.staleTotals()
    this.allChecked = null
    for (const x of this.model.extras) x.values.clear()
    this.staleFormulas()
    if (structural) this.wholeStale = true
    // Divide the pages again to keep their number of rows. While sorted or filtered, wait until the next time a page is opened, so that added rows do not jump to another page at once
    if ((this.nested || this.details.size) && ops.some((op) => op.type === 'insert' || op.type === 'remove' || op.type === 'move')) stale = true
    if (stale || (structural && this.opts.pagination && !this.opts.remoteData && !this.sorts.length && !this.filters.size)) this.refreshView()
    else if (structural || resized) this.layout()
    else this.schedule(true)
    if (this.status && !structural && !stale) this.updateStats()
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
      const message = this.errorOf(this.read(rowData, op.key), { row, sourceRow: row, col, column: this.cols[col], rowData })
      return message ? [{ row, sourceRow: row, key: op.key, value: op.to, message }] : []
    })
    if (!invalid.length) return
    const at = this.model.view && new Map(this.model.view.map((x, v) => [x, v]))
    this.emit('invalid', at ? invalid.map((c) => ({ ...c, row: at.get(c.sourceRow) ?? -1 })) : invalid, source)
  }

  private travel(from: Command[], to: Command[], source: 'undo' | 'redo'): void {
    if (this.group) throw new Error('undo and redo cannot be used inside batch')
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
    // While sorted or filtered, insert right after the row that comes just before it on screen
    const below = view ? view.findIndex((s, v) => v >= at && s >= 0) : -1
    const above = view && view[at] < 0 ? view.findLastIndex((s, v) => v < at && s >= 0) : -1
    const source = !view ? at : above >= 0 ? view[above] + 1 : at < this.rowCount && below >= 0 ? view[below] : this.opts.pagination && at ? view[at - 1] + 1 : this.model.rows.length
    return { type: 'insert', items: rows.map((r, i) => ({ source: source + i, visual: at + i, row: r })) }
  }

  private removeVisual(rows: number[], source: ChangeSource): void {
    this.commitEdit()
    let targets = rows.filter((r) => this.toSourceRow(r) >= 0).map((visual) => ({ visual, s: this.model.source(visual) }))
    if (this.opts.tree) {
      const visual = new Map(targets.map((x) => [x.s, x.visual]))
      targets = this.withDescendants(targets.map((x) => x.s)).map((s) => ({ s, visual: visual.get(s) ?? this.toVisualRow(s) }))
    }
    const items: RowItem[] = targets.map(({ visual, s }) => ({ source: s, visual, row: this.model.rows[s], height: this.model.heights.get(s) }))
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
    const { tree } = this.opts
    const near = this.nested && rows.length ? this.dataRows(after ? rows[rows.length - 1] : rows[0])[0] : null
    this.insertRows(at, Array.from({ length: n }, () => {
      const row = this.newRow()
      if (tree && near) writeCell(row, tree.parent, readCell(near, tree.parent) ?? null)
      // Put added rows in the same group as the place that was clicked
      if (!tree && near) for (const k of this.groupKeys) if (!this.computed.has(k)) writeCell(row, k, readCell(near, k))
      return row
    }))
    if (this.nested) return
    this.setSelections([this.rowsSelection(at, at + n - 1)])
  }

  private insertBesideCols(after: boolean): void {
    const cols = this.selectedCols()
    const at = after ? cols[cols.length - 1] + 1 : cols[0]
    this.insertColumns(at, cols.length)
    if (this.rowCount) this.setSelections([this.colsSelection(at, at + cols.length - 1)])
  }

  /** Read-only columns cannot be removed from the screen, also when only some of their cells are read-only */
  private get canRemoveCols(): boolean {
    return this.selectedCols().every((c) => !this.cols[c].readOnly)
  }

  /** Ctrl++ and Ctrl+- while whole rows or columns are selected. Otherwise they are left to the browser for zooming */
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
    const popup = this.openPopup()
    fillPrompt(popup, this.t.rename, this.titleOf(col), (title) => this.renameColumn(key, title))
    this.showUnderHead(popup, col)
  }

  private showUnderHead(popup: Popup, col: number): void {
    const g = this.geometry()
    const v = this.view.getBoundingClientRect()
    popup.show(Math.max(v.left, v.left + this.screenX(col, g)), v.top + g.headH + 2)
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

  // ---------------------------------------------------------------- Editing

  private isTypable(p: Pos): boolean {
    const { type, editor } = this.cols[p.col]
    return type !== 'checkbox' && type !== 'multiselect' && !editor && !this.isReadOnly(p.row, p.col)
  }

  /** Places the input over the selected cell. Does nothing while editing */
  private syncInput(): void {
    if (this.editing) return
    const a = this.active
    this.input.value = ''
    this.input.readOnly = !a || !this.isTypable(a)
    const text = a ? this.describe() : ''
    if (text === this.described) return
    this.described = text
    this.input.setAttribute('aria-label', `${this.t.cell} ${text}`)
    this.announce(text)
  }

  private placeInput(g = this.geometry()): void {
    const a = this.editing ?? this.active
    const s = this.input.style
    if (!a) {
      s.cssText = 'left:0;top:0;width:1px;height:1px'
      return
    }
    const pins = Number(a.col < g.fixedCols || a.col >= g.colTail) + Number(a.row < g.fixedRows || a.row >= g.rowTail)
    let x = this.screenX(a.col, g)
    let y = this.screenY(a.row, g)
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
    // Change the stacking order by place, so that the input goes under the frozen areas
    s.cssText = `left:${x - 1}px;top:${y - 1}px;${box};z-index:${[2, 4, 5][pins]};font-size:${this.fontScale(area.top, area.left)}em`
    const drop = this.picker?.popup ?? this.calendar
    if (drop && this.editing) {
      const v = this.view.getBoundingClientRect()
      drop.show(v.left + x, v.top + y + h + 2, h + 4)
    }
  }

  /** mode 'type' is an edit started by typing, in which arrow keys confirm and move to the next cell */
  private beginEdit(mode: 'type' | 'edit', fromBar = false): void {
    const a = this.active
    if (!a || this.editing || this.opts.loading) return
    const column = this.cols[a.col]
    const custom = column.editor ?? (column.type === 'multiselect' ? this.multiselectEditor : undefined)
    if (custom ? this.isReadOnly(a.row, a.col) : !this.isTypable(a)) return
    if (this.opts.beforeEdit?.(this.context(a.row, a.col)) === false) {
      this.input.value = ''
      return
    }
    this.scrollTo(a.row, a.col)
    if (custom) return this.openEditor(a, custom)
    const initial = this.editText(a)
    if (column.maxLength === undefined) this.input.removeAttribute('maxlength')
    else this.input.maxLength = column.maxLength
    this.input.classList.toggle('rg-secret', column.type === 'password')
    this.editing = { ...a, mode, initial }
    this.root.classList.add('rg-editing')
    if (mode === 'edit') {
      this.input.value = initial
      this.input.setSelectionRange(initial.length, initial.length)
    }
    if (!fromBar) {
      if (mode === 'edit') this.showKeyboard(column.type !== 'date' && column.type !== 'select')
      this.focus()
    }
    if (column.type === 'select' && !fromBar) this.openPicker(column, mode === 'type')
    if (column.type === 'date' && mode === 'edit' && !fromBar) {
      this.calendar = new Popup(this.root, () => {})
      this.calendar.el.classList.add('rg-calendar')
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
    popup.el.classList.add('rg-editor')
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
    this.root.classList.remove('rg-editing')
    this.closeDrops()
    this.syncInput()
    this.schedule()
  }

  /** Closes the choices and the calendar */
  private closeDrops(): void {
    this.picker?.popup.close()
    if (this.picker) for (const a of ['role', 'aria-controls', 'aria-expanded', 'aria-activedescendant']) this.input.removeAttribute(a)
    this.picker = null
    this.calendar?.close()
    this.calendar = null
  }

  private cancelEdit(): void {
    const e = this.editing
    if (!e) return
    this.endEdit()
    if (e.row < this.rowCount) this.emit('editEnd', this.cellEvent(e.row, e.col), false)
  }

  /** Enters the value being edited in every selected cell */
  private commitToAll(picked?: { value: unknown }): void {
    const text = this.input.value
    const { row, col } = this.editing!
    this.endEdit()
    this.change(this.cellsIn(this.getSelection()).map((c) => ({ ...c, value: picked ? picked.value : this.typedValue(text, c.row, c.col) })), 'edit')
    this.emit('editEnd', this.cellEvent(row, col), true)
  }

  private commitEdit(picked?: { value: unknown }): void {
    const e = this.editing
    if (!e) return
    const text = this.input.value
    this.endEdit()
    if (!picked && text === e.initial) return this.emit('editEnd', this.cellEvent(e.row, e.col), true)
    this.change([{ row: e.row, col: e.col, value: picked ? picked.value : this.typedValue(text, e.row, e.col) }], 'edit')
    this.emit('editEnd', this.cellEvent(e.row, e.col), true)
  }

  private updateCalendar(): void {
    if (!this.calendar) return
    const value = cellTypes.date.parse(this.input.value, {})
    drawCalendar(this.calendar.el, String(value ?? ''), this.lang.tag, (iso) => {
      this.commitEdit({ value: iso })
      this.focus()
    })
  }

  private openPicker(column: Column, filtered: boolean): void {
    const popup = new Popup(this.root, () => {})
    popup.el.classList.add('rg-options')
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
    p.popup.el.replaceChildren(Object.assign(document.createElement('div'), { className: 'rg-wait', textContent: this.t.loading }))
    p.popup.el.hidden = false
    // Do not ask on every key, but once when typing pauses
    const ask = (p.ask = setTimeout(async () => {
      let found: Option[] = []
      try {
        found = (await load(query, this.context(e.row, e.col))).map(toOption)
      } catch (error) {
        reportError(error)
      }
      // Discard old results if the user typed again or closed the list while waiting
      if (this.picker === p && p.ask === ask) this.showOptions(column, found, filtered)
    }, filtered ? 200 : 0) as unknown as number)
  }

  private showOptions(column: Column, hits: Option[], filtered: boolean): void {
    const p = this.picker!
    const q = this.input.value
    p.items = hits
    // In columns that accept free text, select no choice, so that the typed text can be confirmed as is
    p.index = filtered ? (q && hits.length && column.strict !== false ? 0 : -1) : hits.findIndex((o) => o.label === q)
    p.popup.el.replaceChildren(
      ...hits.map((o, i) => {
        const b = document.createElement('div')
        b.className = 'rg-item'
        b.id = `${this.uid}-${i}`
        b.setAttribute('role', 'option')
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
    p.popup.el.id = this.uid
    p.popup.el.setAttribute('role', 'listbox')
    this.input.setAttribute('role', 'combobox')
    this.input.setAttribute('aria-controls', this.uid)
    this.input.setAttribute('aria-expanded', String(hits.length > 0))
    this.markPicker()
    this.placeInput()
  }

  private markPicker(): void {
    const p = this.picker
    if (!p) return
    ;[...p.popup.el.children].forEach((el, i) => el.classList.toggle('rg-current', i === p.index))
    ;[...p.popup.el.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === p.index)))
    if (p.index >= 0) this.input.setAttribute('aria-activedescendant', `${this.uid}-${p.index}`)
    else this.input.removeAttribute('aria-activedescendant')
    p.popup.el.children[p.index]?.scrollIntoView({ block: 'nearest' })
  }

  // ---------------------------------------------------------------- Copy, paste and fill

  private withTitles = false

  private copy(e: ClipboardEvent, cut: boolean): void {
    const { clipboardData } = e
    if (this.editing || !this.selections.length || !clipboardData) return
    e.preventDefault()
    this.copyFired = true
    this.copyTo((type, text) => clipboardData.setData(type, text), cut)
  }

  private copyFired = false
  /** What was copied last. Used for pasting where the clipboard cannot be read, such as on http pages */
  private ownCopy: { text: string; html?: string } | null = null

  /** Copying from the menu or a button */
  private copyNow(name: 'copy' | 'cut'): void {
    this.focus()
    this.copyFired = false
    document.execCommand(name)
    if (this.copyFired) return
    // In browsers where copy does not fire without selected text, write to the clipboard directly
    this.copyTo((type, text) => {
      if (type === 'text/plain') navigator.clipboard?.writeText(text).catch(() => {})
    }, name === 'cut')
  }

  /** Pasting from a button. The browser decides whether to ask for permission */
  private async pasteNow(): Promise<void> {
    this.focus()
    let from = this.ownCopy
    if (navigator.clipboard?.read) {
      try {
        const [item] = await navigator.clipboard.read()
        const read = async (type: string) => (item?.types.includes(type) ? (await item.getType(type)).text() : '')
        from = { text: await read('text/plain'), html: await read('text/html') }
      } catch {
        if (!this.abort.signal.aborted) this.notify(this.t.pasteFailed)
        return
      }
    }
    if (from?.text && !this.editing && !this.opts.loading && !this.opts.readOnly && !this.abort.signal.aborted) this.pasteText(from.text, from.html)
  }

  private copyTo(write: (type: string, text: string) => void, cut: boolean): void {
    const s = this.selections[this.selections.length - 1]
    if (!s) return
    const r = this.rangeOf(s)
    if (this.remote && !this.readyToCopy(r)) return
    let rows: string[][] = []
    for (let row = r.top; row <= r.bottom; row++) {
      const line: string[] = []
      for (let col = r.left; col <= r.right; col++) line.push(this.copyText(row, col))
      rows.push(line)
    }
    if (this.withTitles) rows.unshift(this.cols.slice(r.left, r.right + 1).map((_, i) => this.titleOf(r.left + i)))
    const custom = this.opts.beforeCopy?.(rows, r)
    if (custom === false) return
    if (custom) rows = custom
    this.ownCopy = { text: toDelimited(rows) }
    write('text/plain', this.ownCopy.text)
    const joined = custom || this.withTitles ? [] : this.merges.filter((m) => intersects(m, r))
    if (joined.length) {
      const local = joined.map((m) => ({ top: Math.max(0, m.top - r.top), left: Math.max(0, m.left - r.left), bottom: Math.min(r.bottom, m.bottom) - r.top, right: Math.min(r.right, m.right) - r.left }))
      this.ownCopy.html = toHtmlTable(rows, local)
      write('text/html', this.ownCopy.html)
    }
    // Keep formulas separately, so that references can be shifted to the place of pasting
    const formulas = this.opts.formulas ? rows.map((_, i) => this.cols.slice(r.left, r.right + 1).map((c) => {
      const raw = this.getRawValue(r.top + i, c.key)
      return isFormula(raw) ? raw : null
    })) : null
    if (cut) {
      this.selections = [s]
      this.clearSelection('cut')
    }
    this.copied = r
    this.copiedFormats = this.model.hasFormats && !custom && !this.withTitles ? { text: toDelimited(rows), cells: this.formatsIn(r) } : null
    this.copiedFormulas = formulas?.some((l) => l.some(Boolean)) && !custom && !this.withTitles ? { text: toDelimited(rows), row: this.model.source(r.top), col: r.left, cells: formulas, cut } : null
    this.schedule()
    this.announce(this.t.copied(this.t.number((r.bottom - r.top + 1) * (r.right - r.left + 1))))
    this.emit('copy', rows, r, cut)
  }

  /** Loads rows that have not arrived first, so that they are not copied as empty */
  private readyToCopy(r: Range): boolean {
    let missing = 0
    for (let row = r.top; row <= r.bottom; row++) if (!this.isRowLoaded(row)) missing++
    if (!missing) return true
    const max = this.remote!.size * (this.opts.dataSource!.maxBlocks ?? 100)
    if (r.bottom - r.top >= max) this.notify(this.t.copyTooMany)
    else {
      this.notify(this.t.copyPending)
      this.loadRows(r.top, r.bottom).then(() => this.notify(this.t.copyReady), () => this.notify(this.t.loadFailed))
    }
    return false
  }

  private notice: HTMLElement | null = null
  private noticeTimer = 0

  /** Shows a short message near the bottom for a few seconds */
  private notify(text: string): void {
    if (!this.notice) {
      this.notice = document.createElement('div')
      this.notice.className = 'rg-notice'
      this.notice.setAttribute('role', 'status')
      this.root.append(this.notice)
    }
    this.notice.textContent = text
    clearTimeout(this.noticeTimer)
    this.noticeTimer = setTimeout(() => {
      this.notice?.remove()
      this.notice = null
    }, 5000) as unknown as number
  }

  private copiedFormats: { text: string; cells: (CellFormat | undefined)[][] } | null = null

  private copiedFormulas: { text: string; row: number; col: number; cells: (string | null)[][]; cut: boolean } | null = null

  private formatsIn(r: Range): (CellFormat | undefined)[][] {
    return Array.from({ length: r.bottom - r.top + 1 }, (_, i) =>
      this.cols.slice(r.left, r.right + 1).map((c) => this.model.format(this.model.row(r.top + i), c.key)))
  }

  private copyText(row: number, col: number): string {
    const c = this.cols[col]
    const value = this.getValue(row, c.key)
    if (c.type === 'password') return ''
    return c.type === 'select' || c.type === 'multiselect' ? this.displayText(value, c) : this.plainText(value, c)
  }

  private paste(e: ClipboardEvent): void {
    const s = this.selections[this.selections.length - 1]
    if (this.editing || !s) return
    e.preventDefault()
    const text = e.clipboardData?.getData('text/plain') ?? ''
    if (text) this.pasteText(text, e.clipboardData?.getData('text/html'))
  }

  /** Pastes tab-separated text at the top left of the selection. A table in html also restores merged cells */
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
    // If the selection is a whole multiple of the copied range, repeat to fill it
    const across = r.right - r.left + 1
    const down = r.bottom - r.top + 1
    const tile = across % w === 0 && down % h === 0
    const height = tile ? down : h
    const width = Math.min(tile ? across : w, this.colCount - r.left)
    // Adding rows on a page in the middle would push between rows of the next page, so what does not fit is not pasted
    const { page, pageCount } = this.getPage()
    const missing = page < pageCount ? 0 : Math.min(r.top + height - this.rowCount, this.opts.maxRows - this.model.rows.length)
    const before: Op[] = missing > 0 && this.opts.allowInsertRow && !this.opts.readOnly
      ? [this.insertOp(this.rowCount, Array.from({ length: missing }, () => this.newRow()))]
      : []
    // When pasting several cells, replace merges there with those being pasted, so that no value is lost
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
    const known = this.copiedFormulas && !custom && this.copiedFormulas.text === text.replace(/\r?\n/g, '\r\n') ? this.copiedFormulas : null
    const top = r.top < this.rowCount ? this.model.source(r.top) : r.top
    for (let i = 0; i < height; i++) {
      const line = data[i % h]
      for (let j = 0; j < width; j++) {
        const cell = line[j % w]
        if (cell === undefined) continue
        const column = this.cols[r.left + j]
        const formula = known?.cells[i % h]?.[j % w]
        const value = !formula ? this.parseText(cell, column)
          : known!.cut ? formula
          : shiftFormula(formula, top + i - (i % h) - known!.row, r.left + j - (j % w) - known!.col)
        cells.push({ row: r.top + i, col: r.left + j, value })
      }
    }
    // When copied from the same grid, paste the formats too (but not comments)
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

  /** Extends the values of from to target. target includes from, and is larger either vertically or horizontally only */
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
      // A range with merges is repeated with its merges, not continued as a series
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
      for (let i = start; i <= end; i++) source.push(this.getRawValue(at(i).row, this.cols[at(i).col].key))
      const type = vertical ? this.cols[line].type : undefined
      const hasFormula = this.opts.formulas && source.some(isFormula)
      const next = createFiller(source, !joined.length && type !== 'select' && type !== 'checkbox' && !hasFormula)
      for (let i = first; i <= last; i++) {
        if (i >= start && i <= end) continue
        let value = next(i < start ? i - start : i - end)
        if (hasFormula && isFormula(value)) {
          const n = source.length
          const by = i - start - ((((i - start) % n) + n) % n)
          value = shiftFormula(value, vertical ? by : 0, vertical ? 0 : by)
        }
        cells.push({ ...at(i), value })
      }
    }
    this.change(cells, 'fill', before)
    const anchor = { row: target.top, col: target.left }
    this.setSelections([{ anchor, active: anchor, head: { row: target.bottom, col: target.right }, kind: 'cells' }])
  }

  /** Ctrl+D / Ctrl+R. Copies the first row (column) to the rest of the selection */
  private duplicate(down: boolean): void {
    const s = this.selections[this.selections.length - 1]
    if (!s) return
    const r = this.rangeOf(s)
    const cells: CellInput[] = []
    for (let row = r.top; row <= r.bottom; row++) {
      for (let col = r.left; col <= r.right; col++) {
        if (down ? row === r.top : col === r.left) continue
        const value = this.getRawValue(down ? r.top : row, this.cols[down ? col : r.left].key)
        cells.push({ row, col, value: this.opts.formulas && isFormula(value) ? shiftFormula(value, down ? row - r.top : 0, down ? 0 : col - r.left) : value })
      }
    }
    this.change(cells, 'fill')
  }

  /** Double click on the fill handle. Extends as far as the data in the column to the left (or else to the right) */
  private fillDown(): void {
    const r = this.rangeOf(this.selections[0])
    const has = (row: number, col: number) => col >= 0 && col < this.colCount && !isEmpty(this.getValue(row, this.cols[col].key))
    const side = [r.left - 1, r.right + 1].find((c) => has(r.bottom + 1, c))
    if (side === undefined) return
    let bottom = r.bottom
    while (bottom + 1 < this.rowCount && has(bottom + 1, side)) bottom++
    this.fill(r, { ...r, bottom })
  }

  // ---------------------------------------------------------------- Input events

  private listen(): void {
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
      el.addEventListener(type, fn as EventListener, { signal: this.abort.signal })

    on(this.scroller, 'scroll', () => this.onScroll())
    on(this.root, 'pointerdown', (e) => {
      this.touch = e.pointerType !== 'mouse'
    })
    on(this.view, 'mousedown', (e) => {
      if (e.target === this.input) return
      e.preventDefault()
      this.showKeyboard(false)
      this.focus()
    })
    on(this.view, 'pointerdown', (e) => {
      if (e.target === this.input) return
      const grip = (e.target as HTMLElement).closest('.rg-grip')
      if (grip) return this.dragGrip(e, grip.classList.contains('rg-start'))
      // With a finger, press and move scrolls, so select on release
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
      this.view.style.cursor = edge ? (edge.axis === 'col' ? 'col-resize' : 'row-resize') : (e.target as HTMLElement).classList.contains('rg-handle') ? '' : this.onBorder(e) ? 'move' : ''
    })
    on(this.view, 'click', (e) => this.reportClick(e))
    on(this.view, 'pointerleave', () => this.showTip(null))
    on(this.view, 'dblclick', (e) => this.doubleClick(e))
    on(this.view, 'contextmenu', (e) => this.openContextMenu(e))
    on(this.root, 'keydown', (e) => {
      if (e.target === this.input) this.onKey(e)
    })
    on(this.root, 'copy', (e) => e.target === this.input && this.copy(e, false))
    on(this.root, 'cut', (e) => e.target === this.input && !this.opts.loading && this.copy(e, true))
    on(this.root, 'paste', (e) => e.target === this.input && !this.opts.loading && this.paste(e))
    on(this.input, 'click', () => {
      if (!this.editing || !this.touch) return
      // If the input is touched while the calendar or choices are open, allow typing with the keyboard
      this.showKeyboard(true)
      const column = this.cols[this.editing.col]
      if (this.picker && !this.picker.popup.el.isConnected) this.openPicker(column, this.input.value !== this.editing.initial)
    })
    on(this.input, 'compositionstart', () => this.beginEdit('type'))
    on(this.input, 'input', () => {
      if (!this.editing) this.beginEdit('type')
      else if (this.picker) this.updatePicker(this.cols[this.editing.col], true)
      else this.updateCalendar()
      this.schedule()
    })
    document.addEventListener('pointerdown', (e) => {
      if (this.opts.outsideClickDeselects && !this.root.contains(e.target as Node)) this.deselect()
    }, { signal: this.abort.signal })
    on(this.input, 'focus', (e) => this.entered(e))
    on(this.input, 'blur', (e) => this.left(e))
  }

  /** Whether the focus only moved between the cell input and the formula bar, where editing continues */
  private between(e: FocusEvent): boolean {
    return this.refocusing || (!!e.relatedTarget && (e.relatedTarget === this.input || e.relatedTarget === this.bar?.field))
  }

  private entered(e: FocusEvent): void {
    if (this.between(e)) return
    this.root.classList.add('rg-focus')
    if (!this.active) this.selectOne(0, 0)
    this.emit('focus')
  }

  private left(e: FocusEvent): void {
    if (this.between(e)) return
    this.root.classList.remove('rg-focus')
    this.commitEdit()
    this.emit('blur')
  }

  private reportClick(e: MouseEvent): void {
    if (e.target === this.input || this.under(e).closest('.rg-menu, .rg-handle, .rg-toggle, .rg-fold')) return
    const p = this.locate(e)
    if (p.inSide || p.inFoot || !this.colCount || p.cx >= this.colAxis.total) return
    if (p.inHead) {
      if (p.level >= this.groups[p.col].length && !this.edgeAt(e)) this.emit('headerClick', this.cols[p.col].key, e)
      return
    }
    // Leave out the click after a range was selected by dragging
    const s = this.selections[this.selections.length - 1]
    const o = this.origin(p)
    if (p.inside && s && this.isSingle(s) && s.active.row === o.row && s.active.col === o.col) this.emit('cellClick', this.cellEvent(o.row, o.col), e)
  }

  private onKey(e: KeyboardEvent): void {
    if (this.opts.loading && e.key !== 'Tab') return e.preventDefault()
    // Keys during composition belong to the IME. The Enter that confirms it must not confirm the cell (229 is for Safari)
    if (e.isComposing || e.keyCode === 229) return
    if (this.opts.beforeKeyDown?.(e) === false) {
      e.preventDefault()
      return
    }
    const ctrl = isMac ? e.metaKey : e.ctrlKey
    if (this.editing) {
      if (!this.editKey(e, ctrl)) return
      this.schedule()
    } else if (!this.selectKey(e, ctrl)) return
    e.preventDefault()
    e.stopPropagation()
  }

  /** Returns true if handled */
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
          const box = this.bar?.focused ? this.bar.field : this.input
          box.setRangeText('\n', box.selectionStart, box.selectionEnd, 'end')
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
      // Allow undo even if all rows were removed and there is no selection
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
    const page = Math.max(1, Math.floor((this.size.h - g.headH - g.footH - g.frozenH) / this.rowBase) - 1)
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
      case 'ArrowLeft':
      case 'ArrowRight':
        if (e.altKey && !ctrl) {
          if (!this.nested && !this.opts.detail) return false
          this.toggleRow(a.row, e.key === 'ArrowRight')
        } else this.move(0, e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey, ctrl)
        return true
      case 'PageUp': this.go(this.bound({ row: from.row - page, col: from.col }), e.shiftKey); return true
      case 'PageDown': this.go(this.bound({ row: from.row + page, col: from.col }), e.shiftKey); return true
      case 'Home': this.go({ row: ctrl ? this.visibleRow(0, 1) : from.row, col: this.visibleCol(0, 1) }, e.shiftKey); return true
      case 'End': this.go({ row: ctrl ? this.visibleRow(this.rowCount - 1, -1) : from.row, col: this.visibleCol(this.colCount - 1, -1) }, e.shiftKey); return true
      case 'Tab': {
        // Leave Tab to the browser at the outer cells, so that the keyboard alone can leave the grid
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
        else if (this.opts.rowCheck && this.selections.some((s) => s.kind === 'rows')) this.checkRows(this.selectedRows())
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
    // On Japanese keyboards, Shift+; is +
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
        // With only one column, do not take over Ctrl+R, which reloads the page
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
    const cx = x < g.frozenW ? Math.max(0, x) : x >= g.bodyW - g.tailW ? x - g.bodyW + this.colAxis.total : x + this.scrollX
    const cy = y < g.frozenH ? Math.max(0, y) : y >= g.bodyH - g.tailH ? y - g.bodyH + this.rowAxis.total : y + this.scrollY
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

  /** Returns what to resize if the pointer is on the edge of a header */
  private edgeAt(e: MouseEvent): { axis: 'col' | 'row'; index: number } | null {
    const p = this.locate(e)
    if (p.inHead === p.inSide || p.inFoot) return null
    const axis = p.inHead ? this.colAxis : this.rowAxis
    const i = p.inHead ? p.col : p.row
    const at = p.inHead ? p.cx : p.cy
    if (!axis.count) return null
    const name = p.inHead ? 'col' : 'row'
    if (Math.abs(axis.offset(i + 1) - at) <= RESIZE_ZONE) return { axis: name, index: i }
    if (i > 0 && at - axis.offset(i) <= RESIZE_ZONE) return { axis: name, index: p.inHead ? this.visibleCol(i - 1, -1) : this.visibleRow(i - 1, -1) }
    return null
  }

  private press(e: PointerEvent): void {
    const target = e.target as HTMLElement
    const p = this.locate(e)
    const menu = target.closest<HTMLElement>('.rg-menu')
    if (e.button === 0 && menu) return this.openColumnMenu(p.col, menu.getBoundingClientRect())
    this.commitEdit()
    if (e.button === 0) {
      const edge = this.edgeAt(e)
      if (edge) return this.dragResize(e, edge.axis, edge.index)
      if (target.classList.contains('rg-handle')) return this.dragFill()
      if (p.inSide && target.closest('.rg-check')) return this.pressCheck(e, p)
      if (target.closest('.rg-toggle')) return this.toggleRow(p.row)
      if (target.closest('.rg-fold')) return this.toggleGroup(this.groups[p.col].slice(0, p.level + 1))
      if (!e.shiftKey && !(isMac ? e.metaKey : e.ctrlKey && e.altKey) && this.onBorder(e)) return this.dragCells(p)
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
      if (s) return this.dragOrder('col', this.rangeOf(s), p.col)
    }
    if (p.inSide && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && this.opts.allowRowLayout && !this.opts.readOnly && !this.model.view) {
      const s = this.selections.find((x) => x.kind === 'rows' && covers(this.rangeOf(x), p.row, 0))
      if (s) return this.dragOrder('row', this.rangeOf(s), p.row)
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
    if (target.closest('.rg-check') && !e.shiftKey && !add) {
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

  /** Element at the pressed place. A handle released without moving is ignored, as if what is under it was touched */
  private under(e: MouseEvent): HTMLElement {
    const el = e.target as HTMLElement
    if (!el.closest('.rg-grip')) return el
    const root = this.root.getRootNode() as Document | ShadowRoot
    return (root.elementsFromPoint(e.clientX, e.clientY).find((x) => !x.closest('.rg-grip')) ?? this.view) as HTMLElement
  }

  // ---------------------------------------------------------------- Range selection by touch

  /** Handles at the top left and bottom right of the selection, and the buttons shown near them */
  private touchUi: { start: HTMLElement; end: HTMLElement; bar: HTMLElement; fill: HTMLButtonElement } | null = null
  /** The next drag of a handle fills instead of expanding the selection */
  private filling = false

  private makeTouch() {
    const grip = (name: string) => {
      const el = document.createElement('div')
      el.className = `rg-grip ${name}`
      return el
    }
    const bar = document.createElement('div')
    bar.className = 'rg-touchbar'
    // Do not treat this as touching a cell, and do not move the focus
    for (const type of ['mousedown', 'pointerdown', 'click', 'dblclick', 'contextmenu']) {
      bar.addEventListener(type, (e) => {
        e.stopPropagation()
        if (type === 'mousedown') e.preventDefault()
      })
    }
    const button = (name: string, run: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.tabIndex = -1
      b.dataset.name = name
      b.addEventListener('click', run)
      bar.append(b)
      return b
    }
    button('copy', () => this.copyNow('copy'))
    button('paste', () => void this.pasteNow())
    const fill = button('autofill', () => {
      this.filling = !this.filling
      this.schedule()
    })
    const more = button('moreActions', () => {
      const at = more.getBoundingClientRect()
      this.showContextMenu(at.left, at.bottom + 4)
      this.schedule()
    })
    this.view.append(bar)
    const ui = { start: grip('rg-start'), end: grip('rg-end'), bar, fill }
    this.view.append(ui.start, ui.end)
    return ui
  }

  private placeTouch(g = this.geometry()): void {
    const s = this.selections[this.selections.length - 1]
    const on = this.touch && !!s && !this.editing && !this.opts.loading && this.rowCount > 0 && this.colCount > 0
    if (!on && !this.touchUi) return
    const ui = (this.touchUi ??= this.makeTouch())
    const canFill = on && !this.opts.readOnly && !!this.opts.fillHandle && this.selections.length === 1
    if (!canFill) this.filling = false
    if (!on) {
      for (const el of [ui.start, ui.end, ui.bar]) el.hidden = true
      return
    }
    const r = this.rangeOf(s)
    const left = this.screenX(r.left, g)
    const right = this.screenX(r.right, g) + this.colAxis.size(r.right)
    const top = this.screenY(r.top, g)
    const bottom = this.screenY(r.bottom, g) + this.rowAxis.size(r.bottom)
    // Show no handle at a corner hidden under the frozen rows and columns
    const [x0, x1] = [g.sideW, g.sideW + g.bodyW]
    const [y0, y1] = [g.headH, g.headH + g.bodyH]
    const seenX = (x: number, col: number) => (col < g.fixedCols || col >= g.colTail ? x >= x0 && x <= x1 : x >= x0 + g.frozenW && x <= x1 - g.tailW)
    const seenY = (y: number, row: number) => (row < g.fixedRows || row >= g.rowTail ? y >= y0 && y <= y1 : y >= y0 + g.frozenH && y <= y1 - g.tailH)
    const place = (el: HTMLElement, x: number, y: number, seen: boolean) => {
      el.hidden = !seen
      el.style.left = `${x}px`
      el.style.top = `${y}px`
    }
    const grips = this.opts.selectionMode !== 'single'
    // When whole rows or columns are selected, place it around the middle of the visible part
    const { kind } = s
    const midX = (x0 + x1) / 2
    const midY = (y0 + y1) / 2
    place(ui.start, kind === 'rows' ? midX : left, kind === 'cols' ? midY : top,
      grips && !this.filling && (kind === 'rows' || seenX(left, r.left)) && (kind === 'cols' || seenY(top, r.top)))
    place(ui.end, kind === 'rows' ? midX : right, kind === 'cols' ? midY : bottom,
      (grips || this.filling) && (kind === 'rows' || seenX(right, r.right)) && (kind === 'cols' || seenY(bottom, r.bottom)))
    ui.end.classList.toggle('rg-fill', this.filling)

    const visible = right > x0 && left < x1 && bottom > y0 && top < y1
    ui.bar.hidden = !this.opts.touchBar || !visible || !!this.endDrag || !!this.popup
    if (ui.bar.hidden) return
    for (const b of ui.bar.children as HTMLCollectionOf<HTMLButtonElement>) {
      const name = b.dataset.name as 'copy' | 'paste' | 'autofill' | 'moreActions'
      b.textContent = name === 'moreActions' ? '⋯' : this.t[name]
      if (name === 'moreActions') b.setAttribute('aria-label', this.t.moreActions)
      b.hidden = name === 'paste' ? this.opts.readOnly : name === 'autofill' ? !canFill : name === 'moreActions' && !this.opts.contextMenu
    }
    ui.fill.setAttribute('aria-pressed', String(this.filling))
    const { offsetWidth: w, offsetHeight: h } = ui.bar
    const gap = 14
    // Above the range, or below if it does not fit, or else at the bottom inside
    const y = top - gap - h >= 0 ? top - gap - h : Math.min(bottom + gap, this.size.h - h - 4)
    ui.bar.style.left = `${clamp((Math.max(left, x0) + Math.min(right, x1)) / 2 - w / 2, 4, Math.max(4, this.size.w - w - 4))}px`
    ui.bar.style.top = `${Math.max(4, y)}px`
  }

  private dragGrip(e: PointerEvent, start: boolean): void {
    const s = this.selections[this.selections.length - 1]
    if (!s) return
    // Follow the finger on the grid, so that the drag continues even if the handle disappears
    this.view.setPointerCapture(e.pointerId)
    if (this.filling) {
      this.dragFill(() => (this.filling = false))
      return
    }
    const r = this.rangeOf(s)
    const g = this.geometry()
    const v = this.view.getBoundingClientRect()
    const fixed = start ? { row: r.bottom, col: r.right } : { row: r.top, col: r.left }
    // Keep the offset between the finger and the center of the handle
    const dx = e.clientX - v.left - (start ? this.screenX(r.left, g) : this.screenX(r.right, g) + this.colAxis.size(r.right))
    const dy = e.clientY - v.top - (start ? this.screenY(r.top, g) : this.screenY(r.bottom, g) + this.rowAxis.size(r.bottom))
    // Align the edge of the range with the cell border closest to the finger
    const snap = (axis: Axis, i: number, at: number, stay: number) => {
      const past = at > axis.offset(i) + axis.size(i) / 2
      const end = past ? i : i - 1
      return end >= stay ? end : Math.min(past ? i + 1 : i, stay)
    }
    this.drag((m) => {
      const p = this.locate({ clientX: m.clientX - dx, clientY: m.clientY - dy })
      const now = this.selections[this.selections.length - 1].head
      const row = s.kind === 'cols' ? now.row : snap(this.rowAxis, p.row, p.cy, fixed.row)
      const col = s.kind === 'rows' ? now.col : snap(this.colAxis, p.col, p.cx, fixed.col)
      if (row === now.row && col === now.col) return
      const next: Selection = s.kind === 'cols' ? this.colsSelection(fixed.col, col)
        : s.kind === 'rows' ? this.rowsSelection(fixed.row, row)
        : { anchor: fixed, active: fixed, head: { row, col }, kind: 'cells' }
      this.setSelections([...this.selections.slice(0, -1), next])
    }, { x: s.kind !== 'rows', y: s.kind !== 'cols' }, () => this.schedule())
    this.schedule()
  }

  private tap(e: PointerEvent): void {
    const hit = this.locate(e)
    const p = hit.inHead || hit.inSide || !hit.inside ? hit : { ...hit, ...this.origin(hit) }
    const pressed = this.under(e)
    const menu = pressed.closest<HTMLElement>('.rg-menu')
    if (menu) return this.openColumnMenu(p.col, menu.getBoundingClientRect())
    if (pressed.closest('.rg-toggle')) return this.toggleRow(p.row)
    if (pressed.closest('.rg-fold')) return this.toggleGroup(this.groups[p.col].slice(0, p.level + 1))
    if (!p.inside || p.inFoot) return
    const a = this.active
    this.commitEdit()
    if (p.inSide && pressed.closest('.rg-check')) return this.pressCheck(e, p)
    if (p.inHead) return this.setSelections([this.colsSelection(p.col, p.col)])
    if (p.inSide) return this.setSelections([this.rowsSelection(p.row, p.row)])
    if (pressed.closest('.rg-check') && !this.isReadOnly(p.row, p.col)) {
      this.selectOne(p.row, p.col)
      return this.toggle(p.row, p.col)
    }
    // Touching a cell that is already selected starts editing
    if (a?.row === p.row && a.col === p.col) this.beginEdit('edit')
    else this.selectOne(p.row, p.col)
  }

  private doubleClick(e: MouseEvent): void {
    if (e.target === this.input) return
    const target = e.target as HTMLElement
    if (target.classList.contains('rg-handle')) return this.fillDown()
    if (target.closest('.rg-menu, .rg-toggle, .rg-fold')) return
    const edge = this.edgeAt(e)
    if (edge) {
      if (edge.axis === 'col') this.fitOrReset([this.cols[edge.index].key])
      else this.setRowHeight(edge.index, null)
      return
    }
    const p = this.locate(e)
    if (p.inHead && !p.inSide && this.colCount && p.cx < this.colAxis.total && p.level >= this.groups[p.col].length) return this.startRename(p.col)
    if (!p.inside || p.inHead || p.inSide || p.inFoot) return
    const o = this.origin(p)
    this.emit('cellDoubleClick', this.cellEvent(o.row, o.col), e)
    this.beginEdit('edit')
  }

  /** Follows a drag. Scrolls automatically past the edges */
  private drag(move: (e: PointerEvent) => void, scroll: { x: boolean; y: boolean }, done?: () => void, cancel?: () => void): void {
    this.endDrag?.()
    const abort = new AbortController()
    let first: PointerEvent | null = null
    let last: PointerEvent | null = null
    let timer = 0
    // A finger cannot go beyond the edge of the screen, so start scrolling earlier when it moves toward the edge
    const near = (moved: number, at: number, min: number, max: number) =>
      last!.pointerType !== 'touch' || Math.abs(moved) < 8 ? 0
        : moved < 0 ? Math.min(0, at - min - EDGE_ZONE) / 3 : Math.max(0, at - max + EDGE_ZONE) / 3
    const tick = () => {
      timer = 0
      if (!last) return
      const v = this.view.getBoundingClientRect()
      const g = this.geometry()
      const past = (at: number, min: number, max: number) => (at < min ? at - min : at > max ? at - max : 0)
      const amount = (at: number, from: number, min: number, max: number) => past(at, min, max) || near(at - from, at, min, max)
      const dx = scroll.x ? amount(last.clientX, first!.clientX, v.left + g.sideW, v.left + this.size.w) : 0
      const dy = scroll.y ? amount(last.clientY, first!.clientY, v.top + g.headH, v.top + this.size.h - g.footH) : 0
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
      first ??= e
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

  private lastCheck = -1

  /** Row checkbox. With Shift, sets all rows from the last clicked one to the same state */
  private pressCheck(e: PointerEvent, p: { row: number; inHead: boolean }): void {
    if (p.inHead) return this.checkRows(Array.from({ length: this.rowCount }, (_, i) => i).filter((r) => this.rowAxis.size(r) > 0))
    const on = !this.dataRows(p.row).every((r) => this.model.checked.has(r))
    const from = e.shiftKey && this.lastCheck >= 0 && this.lastCheck < this.rowCount ? this.lastCheck : p.row
    this.lastCheck = p.row
    const top = Math.min(from, p.row)
    this.checkRows(Array.from({ length: Math.abs(from - p.row) + 1 }, (_, i) => top + i).filter((r) => this.rowAxis.size(r) > 0), on)
  }

  /** Whether the pointer is on the frame of the selection */
  private onBorder(e: MouseEvent): boolean {
    const [s] = this.selections
    if (!this.opts.allowMoveCells || this.opts.readOnly || this.selections.length !== 1 || s.kind !== 'cells' || this.editing) return false
    const p = this.locate(e)
    if (p.inHead || p.inSide || p.inFoot || !p.inside) return false
    const g = this.geometry()
    const v = this.view.getBoundingClientRect()
    const r = this.rangeOf(s)
    const [x, y] = [e.clientX - v.left, e.clientY - v.top]
    const [left, top] = [this.screenX(r.left, g), this.screenY(r.top, g)]
    const right = this.screenX(r.right, g) + this.colAxis.size(r.right)
    const bottom = this.screenY(r.bottom, g) + this.rowAxis.size(r.bottom)
    if (x < left - BORDER_ZONE || x > right + BORDER_ZONE || y < top - BORDER_ZONE || y > bottom + BORDER_ZONE) return false
    return Math.min(Math.abs(x - left), Math.abs(x - right), Math.abs(y - top), Math.abs(y - bottom)) <= BORDER_ZONE
  }

  /** Drags the frame to move the range elsewhere. Releasing with Ctrl (Option on Mac) held copies it */
  private dragCells(p: Pos): void {
    const from = this.rangeOf(this.selections[0])
    const grab = { row: clamp(p.row, from.top, from.bottom) - from.top, col: clamp(p.col, from.left, from.right) - from.left }
    let copy = false
    this.view.style.cursor = 'move'
    this.drag((e) => {
      const to = this.locate(e)
      copy = isMac ? e.altKey : e.ctrlKey
      const h = from.bottom - from.top
      const w = from.right - from.left
      const top = clamp(to.row - grab.row, 0, this.rowCount - 1 - h)
      const left = clamp(to.col - grab.col, 0, this.colCount - 1 - w)
      this.fillTarget = top === from.top && left === from.left ? null : { top, left, bottom: top + h, right: left + w }
      this.schedule()
    }, { x: true, y: true }, () => {
      this.view.style.cursor = ''
      const to = this.fillTarget
      this.fillTarget = null
      this.schedule()
      // Releasing without moving counts as a normal click
      if (to) this.moveCells(from, to.top, to.left, copy)
      else this.setSelections([{ anchor: { row: p.row, col: p.col }, active: { row: p.row, col: p.col }, head: { row: p.row, col: p.col }, kind: 'cells' }])
    })
  }

  /** Drags a selected header to move rows or columns. Releasing without moving selects only that one */
  private dragOrder(name: 'col' | 'row', r: Range, pressed: number): void {
    const byCol = name === 'col'
    const [first, last] = byCol ? [r.left, r.right] : [r.top, r.bottom]
    const select = (from: number, to: number) => this.setSelections([byCol ? this.colsSelection(from, to) : this.rowsSelection(from, to)])
    let target = -1
    const line = document.createElement('div')
    line.className = byCol ? 'rg-drop' : 'rg-drop rg-droprow'
    this.view.append(line)
    this.view.style.cursor = 'grabbing'
    const finish = () => {
      line.remove()
      this.view.style.cursor = ''
    }
    this.drag((e) => {
      const p = this.locate(e)
      const g = this.geometry()
      const axis = byCol ? this.colAxis : this.rowAxis
      const [i, px] = byCol ? [p.col, p.cx] : [p.row, p.cy]
      const after = px - axis.offset(i) > axis.size(i) / 2
      target = after ? i + 1 : i
      line.hidden = target >= first && target <= last + 1
      const at = (byCol ? this.screenX(i, g) : this.screenY(i, g)) + (after ? axis.size(i) : 0)
      if (byCol) line.style.left = `${clamp(at - 1, g.sideW, this.size.w - 2)}px`
      else line.style.top = `${clamp(at - 1, g.headH, this.size.h - 2)}px`
    }, { x: byCol, y: !byCol }, () => {
      finish()
      if (target < 0) return select(pressed, pressed)
      const n = last - first + 1
      if (!(byCol ? this.moveColumns(first, n, target) : this.moveRows(first, n, target))) return
      const at = target > first ? target - n : target
      select(at, at + n - 1)
    }, finish)
  }

  private dragFill(done?: () => void): void {
    const from = this.rangeOf(this.selections[0])
    this.drag((e) => {
      const p = this.locate(e)
      const { fillHandle } = this.opts
      if (fillHandle === 'vertical') p.col = from.right
      if (fillHandle === 'horizontal') p.row = from.bottom
      const dy = p.row > from.bottom ? p.row - from.bottom : Math.min(0, p.row - from.top)
      const dx = p.col > from.right ? p.col - from.right : Math.min(0, p.col - from.left)
      // Extend only in the direction, vertical or horizontal, that moved further in cells
      this.fillTarget = !dx && !dy ? null
        : Math.abs(dy) >= Math.abs(dx)
          ? { ...from, top: Math.min(from.top, p.row), bottom: Math.max(from.bottom, p.row) }
          : { ...from, left: Math.min(from.left, p.col), right: Math.max(from.right, p.col) }
      this.schedule()
    }, { x: true, y: true }, () => {
      const target = this.fillTarget
      this.fillTarget = null
      if (target) {
        this.fill(from, target)
        done?.()
      }
      this.schedule()
    })
  }

  private dragResize(e: PointerEvent, axis: 'col' | 'row', index: number): void {
    const start = axis === 'col' ? e.clientX : e.clientY
    const size = (axis === 'col' ? this.colAxis : this.rowAxis).size(index)
    this.drag((m) => {
      const next = Math.round(size + (axis === 'col' ? m.clientX : m.clientY) - start)
      if (axis === 'row') {
        const together = this.selections.filter((s) => s.kind === 'rows').map((s) => this.rangeOf(s))
        const rows = together.some((r) => index >= r.top && index <= r.bottom) ? this.selectedRows() : [index]
        for (const r of rows) if (this.model.source(r) >= 0) this.model.heights.set(this.model.source(r), Math.max(18, next))
      }
      else {
        // Resizing one of the selected columns sets all of them to the same width
        const together = this.selections.filter((s) => s.kind === 'cols').map((s) => this.rangeOf(s))
        const cols = together.some((r) => index >= r.left && index <= r.right)
          ? together.flatMap((r) => Array.from({ length: r.right - r.left + 1 }, (_, i) => r.left + i))
          : [index]
        for (const c of cols) this.widths.set(this.cols[c].key, this.boundWidth(next, this.cols[c]))
      }
      this.layout()
    }, { x: false, y: false }, () => {
      if (axis === 'col') this.emit('columnsChange', this.getColumnState())
      else if (this.model.source(index) >= 0) this.emit('rowResize', this.model.source(index), this.rowAxis.size(index))
    })
  }

  /** Width that fits the content of the visible rows */
  private idealWidth(col: number): number {
    const { minWidth = 40, maxWidth = 600 } = this.cols[col]
    const first = this.rowAxis.indexAt(this.scrollY)
    const rows = Array.from({ length: Math.max(0, Math.min(this.rowCount, first + 200) - first) }, (_, i) => this.model.source(first + i))
    return clamp(this.contentWidth(col, rows.filter((s) => s >= 0)).width, minWidth, Math.max(minWidth, maxWidth))
  }

  // ---------------------------------------------------------------- Menus

  private openPopup(closed?: () => void): Popup {
    this.popup?.close()
    const popup = new Popup(this.root, (byKeyboard) => {
      this.popup = null
      if (this.touchUi) this.schedule()
      closed?.()
      if (byKeyboard) this.focus()
    })
    this.popup = popup
    return popup
  }

  private openContextMenu(e: MouseEvent): void {
    if (!this.opts.contextMenu || e.target === this.input) return
    e.preventDefault()
    // For a long press on a cell that is not selected, select it before opening the menu
    const p = this.locate(e)
    if (this.touch && p.inside && !p.inHead && !p.inSide && !p.inFoot && !this.getSelection().some((s) => covers(s, p.row, p.col))) this.selectOne(p.row, p.col)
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
    const exec = (name: 'copy' | 'cut') => () => this.copyNow(name)
    const items: (MenuItem | null)[] = [
      { id: 'undo', label: t.undo, hint: `${key}Z`, disabled: !this.undoStack.length, run: () => this.undo() },
      { id: 'redo', label: t.redo, hint: isMac ? '⇧⌘Z' : 'Ctrl+Y', disabled: !this.redoStack.length, run: () => this.redo() },
      null,
      { id: 'cut', label: t.cut, hint: `${key}X`, disabled: locked || none, run: exec('cut') },
      { id: 'copy', label: t.copy, hint: `${key}C`, disabled: none, run: exec('copy') },
      {
        id: 'copyWithTitles', label: t.copyWithTitles, disabled: none, run: () => {
          this.withTitles = true
          exec('copy')()
          this.withTitles = false
        },
      },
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
    if (o.allowRowLayout && kind === 'rows' && !none) {
      const rows = this.selectedRows()
      const last = rows[rows.length - 1]
      items.push(null, { id: 'hideRows', label: t.hideRows, disabled: rows.length >= this.rowCount - this.model.hidden.size, run: () => this.hideRows(rows) })
      if (this.model.hidden.size) items.push({ id: 'showRows', label: t.showRows, hint: String(this.model.hidden.size), run: () => this.showRows() })
      if (rows.some((r) => this.model.heights.has(this.model.source(r)))) items.push({ id: 'fitRow', label: t.fitRow, run: () => this.resetHeights(rows) })
      if (o.fixedRows !== last + 1) items.push({ id: 'freezeRows', label: t.freezeRows, run: () => this.freezeRows(last + 1) })
      if (o.fixedRows) items.push({ id: 'unfreezeRows', label: t.unfreezeRows, run: () => this.freezeRows(0) })
    }
    if (this.nested && !none) {
      items.push(null)
      if (o.tree && !locked && o.allowInsertRow && !isEmpty(this.treeId(this.model.source(this.active!.row)))) items.push({ id: 'addChild', label: t.addChild, run: () => this.addChild() })
      items.push({ id: 'expandAll', label: t.expandAll, run: () => this.expandAll() }, { id: 'collapseAll', label: t.collapseAll, run: () => this.collapseAll() })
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
    const types = !locked && kind === 'cols' ? this.typeChoices(this.selectedCols().map((c) => this.cols[c].key)) : null
    if (types) items.push(null, types)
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
    if (byKeyboard) popup.el.querySelector<HTMLElement>('.rg-item:enabled')?.focus()
  }

  private get wholeCols(): Set<Key> | null {
    return this.selections.length && this.selections.every((s) => s.kind === 'cols') ? new Set(this.selectedCols().map((c) => this.cols[c].key)) : null
  }

  private clearLook(): void {
    const keys = this.wholeCols
    this.batch(() => {
      this.clearFormat()
      if (keys) this.lookColumns((c) => (keys.has(c.key) ? { format: null, heatmap: null, bar: null, icons: null } : undefined), 'edit')
    })
  }

  /** Applies a format to the selection. For whole columns it goes to the column, so that new rows and totals get it too */
  private pickFormat(code: string | undefined): void {
    const keys = this.wholeCols
    if (keys) this.lookColumns((c) => (keys.has(c.key) ? { format: code ?? null } : undefined), 'edit')
    else this.setFormat({ numberFormat: code }, undefined, 'edit')
  }

  /** Values as numbers in the selection, up to a limit */
  private numbersPicked(): number[] {
    const out: number[] = []
    let left = 500
    for (const r of this.getSelection()) {
      for (let row = r.top; row <= Math.min(r.bottom, this.rowCount - 1); row++) {
        for (let col = r.left; col <= r.right; col++) {
          if (!left--) return out
          const value = this.getValue(row, this.cols[col].key)
          const n = typeof value === 'string' ? parseNumber(value, this.lang.decimal) : value
          if (typeof n === 'number' && Number.isFinite(n)) out.push(n)
        }
      }
    }
    return out
  }

  /** The percent, separator and decimal buttons change the format that the active cell has now */
  private stepFormat(item: 'percent' | 'comma' | 'decimalLess' | 'decimalMore'): void {
    const a = this.active
    if (!a) return
    const now = this.currentCode(a.row, a.col)
    const numbers = this.numbersPicked()
    if (item === 'percent') return this.pickFormat(!now || !isPercentCode(now) ? '0%' : isPercentCode(this.codeOfColumn(a.col) ?? '') ? 'General' : undefined)
    const base = now && !isDateCode(now) && now !== 'General' ? now : '0.##########'
    if (item === 'comma') return this.pickFormat(toggleGrouping(base === now ? base : fixDecimals(base, numbers)))
    this.pickFormat(stepDecimals(fixDecimals(base, numbers), item === 'decimalMore' ? 1 : -1))
  }

  /** The format from the settings of the column, without the one chosen by the user */
  private codeOfColumn(col: number): string | undefined {
    const c = this.cols[col]
    const { format, formatter } = c.first ?? c
    return formatter || !format || c.type !== 'numeric' ? undefined : typeof format === 'string' ? format : numberCode(format as Intl.NumberFormatOptions, this.lang.tag)
  }

  private formatChoices(): MenuItem {
    const { t, lang } = this
    const a = this.active
    const column = a && this.cols[a.col]
    const type = column?.type ?? 'text'
    const now = a ? this.currentCode(a.row, a.col) : undefined
    const value = a && column ? this.getValue(a.row, column.key) : null
    const number = typeof value === 'number' && Number.isFinite(value) && Math.abs(value) >= 1000 ? value : 1234.5
    const today = new Date()
    const serial = typeof value === 'string' ? toSerial(value) : NaN
    const date = Number.isNaN(serial) ? toSerial(new Date(today.getTime() - today.getTimezoneOffset() * 60_000).toISOString().slice(0, 16).replace('T', ' ')) : serial
    const item = (code: string, sample: number, hint?: string): MenuItem => ({ id: code, label: formatCode(sample, code, lang.tag)?.text ?? code, hint, checked: code === now, run: () => this.pickFormat(code) })
    const menu = (id: string, label: string, items: MenuItem[], types: string[]): MenuItem => ({ id, label, items, disabled: !types.includes(type) })
    const main = this.opts.currency ?? currencyOf(lang.tag)
    const currencies = [...new Set([main, 'USD', 'EUR', 'JPY', 'GBP', 'CNY', 'KRW'])]
    return {
      id: 'numberFormat', label: t.numberFormat, disabled: !column || !canFormat(column), items: [
        { id: 'formatAutomatic', label: t.automatic, checked: !(a && this.codeAt(a.row, a.col)) && !(column?.first && 'format' in column.first), run: () => this.pickFormat(undefined) },
        menu('formatNumber', t.numeric, [...['0', '0.00', '#,##0', '#,##0.00'].map((c) => item(c, number)), item('#,##0;[Red]-#,##0', -Math.abs(number))], ['text', 'numeric']),
        menu('formatCurrency', t.currency, currencies.map((c) => item(currencyCode(c, lang.tag), number, c)), ['text', 'numeric']),
        menu('formatPercent', t.percent, ['0%', '0.0%', '0.00%'].map((c) => item(c, typeof value === 'number' && value && Math.abs(value) < 1 ? value : 0.1234)), ['text', 'numeric']),
        menu('formatDate', t.date, dateChoices(lang.tag).map((c) => item(c, date)), ['text', 'date', 'datetime']),
        menu('formatTime', t.time, timeChoices(lang.tag).map((c) => item(c, date)), ['text', 'time', 'datetime']),
        menu('formatDateTime', t.dateTime, dateTimeChoices(lang.tag).map((c) => item(c, date)), ['text', 'datetime']),
      ],
    }
  }

  /** Heatmaps, bars and icons. They compare the values of a column, so they apply to every column with a selected cell */
  private visualChoices(): MenuItem {
    const { t } = this
    const column = this.active ? this.cols[this.active.col] : null
    const pick = (look: ColumnLook) => {
      const keys = new Set(this.getSelection().flatMap((r) => this.cols.slice(r.left, r.right + 1)).filter((c) => c.type === 'numeric' && !c.renderer).map((c) => c.key))
      this.lookColumns((c) => (keys.has(c.key) ? look : undefined), 'edit')
    }
    const heat = (colors: string[]) => `linear-gradient(to right, ${colors.join(', ')})`
    const theme = heat(['var(--rg-bg)', 'var(--rg-heat)'])
    const none = { value: undefined, label: t.none }
    const icons = column?.icons ? iconOptions(column.icons) : null
    const sets = ['arrows', 'triangles', 'lights', 'marks'] as const
    return {
      id: 'visuals', label: t.visuals, disabled: column?.type !== 'numeric' || !!column.renderer, items: [
        { id: 'heatmap', label: t.heatmap, items: [{
          label: t.heatmap,
          colors: [none, { value: theme, label: t.colors.red }, ...SCALES.map(([names, colors]) => ({ value: heat(colors), label: names.map((n) => t.colors[n]).join(' → ') }))],
          run: (v) => {
            const colors = SCALES.find(([, c]) => heat(c) === v)?.[1]
            // Keep the ends if the column already has them
            const { colors: _, ...ends }: HeatmapOptions = heatOptions(column?.heatmap) ?? {}
            pick({ heatmap: !v ? false : colors || Object.keys(ends).length ? { ...ends, ...(colors && { colors }) } : true })
          },
        }] },
        { id: 'bar', label: t.bar, items: [{
          label: t.bar,
          colors: [none, { value: 'var(--rg-bar)', label: t.automatic }, ...([['#f4a9a3', 'red'], ['#ffc078', 'orange'], ['#9bd8a8', 'green'], ['#c9a6ec', 'purple'], ['#c4c9d1', 'gray']] as const).map(([value, name]) => ({ value, label: t.colors[name] }))],
          run: (v) => {
            const { color: _, ...rest } = barOptions(column?.bar) ?? {}
            const color = v?.startsWith('#') ? { color: v } : {}
            pick({ bar: !v ? false : Object.keys({ ...rest, ...color }).length ? { ...rest, ...color } : true })
          },
        }] },
        { id: 'icons', label: t.icons, items: [
          { id: 'iconsNone', label: t.none, checked: !icons, run: () => pick({ icons: false }) },
          ...sets.map((set) => ({ id: set, label: t.iconSets[set], checked: icons?.set === set, run: () => pick({ icons: { limits: 'auto' as const, ...icons, set } }) })),
          null,
          { id: 'iconsReverse', label: t.reverse, checked: !!icons?.reverse, disabled: !icons, run: () => icons && pick({ icons: { ...icons, reverse: !icons.reverse } }) },
        ] },
      ],
    }
  }

  private typeName(type: ColumnType): string {
    const { t } = this
    return type === 'numeric' || type === 'date' || type === 'time' ? t[type] : type === 'datetime' ? t.dateTime : t.types[type]
  }

  /** Types that the user can choose for a column. Empty if the type cannot be changed */
  private typesFor(c: FullColumn): ColumnType[] {
    const { allowColumnType: allowed, readOnly, remoteData, rowId, tree } = this.opts
    if (readOnly || remoteData || c.readOnly || c.compute || c.renderer || c.editor || c.type === 'password') return []
    // Other rows and the app refer to these values
    if (c.key === rowId || (tree && (c.key === tree.id || c.key === tree.parent))) return []
    const offered = typeof allowed === 'function' ? allowed(c.key) : allowed
    if (!offered) return []
    const list = offered === true ? USER_TYPES : offered
    // The types in use now and at the start are always there, so that the user can go back
    return [...new Set([...list, ...(list.length ? [typeOf(c), typeOf(c.own ?? c)] : [])])]
  }

  /** Menu of types for columns. null if none of them can be changed */
  private typeChoices(keys: Key[]): MenuItem | null {
    const { t } = this
    const cols = this.cols.filter((c) => keys.includes(c.key) && this.typesFor(c).length)
    if (!cols.length) return null
    const at = this.active && cols.includes(this.cols[this.active.col]) ? this.cols[this.active.col] : cols[0]
    const now = typeOf(at)
    const listed = cols.filter((c) => typeOf(c) === now)
    return {
      id: 'columnType', label: t.columnType, items: [
        ...this.typesFor(at).map((type) => ({ id: `type${type[0].toUpperCase()}${type.slice(1)}`, label: this.typeName(type), checked: type === now, run: () => this.pickType(cols.filter((c) => this.typesFor(c).includes(type)), type) })),
        ...(hasChoices(now) && typeof at.options !== 'function' ? [null, { id: 'editChoices', label: t.editChoices, run: () => this.askChoices(listed, now) }] : []),
      ],
    }
  }

  private pickType(cols: FullColumn[], type: ColumnType): void {
    const changed = cols.filter((c) => typeOf(c) !== type)
    // Types with choices ask for them, unless the column already has some
    const ready = (c: FullColumn) => (type === 'select' && typeof c.options === 'function') || staticOptions(c).length > 0
    if (hasChoices(type) && !changed.every(ready)) this.askChoices(changed, type)
    else this.retype(new Set(changed.map((c) => c.key)), type, undefined, 'edit')
  }

  /** Opens the box with one choice per line, filled with the choices or values of the columns */
  private askChoices(cols: FullColumn[], type: ColumnType): void {
    if (!cols.length) return
    const known = cols.flatMap((c): (string | Option)[] => (Array.isArray(c.options) && c.options.length ? c.options : choicesFrom(this.rawValues(c.key), c, type, this.lang.decimal)))
    const text = [...new Set(known.map((o) => toOption(o).label))].join('\n')
    const popup = this.openPopup()
    popup.el.classList.add('rg-note')
    fillNote(popup, this.t.editChoices, this.t.save, text, (lines) => {
      const options = readChoices(lines, known)
      if (options.length) this.retype(new Set(cols.map((c) => c.key)), type, options, 'edit')
    }, this.t.choicesHint)
    this.showUnderHead(popup, this.colIndex(cols[0].key))
  }

  private formatItems(): MenuItem[] {
    const { t } = this
    const key = isMac ? '⌘' : 'Ctrl+'
    const now = this.active ? this.getFormat(this.active.row, this.cols[this.active.col].key) : {}
    const set = (f: CellFormat) => () => this.setFormat(f, undefined, 'edit')
    const size = now.fontSize ?? FONT_SIZE
    const c = t.colors
    const none = { value: undefined, label: t.none }
    const pen = this.borderPen ? `${LINES[this.borderPen.line]} ${this.borderPen.color}` : null
    const thin = '1px solid currentColor'
    const ink: [string, string][] = [['#d32f2f', c.red], ['#c25e00', c.orange], ['#2e7d32', c.green], ['#1a5fd0', c.blue], ['#7b1fa2', c.purple], ['#757575', c.gray]]
    const palette = (all: [string, string][]) => [none, ...all.map(([value, label]) => ({ value, label }))]
    return [
      this.formatChoices(),
      this.visualChoices(),
      {
        id: 'format', label: t.format, items: [
          { id: 'bold', label: t.bold, hint: `${key}B`, checked: now.bold, run: () => this.toggleFormat('bold') },
          { id: 'italic', label: t.italic, hint: `${key}I`, checked: now.italic, run: () => this.toggleFormat('italic') },
          { id: 'underline', label: t.underline, hint: `${key}U`, checked: now.underline, run: () => this.toggleFormat('underline') },
          { id: 'readOnly', label: t.lockCells, checked: now.readOnly, run: () => this.toggleFormat('readOnly') },
          { id: 'clearFormat', label: t.clearFormat, run: () => this.clearLook() },
        ],
      },
      {
        id: 'fontSize', label: t.fontSize, items: [...new Set([...FONT_SIZES, size])].sort((a, b) => a - b)
          .map((v) => ({ id: `fontSize${v}`, label: String(v), checked: v === size, run: set({ fontSize: v === FONT_SIZE ? undefined : v }) })),
      },
      {
        id: 'align', label: t.align, items: [
          ...(['left', 'center', 'right'] as const).map((v) => ({ id: v, label: t[v], checked: now.align === v, run: set({ align: v }) })),
          null,
          ...(['top', 'middle', 'bottom'] as const).map((v) => ({ id: v, label: t[v], checked: now.valign === v, run: set({ valign: v }) })),
        ],
      },
      { id: 'color', label: t.color, items: [{ label: t.color, colors: palette(ink), run: (v) => set({ color: v })() }] },
      { id: 'background', label: t.background, items: [{ label: t.background, colors: palette([['#f8c9c4', c.red], ['#ffd8a8', c.orange], ['#fff1a8', c.yellow], ['#cdebc5', c.green], ['#c9defb', c.blue], ['#e3d0f5', c.purple], ['#dfe2e6', c.gray]]), run: (v) => set({ background: v })() }] },
      {
        id: 'border', label: t.border, items: [
          { id: 'borderOuter', label: t.borderOuter, run: () => this.setBorder('outer', pen ?? '2px solid currentColor') },
          { id: 'borderAll', label: t.borderAll, run: () => this.setBorder('all', pen ?? thin) },
          { id: 'borderInside', label: t.borderInside, run: () => this.setBorder('inside', pen ?? thin) },
          { id: 'borderTop', label: t.borderTop, run: () => this.setBorder('top', pen ?? '2px solid currentColor') },
          { id: 'borderBottom', label: t.borderBottom, run: () => this.setBorder('bottom', pen ?? '2px solid currentColor') },
          { id: 'borderLeft', label: t.borderLeft, run: () => this.setBorder('left', pen ?? '2px solid currentColor') },
          { id: 'borderRight', label: t.borderRight, run: () => this.setBorder('right', pen ?? '2px solid currentColor') },
          { id: 'borderNone', label: t.none, run: () => this.setBorder('none') },
          null,
          { id: 'lineStyle', label: t.lineStyle, items: (Object.keys(LINES) as (keyof typeof LINES)[]).map((line) => ({ id: `line${line}`, label: t.lines[line], checked: this.borderPen?.line === line, run: () => this.pickLine({ line }) })) },
          { id: 'lineColor', label: t.lineColor, items: [{ label: t.lineColor, colors: [{ value: undefined, label: t.automatic }, ...ink.map(([value, label]) => ({ value, label }))], run: (v) => this.pickLine({ color: v ?? 'currentColor' }) }] },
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
    popup.el.classList.add('rg-filter')
    const types = this.typeChoices(selected)
    const items: (MenuItem | null)[] = [
      { id: 'sortAsc', label: t.sortAsc, checked: order === 'asc', run: () => this.askSort({ key, order: 'asc' }) },
      { id: 'sortDesc', label: t.sortDesc, checked: order === 'desc', run: () => this.askSort({ key, order: 'desc' }) },
      ...(others.length ? [
        { id: 'thenAsc', label: t.thenAsc, run: () => this.askSort([...others, { key, order: 'asc' }]) },
        { id: 'thenDesc', label: t.thenDesc, run: () => this.askSort([...others, { key, order: 'desc' }]) },
      ] : []),
      { id: 'sortNone', label: t.sortNone, disabled: !order, run: () => this.askSort(others.length ? others : null) },
      null,
      ...(types ? [types, null] : []),
      ...(this.opts.allowColumnLayout ? [
        ...(this.opts.readOnly || column.readOnly || !this.opts.allowRenameColumn ? [] : [{ id: 'rename', label: t.rename, run: () => this.startRename(col) }]),
        { id: 'fitColumn', label: t.fitColumn, run: () => this.fitOrReset(selected) },
        { id: 'hide', label: t.hide, run: () => this.hideColumns(selected) },
        ...(this.hidden.size ? [{ id: 'showHidden', label: t.showHidden, hint: String(this.hidden.size), run: () => this.showColumns() }] : []),
        ...(this.opts.fixedCols === col + 1 ? [] : [{ id: 'freeze', label: t.freeze, run: () => this.freezeColumns(col + 1) }]),
        ...(this.opts.fixedCols ? [{ id: 'unfreeze', label: t.unfreeze, run: () => this.freezeColumns(0) }] : []),
        null,
      ] : []),
      ...(this.opts.allowGrouping && !this.opts.tree ? [
        this.opts.groupBy.includes(key)
          ? { id: 'ungroup', label: t.ungroup, run: () => this.setGroupBy(this.groupKeys.filter((k) => k !== key)) }
          : { id: 'groupBy', label: t.groupBy, run: () => this.setGroupBy([...this.groupKeys, key]) },
        {
          id: 'aggregate', label: t.aggregate, items: [
            { id: 'aggregateNone', label: t.none, checked: !column.summary, run: () => this.setSummary(key, null) },
            ...(['sum', 'avg', 'min', 'max', 'count'] as const).filter((k) => k === 'count' || (column.type ?? 'text') === 'numeric' || !!column.compute)
              .map((k) => ({ id: k, label: t.sums[k], checked: column.summary === k, run: () => this.setSummary(key, k) })),
          ],
        },
        null,
      ] : []),
    ]
    fillMenu(popup, typeof this.opts.columnMenu === 'function' ? this.opts.columnMenu(items, key) : items)
    this.fillFilterFor(popup, key)
    popup.show(box.left, box.bottom + 2, box.height + 4)
  }

  private fillFilterFor(popup: Pick<Popup, 'el' | 'fit' | 'close'>, key: Key): void {
    const { t } = this
    const column = this.cols[this.colIndex(key)]
    const values = new Map<string, unknown>()
    // A list of only the loaded values would look like all of them, so do not show the list of values
    for (const r of this.remote ? [] : this.model.rows) {
      const text = this.rowText(r, column)
      if (!values.has(text)) values.set(text, this.read(r, key))
    }
    // Numbers and dates go in the order of their values, however they are shown
    const byValue = canFormat(column) && this.comparator()
    const byText = new Intl.Collator(this.lang.tag, { numeric: true }).compare
    const sorted = [...values].sort(([a, x], [b, y]) => (byValue && byValue(isEmpty(x) ? '' : x, isEmpty(y) ? '' : y, 'asc')) || byText(a, b)).map(([text]) => text)
    const current = this.filters.get(key)
    const part = current?.contains?.toLowerCase()
    const checked = new Set(sorted.filter((v) => (!current?.values || current.values.includes(v)) && (!part || v.toLowerCase().includes(part))))
    const [condition] = current?.conditions ?? []
    fillFilter(popup, t, this.remote ? null : sorted, checked, operatorsFor(column), condition, (picked, c) => {
      const next = picked || c ? { ...(picked && { values: picked }), ...(c && { conditions: [c] }) } : null
      if (this.opts.beforeFilter?.(key, next) !== false) this.setFilter(key, next)
    })
  }
}

function icon(name: 'up' | 'down' | 'menu' | 'filter', className = ''): SVGElement {
  const paths = { up: 'M8 13V3M4 7l4-4 4 4', down: 'M8 3v10M4 9l4 4 4-4', menu: 'M4 6l4 4 4-4', filter: 'M2 3h12L9.5 8.5V13l-3-1.5v-3z' }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('class', `rg-icon ${className}`)
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}

function checkMark(on: boolean): HTMLElement {
  const box = document.createElement('span')
  box.className = on ? 'rg-check rg-on' : 'rg-check'
  return box
}

function applyFormat(el: HTMLElement, f: CellFormat): void {
  const s = el.style
  if (f.bold) s.fontWeight = '700'
  if (f.italic) s.fontStyle = 'italic'
  if (f.underline) s.textDecoration = 'underline'
  if (f.fontSize) s.fontSize = `${f.fontSize / FONT_SIZE}em`
  if (f.background) {
    s.background = f.background
    // Background colors are assumed to be light, so keep the text readable in the dark theme too
    s.color = '#1b1e24'
  }
  if (f.color) s.color = f.color
  if (f.valign) s.alignContent = f.valign === 'top' ? 'start' : f.valign === 'bottom' ? 'end' : 'center'
  if (f.border?.top) s.borderTop = f.border.top
  if (f.border?.right) s.borderRight = f.border.right
  if (f.border?.bottom) s.borderBottom = f.border.bottom
  if (f.border?.left) s.borderLeft = f.border.left
}

const lineCss = ({ style = 'solid', width = style === 'double' ? 3 : 1, color = 'var(--rg-line)' }: LineStyle): string => (width > 0 ? `${width}px ${style} ${color}` : '0 none')

/** Colors go through variables, so that the colors of selected headers still show */
function applyHeader(el: HTMLElement, { background, color, bold, italic, align, fontSize }: HeaderStyle): void {
  const s = el.style
  if (background) s.setProperty('--rg-own-head', background)
  if (color || background) s.setProperty('--rg-own-ink', color ?? inkOn(rgbOf(background!)))
  if (bold === false) s.fontWeight = '400'
  if (italic) s.fontStyle = 'italic'
  if (align) s.textAlign = align
  if (fontSize) s.fontSize = `${fontSize / FONT_SIZE}em`
}

function newStats(): SelectionStats {
  return { cells: 0, count: 0, numbers: 0, sum: 0, avg: null, min: null, max: null }
}

/** Whether two settings of a column show values with the same text */
const sameText = (a: Column, b: Column | undefined): boolean => a.format === b?.format && a.type === b?.type && a.options === b?.options

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}

/** Returns the number to freeze at both ends, as [end of the near part, start of the far part]. Fewer are frozen on narrow screens, so that they do not fill the viewport */
function pinned(axis: Axis, head: number, tail: number, room: number): [number, number] {
  let from = clamp(head, 0, axis.count)
  let to = Math.max(from, axis.count - Math.max(0, tail))
  if (room > 0) {
    while (to < axis.count && axis.total - axis.offset(to) + axis.offset(from) > room * 0.6) to++
    while (from && axis.offset(from) > room * 0.6) from--
  }
  return [from, to]
}
