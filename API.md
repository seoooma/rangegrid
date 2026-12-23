# API

行番号は 2 種類あります。`row` は画面上の順（並べ替え・絞り込み後）、`sourceRow` は元データの順です。どちらも 0 から数えます。
列は `key`（行オブジェクトのキー、行が配列なら位置）で指定します。`'address.city'` と書くと入れ子の中を指します。範囲は `{ top, left, bottom, right }` で、両端を含みます。

## 初期値

```ts
import { Grid } from 'rangegrid'

const saved = localStorage.getItem('orders-view')

const grid = new Grid(element, {
  data: rows,             // 渡した配列は書き換えない
  initialRows: 10,        // data が空のとき、最初に並べる空行の数
  columns: [
    { key: 'name', title: '品名' },
    { key: 'qty', title: '数量', type: 'numeric', defaultValue: 1 },       // 追加した行に入る値
    { key: 'id', title: 'ID', defaultValue: () => crypto.randomUUID() },   // 行ごとに作る
  ],
  // 並べ替え、絞り込み、列の順番・幅・非表示、選択
  initialState: saved ? JSON.parse(saved) : { sort: [{ key: 'name', order: 'asc' }] },
})

// 利用者が変えた見た目を保存する
const save = () => localStorage.setItem('orders-view', JSON.stringify(grid.getState()))
grid.on('columnsChange', save)
grid.on('sort', save)
grid.on('filter', save)
```

## イベント

`grid.on(名前, 関数)` で受け取り、返り値を呼ぶと解除します。`once` は 1 回だけです。
`onChange` のように、先頭に `on` を付けてオプション（React では props）に書いても同じです。
生成中（`new Grid` の中）は発火しません。

| 名前 | 発火するとき | 引数 |
|---|---|---|
| `change` | 値が変わった | `changes, source` |
| `invalid` | 変更後の値が検証に通らなかった | `cells, source` |
| `rowsChange` | 行が増減した | `{ type, sourceRows, source }` |
| `fieldsChange` | 列が増減した | `{ type, key, source }` |
| `columnsChange` | 列の順番、表示、幅、固定、見出しが変わった | `state` |
| `mergesChange` | 結合が変わった | `merges, source` |
| `formatChange` | 書式かコメントが変わった | `cells, source` |
| `rowsMove` | 行を移動した | `{ from, count, to, source }` |
| `hiddenRowsChange` / `checkedRowsChange` | 隠した行 / チェックした行が変わった | `sourceRows` |
| `rowResize` | 行の高さを変えた | `sourceRow, height` |
| `collapse` | 親子の行かグループを開け閉めした | `ids`（閉じている行） |
| `group` | まとめる列が変わった | `keys` |
| `detail` | 明細を開け閉めした | `sourceRows`（開いている行） |
| `loadError` | `dataSource` の読み込みに失敗した | `error, { start, end }` |
| `page` | ページか 1 ページの行数が変わった | `{ page, pageCount, pageSize, total }` |
| `select` | 選択が変わった | `ranges` |
| `sort` / `filter` | 並べ替え / 絞り込みが変わった | `sort` / `filters` |
| `history` | 履歴が変わった | `{ canUndo, canRedo }` |
| `editStart` | 編集が始まった | `cell` |
| `editEnd` | 編集が終わった | `cell, committed` |
| `cellClick` / `cellDoubleClick` | セルを押した | `cell, event` |
| `headerClick` | 列見出しを押した | `key, event` |
| `copy` | コピー、切り取り | `data, range, cut` |
| `paste` | 貼り付け | `data, range` |
| `visibleRowsChange` | 見えている行が変わった | `{ first, last }` |
| `focus` / `blur` | フォーカスが入った / 外れた | なし |

`source` は `edit` `paste` `cut` `clear` `fill` `merge` `move` `auto`（空き行の自動追加） `undo` `redo` `api` のどれかです。メソッドによる変更は `api` になります。

### 直前に止める

オプションに書き、`false` を返すと取り消します。

| 名前 | できること |
|---|---|
| `beforeChange(changes, source)` | `changes[i].newValue` を書き換えられる |
| `beforeEdit(cell)` | 編集を始めさせない |
| `beforeCopy(data, range)` / `beforePaste(data, range)` | 別の 2 次元配列を返すと差し替わる |
| `beforeSort(sort)` / `beforeFilter(key, filter)` | 画面からの並べ替え、絞り込みを止める |
| `beforeKeyDown(event)` | キー操作を止める、置き換える |
| `beforeRowsMove(from, count, to)` | 行の移動を止める |
| `beforeRowsRemove(sourceRows, source)` / `beforeColumnsRemove(keys, source)` | 削除を止める |

## 値の取得

| メソッド | 返すもの |
|---|---|
| `getData()` | 元データの順の全行 |
| `getRow(row)` / `getValue(row, key)` | 1 行 / 1 セルの値 |
| `getRawValue(row, key)` | 計算する前の値（数式のセルなら `'=A1*2'`） |
| `getText(row, key)` | 画面に出る文字列 |
| `getRange(range?)` | 範囲の値。省略すると選択範囲 |
| `getColumnValues(key)` | 1 列分の値 |
| `getSelection()` / `getActiveCell()` / `getSelectedRows()` | 選択範囲 / 入力を受けるセル / 選択に含まれる行 |
| `getChanges()` / `isDirty` | 読み込み後に追加、更新、削除した行 / 変更の有無 |
| `validate()` / `getError(row, key)` | 正しくないセルの一覧 / 1 セルのエラー文 |
| `getFormat(row, key)` / `getFormats()` | 1 セルの書式 / 書式のある全セル（`formats` にそのまま渡せる） |
| `getHiddenRows()` / `getCheckedRows()` / `getPage()` | 隠した行 / チェックした行 / ページの状態 |
| `getRowOrder()` / `getSourceCell(sourceRow, key)` | 画面の順の行番号（全ページ分） / 見えていない行も含めた 1 セル |
| `getCellRect(row, key)` | セルの画面上の位置。自前の吹き出しなどに使う |
| `getGroupBy()` / `getGroup(row)` | まとめている列 / グループの見出しの行なら、その内容 |
| `getSelectionStats()` | 選択範囲の件数、合計、平均、最小、最大 |
| `isRowLoaded(row)` | `dataSource` の行が届いているか |
| `getSort()` / `getFilters()` / `getMerges()` / `getColumns()` | 現在の状態 |
| `getState()` / `getColumnState()` | 保存用の状態 |
| `getVisibleRows()` / `rowCount` / `colCount` / `isEditing` / `canUndo` / `canRedo` | 現在の状態 |
| `toSourceRow(row)` / `toVisualRow(sourceRow)` | 行番号の変換 |
| `toCsv({ separator, headers, sanitize })` | 画面と同じ並びの CSV。`sanitize: true` は、Excel で数式として動く文字を無害にする |

変更された行だけをサーバーへ送る例:

```ts
const { added, updated, removed } = grid.getChanges()
await fetch('/api/orders', { method: 'POST', body: JSON.stringify({ added, updated, removed }) })
grid.markSaved()   // ここを次の差分の起点にする
```

## 値と状態の変更

| メソッド | すること |
|---|---|
| `setData(rows)` | データを入れ替える（選択、履歴、差分は消える） |
| `appendData(rows)` | 末尾に読み足す（履歴にも差分にも入らない） |
| `setValue(row, key, value)` / `setValues([...])` / `setRange(row, col, values)` | 値を入れる。読み取り専用のセルにも入る |
| `batch(() => { ... })` | 中の変更を「元に戻す」1 回分にまとめる |
| `insertRows(row?, rows?)` / `removeRows(row, count?)` | 行の増減 |
| `insertColumns(at?, count?)` / `removeColumns(at, count?)` / `renameColumn(key, title)` | 列の増減と改名 |
| `moveColumns(from, count, to)` / `hideColumns(keys)` / `showColumns(keys?)` / `freezeColumns(count)` | 列の見た目 |
| `moveRows(from, count, to)` / `hideRows(rows)` / `showRows(sourceRows?)` / `freezeRows(count)` | 行の移動、非表示、固定 |
| `setColumnWidth(key, width)` / `setRowHeight(row, height)` / `fitColumns(keys?)` | 大きさ |
| `setCheckedRows(sourceRows)` | 行のチェック |
| `setFormat(format, ranges?)` / `clearFormat(ranges?)` / `setBorder(kind, css?, ranges?)` / `openComment()` | 書式、罫線、コメント |
| `moveCells(range, row, col, copy?)` | 範囲ごと別の場所へ移す |
| `toggleRow(row, open?)` / `expandAll()` / `collapseAll()` / `toggleGroup(path, fold?)` | 親子の行と見出しグループの開閉 |
| `setGroupBy(keys)` / `setSummary(key, kind)` | まとめる列 / 集計方法 |
| `toggleDetail(row, open?)` / `openPanel(name)` | 明細 / サイドパネルの開閉 |
| `syncRows({ upsert, remove })` / `flushSync()` / `stream(source)` | 届いたデータの反映 |
| `reloadRows()` / `loadRows(first, last)` | `dataSource` の取り直し / 見えていない行の先読み |
| `setPage(page)` / `setPageSize(size)` / `setLoading(loading)` | ページと読み込み中の表示 |
| `merge(range)` / `unmerge(range)` / `toggleMerge()` | 結合 |
| `setSort(sort)` / `setFilter(key, filter)` / `setState(state)` / `setColumnState(state)` | 状態を変える |
| `select(range)` / `selectRows(from, to?)` / `selectColumns(from, to?)` / `deselect()` / `scrollTo(row, col)` / `focus()` | 選択と移動 |
| `startEdit(row?, key?)` / `stopEdit(commit?)` | 編集の開始と終了 |
| `search(query)` / `findNext(dir?)` / `openSearch()` | 検索 |
| `undo()` / `redo()` / `clearHistory()` / `markSaved()` | 履歴と差分 |
| `pasteText(text)` / `updateOptions(options)` / `refresh()` / `destroy()` | その他 |

## 列ごとの拡張

```ts
{
  key: 'rate',
  type: 'numeric',
  formatter: (v) => `${v} 点`,                      // 表示、絞り込み、検索で使う文字列
  parser: (text) => Number(text.replace('点', '')),  // 入力と貼り付けの文字列を値にする
  validator: (v) => Number(v) <= 100 || '100以下にしてください',
  editor: (host, { value, commit, cancel }) => {     // 独自の入力部品
    const input = document.createElement('input')
    input.type = 'range'
    input.value = String(value)
    input.addEventListener('change', () => commit(Number(input.value)))
    host.append(input)
    input.focus()
    return () => {}                                  // 片付けが要るときに使う
  },
}
```

検証に通らない入力は、既定では受け付けて赤く表示します。受け付けないようにするには `allowInvalid: false` を指定します。

## 書式とコメント

```ts
grid.setFormat({ bold: true, background: '#fff1a8' }, { top: 0, left: 0, bottom: 0, right: 3 })
grid.setBorder('outer', '2px solid #333')            // 範囲を省略すると選択範囲
grid.setFormat({ comment: '要確認' }, { top: 2, left: 1, bottom: 2, right: 1 })

const saved = JSON.stringify(grid.getFormats())      // 保存して
new Grid(element, { data, formats: JSON.parse(saved) })   // 次に開いたときに戻す
```

`CellFormat` で指定できるのは `align` `valign` `bold` `italic` `underline` `color` `background` `border` `comment` `readOnly` `className` です。

## 数式

```ts
new Grid(element, {
  formulas: true,
  data: [{ qty: 3, price: 100, sum: '=A1*B1' }, { qty: 2, price: 250, sum: '=A2*B2' }, { qty: null, price: null, sum: '=SUM(C1:C2)' }],
})
```

参照は A1 形式で、行は元データの行番号、列は左からの順です（見出しに A、B、C… が出ます）。`$A$1` と `A:A` も使えます。
使える関数の一覧は `formulaFunctions` で取れます。別のシートへの参照、結果が複数セルに広がる式、名前の定義には対応していません。
行のほかの値から求めるだけなら、列に `compute` を書くほうが簡単です。

```ts
{ key: 'total', title: '金額', type: 'numeric', compute: (row) => row.qty * row.price, summary: 'sum' }
```

## Excel ファイル

使うときだけ読み込めるよう、別の入口に分けています。

```ts
import { download, readXlsx, sheetToOptions, writeXlsx } from 'rangegrid/xlsx'

download(await writeXlsx(grid, { sheetName: '受注' }), 'orders.xlsx')
download(await writeXlsx([{ grid: a, options: { sheetName: '4月' } }, { grid: b, options: { sheetName: '5月' } }]), 'all.xlsx')

const [sheet] = await readXlsx(file, { formulas: true })   // file は input[type=file] などの Blob
grid.updateOptions(sheetToOptions(sheet, { header: true }))   // 1 行目を列名にする
grid.setData(sheetToOptions(sheet, { header: true, columns }).data!)   // 決まった列に、見出しの名前で振り分ける
```

書き出すのは値、型、書式、結合、列幅、固定、数式です。並べ替えや絞り込み、隠した行や列があるときは、画面の内容だけを、数式は計算結果にして書き出します。

## 親子の行

行は平らに並べ、親の id を持たせます。入れ子のデータは `flattenTree(data, 'children')` で平らにできます。

```ts
new Grid(element, {
  tree: { id: 'id', parent: 'parentId', collapsed: true },
  data: [{ id: 1, parentId: null, name: '設計' }, { id: 2, parentId: 1, name: '要件の確認' }],
})
```

Alt+→ と Alt+← で開閉します。親を消すと、子も一緒に消えます。

## グループ化と小計

```ts
new Grid(element, {
  data,
  groupBy: ['area', 'date'],          // 並べた順に段が深くなる
  groupFooter: true,                  // 小計を、各グループの末尾にも出す
  groupCollapsed: true,               // 最初は閉じておく
  columns: [
    { key: 'name', title: '品名' },
    { key: 'area', title: '地域' },
    { key: 'date', title: '売上日', type: 'date', groupText: (v) => String(v ?? '').slice(0, 7) },   // 月ごとにまとめる
    { key: 'amount', title: '金額', type: 'numeric', summary: 'sum' },                               // summary のある列に小計が出る
  ],
})
```

利用者は、列見出しのメニューかサイドパネルからも変えられます。見出しと小計は画面にだけある行で、`toSourceRow` は `-1` を返します。CSV と Excel への書き出しには含まれません。

## 行の明細

```ts
new Grid(element, {
  data, columns,
  detail: {
    height: 160,
    canOpen: (row) => row.lines.length > 0,
    render: (host, { rowData }) => {
      const inner = new Grid(host, { data: rowData.lines })   // 中に別の表も置ける
      return () => inner.destroy()
    },
  },
})
```

## 大量のデータをサーバーから読む

スクロールした所の行だけを取ってきます。

```ts
const grid = new Grid(element, {
  columns,
  dataSource: {
    blockSize: 100,
    getRows: async ({ start, end, sort, filters, signal }) => {
      const res = await fetch('/api/orders', { method: 'POST', body: JSON.stringify({ start, end, sort, filters }), signal })
      return res.json()   // { rows: [...], total: 1000000, summary: { amount: 123456 } }
    },
  },
  onChange: (changes) => save(changes),
  onLoadError: (error) => console.error(error),
})
```

- `total` を省くと、続きがある限り下へ伸びます。`summary` は最下行の集計に出ます。
- 行の追加と削除はサーバーで行い、`grid.reloadRows()` で取り直します。
- 並べ替えや絞り込みをすると取り直すので、編集は `onChange` のたびに保存してください。
- 届いていない行を含む範囲をコピーすると、先に読み込んでから、もう一度コピーするよう知らせます。

## 届いたデータを反映する

```ts
const grid = new Grid(element, { data, columns, rowId: 'id', flashChanges: true })

socket.onmessage = (e) => grid.syncRows({ upsert: JSON.parse(e.data) })   // 渡した項目だけを書き換える
grid.syncRows({ remove: ['A001'] })

import { readNdjson } from 'rangegrid'
await grid.stream(readNdjson(await fetch('/api/logs')))   // 1 行ずつの JSON を、届いた分から足す
```

何度呼んでもまとめて描きます。選択、スクロール、入力中の内容、未保存の編集は残ります。

## サイドパネルとステータスバー

```ts
new Grid(element, { data, columns, sidePanel: 'columns', statusBar: ['rows', 'sum', 'avg'] })
```

`sidePanel: true` なら閉じた状態で付きます。`statusBar: true` ですべての項目を出します。

## サーバー側での並べ替えとページ送り

```ts
const load = async () => {
  grid.setLoading(true)
  const { rows, total } = await fetchOrders({ sort: grid.getSort(), filters: grid.getFilters(), page: grid.getPage().page })
  grid.updateOptions({ pagination: { pageSize: 50, total }, data: rows })
  grid.setLoading(false)
}
const grid = new Grid(element, { columns, remoteData: true, pagination: { pageSize: 50 }, onSort: load, onFilter: load, onPage: load })
load()
```

## そのほかの設定

| 名前 | すること |
|---|---|
| `fixedRows` `fixedCols` `fixedRowsBottom` `fixedColsEnd` | 上下左右の固定 |
| `rowHeaders` `rowHeaderWidth` `rowCheck` | 行番号（関数で文字を変えられる）、行のチェック |
| `autoRowHeight` | `wrap: true` の列と改行に合わせて行を高くする |
| `stretchCols` | 横の余白を `'last'`（最後の列）か `'all'` で埋める |
| `minRows` `maxRows` `maxCols` `minSpareRows` | 行数と列数の下限、上限、末尾に空けておく行 |
| `selectionMode` `fillHandle` `allowMoveCells` `outsideClickDeselects` | 選択まわりの制限 |
| `enterKey: 'move'` | Enter で編集に入らず下へ動く |
| `contextMenu` `columnMenu` | `false` で消す。関数にすると項目を変えられる |
| `cells: (ctx) => ({ readOnly, className, format })` | セルごとの設定 |
| `foldGroups` | 見出しのグループをたためるようにする |
| `ariaLabel` | 表の名前。スクリーンリーダーが読み上げる |
| `emptyText` `loading` `labels` `locale` `theme` | 表示の文字と見た目 |
| `allowFormat` `allowComment` `allowMerge` `allowInsertRow` `allowRemoveRow` `allowRowLayout` など | 利用者にさせない操作を `false` にする |

すべての設定は、型定義の `GridOptions` と `Column` に説明付きで載っています。

色や文字は CSS 変数で変えられます。

```css
.my-grid { --rg-accent: #2e7d32; --rg-head: #eef3ee; --rg-font: 14px/1.4 sans-serif; }
```

## 知っておくこと

- 結合は、並べ替え、絞り込み、ページ分け、親子の行、グループ化の間と、明細を開いている間は外れて見え、戻すとまた現れます。行の移動もその間はできません。
- `getChanges()` は行の順番の変化を含みません。順番も保存するなら `rowsMove` を受け取るか、`getData()` を使ってください。
- ページ分け中の検索（Ctrl+F）は、開いているページの中だけを探します。
- `renderer` に渡される要素へ利用者の入力を入れるときは、`innerHTML` ではなく `textContent` を使ってください。文字列を返せば、グリッドが安全に表示します。
