import type { Labels } from './labels'

export type Key = string | number
export type Row = Record<Key, unknown> | unknown[]
export type ChangeSource = 'edit' | 'paste' | 'cut' | 'clear' | 'fill' | 'merge' | 'move' | 'auto' | 'undo' | 'redo' | 'api'

export interface CellContext {
  /** Row number on screen, after sorting and filtering */
  row: number
  /** Row number in the source data */
  sourceRow: number
  col: number
  column: Column
  rowData: any
}

export interface Column {
  /** Property name in a row object, or the index in a row array. 'address.city' reads a nested value, also inside text with JSON. Defaults to the column number */
  key?: Key
  /** Header text. Defaults to A, B, C… */
  title?: string
  /** How the value is edited, checked and shown. time holds HH:MM, datetime holds YYYY-MM-DD HH:MM, multiselect holds an array, sparkline holds an array of numbers, and json holds an object or array, or text with JSON */
  type?: 'text' | 'numeric' | 'checkbox' | 'select' | 'multiselect' | 'date' | 'time' | 'datetime' | 'password' | 'link' | 'sparkline' | 'json'
  /** Width in pixels, or 'auto' to fit the content. Defaults to colWidth of the grid */
  width?: number | 'auto'
  /** Smallest width, for 'auto', dragging and stretchCols */
  minWidth?: number
  /** Largest width, for 'auto' and dragging. 'auto' stops at 400 by default, or 300 with wrap */
  maxWidth?: number
  /** Blocks editing by the user. A function decides for each row */
  readOnly?: boolean | ((ctx: CellContext) => boolean)
  /** Horizontal alignment. Numbers are right-aligned by default */
  align?: 'left' | 'center' | 'right'
  /** How numbers and dates are shown. Either a format as in Excel, such as '#,##0.00', '0%', '"$"#,##0' or 'yyyy/m/d', or the options of Intl.NumberFormat (for type 'numeric') or Intl.DateTimeFormat (for type 'date', 'time' and 'datetime'), such as { style: 'currency', currency: 'USD' } or { dateStyle: 'medium' }. The stored value does not change */
  format?: string | Intl.NumberFormatOptions | Intl.DateTimeFormatOptions
  /** Look of the header of this column. Takes priority over headerStyle of the grid */
  headerStyle?: HeaderStyle
  /** Icon chosen by the value, for type 'numeric'. A name alone splits at 0: above, exactly 0, and below */
  icons?: IconSet | IconOptions | false
  /** Bar behind the value, for type 'numeric'. true fits the ends to 0 and the values of the column */
  bar?: boolean | BarOptions
  /** Background color that follows the value, for type 'numeric'. true fits the colors to the smallest and largest value of the column */
  heatmap?: boolean | HeatmapOptions
  /** Color and range of the line, for type 'sparkline' */
  sparkline?: SparklineOptions
  /** Choices for 'select' and 'multiselect'. With { value, label }, the label is shown and the value is stored. For 'select', a function receives the typed text and returns the choices, or a promise of them */
  options?: (string | Option)[] | ((query: string, ctx: CellContext) => (string | Option)[] | Promise<(string | Option)[]>)
  /** Value stored for a checked box, in place of true */
  checkedValue?: unknown
  /** Value stored for an unchecked box, in place of false */
  uncheckedValue?: unknown
  /** Faint text shown while the cell is empty */
  placeholder?: string
  /** Longest text a user can type */
  maxLength?: number
  /** Treats an empty cell as an error. A function decides for each row, for example from another cell */
  required?: boolean | ((ctx: CellContext) => boolean)
  /** Wraps long text */
  wrap?: boolean
  /** For 'select': false also accepts values that are not in the options */
  strict?: boolean
  /** Group name above the header. Neighbours with the same name are joined. An array makes several levels */
  group?: string | string[]
  /** Total shown in the bottom row. Only counts the rows left by the filter */
  summary?: 'sum' | 'avg' | 'min' | 'max' | 'count' | ((values: unknown[]) => string | number)
  /** Group heading for a value when used with groupBy. Rows with the same text go together, for example dates by month */
  groupText?: (value: any) => string
  /** Starts hidden. Users can show it from the menu */
  hidden?: boolean
  /** Return false or a message to mark the cell as an error */
  validator?: (value: any, ctx: CellContext) => boolean | string
  /** Value for this column in new rows. A function is called for each row */
  defaultValue?: unknown
  /** Calculates the value from the rest of the row. It is not stored and cannot be edited, but can be sorted and totalled */
  compute?: (row: any) => unknown
  /** Makes the text to show. Filtering and searching also use this text */
  formatter?: (value: any) => string
  /** Turns typed or pasted text into a value */
  parser?: (text: string) => unknown
  /** Custom editor. Put your control in host and return a cleanup function. Opens with Enter, F2 or a double-click */
  editor?: (host: HTMLElement, ctx: EditorContext) => (() => void) | void
  /** Draws the cell yourself. A returned string is shown as text, never as HTML */
  renderer?: (el: HTMLElement, value: any, ctx: CellContext) => string | void
}

/** Names of the column types */
export type ColumnType = NonNullable<Column['type']>

/** Three icons each, listed from high to low: up, side and down for arrows and triangles, green, yellow and red for lights, and check, exclamation and cross for marks */
export type IconSet = 'arrows' | 'triangles' | 'lights' | 'marks'

export interface IconOptions {
  set: IconSet
  /** Smallest values for the middle icon and the high icon, for example [0.5, 0.8]. 'auto' splits the range from the smallest to the largest value of the column into three equal parts */
  limits?: [number, number] | 'auto'
  /** Swaps the high and low icons, for values where less is better */
  reverse?: boolean
  /** false shows only the icon */
  showValue?: boolean
}

export interface BarOptions {
  /** Value at the left end. Defaults to 0, or the smallest value if that is negative */
  min?: number
  /** Value at the right end. Defaults to the largest value of the column */
  max?: number
  /** Any CSS color. Excel files keep #rrggbb and rgb() */
  color?: string
  /** Color of bars below 0, which grow to the left */
  negativeColor?: string
  /** false shows only the bar */
  showValue?: boolean
}

export interface HeatmapOptions {
  /** Value of the first color. Defaults to the smallest value of the column */
  min?: number
  /** Value of the middle color, for example 0 to separate gains from losses. Defaults to halfway between min and max */
  mid?: number
  /** Value of the last color. Defaults to the largest value of the column */
  max?: number
  /** Two or three CSS colors, from low to high. CSS variables cannot be used. Defaults to the background color and --rg-heat */
  colors?: [string, string] | [string, string, string]
}

export interface SparklineOptions {
  /** Any CSS color. Excel files keep #rrggbb and rgb() */
  color?: string
  /** Value at the bottom. Defaults to the smallest value of each cell, so set it to compare rows */
  min?: number
  /** Value at the top. Defaults to the largest value of each cell */
  max?: number
}

export interface Option {
  value: string | number
  label: string
}

/** A line between cells */
export interface LineStyle {
  /** Defaults to 'solid' */
  style?: 'solid' | 'dashed' | 'dotted' | 'double'
  /** Thickness in pixels. Defaults to 1, or 3 for 'double' */
  width?: number
  /** Any CSS color. Defaults to --rg-line */
  color?: string
}

/** Lines between all cells. The settings apply to both directions, and horizontal and vertical change or hide only one */
export interface GridLines extends LineStyle {
  /** Lines between rows */
  horizontal?: boolean | LineStyle
  /** Lines between columns */
  vertical?: boolean | LineStyle
}

/** Look of column headers */
export interface HeaderStyle {
  /** Any CSS color */
  background?: string
  /** Any CSS color */
  color?: string
  /** Headers are bold by default */
  bold?: boolean
  italic?: boolean
  align?: 'left' | 'center' | 'right'
  /** Text size in points, as in Excel. 11 is the normal size of the table */
  fontSize?: number
}

/** Format and comment of one cell. It belongs to the row, so it follows sorting and moving */
export interface CellFormat {
  align?: 'left' | 'center' | 'right'
  valign?: 'top' | 'middle' | 'bottom'
  bold?: boolean
  italic?: boolean
  underline?: boolean
  /** Text size in points, as in Excel. 11 is the normal size of the table, and 22 is twice as large */
  fontSize?: number
  color?: string
  background?: string
  /** CSS for each side, for example '2px solid #333' */
  border?: { top?: string; right?: string; bottom?: string; left?: string }
  /** How a number or date is shown, written as in Excel, such as '#,##0.00', '0%' or 'yyyy/m/d'. Takes priority over format and formatter of the column. 'General' shows the value as it is */
  numberFormat?: string
  comment?: string
  readOnly?: boolean
  className?: string
}

export interface FormattedCell {
  sourceRow: number
  key: Key
  format: CellFormat
}

/** An item in the context menu or column menu. null is a divider */
export interface MenuItem {
  /** Name that identifies a built-in item */
  id?: string
  label: string
  hint?: string
  disabled?: boolean
  checked?: boolean
  /** Items that open below this one */
  items?: (MenuItem | null)[]
  /** Shows color swatches instead of a label */
  colors?: { value: string | undefined; label: string }[]
  run?: (value?: string) => void
}

export interface Condition {
  op: 'empty' | 'notEmpty' | 'eq' | 'neq' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'gt' | 'gte' | 'lt' | 'lte' | 'between'
  value?: unknown
  /** Upper limit for between */
  value2?: unknown
}

export interface CellMeta {
  readOnly?: boolean
  className?: string
  /** Format. A format set by the user takes priority */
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
  /** The position when rows are arrays. Keys of the columns after it shift by one */
  key: Key
  source: ChangeSource
}

export interface RowsChange {
  type: 'insert' | 'remove'
  /** Row numbers in the source data */
  sourceRows: number[]
  source: ChangeSource
}

export interface RowsMove {
  /** First row that moved, and how many. to is the first position afterwards. All are source row numbers */
  from: number
  count: number
  to: number
  source: ChangeSource
}

export interface CsvOptions {
  /** Defaults to a comma */
  separator?: string
  /** false leaves out the header line */
  headers?: boolean
  /** Puts ' before text starting with =, @ and similar, so that Excel does not run it as a formula */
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
  /** Keeps rows whose shown text is in this list */
  values?: string[]
  /** Keeps rows whose shown text contains this */
  contains?: string
  /** Keeps rows that meet every condition, or any of them with match: 'any' */
  conditions?: Condition[]
  match?: 'all' | 'any'
}

/** Settings of a column that users can change from the toolbar. null returns to what the columns option says */
export interface ColumnLook {
  /** Number or date format as in Excel */
  format?: string | null
  heatmap?: boolean | HeatmapOptions | null
  bar?: boolean | BarOptions | null
  /** false removes the icons */
  icons?: IconSet | IconOptions | false | null
}

/** A column type that setColumnType or the user chose */
export interface ColumnTypeState {
  type: ColumnType
  /** Choices for 'select' and 'multiselect', if they are not the ones of the columns option */
  options?: (string | Option)[]
}

/** Column layout changed by the user. Save it as JSON and restore it with setColumnState */
export interface ColumnState {
  order: Key[]
  hidden: Key[]
  /** Widths set by hand. Other columns follow their settings */
  widths: [Key, number][]
  fixedCols: number
  /** What setColumnLook or the user changed in the look of columns */
  looks?: [Key, ColumnLook][]
  /** Types that setColumnType or the user chose. Values are saved in the data, so save both */
  types?: [Key, ColumnTypeState][]
  /** Folded header groups, as names from the top level down */
  folded?: string[][]
}

export interface InvalidCell {
  row: number
  sourceRow: number
  key: Key
  value: unknown
  message: string
}

/** What a custom editor receives */
export interface EditorContext extends CellContext {
  value: any
  /** Sets a value to be saved when the editor is closed by clicking outside */
  setValue: (value: unknown) => void
  /** Saves the value and closes the editor */
  commit: (value: unknown) => void
  cancel: () => void
}

/** View state that can be saved and restored */
export interface GridState {
  columns?: Partial<ColumnState>
  sort?: Sort[]
  filters?: [Key, Filter][]
  selection?: Range
  /** Source row numbers */
  hiddenRows?: number[]
  checkedRows?: number[]
  rowHeights?: [number, number][]
  /** Ids of closed rows. For groupBy headings, the headings joined from the top level down */
  collapsedRows?: unknown[]
  groupBy?: Key[]
  page?: number
}

/** Difference since loading or since markSaved */
export interface DataChanges {
  added: Row[]
  updated: { sourceRow: number; row: Row; changes: { key: Key; oldValue: unknown; newValue: unknown }[] }[]
  removed: Row[]
}

/** Parent and child rows. Rows stay in a flat list and each holds the id of its parent */
export interface TreeOptions {
  /** Property that identifies a row */
  id: Key
  /** Property with the parent id. Empty or unknown ids become top-level rows */
  parent: Key
  /** Column that shows the expand arrow. Defaults to the first column */
  column?: Key
  /** Starts closed */
  collapsed?: boolean
}

/** A heading row made by groupBy */
export interface GroupInfo {
  key: Key
  /** Headings from the top level down. The last one is this row */
  path: string[]
  level: number
  open: boolean
  /** Rows in the group, as source row numbers */
  sourceRows: number[]
}

/** An item in the status bar */
export type StatusItem = 'rows' | 'checked' | 'count' | 'sum' | 'avg' | 'min' | 'max'

/** A button in the toolbar */
export type ToolbarItem = 'undo' | 'redo' | 'columnType' | 'numberFormat' | 'percent' | 'comma' | 'decimalLess' | 'decimalMore' | 'visuals' | 'fontSize' | 'bold' | 'italic' | 'underline' | 'color' | 'background' | 'border' | 'align' | 'merge' | 'clearFormat'

/** Totals of the selection. Group headings and subtotals are not counted */
export interface SelectionStats {
  cells: number
  /** Cells that are not empty */
  count: number
  /** Cells with a number */
  numbers: number
  sum: number
  avg: number | null
  min: number | null
  max: number | null
}

export interface RowsRequest {
  /** Rows from start up to, but not including, end are needed */
  start: number
  end: number
  sort: Sort[]
  filters: [Key, Filter][]
  /** Aborted when the rows are no longer needed. Can be passed straight to fetch */
  signal: AbortSignal
}

export interface RowsResult {
  rows: Row[]
  /** Number of rows that match. Leave it out if unknown, and the grid grows while there is more */
  total?: number
  /** Totals for the bottom row. Calculate them on the server, since the grid does not have every row */
  summary?: Record<Key, unknown>
}

/** Loads only the rows needed for the current scroll position */
export interface DataSource {
  getRows: (request: RowsRequest) => Promise<RowsResult>
  /** Rows per request. Defaults to 100 */
  blockSize?: number
  /** Blocks to keep. Far ones are released first, edited rows never. Defaults to 100 */
  maxBlocks?: number
}

export interface RowsSync {
  /** Updates the given properties of rows with the same rowId, and appends the rest */
  upsert?: Row[]
  /** rowId of the rows to remove */
  remove?: unknown[]
}

export interface DetailContext {
  sourceRow: number
  rowData: any
  /** Closes the detail */
  close: () => void
}

/** A list shown as a grid in the detail */
export interface DetailRows {
  /** Property with the list, such as 'lines' or 'order.lines'. Takes objects, arrays, plain values, or text with JSON */
  key: Key
  /** Heading, shown when there are several lists. Defaults to the key */
  title?: string
  /** Columns of the list. Made from its content if left out */
  columns?: Column[]
}

/** Detail shown right below an opened row */
export interface DetailOptions {
  /** Lists in the row to show as grids, one below the other. Either keys, such as 'lines', or objects with a title and columns. Edits go back into the row */
  rows?: Key | DetailRows | (Key | DetailRows)[]
  /** Puts content in host, instead of rows. The returned function runs when it closes */
  render?: (host: HTMLElement, ctx: DetailContext) => (() => void) | void
  /** Defaults to 200, or with rows to the height of the lists */
  height?: number | ((rowData: any) => number)
  /** Return false to leave out the arrow for a row. With rows, empty lists have no arrow by default */
  canOpen?: (rowData: any) => boolean
}

export interface PageState {
  /** Counted from 1 */
  page: number
  pageCount: number
  pageSize: number
  /** Rows after filtering */
  total: number
}

export interface PaginationOptions {
  /** Defaults to 100 */
  pageSize?: number
  /** Page sizes users can choose from. Shown when there are two or more */
  pageSizes?: number[]
  /** Total number of rows when remoteData is on */
  total?: number
}

/** Rows visible on screen, without frozen rows */
export interface VisibleRows {
  first: number
  last: number
}

export interface CellEvent extends CellContext {
  value: any
}

/** Event names and arguments. Use grid.on('change', …) or the onChange option */
export interface GridEvents {
  /** Values changed */
  change: [changes: Change[], source: ChangeSource]
  /** Values failed validation after a change */
  invalid: [cells: InvalidCell[], source: ChangeSource]
  /** Rows were added or removed */
  rowsChange: [change: RowsChange]
  /** Rows were moved */
  rowsMove: [move: RowsMove]
  /** Hidden rows changed. Receives all of them as source row numbers */
  hiddenRowsChange: [sourceRows: number[]]
  /** Checked rows changed. Receives all of them as source row numbers */
  checkedRowsChange: [sourceRows: number[]]
  /** A row height changed. null means back to the default */
  rowResize: [sourceRow: number, height: number | null]
  /** Columns were added or removed. Use getColumns for the current ones */
  fieldsChange: [change: FieldChange]
  /** Order, visibility, width, freezing, look, type or title of columns changed */
  columnsChange: [state: ColumnState]
  /** Merged cells changed. Receives all of them */
  mergesChange: [merges: Range[], source: ChangeSource]
  /** Formats or comments changed */
  formatChange: [cells: FormattedCell[], source: ChangeSource]
  /** The selection changed */
  select: [ranges: Range[]]
  /** Sorting changed */
  sort: [sort: Sort[]]
  /** Filters changed */
  filter: [filters: [Key, Filter][]]
  /** Undo or redo may have become available or unavailable */
  history: [state: { canUndo: boolean; canRedo: boolean }]
  /** Editing started */
  editStart: [cell: CellEvent]
  /** Editing ended. value is the value after editing */
  editEnd: [cell: CellEvent, committed: boolean]
  /** A cell was clicked */
  cellClick: [cell: CellEvent, event: MouseEvent]
  /** A cell was double-clicked */
  cellDoubleClick: [cell: CellEvent, event: MouseEvent]
  /** A column header was clicked */
  headerClick: [key: Key, event: MouseEvent]
  /** Cells were copied or cut */
  copy: [data: string[][], range: Range, cut: boolean]
  /** Cells were pasted */
  paste: [data: string[][], range: Range]
  /** The visible rows changed. Useful for loading more */
  visibleRowsChange: [rows: VisibleRows]
  /** Rows were expanded or collapsed. Receives the ids of all closed rows */
  collapse: [ids: unknown[]]
  /** dataSource failed to load. The grid retries up to 3 times */
  loadError: [error: unknown, range: { start: number; end: number }]
  /** The grouping columns changed */
  group: [keys: Key[]]
  /** Details were opened or closed. Receives all open rows as source row numbers */
  detail: [sourceRows: number[]]
  /** The page or page size changed */
  page: [state: PageState]
  /** The grid received focus */
  focus: []
  /** The grid lost focus */
  blur: []
}

type EventOptions = { [K in keyof GridEvents as `on${Capitalize<K>}`]?: (...args: GridEvents[K]) => void }

export interface GridOptions extends EventOptions {
  /** Rows, as objects or arrays. The array you pass is not modified */
  data?: Row[]
  /** Column settings. Made from the data if left out: nested objects are spread over several columns, and lists of objects go into the detail */
  columns?: Column[]
  /** Column headers */
  colHeaders?: boolean
  /** Row numbers. A function can return other text */
  rowHeaders?: boolean | ((row: { row: number; sourceRow: number; rowData: any }) => string)
  /** Width of the row numbers */
  rowHeaderWidth?: number
  /** Checkboxes for choosing rows, next to the row numbers */
  rowCheck?: boolean
  /** Grows rows to fit wrapped text and line breaks. On by default. Heights set by hand take priority */
  autoRowHeight?: boolean
  /** Row height in pixels. With autoRowHeight, the smallest height. Defaults to 28 */
  rowHeight?: number
  /** Width of columns without their own. 'auto', the default, fits each column to its header and values */
  colWidth?: number | 'auto'
  /** Height of one header line. Defaults to 30, or more if headerStyle has larger text */
  headerHeight?: number
  /** Lines between cells. false hides them, and 'horizontal' or 'vertical' keeps only one direction */
  gridLines?: boolean | 'horizontal' | 'vertical' | GridLines
  /** Background color for every other row. true uses --rg-stripe */
  stripes?: boolean | string
  /** Look of the column headers */
  headerStyle?: HeaderStyle
  /** Space in pixels between the text and the edges of cells. A number sets the left and right. y adds to the height of rows */
  cellPadding?: number | { x?: number; y?: number }
  /** Currency offered first in the toolbar, such as 'EUR'. Defaults to the one that fits the language */
  currency?: string
  /** Fills spare width with the last column or with all columns */
  stretchCols?: 'last' | 'all'
  /** Number of rows frozen at the top */
  fixedRows?: number
  /** Number of columns frozen at the left */
  fixedCols?: number
  /** Number of rows frozen at the bottom */
  fixedRowsBottom?: number
  /** Number of columns frozen at the right */
  fixedColsEnd?: number
  /** Blocks all editing by the user */
  readOnly?: boolean
  /** Context menu. A function receives the built-in items, and returns the ones to show */
  contextMenu?: boolean | ((items: (MenuItem | null)[], cell: CellEvent | null) => (MenuItem | null)[])
  /** Sort and filter menu in the column headers. A function works as in contextMenu */
  columnMenu?: boolean | ((items: (MenuItem | null)[], key: Key) => (MenuItem | null)[])
  /** Formatting by the user, from the toolbar, the context menu and with Ctrl+B / I / U */
  allowFormat?: boolean
  /** Comments by the user, from the context menu and with Ctrl+Alt+M */
  allowComment?: boolean
  /** Formats and comments to start with. Applied again on every setData */
  formats?: FormattedCell[]
  /** Adding rows, including the ones added by a paste */
  allowInsertRow?: boolean
  /** Removing rows */
  allowRemoveRow?: boolean
  /** Adding columns */
  allowInsertColumn?: boolean
  /** Removing columns. Users can never remove read-only columns */
  allowRemoveColumn?: boolean
  /** Renaming columns. Users can never rename read-only columns */
  allowRenameColumn?: boolean
  /** Changing the type of columns by the user, from the toolbar and the menus. An array chooses the types to offer, and a function decides for each column. Users can never change read-only, calculated and password columns, or ones with their own renderer or editor. Off with remoteData and dataSource */
  allowColumnType?: boolean | ColumnType[] | ((key: Key) => boolean | ColumnType[])
  /** Merged cells to start with, as source row numbers and column positions. Applied again on every setData */
  merges?: Range[]
  /** Merging by the user, from the toolbar, the context menu and with Ctrl+M */
  allowMerge?: boolean
  /** What Enter does on a selected cell. 'move' goes down, as in Excel */
  enterKey?: 'edit' | 'move'
  /** Moving, hiding and freezing columns by the user */
  allowColumnLayout?: boolean
  /** Opens the search box with Ctrl+F. The browser's own search cannot find rows that are off screen */
  search?: boolean
  /** Colors. 'auto' follows the device */
  theme?: 'light' | 'dark' | 'auto'
  /** Language of the interface and numbers. 'auto' uses the lang of the page, then the browser's language. English is built in, and registerLocales adds the others */
  locale?: 'auto' | 'en' | (string & {})
  /** Replaces parts of the interface text */
  labels?: Partial<Labels>
  /** Makes the object for a new row */
  createRow?: () => Row
  /** Makes the settings for a new column. A unique key is added if left out */
  createColumn?: () => Column
  /** Settings for each cell */
  cells?: (ctx: CellContext) => CellMeta | undefined
  /** Moving, hiding and freezing rows by the user */
  allowRowLayout?: boolean
  /** Moving cells by dragging the edge of the selection. Ctrl copies instead */
  allowMoveCells?: boolean
  /** Autofill handle. 'vertical' or 'horizontal' limits the direction */
  fillHandle?: boolean | 'vertical' | 'horizontal'
  /** Shows copy, paste and autofill buttons next to a selection made by touch */
  touchBar?: boolean
  /** What can be selected: one cell, one range, or several ranges with Ctrl */
  selectionMode?: 'single' | 'range' | 'multiple'
  /** Clears the selection on a click outside the grid */
  outsideClickDeselects?: boolean
  /** Number of empty rows always kept at the end */
  minSpareRows?: number
  /** Smallest number of rows */
  minRows?: number
  /** Largest number of rows */
  maxRows?: number
  /** Largest number of columns */
  maxCols?: number
  /** Covers the grid with a loading message. A string replaces the message */
  loading?: boolean | string
  /** Message for an empty grid. false hides it */
  emptyText?: string | false
  /** Shows rows as an expandable tree. Merging and moving rows are off while it is used */
  tree?: TreeOptions
  /** Groups rows by these columns, with a count and subtotals (for columns with summary). Each key adds a level */
  groupBy?: Key[]
  /** Adds a subtotal row at the end of each group */
  groupFooter?: boolean
  /** Starts with groups closed */
  groupCollapsed?: boolean
  /** Loads rows from a server while scrolling, in place of data. Sorting and filtering are done by the server. Adding and removing rows, merging, grouping, trees, pages and formulas are off */
  dataSource?: DataSource
  /** Property that identifies a row, used by syncRows */
  rowId?: Key
  /** Briefly highlights cells changed by syncRows */
  flashChanges?: boolean
  /** Changing groups and totals by the user, from the column menu and side panel */
  allowGrouping?: boolean
  /** Opens a detail area below a row. Merged cells look unmerged while one is open. Cannot be combined with tree. false keeps lists in cells when columns are left out */
  detail?: DetailOptions | false
  /** Panel on the right for columns, grouping and filters. A name opens it from the start */
  sidePanel?: boolean | 'columns' | 'filters'
  /** Bar at the bottom with the row count and totals of the selection. An array chooses the items and their order */
  statusBar?: boolean | StatusItem[]
  /** Row of buttons for undo, formatting and merging, above the grid. An array chooses the buttons and their order, with null as a divider. Not shown with readOnly, or in a grid lower than 240 pixels */
  toolbar?: boolean | (ToolbarItem | null)[]
  /** Box above the grid that shows the whole content or formula of the selected cell, and edits it. Not shown in a grid lower than 240 pixels */
  formulaBar?: boolean
  /** Name of the grid for screen readers */
  ariaLabel?: string
  /** Lets users fold header groups down to their first column */
  foldGroups?: boolean
  /** Calculates text starting with =. References are A1 style, with source row numbers and columns from the left */
  formulas?: boolean
  /** Splits rows into pages. Merging and moving rows are off while it is used */
  pagination?: boolean | PaginationOptions
  /** Leaves sorting, filtering and paging to the server. Listen to onSort, onFilter and onPage, and call setData */
  remoteData?: boolean
  /** Number of empty rows to start with when there is no data */
  initialRows?: number
  /** Sorting, filters, column layout and selection to start with. Later changes have no effect (use setState) */
  initialState?: GridState
  /** false rejects values that fail validation. By default they are accepted and marked */
  allowInvalid?: boolean

  // Called just before the action, which returning false cancels
  /** Before values change. newValue can also be replaced */
  beforeChange?: (changes: Change[], source: ChangeSource) => boolean | void
  /** Before the user sorts */
  beforeSort?: (sort: Sort[]) => boolean | void
  /** Before the user filters */
  beforeFilter?: (key: Key, filter: Filter | null) => boolean | void
  /** Before the grid handles a key */
  beforeKeyDown?: (event: KeyboardEvent) => boolean | void
  /** Before editing starts */
  beforeEdit?: (ctx: CellContext) => boolean | void
  /** Before copying. Return another table to copy that instead */
  beforeCopy?: (data: string[][], range: Range) => string[][] | false | void
  /** Before pasting. Return another table to paste that instead */
  beforePaste?: (data: string[][], range: Range) => string[][] | false | void
  /** Before rows are removed */
  beforeRowsRemove?: (sourceRows: number[], source: ChangeSource) => boolean | void
  /** Before rows are moved. to is the first position afterwards */
  beforeRowsMove?: (from: number, count: number, to: number) => boolean | void
  /** Before columns are removed */
  beforeColumnsRemove?: (keys: Key[], source: ChangeSource) => boolean | void
}
