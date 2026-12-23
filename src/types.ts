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
  /** type: 'select' で false にすると、選択肢にない値も入力できる（候補つきの自由入力） */
  strict?: boolean
  /** 列見出しの上に置くグループ名。隣り合う同じ名前がまとまる。配列にすると多段になる */
  group?: string | string[]
  /** 最下行に出す集計。絞り込み中は、表示している行だけを数える */
  summary?: 'sum' | 'avg' | 'min' | 'max' | 'count' | ((values: unknown[]) => string | number)
  /** 最初から隠しておく。画面のメニューで表示できる */
  hidden?: boolean
  /** false かメッセージを返すと、そのセルをエラー表示にする */
  validator?: (value: unknown, ctx: CellContext) => boolean | string
  /** 追加した行に最初から入れる値。関数にすると行ごとに呼ぶ */
  defaultValue?: unknown
  /** 表示用の文字列を作る。絞り込みと検索もこの文字列で行う */
  formatter?: (value: unknown) => string
  /** 入力・貼り付けされた文字列を値に変換する */
  parser?: (text: string) => unknown
  /** 独自エディター。host に部品を置き、片付ける関数を返す。Enter、F2、ダブルクリックで開く */
  editor?: (host: HTMLElement, ctx: EditorContext) => (() => void) | void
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

export interface FieldChange {
  type: 'insert' | 'remove'
  /** 行が配列のときは位置。以降の列の key は 1 つずつずれる */
  key: Key
  source: ChangeSource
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

/** 利用者が変えた列の見た目。JSON にして保存し、次に開いたとき setColumnState で戻せる */
export interface ColumnState {
  order: Key[]
  hidden: Key[]
  widths: [Key, number][]
  fixedCols: number
}

export interface InvalidCell {
  row: number
  sourceRow: number
  key: Key
  value: unknown
  message: string
}

/** セルの上に開く独自エディターに渡すもの */
export interface EditorContext extends CellContext {
  value: unknown
  /** 値を入れて閉じる */
  commit: (value: unknown) => void
  cancel: () => void
}

/** 保存して復元できる画面の状態 */
export interface GridState {
  columns?: Partial<ColumnState>
  sort?: Sort[]
  filters?: [Key, Filter][]
  selection?: Range
}

/** 読み込み、または markSaved からの差分 */
export interface DataChanges {
  added: Row[]
  updated: { sourceRow: number; row: Row; changes: { key: Key; oldValue: unknown; newValue: unknown }[] }[]
  removed: Row[]
}

/** 画面に見えている行の範囲（固定行を除く） */
export interface VisibleRows {
  first: number
  last: number
}

export interface CellEvent extends CellContext {
  value: unknown
}

/** イベント名と引数。grid.on('change', …) でも、オプションの onChange でも受け取れる */
export interface GridEvents {
  /** 値が変わった */
  change: [changes: Change[], source: ChangeSource]
  /** 変更後の値が検証に通らなかった */
  invalid: [cells: InvalidCell[], source: ChangeSource]
  /** 行が増減した */
  rowsChange: [change: RowsChange]
  /** 列が増減した。いまの列の設定は getColumns で取れる */
  fieldsChange: [change: FieldChange]
  /** 列の順番、表示、幅、固定、見出しが変わった */
  columnsChange: [state: ColumnState]
  /** 結合が変わった。いまの結合をすべて渡す */
  mergesChange: [merges: Range[], source: ChangeSource]
  /** 選択が変わった */
  select: [ranges: Range[]]
  sort: [sort: Sort[]]
  filter: [filters: [Key, Filter][]]
  /** 元に戻す・やり直すができるかどうかが変わったかもしれない */
  history: [state: { canUndo: boolean; canRedo: boolean }]
  editStart: [cell: CellEvent]
  /** value は編集後の値 */
  editEnd: [cell: CellEvent, committed: boolean]
  cellClick: [cell: CellEvent, event: MouseEvent]
  cellDoubleClick: [cell: CellEvent, event: MouseEvent]
  headerClick: [key: Key, event: MouseEvent]
  copy: [data: string[][], range: Range, cut: boolean]
  paste: [data: string[][], range: Range]
  /** 見えている行が変わった。続きの読み込みなどに使う */
  visibleRowsChange: [rows: VisibleRows]
  focus: []
  blur: []
}

type EventOptions = { [K in keyof GridEvents as `on${Capitalize<K>}`]?: (...args: GridEvents[K]) => void }

export interface GridOptions extends EventOptions {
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
  /** 列の追加、削除、列名の変更。画面からは、読み取り専用の列は削除も改名もできない */
  allowInsertColumn?: boolean
  allowRemoveColumn?: boolean
  allowRenameColumn?: boolean
  /** 結合しておくセル。行は元データの行番号、列は左からの番号。setData のたびに適用し直す */
  merges?: Range[]
  /** 利用者による結合と解除（右クリックメニュー、Ctrl+M） */
  allowMerge?: boolean
  /** 選択中に Enter を押したとき。Excel と同じ動きにするなら 'move' */
  enterKey?: 'edit' | 'move'
  /** 列見出しのメニューとドラッグによる、列の移動・非表示・固定 */
  allowColumnLayout?: boolean
  /** Ctrl+F で、グリッド内の検索欄を開く（画面外の行はブラウザの検索では見つからないため） */
  search?: boolean
  theme?: 'light' | 'dark' | 'auto'
  locale?: 'ja' | 'en'
  createRow?: () => Row
  /** 追加する列の設定。key を省略すると、重ならない名前を付ける */
  createColumn?: () => Column
  /** セルごとの設定 */
  cells?: (ctx: CellContext) => CellMeta | undefined
  /** データがないとき、最初に並べる空行の数 */
  initialRows?: number
  /** 最初の並べ替え、絞り込み、列の見た目、選択。あとから変えても反映しない（setState を使う） */
  initialState?: GridState
  /** false にすると、検証に通らない入力や貼り付けを受け付けない（既定は受け付けて印を付ける） */
  allowInvalid?: boolean

  // 直前に呼ばれ、false を返すと取り消せるもの
  /** newValue の書き換えもできる */
  beforeChange?: (changes: Change[], source: ChangeSource) => boolean | void
  beforeEdit?: (ctx: CellContext) => boolean | void
  /** 別の表を返すと、その内容をコピーする */
  beforeCopy?: (data: string[][], range: Range) => string[][] | false | void
  /** 別の表を返すと、その内容を貼り付ける */
  beforePaste?: (data: string[][], range: Range) => string[][] | false | void
  beforeRowsRemove?: (sourceRows: number[], source: ChangeSource) => boolean | void
  beforeColumnsRemove?: (keys: Key[], source: ChangeSource) => boolean | void
}
