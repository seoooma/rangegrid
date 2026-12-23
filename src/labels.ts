const ja = {
  copy: 'コピー', cut: '切り取り', undo: '元に戻す', redo: 'やり直す', clear: '値を消去',
  insertAbove: '上に行を挿入', insertBelow: '下に行を挿入', removeRows: '行を削除',
  insertLeft: '左に列を挿入', insertRight: '右に列を挿入', removeCols: '列を削除', rename: '列名を変更', newColumn: '新しい列',
  hide: 'この列を隠す', showHidden: '隠した列をすべて表示', freeze: 'この列まで固定', unfreeze: '列の固定を解除',
  thenAsc: '次の条件に昇順を追加', thenDesc: '次の条件に降順を追加', summary: '集計',
  find: '表の中を検索', findPrev: '前へ', findNext: '次へ', close: '閉じる',
  merge: 'セルを結合', unmerge: '結合を解除',
  sortAsc: '昇順で並べ替え', sortDesc: '降順で並べ替え', sortNone: '並べ替えを解除',
  search: '値を検索', all: 'すべて選択', blank: '（空白）', apply: '適用', clearFilter: '絞り込みを解除',
  more: (n: number) => `ほか ${n.toLocaleString()} 件は検索で表示`,
  columnMenu: '並べ替えと絞り込み', invalid: '入力値が正しくありません', cell: 'セル',
}
const en: typeof ja = {
  copy: 'Copy', cut: 'Cut', undo: 'Undo', redo: 'Redo', clear: 'Clear values',
  insertAbove: 'Insert row above', insertBelow: 'Insert row below', removeRows: 'Remove rows',
  insertLeft: 'Insert column left', insertRight: 'Insert column right', removeCols: 'Remove columns', rename: 'Rename column', newColumn: 'New column',
  hide: 'Hide column', showHidden: 'Show hidden columns', freeze: 'Freeze up to this column', unfreeze: 'Unfreeze columns',
  thenAsc: 'Then sort ascending', thenDesc: 'Then sort descending', summary: 'Total',
  find: 'Find in table', findPrev: 'Previous', findNext: 'Next', close: 'Close',
  merge: 'Merge cells', unmerge: 'Unmerge cells',
  sortAsc: 'Sort ascending', sortDesc: 'Sort descending', sortNone: 'Clear sort',
  search: 'Search values', all: 'Select all', blank: '(blank)', apply: 'Apply', clearFilter: 'Clear filter',
  more: (n: number) => `${n.toLocaleString()} more, search to show`,
  columnMenu: 'Sort and filter', invalid: 'Invalid value', cell: 'Cell',
}
export type Labels = typeof ja
export const labels = { ja, en }
