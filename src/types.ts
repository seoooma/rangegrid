export type Key = string | number
export type Row = Record<Key, unknown> | unknown[]
export type ChangeSource = 'edit' | 'paste' | 'cut' | 'clear' | 'fill' | 'merge' | 'undo' | 'redo' | 'api'

export interface CellContext {
  /** 画面上の行番号（並べ替え・絞り込み後） */
  row: number
  /** 元データでの行番号 */
  sourceRow: number
  col: number
  column: Column
  rowData: Row
}

export interface Column {
  /** 行オブジェクトのキー、または配列の添字。省略時は列番号 */
  key?: Key
  title?: string
  type?: 'text' | 'numeric' | 'checkbox' | 'select' | 'date'
  width?: number
  readOnly?: boolean
  align?: 'left' | 'center' | 'right'
  /** type: 'numeric' の表示形式。例 { style: 'currency', currency: 'JPY' } */
  format?: Intl.NumberFormatOptions
  /** type: 'select' の選択肢 */
  options?: string[]
  /** false かメッセージを返すと、そのセルをエラー表示にする */
  validator?: (value: unknown, ctx: CellContext) => boolean | string
  /** セルの中身を自分で描く。文字列を返すとテキストとして表示する（HTMLとしては解釈しない） */
  renderer?: (el: HTMLElement, value: unknown, ctx: CellContext) => string | void
}

export interface CellMeta {
  readOnly?: boolean
  className?: string
}

export interface Change {
  row: number
  sourceRow: number
  key: Key
  oldValue: unknown
  newValue: unknown
}

export interface RowsChange {
  type: 'insert' | 'remove'
  /** 元データでの行番号 */
  sourceRows: number[]
  source: ChangeSource
}

export interface Range {
  top: number
  left: number
  bottom: number
  right: number
}

export interface Sort {
  key: Key
  order: 'asc' | 'desc'
}

export interface Filter {
  /** 表示文字列がこの中にある行だけ残す */
  values?: string[]
  /** 表示文字列がこれを含む行だけ残す */
  contains?: string
}

export interface InvalidCell {
  row: number
  sourceRow: number
  key: Key
  value: unknown
  message: string
}

export interface GridOptions {
  data?: Row[]
  /** 省略時はデータの1行目から作る */
  columns?: Column[]
  colHeaders?: boolean
  rowHeaders?: boolean
  rowHeight?: number
  colWidth?: number
  headerHeight?: number
  fixedRows?: number
  fixedCols?: number
  readOnly?: boolean
  /** 右クリックメニュー */
  contextMenu?: boolean
  /** 列見出しの並べ替え・絞り込みメニュー */
  columnMenu?: boolean
  /** 行の追加（貼り付けでの自動追加を含む）と削除 */
  allowInsertRow?: boolean
  allowRemoveRow?: boolean
  /** 結合しておくセル。行は元データの行番号、列は左からの番号。setData のたびに適用し直す */
  merges?: Range[]
  /** 利用者による結合と解除（右クリックメニュー、Ctrl+M） */
  allowMerge?: boolean
  /** 選択中に Enter を押したとき。Excel と同じ動きにするなら 'move' */
  enterKey?: 'edit' | 'move'
  theme?: 'light' | 'dark' | 'auto'
  locale?: 'ja' | 'en'
  createRow?: () => Row
  /** セルごとの設定 */
  cells?: (ctx: CellContext) => CellMeta | undefined
  /** 反映の直前に呼ばれる。newValue の書き換えができ、false を返すと取り消す */
  beforeChange?: (changes: Change[], source: ChangeSource) => boolean | void
  onChange?: (changes: Change[], source: ChangeSource) => void
  onRowsChange?: (change: RowsChange) => void
  /** 結合、解除、または行の増減で結合の位置が変わったとき。いまの結合をすべて渡す */
  onMergesChange?: (merges: Range[], source: ChangeSource) => void
  onSelect?: (ranges: Range[]) => void
}
