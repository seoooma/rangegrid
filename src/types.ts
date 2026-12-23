import type { Labels } from './labels'

export type Key = string | number
export type Row = Record<Key, unknown> | unknown[]
export type ChangeSource = 'edit' | 'paste' | 'cut' | 'clear' | 'fill' | 'merge' | 'move' | 'auto' | 'undo' | 'redo' | 'api'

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
  /** 行オブジェクトのキー、または配列の添字。'address.city' のように書くと入れ子の中を指す。省略時は列番号 */
  key?: Key
  title?: string
  /** time は HH:MM、datetime は YYYY-MM-DD HH:MM の文字列、multiselect は文字列の配列を値に持つ */
  type?: 'text' | 'numeric' | 'checkbox' | 'select' | 'multiselect' | 'date' | 'time' | 'datetime' | 'password' | 'link'
  width?: number
  /** 手で狭められる下限。stretchCols で広げるときの下限にもなる */
  minWidth?: number
  readOnly?: boolean
  align?: 'left' | 'center' | 'right'
  /** type: 'numeric' の表示形式。例 { style: 'currency', currency: 'JPY' } */
  format?: Intl.NumberFormatOptions
  /**
   * type: 'select' / 'multiselect' の選択肢。value と label を分けると、label を表示して value を保存する。
   * 関数にすると、打った文字を受け取って候補を返せる（Promise も可。select だけ）
   */
  options?: (string | Option)[] | ((query: string, ctx: CellContext) => (string | Option)[] | Promise<(string | Option)[]>)
  /** type: 'checkbox' で true / false の代わりに保存する値 */
  checkedValue?: unknown
  uncheckedValue?: unknown
  /** 空のときに薄く出す文字 */
  placeholder?: string
  maxLength?: number
  /** 空をエラーにする */
  required?: boolean
  /** 長い文字を折り返す */
  wrap?: boolean
  /** type: 'select' で false にすると、選択肢にない値も入力できる（候補つきの自由入力） */
  strict?: boolean
  /** 列見出しの上に置くグループ名。隣り合う同じ名前がまとまる。配列にすると多段になる */
  group?: string | string[]
  /** 最下行に出す集計。絞り込み中は、表示している行だけを数える */
  summary?: 'sum' | 'avg' | 'min' | 'max' | 'count' | ((values: unknown[]) => string | number)
  /** groupBy でまとめるときの見出し。同じ文字の行が 1 つにまとまる。例: 日付を月ごとにまとめる */
  groupText?: (value: unknown) => string
  /** 最初から隠しておく。画面のメニューで表示できる */
  hidden?: boolean
  /** false かメッセージを返すと、そのセルをエラー表示にする */
  validator?: (value: unknown, ctx: CellContext) => boolean | string
  /** 追加した行に最初から入れる値。関数にすると行ごとに呼ぶ */
  defaultValue?: unknown
  /** 行のほかの値から求める列。データには保存されず、編集もできない。並べ替えや集計はできる */
  compute?: (row: any) => unknown
  /** 表示用の文字列を作る。絞り込みと検索もこの文字列で行う */
  formatter?: (value: unknown) => string
  /** 入力・貼り付けされた文字列を値に変換する */
  parser?: (text: string) => unknown
  /** 独自エディター。host に部品を置き、片付ける関数を返す。Enter、F2、ダブルクリックで開く */
  editor?: (host: HTMLElement, ctx: EditorContext) => (() => void) | void
  /** セルの中身を自分で描く。文字列を返すとテキストとして表示する（HTMLとしては解釈しない） */
  renderer?: (el: HTMLElement, value: unknown, ctx: CellContext) => string | void
}

export interface Option {
  value: string | number
  label: string
}

/** セルごとの書式とコメント。行に付いているので、並べ替えや行の移動でも一緒に動く */
export interface CellFormat {
  align?: 'left' | 'center' | 'right'
  valign?: 'top' | 'middle' | 'bottom'
  bold?: boolean
  italic?: boolean
  underline?: boolean
  color?: string
  background?: string
  /** 各辺の CSS。例 '2px solid #333' */
  border?: { top?: string; right?: string; bottom?: string; left?: string }
  comment?: string
  readOnly?: boolean
  className?: string
}

export interface FormattedCell {
  sourceRow: number
  key: Key
  format: CellFormat
}

/** 右クリックメニューと列メニューの項目。null は区切り線 */
export interface MenuItem {
  /** 標準の項目を見分ける名前 */
  id?: string
  label: string
  hint?: string
  disabled?: boolean
  checked?: boolean
  /** 押すと下に開く項目 */
  items?: (MenuItem | null)[]
  /** 項目の代わりに色の見本を並べる */
  colors?: { value: string | undefined; label: string }[]
  run?: (value?: string) => void
}

export interface Condition {
  op: 'empty' | 'notEmpty' | 'eq' | 'neq' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'gt' | 'gte' | 'lt' | 'lte' | 'between'
  value?: unknown
  /** between の上限 */
  value2?: unknown
}

export interface CellMeta {
  readOnly?: boolean
  className?: string
  /** 書式。画面から付けた書式のほうが優先される */
  format?: CellFormat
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

export interface RowsMove {
  /** 動かした先頭の行と行数。to は動かしたあとの先頭の位置（どれも元データの行番号） */
  from: number
  count: number
  to: number
  source: ChangeSource
}

export interface CsvOptions {
  /** 既定はカンマ */
  separator?: string
  /** false にすると列名の行を付けない */
  headers?: boolean
  /** Excel で開いたときに数式として動かないよう、= や @ などで始まる文字の前に ' を付ける */
  sanitize?: boolean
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
  /** すべて（match: 'any' なら、どれか）を満たす行だけ残す */
  conditions?: Condition[]
  match?: 'all' | 'any'
}

/** 利用者が変えた列の見た目。JSON にして保存し、次に開いたとき setColumnState で戻せる */
export interface ColumnState {
  order: Key[]
  hidden: Key[]
  widths: [Key, number][]
  fixedCols: number
  /** たたんだ見出しグループ。上の段からの名前 */
  folded?: string[][]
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
  /** 値を入れておく。外側を押して閉じたときに、この値で確定する */
  setValue: (value: unknown) => void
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
  /** 元データの行番号 */
  hiddenRows?: number[]
  checkedRows?: number[]
  rowHeights?: [number, number][]
  /** 閉じている行の id。groupBy の見出しでは、上の段からの見出しをつないだ文字 */
  collapsedRows?: unknown[]
  groupBy?: Key[]
  page?: number
}

/** 読み込み、または markSaved からの差分 */
export interface DataChanges {
  added: Row[]
  updated: { sourceRow: number; row: Row; changes: { key: Key; oldValue: unknown; newValue: unknown }[] }[]
  removed: Row[]
}

/** 行の親子。行は平らに並べ、親の id を持たせる */
export interface TreeOptions {
  /** 行を見分ける項目 */
  id: Key
  /** 親の id を入れた項目。空か、見つからない id なら最上位になる */
  parent: Key
  /** 開閉の印を出す列。省略時は左端の列 */
  column?: Key
  /** 最初から閉じておく */
  collapsed?: boolean
}

/** groupBy でできた見出しの行 */
export interface GroupInfo {
  key: Key
  /** 上の段からの見出し。最後がこの行の見出し */
  path: string[]
  level: number
  open: boolean
  /** 含まれる行（元データの行番号） */
  sourceRows: number[]
}

/** ステータスバーの項目 */
export type StatusItem = 'rows' | 'checked' | 'count' | 'sum' | 'avg' | 'min' | 'max'

/** 選択範囲の集計。グループの見出しと小計の行は数えない */
export interface SelectionStats {
  cells: number
  /** 空でないセル */
  count: number
  /** 数値のセル */
  numbers: number
  sum: number
  avg: number | null
  min: number | null
  max: number | null
}

export interface RowsRequest {
  /** start 以上 end 未満の行が必要 */
  start: number
  end: number
  sort: Sort[]
  filters: [Key, Filter][]
  /** もう要らなくなったときに中断される。fetch にそのまま渡せる */
  signal: AbortSignal
}

export interface RowsResult {
  rows: Row[]
  /** 条件に合う全体の行数。わからなければ省略する（続きがある限り、下へ伸びていく） */
  total?: number
  /** 最下行に出す集計。全体の値はグリッドではわからないので、サーバーで求める */
  summary?: Record<Key, unknown>
}

/** スクロールに合わせて、必要な行だけをサーバーから取ってくる */
export interface DataSource {
  getRows: (request: RowsRequest) => Promise<RowsResult>
  /** 1 回に取る行数。既定は 100 */
  blockSize?: number
  /** 覚えておく回数分。超えると、離れた所から手放す。編集した行は手放さない。既定は 100 */
  maxBlocks?: number
}

export interface RowsSync {
  /** 同じ rowId の行があれば渡した項目だけを書き換え、なければ末尾に足す */
  upsert?: Row[]
  /** 消す行の rowId */
  remove?: unknown[]
}

export interface DetailContext {
  sourceRow: number
  rowData: Row
  /** 明細を閉じる */
  close: () => void
}

/** 行を開いて、すぐ下に出す明細 */
export interface DetailOptions {
  /** host に中身を置く。返した関数は、閉じるときに呼ばれる */
  render: (host: HTMLElement, ctx: DetailContext) => (() => void) | void
  /** 既定は 200 */
  height?: number | ((rowData: Row) => number)
  /** false を返した行には、開く印を出さない */
  canOpen?: (rowData: Row) => boolean
}

export interface PageState {
  /** 1 から数える */
  page: number
  pageCount: number
  pageSize: number
  /** 絞り込み後の行数 */
  total: number
}

export interface PaginationOptions {
  /** 既定は 100 */
  pageSize?: number
  /** 利用者が選べる行数。2 つ以上あると選択欄が出る */
  pageSizes?: number[]
  /** remoteData のときの、全体の行数 */
  total?: number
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
  rowsMove: [move: RowsMove]
  /** 隠している行が変わった。元データの行番号をすべて渡す */
  hiddenRowsChange: [sourceRows: number[]]
  /** チェックを付けた行が変わった。元データの行番号をすべて渡す */
  checkedRowsChange: [sourceRows: number[]]
  /** 行の高さを変えた。null は既定の高さに戻した */
  rowResize: [sourceRow: number, height: number | null]
  /** 列が増減した。いまの列の設定は getColumns で取れる */
  fieldsChange: [change: FieldChange]
  /** 列の順番、表示、幅、固定、見出しが変わった */
  columnsChange: [state: ColumnState]
  /** 結合が変わった。いまの結合をすべて渡す */
  mergesChange: [merges: Range[], source: ChangeSource]
  /** 書式かコメントが変わった */
  formatChange: [cells: FormattedCell[], source: ChangeSource]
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
  /** 親子の行を開け閉めした。閉じている行の id をすべて渡す */
  collapse: [ids: unknown[]]
  /** dataSource の読み込みに失敗した。少し待って 3 回までやり直す */
  loadError: [error: unknown, range: { start: number; end: number }]
  /** まとめる列が変わった */
  group: [keys: Key[]]
  /** 明細を開け閉めした。開いている行（元データの行番号）をすべて渡す */
  detail: [sourceRows: number[]]
  /** ページか、1 ページの行数が変わった */
  page: [state: PageState]
  focus: []
  blur: []
}

type EventOptions = { [K in keyof GridEvents as `on${Capitalize<K>}`]?: (...args: GridEvents[K]) => void }

export interface GridOptions extends EventOptions {
  data?: Row[]
  /** 省略時はデータの1行目から作る */
  columns?: Column[]
  colHeaders?: boolean
  /** 行番号。関数にすると、返した文字を出す */
  rowHeaders?: boolean | ((row: { row: number; sourceRow: number; rowData: Row }) => string)
  rowHeaderWidth?: number
  /** 行番号の横に、行を選ぶチェックを出す */
  rowCheck?: boolean
  /** wrap の列と改行を含むセルに合わせて、行の高さを広げる。手で変えた高さは優先する */
  autoRowHeight?: boolean
  rowHeight?: number
  colWidth?: number
  headerHeight?: number
  /** 横に余白があるとき、最後の列（last）か、すべての列（all）を広げて埋める */
  stretchCols?: 'last' | 'all'
  fixedRows?: number
  fixedCols?: number
  /** 下端と右端に固定する数 */
  fixedRowsBottom?: number
  fixedColsEnd?: number
  readOnly?: boolean
  /** 右クリックメニュー。関数にすると、標準の項目を受け取って並べ替えや追加ができる */
  contextMenu?: boolean | ((items: (MenuItem | null)[], cell: CellEvent | null) => (MenuItem | null)[])
  /** 列見出しの並べ替え・絞り込みメニュー */
  columnMenu?: boolean | ((items: (MenuItem | null)[], key: Key) => (MenuItem | null)[])
  /** 利用者による書式とコメント（右クリックメニュー、Ctrl+B / I / U、Ctrl+Alt+M） */
  allowFormat?: boolean
  allowComment?: boolean
  /** 最初から付けておく書式とコメント。setData のたびに適用し直す */
  formats?: FormattedCell[]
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
  /** 画面の文字の差し替え。locale の文字に重ねる */
  labels?: Partial<Labels>
  createRow?: () => Row
  /** 追加する列の設定。key を省略すると、重ならない名前を付ける */
  createColumn?: () => Column
  /** セルごとの設定 */
  cells?: (ctx: CellContext) => CellMeta | undefined
  /** 行の移動、非表示、固定（行見出しのドラッグと右クリックメニュー） */
  allowRowLayout?: boolean
  /** 選択範囲の枠をドラッグして、セルを移動する（Ctrl を押しながらなら複製） */
  allowMoveCells?: boolean
  /** フィルハンドル。'vertical' / 'horizontal' にすると、その向きにだけ延ばせる */
  fillHandle?: boolean | 'vertical' | 'horizontal'
  /** 選べる範囲。single は 1 セル、range は 1 つの範囲、multiple は Ctrl で複数の範囲 */
  selectionMode?: 'single' | 'range' | 'multiple'
  /** グリッドの外を押したら選択を外す */
  outsideClickDeselects?: boolean
  /** 末尾に、常に空けておく行の数 */
  minSpareRows?: number
  /** 行数の下限と上限、列数の上限 */
  minRows?: number
  maxRows?: number
  maxCols?: number
  /** 読み込み中の表示。文字を渡すと、その文字を出す。表示中は操作できない */
  loading?: boolean | string
  /** 行が 1 つもないときの文字。false で出さない */
  emptyText?: string | false
  /** 行を親子で並べて、開け閉めできるようにする。結合と行の移動は使えなくなる */
  tree?: TreeOptions
  /** この列の値が同じ行をまとめ、見出しの行に件数と小計（summary のある列）を出す。並べるほど段が深くなる */
  groupBy?: Key[]
  /** 小計を、各グループの末尾に行を足して出す */
  groupFooter?: boolean
  /** 最初からグループを閉じておく */
  groupCollapsed?: boolean
  /**
   * スクロールに合わせて、行をサーバーから取ってくる。data の代わりに渡す。並べ替えと絞り込みもサーバーに任せる。
   * 行の追加と削除、結合、グループ化、親子の行、ページ分け、数式は使えない
   */
  dataSource?: DataSource
  /** 行を見分ける項目。syncRows で使う */
  rowId?: Key
  /** syncRows で値が変わったセルを、少しの間だけ光らせる */
  flashChanges?: boolean
  /** 列見出しのメニューとサイドパネルによる、グループ化と集計方法の変更 */
  allowGrouping?: boolean
  /** 行を開くと、すぐ下に明細を出す。開いている間は結合が外れて見える。tree とは一緒に使えない */
  detail?: DetailOptions
  /** 右端に、列の表示と並び、グループ化、絞り込みを操作する欄を付ける。名前を渡すと、最初から開いておく */
  sidePanel?: boolean | 'columns' | 'filters'
  /** 下端に、行数と、選択範囲の合計や平均を出す。配列で項目と順番を選べる */
  statusBar?: boolean | StatusItem[]
  /** 表の名前。スクリーンリーダーが読み上げる */
  ariaLabel?: string
  /** 見出しのグループをたためるようにする。たたむと、先頭の列だけが残る */
  foldGroups?: boolean
  /** = で始まる文字を数式として計算する。A1 形式で書き、行は元データの行番号、列は左からの順 */
  formulas?: boolean
  /** ページに分けて表示する。結合と行の移動は使えなくなる */
  pagination?: boolean | PaginationOptions
  /**
   * 並べ替え、絞り込み、ページ送りをサーバーに任せる。グリッドは条件を覚えて知らせるだけになるので、
   * onSort、onFilter、onPage を受けて setData で入れ替える
   */
  remoteData?: boolean
  /** データがないとき、最初に並べる空行の数 */
  initialRows?: number
  /** 最初の並べ替え、絞り込み、列の見た目、選択。あとから変えても反映しない（setState を使う） */
  initialState?: GridState
  /** false にすると、検証に通らない入力や貼り付けを受け付けない（既定は受け付けて印を付ける） */
  allowInvalid?: boolean

  // 直前に呼ばれ、false を返すと取り消せるもの
  /** newValue の書き換えもできる */
  beforeChange?: (changes: Change[], source: ChangeSource) => boolean | void
  /** 並べ替え、絞り込みの前（画面からの操作だけ） */
  beforeSort?: (sort: Sort[]) => boolean | void
  beforeFilter?: (key: Key, filter: Filter | null) => boolean | void
  /** キー操作の前。false を返すと、グリッドは何もしない */
  beforeKeyDown?: (event: KeyboardEvent) => boolean | void
  beforeEdit?: (ctx: CellContext) => boolean | void
  /** 別の表を返すと、その内容をコピーする */
  beforeCopy?: (data: string[][], range: Range) => string[][] | false | void
  /** 別の表を返すと、その内容を貼り付ける */
  beforePaste?: (data: string[][], range: Range) => string[][] | false | void
  beforeRowsRemove?: (sourceRows: number[], source: ChangeSource) => boolean | void
  /** to は、動かしたあとの先頭の位置 */
  beforeRowsMove?: (from: number, count: number, to: number) => boolean | void
  beforeColumnsRemove?: (keys: Key[], source: ChangeSource) => boolean | void
}
