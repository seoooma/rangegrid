export const en = {
  paste: 'Paste', autofill: 'Autofill', moreActions: 'More actions',
  pasteFailed: 'Could not read the clipboard. Allow pasting in the browser and try again',
  copy: 'Copy', cut: 'Cut', undo: 'Undo', redo: 'Redo', clear: 'Clear values',
  insertAbove: 'Insert row above', insertBelow: 'Insert row below', removeRows: 'Remove rows',
  insertLeft: 'Insert column left', insertRight: 'Insert column right', removeCols: 'Remove columns', rename: 'Rename column', newColumn: 'New column',
  hide: 'Hide column', showHidden: 'Show hidden columns', freeze: 'Freeze up to this column', unfreeze: 'Unfreeze columns',
  empty: 'No data', noMatch: 'No matching rows', pager: 'Pagination', page: 'Page', perPage: 'Rows per page', rowsPerPage: ' rows', firstPage: 'First page', prevPage: 'Previous page', nextPage: 'Next page', lastPage: 'Last page',
  expand: 'Expand', collapse: 'Collapse', addChild: 'Add child row', expandAll: 'Expand all', collapseAll: 'Collapse all',
  copyWithTitles: 'Copy with headers',
  groupBy: 'Group by this column', ungroup: 'Ungroup', subtotal: 'subtotal', pending: 'Loading', loadFailed: 'Could not load', copyPending: 'Some rows are still loading. Copy again when they are ready', copyReady: 'Rows are ready. Copy again', notLoaded: 'Cannot export while some rows are not loaded', copyTooMany: 'Too many rows are not loaded yet. Select a smaller range', aggregate: 'Aggregate',
  panelColumns: 'Columns', panelFilters: 'Filters', findColumn: 'Find a column', allColumns: 'All columns', moveUp: 'move up', moveDown: 'move down', groups: 'Group by', addGroup: 'Choose a column', filtered: 'filtered', checked: 'Checked rows',
  rowsOf: (total: string, shown?: string) => (shown === undefined ? `${total} rows` : `${shown} of ${total} rows`),
  table: 'Table', rowAt: (n: string) => `row ${n}`, areaOf: (rows: string, cols: string) => `${rows} rows by ${cols} columns selected`, readOnly: 'read-only', commented: 'has a comment', opened: 'expanded', closed: 'collapsed',
  copied: (cells: string) => `${cells} cells copied`, sortedBy: (cols: string) => (cols ? `Sorted by ${cols}` : 'Sort cleared'), asc: 'ascending', desc: 'descending',
  sums: { sum: 'Sum', avg: 'Average', min: 'Min', max: 'Max', count: 'Count' },
  hideRows: 'Hide rows', showRows: 'Show hidden rows', freezeRows: 'Freeze up to this row', unfreezeRows: 'Unfreeze rows', checkAll: 'Select all rows',
  thenAsc: 'Then sort ascending', thenDesc: 'Then sort descending', summary: 'Total',
  find: 'Find in table', findPrev: 'Previous', findNext: 'Next', close: 'Close',
  comment: 'Add comment', editComment: 'Edit comment', removeComment: 'Remove comment', save: 'Save', loading: 'Loading…',
  format: 'Format', bold: 'Bold', italic: 'Italic', underline: 'Underline', fontSize: 'Font size', align: 'Alignment', left: 'Left', center: 'Center', right: 'Right',
  top: 'Top', middle: 'Middle', bottom: 'Bottom', color: 'Text color', background: 'Fill color', none: 'None',
  border: 'Borders', borderOuter: 'Outline', borderAll: 'All borders', borderBottom: 'Bottom', clearFormat: 'Clear format',
  lockCells: 'Read-only', required: 'Required', condition: 'Condition',
  colors: { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple', gray: 'Gray' },
  ops: { empty: 'Is empty', notEmpty: 'Is not empty', eq: 'Equals', neq: 'Does not equal', contains: 'Contains', notContains: 'Does not contain', startsWith: 'Starts with', endsWith: 'Ends with', gt: 'Greater than', gte: 'At least', lt: 'Less than', lte: 'At most', between: 'Between' },
  merge: 'Merge cells', unmerge: 'Unmerge cells',
  sortAsc: 'Sort ascending', sortDesc: 'Sort descending', sortNone: 'Clear sort',
  search: 'Search values', all: 'Select all', blank: '(blank)', apply: 'Apply', clearFilter: 'Clear filter',
  more: (n: string) => `${n} more, search to show`,
  columnMenu: 'Sort and filter', invalid: 'Invalid value', cell: 'Cell',
  numberFormat: 'Number format', automatic: 'Automatic', numeric: 'Number', currency: 'Currency', percent: 'Percent', date: 'Date', time: 'Time', dateTime: 'Date and time', comma: 'Thousands separator', decimalLess: 'Fewer decimals', decimalMore: 'More decimals',
  borderTop: 'Top', borderLeft: 'Left', borderRight: 'Right', borderInside: 'Inside', lineStyle: 'Line style', lineColor: 'Line color', lines: { thin: 'Thin', medium: 'Medium', thick: 'Thick', dashed: 'Dashed', dotted: 'Dotted', double: 'Double' },
  fitColumn: 'Fit column to content', fitRow: 'Fit row to content',
  visuals: 'Conditional formatting', heatmap: 'Heatmap', bar: 'Data bars', icons: 'Icons', iconSets: { arrows: 'Arrows', triangles: 'Triangles', lights: 'Traffic lights', marks: 'Symbols' }, reverse: 'Reverse order',
  columnType: 'Column type', editChoices: 'Edit choices', choicesHint: 'One choice per line', types: { text: 'Text', checkbox: 'Checkbox', select: 'Dropdown', multiselect: 'Multiple choice', link: 'Link', password: 'Password', sparkline: 'Sparkline', json: 'JSON' },
  typeMisfits: (n: string) => `${n} values do not fit this type. They are kept and marked`, typeRefused: (n: string) => `Not changed, because ${n} values do not fit this type`,
  toolbar: 'Toolbar', formulaBar: 'Cell content', confirm: 'Enter', cancel: 'Cancel',
}
export type Labels = typeof en

/** Interface text, and how numbers are written in the language */
export interface Language {
  tag: string
  /** Decimal separator. ',' in languages that write '1.234,5' */
  decimal: string
  t: Labels & { number: (n: number, options?: Intl.NumberFormatOptions) => string }
}

const registry = new Map<string, Labels>([['en', en]])

/** Makes more languages available to the locale option, keyed by language tag. */
export function registerLocales(texts: Record<string, Labels>): void {
  for (const [tag, text] of Object.entries(texts)) registry.set(tag.toLowerCase(), text)
}

const canonical = (tag: string): string | undefined => {
  try {
    return Intl.getCanonicalLocales(tag)[0]
  } catch {
    return undefined
  }
}

/** 'auto' follows the lang of the page, or else the language of the browser */
function resolveTag(locale: string): string {
  if (locale !== 'auto') return canonical(locale) ?? 'en'
  return canonical(document.documentElement.lang) ?? canonical(navigator.language ?? '') ?? 'en'
}

/** Finds the closest entry within the same language. zh-HK becomes zh-TW (traditional), and pt becomes pt-BR */
function findLabels(tag: string): Labels {
  const exact = registry.get(tag.toLowerCase())
  if (exact) return exact
  const { language, script } = new Intl.Locale(tag).maximize()
  const near = [...registry].filter(([k]) => new Intl.Locale(k).language === language)
  return (near.find(([k]) => new Intl.Locale(k).maximize().script === script) ?? near[0])?.[1] ?? en
}

export function languageOf(locale: string, own?: Partial<Labels>): Language {
  const tag = resolveTag(locale)
  const decimal = new Intl.NumberFormat(tag).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.'
  return { tag, decimal, t: { ...findLabels(tag), ...own, number: (n, options) => n.toLocaleString(tag, options) } }
}
