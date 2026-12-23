const ja = {
  copy: 'コピー', cut: '切り取り', undo: '元に戻す', redo: 'やり直す', clear: '値を消去',
  insertAbove: '上に行を挿入', insertBelow: '下に行を挿入', removeRows: '行を削除',
  insertLeft: '左に列を挿入', insertRight: '右に列を挿入', removeCols: '列を削除', rename: '列名を変更', newColumn: '新しい列',
  hide: 'この列を隠す', showHidden: '隠した列をすべて表示', freeze: 'この列まで固定', unfreeze: '列の固定を解除',
  empty: 'データがありません', noMatch: '条件に合う行がありません', pager: 'ページ送り', page: 'ページ', perPage: '1ページの行数', rowsPerPage: '行', firstPage: '最初のページ', prevPage: '前のページ', nextPage: '次のページ', lastPage: '最後のページ',
  expand: '開く', collapse: 'たたむ', addChild: '子の行を追加', expandAll: 'すべて開く', collapseAll: 'すべてたたむ',
  copyWithTitles: '列名ごとコピー',
  groupBy: 'この列でグループ化', ungroup: 'グループ化を解除', subtotal: '小計', pending: '読み込み中', loadFailed: '読み込めませんでした', copyPending: 'まだ届いていない行があります。読み込みが終わったら、もう一度コピーしてください', copyReady: '読み込みました。もう一度コピーしてください', notLoaded: 'まだ届いていない行があるため、書き出せません', copyTooMany: '届いていない行が多いため、コピーできません。範囲を狭めてください', aggregate: '集計方法',
  panelColumns: '列', panelFilters: '絞り込み', findColumn: '列を検索', allColumns: 'すべての列', moveUp: '上へ', moveDown: '下へ', groups: 'グループ化', addGroup: '列を選んで追加', filtered: '絞り込み中', checked: '選択した行',
  rowsOf: (total: string, shown?: string) => (shown === undefined ? `${total} 行` : `${total} 行中 ${shown} 行`),
  table: '表', rowAt: (n: string) => `${n}行目`, areaOf: (rows: string, cols: string) => `${rows}行 ${cols}列を選択`, readOnly: '編集できません', commented: 'コメントあり', opened: '開いています', closed: '閉じています',
  copied: (cells: string) => `${cells}セルをコピーしました`, sortedBy: (cols: string) => (cols ? `${cols}で並べ替えました` : '並べ替えを解除しました'), asc: '昇順', desc: '降順',
  sums: { sum: '合計', avg: '平均', min: '最小', max: '最大', count: '件数' },
  hideRows: '行を隠す', showRows: '隠した行をすべて表示', freezeRows: 'この行まで固定', unfreezeRows: '行の固定を解除', checkAll: 'すべての行を選ぶ',
  thenAsc: '次の条件に昇順を追加', thenDesc: '次の条件に降順を追加', summary: '集計',
  find: '表の中を検索', findPrev: '前へ', findNext: '次へ', close: '閉じる',
  comment: 'コメントを追加', editComment: 'コメントを編集', removeComment: 'コメントを削除', save: '保存', loading: '読み込み中…',
  format: '書式', bold: '太字', italic: '斜体', underline: '下線', align: '配置', left: '左揃え', center: '中央揃え', right: '右揃え',
  top: '上揃え', middle: '上下中央', bottom: '下揃え', color: '文字の色', background: '背景の色', none: 'なし',
  border: '罫線', borderOuter: '外枠', borderAll: '格子', borderBottom: '下線だけ', clearFormat: '書式をクリア',
  lockCells: '編集を禁止', required: '入力してください', condition: '条件',
  colors: { red: '赤', orange: 'オレンジ', yellow: '黄', green: '緑', blue: '青', purple: '紫', gray: '灰' },
  ops: { empty: '空白', notEmpty: '空白でない', eq: '等しい', neq: '等しくない', contains: '含む', notContains: '含まない', startsWith: 'で始まる', endsWith: 'で終わる', gt: 'より大きい', gte: '以上', lt: 'より小さい', lte: '以下', between: '範囲内' },
  merge: 'セルを結合', unmerge: '結合を解除',
  sortAsc: '昇順で並べ替え', sortDesc: '降順で並べ替え', sortNone: '並べ替えを解除',
  search: '値を検索', all: 'すべて選択', blank: '（空白）', apply: '適用', clearFilter: '絞り込みを解除',
  more: (n: string) => `ほか ${n} 件は検索で表示`,
  columnMenu: '並べ替えと絞り込み', invalid: '入力値が正しくありません', cell: 'セル',
}
const en: typeof ja = {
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
  format: 'Format', bold: 'Bold', italic: 'Italic', underline: 'Underline', align: 'Alignment', left: 'Left', center: 'Center', right: 'Right',
  top: 'Top', middle: 'Middle', bottom: 'Bottom', color: 'Text color', background: 'Fill color', none: 'None',
  border: 'Borders', borderOuter: 'Outline', borderAll: 'All borders', borderBottom: 'Bottom only', clearFormat: 'Clear format',
  lockCells: 'Read-only', required: 'Required', condition: 'Condition',
  colors: { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple', gray: 'Gray' },
  ops: { empty: 'Is empty', notEmpty: 'Is not empty', eq: 'Equals', neq: 'Does not equal', contains: 'Contains', notContains: 'Does not contain', startsWith: 'Starts with', endsWith: 'Ends with', gt: 'Greater than', gte: 'At least', lt: 'Less than', lte: 'At most', between: 'Between' },
  merge: 'Merge cells', unmerge: 'Unmerge cells',
  sortAsc: 'Sort ascending', sortDesc: 'Sort descending', sortNone: 'Clear sort',
  search: 'Search values', all: 'Select all', blank: '(blank)', apply: 'Apply', clearFilter: 'Clear filter',
  more: (n: string) => `${n} more, search to show`,
  columnMenu: 'Sort and filter', invalid: 'Invalid value', cell: 'Cell',
}
export type Labels = typeof ja
export const labels = { ja, en }

/** 画面の文字と、その言語での数の書き方 */
export interface Language {
  tag: string
  /** 小数点。'1.234,5' と書く言語では ',' */
  decimal: string
  t: Labels & { number: (n: number, options?: Intl.NumberFormatOptions) => string }
}

const registry = new Map<string, Labels>([['en', en], ['ja', ja]])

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

/** 'auto' はページの lang、なければブラウザの言語に合わせる */
function resolveTag(locale: string): string {
  if (locale !== 'auto') return canonical(locale) ?? 'en'
  return canonical(document.documentElement.lang) ?? canonical(navigator.language ?? '') ?? 'en'
}

/** 同じ言語の中で最も近いものを探す。zh-HK は繁体字の zh-TW、pt は pt-BR になる */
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
