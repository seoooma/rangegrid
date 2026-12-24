// Text of the docs. Both the site and API.md are made from this (scripts/site.mjs).
// <<...>> is text only for the site. {{ex:name}} is replaced with an example in examples.js, and {{api:name}} with a list made from the types.
export const groups = [
  { title: ['Getting started', 'はじめに'], pages: ['quick-start', 'react', 'vue', 'angular'] },
  { title: ['Data and columns', 'データと列'], pages: ['data', 'json', 'columns', 'cell-types', 'number-formats', 'icons-and-bars', 'heatmap', 'validation', 'custom-cells', 'events'] },
  { title: ['Editing', '編集'], pages: ['selection', 'merge-cells', 'formatting', 'formulas', 'rows-and-columns'] },
  { title: ['Viewing', '見せ方'], pages: ['sort-and-filter', 'grouping', 'tree', 'row-detail', 'panels-and-menus', 'pagination'] },
  { title: ['Large data and files', '大量データとファイル'], pages: ['server-data', 'live-updates', 'excel-and-csv'] },
  { title: ['Look and language', '見た目と言語'], pages: ['theme', 'lines-and-spacing', 'language', 'keyboard', 'limits'] },
  { title: ['API reference', 'API 一覧'], pages: ['options', 'column-options', 'methods', 'event-list', 'types'] },
]

export const pages = {
  'quick-start': {
    title: ['Quick start', 'クイックスタート'],
    body: [`
Put an editable grid on the page in three steps.

## 1. Install

\`\`\`sh
npm install rangegrid
\`\`\`

## 2. Provide a container

The grid fills its container, so give the container a height.

\`\`\`html
<div id="grid" style="height: 400px"></div>
\`\`\`

## 3. Create the grid

Pass your rows as \`data\` and describe the \`columns\`.<< Double-click a cell below to edit it, or select a range and copy it into Excel.>>

{{ex:start}}

<<Use the tabs above the code to switch between JavaScript, React, Vue and Angular. Your choice is kept on every page.>>

## Next steps

- [Columns](#columns): widths, header groups, totals and calculated columns
- [Selection and clipboard](#selection): what users can do with a range
- [Data](#data): reading the content back and saving only what changed
`, `
3つの手順で、編集できる表をページに置けます。

## 1. インストール

\`\`\`sh
npm install rangegrid
\`\`\`

## 2. 置き場所を作る

表は置き場所いっぱいに広がるので、高さを決めておきます。

\`\`\`html
<div id="grid" style="height: 400px"></div>
\`\`\`

## 3. 表を作る

行を \`data\` に、列の設定を \`columns\` に渡します。<<下の表は、セルをダブルクリックすると編集でき、範囲を選んで Excel に貼り付けることもできます。>>

{{ex:start}}

<<コードの上のタブで、JavaScript、React、Vue、Angular を切り替えられます。選んだものは、どのページでも引き継がれます。>>

## 次に読むページ

- [列](#columns): 幅、見出しのグループ、集計、計算列
- [選択とコピー](#selection): 範囲を選んでできること
- [データ](#data): 内容の取り出しと、変わった分だけの保存
`],
  },
  react: {
    title: ['React', 'React'],
    body: [`
Use \`DataGrid\` from \`rangegrid/react\`. Every option is a prop, and a \`ref\` gives you the \`Grid\` to call [methods](#methods) on. Needs React 18 or later.

\`\`\`tsx
import { useRef, useState } from 'react'
import { DataGrid } from 'rangegrid/react'
import type { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const columns = [{ key: 'name', title: 'Item' }, { key: 'qty', title: 'Qty', type: 'numeric' as const }]

export function Orders() {
  const grid = useRef<Grid>(null)
  const [rows] = useState([{ name: 'Bolt', qty: 10 }])
  return (
    <>
      <button onClick={() => grid.current?.undo()}>Undo</button>
      <DataGrid ref={grid} data={rows} columns={columns} style={{ height: 400 }}
        onChange={(changes) => console.log(changes)} />
    </>
  )
}
\`\`\`

## Keep data stable

The grid reloads when the reference of \`data\` changes, which clears the selection and undo history. Define it outside the component, or with \`useState\` or \`useMemo\`. Do not put every edit back into \`data\`: read the content with \`getData()\` or \`getChanges()\` when you save.

Other props are compared by content, so \`columns\` and event handlers can be written inside the component. Columns whose content did change are loaded again, which clears the selection, sorting and undo history.

## Next.js

The component is marked \`'use client'\`. It can be imported on the server, and draws in the browser.
`, `
\`rangegrid/react\` の \`DataGrid\` を使います。設定はすべて props で渡し、\`ref\` から \`Grid\` の[メソッド](#methods)を呼べます。React 18 以上が必要です。

\`\`\`tsx
import { useRef, useState } from 'react'
import { DataGrid } from 'rangegrid/react'
import type { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const columns = [{ key: 'name', title: '品名' }, { key: 'qty', title: '数量', type: 'numeric' as const }]

export function Orders() {
  const grid = useRef<Grid>(null)
  const [rows] = useState([{ name: 'ボルト', qty: 10 }])
  return (
    <>
      <button onClick={() => grid.current?.undo()}>元に戻す</button>
      <DataGrid ref={grid} data={rows} columns={columns} style={{ height: 400 }}
        onChange={(changes) => console.log(changes)} />
    </>
  )
}
\`\`\`

## data は作り直さない

\`data\` の参照が変わると読み込み直すので、選択と「元に戻す」の履歴が消えます。部品の外に書くか、\`useState\` や \`useMemo\` で持ってください。編集のたびに \`data\` へ書き戻す必要はありません。保存するときに \`getData()\` か \`getChanges()\` で読み出します。

ほかの props は中身で比べるので、\`columns\` やイベントの関数は部品の中に書いても構いません。\`columns\` の中身が変わったときは読み込み直し、選択、並べ替え、「元に戻す」の履歴が消えます。

## Next.js

部品には \`'use client'\` が付いています。サーバーでも import でき、描画はブラウザで行います。
`],
  },
  vue: {
    title: ['Vue', 'Vue'],
    body: [`
Use \`DataGrid\` from \`rangegrid/vue\`. Pass options as props, listen to events with \`@\`, and call [methods](#methods) on \`ref.value.grid\`. Needs Vue 3.3 or later.

\`\`\`vue
<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import type { Column } from 'rangegrid'
import { DataGrid } from 'rangegrid/vue'
import 'rangegrid/style.css'

const table = ref()
const rows = shallowRef([{ name: 'Bolt', qty: 10 }])
const columns: Column[] = [{ key: 'name', title: 'Item' }, { key: 'qty', title: 'Qty', type: 'numeric' }]
</script>

<template>
  <button @click="table.grid.undo()">Undo</button>
  <DataGrid ref="table" :data="rows" :columns="columns" :fixed-cols="1" style="height: 400px"
    @change="(changes) => console.log(changes)" />
</template>
\`\`\`

The grid reloads when \`data\` is replaced with a new array, or when the content of \`columns\` changes. Changing an item inside the array has no effect: use \`setValue\` or \`syncRows\` for that.
`, `
\`rangegrid/vue\` の \`DataGrid\` を使います。設定は props で、イベントは \`@\` で受け取り、[メソッド](#methods)は \`ref.value.grid\` から呼びます。Vue 3.3 以上が必要です。

\`\`\`vue
<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import type { Column } from 'rangegrid'
import { DataGrid } from 'rangegrid/vue'
import 'rangegrid/style.css'

const table = ref()
const rows = shallowRef([{ name: 'ボルト', qty: 10 }])
const columns: Column[] = [{ key: 'name', title: '品名' }, { key: 'qty', title: '数量', type: 'numeric' }]
</script>

<template>
  <button @click="table.grid.undo()">元に戻す</button>
  <DataGrid ref="table" :data="rows" :columns="columns" :fixed-cols="1" style="height: 400px"
    @change="(changes) => console.log(changes)" />
</template>
\`\`\`

\`data\` を新しい配列に差し替えるか、\`columns\` の中身が変わると読み込み直します。配列の中身を書き換えても反映しないので、\`setValue\` か \`syncRows\` を使ってください。
`],
  },
  angular: {
    title: ['Angular', 'Angular'],
    body: [`
Use the standalone component \`RangeGrid\` from \`rangegrid/angular\`. Needs Angular 20 or later.

\`\`\`ts
import { Component } from '@angular/core'
import type { Grid } from 'rangegrid'
import { RangeGrid } from 'rangegrid/angular'

@Component({
  selector: 'app-orders',
  imports: [RangeGrid],
  styles: 'range-grid { height: 400px }',
  template: \`
    <button (click)="grid?.undo()">Undo</button>
    <range-grid [data]="rows" [columns]="columns" [options]="options"
      (ready)="grid = $event" (gridChange)="save($event.changes)" />\`,
})
export class Orders {
  grid?: Grid
  rows = [{ name: 'Bolt', qty: 10 }]
  columns = [{ key: 'name', title: 'Item' }, { key: 'qty', title: 'Qty', type: 'numeric' as const }]
  options = { fixedCols: 1 }
  save(changes: unknown[]) { console.log(changes) }
}
\`\`\`

Add the stylesheet to \`styles\` in \`angular.json\`: \`"node_modules/rangegrid/dist/style.css"\`.

| Output | Value |
|---|---|
| \`ready\` | The \`Grid\`, for calling methods |
| \`gridChange\` | \`{ changes, source }\` |
| \`gridSelect\` | Selected ranges |
| \`gridSort\` / \`gridFilter\` | Current sorting / filters |

For other events, put \`onXxx\` in \`options\`. Inputs are applied when their reference changes.
`, `
\`rangegrid/angular\` の \`RangeGrid\`（standalone の部品）を使います。Angular 20 以上が必要です。

\`\`\`ts
import { Component } from '@angular/core'
import type { Grid } from 'rangegrid'
import { RangeGrid } from 'rangegrid/angular'

@Component({
  selector: 'app-orders',
  imports: [RangeGrid],
  styles: 'range-grid { height: 400px }',
  template: \`
    <button (click)="grid?.undo()">元に戻す</button>
    <range-grid [data]="rows" [columns]="columns" [options]="options"
      (ready)="grid = $event" (gridChange)="save($event.changes)" />\`,
})
export class Orders {
  grid?: Grid
  rows = [{ name: 'ボルト', qty: 10 }]
  columns = [{ key: 'name', title: '品名' }, { key: 'qty', title: '数量', type: 'numeric' as const }]
  options = { fixedCols: 1 }
  save(changes: unknown[]) { console.log(changes) }
}
\`\`\`

スタイルは \`angular.json\` の \`styles\` に \`"node_modules/rangegrid/dist/style.css"\` を足して読み込みます。

| 出力 | 受け取るもの |
|---|---|
| \`ready\` | メソッドを呼ぶための \`Grid\` |
| \`gridChange\` | \`{ changes, source }\` |
| \`gridSelect\` | 選択範囲 |
| \`gridSort\` / \`gridFilter\` | いまの並べ替え / 絞り込み |

ほかのイベントは、\`options\` に \`onXxx\` を書いて受け取ります。入力は、参照が変わったときに反映します。
`],
  },
  data: {
    title: ['Data', 'データ'],
    body: [`
Rows can be objects or arrays. The array you pass is never modified: the grid keeps its own copy, and you read the content back with methods. A key such as \`'address.city'\` reaches into nested objects.

{{ex:data}}

<<Edit a cell above, then press "Get changes".>>

## Save only what changed

\`\`\`ts
const { added, updated, removed } = grid.getChanges()
await fetch('/api/orders', { method: 'POST', body: JSON.stringify({ added, updated, removed }) })
grid.markSaved() // the next difference starts here
\`\`\`

## Row numbers

There are two kinds. \`row\` is the position on screen after sorting and filtering, and \`sourceRow\` is the position in your data. Both start at 0. Convert them with \`toSourceRow\` and \`toVisualRow\`.

## Common methods

| Method | What it does |
|---|---|
| \`getData()\` / \`setData(rows)\` | Read or replace everything |
| \`getValue(row, key)\` / \`setValue(row, key, value)\` | One cell |
| \`getRange(range)\` / \`setRange(row, col, values)\` | A range as a 2D array |
| \`batch(() => { … })\` | Several changes as one undo step |
| \`undo()\` / \`redo()\` | History |
`, `
行はオブジェクトでも配列でも渡せます。渡した配列は書き換えません。表の中に写しを持ち、内容はメソッドで読み出します。\`'address.city'\` のようなキーで、入れ子の中も指せます。

{{ex:data}}

<<上のセルを編集してから「差分を取得」を押してみてください。>>

## 変わった分だけ保存する

\`\`\`ts
const { added, updated, removed } = grid.getChanges()
await fetch('/api/orders', { method: 'POST', body: JSON.stringify({ added, updated, removed }) })
grid.markSaved() // 次の差分は、ここが起点になる
\`\`\`

## 行番号

2種類あります。\`row\` は並べ替えと絞り込みをした後の画面上の位置、\`sourceRow\` は元データでの位置です。どちらも 0 から数えます。\`toSourceRow\` と \`toVisualRow\` で変換できます。

## よく使うメソッド

| メソッド | すること |
|---|---|
| \`getData()\` / \`setData(rows)\` | 全体を読む / 入れ替える |
| \`getValue(row, key)\` / \`setValue(row, key, value)\` | 1 セル |
| \`getRange(range)\` / \`setRange(row, col, values)\` | 範囲を 2 次元配列で |
| \`batch(() => { … })\` | 複数の変更を、元に戻す 1 回分にまとめる |
| \`undo()\` / \`redo()\` | 履歴 |
`],
  },
  json: {
    title: ['JSON', 'JSON'],
    body: [`
Pass JSON as it is, and leave out \`columns\`. The grid makes them from the data.

{{ex:json}}

| In the data | On screen |
|---|---|
| Object | One column for each property, below a shared header |
| List named in \`detail.rows\` | Rows in the [detail](#row-detail), opened with the arrow |
| Other lists, and values of mixed shapes | In the cell (\`type: 'json'\`). Lists of plain values are separated by commas, and the rest is JSON |
| Number, true / false | A column of that type |

The first 1,000 rows decide the columns, so properties may be missing in some of them. Text that holds JSON, such as a column of a database, is opened in the same way. Edits go back into the same shape: an object stays an object, and text stays text. Text with a number of more digits than JavaScript can hold, such as a long id, is not opened, so that the number does not change.

## Choose what goes where

\`detail.rows\` chooses the lists to open below a row. The rest stay in cells. With your own \`columns\`, a key with dots takes one value out.

\`\`\`ts
const grid = new Grid(element, {
  data,
  columns: [
    { key: 'order', title: 'Order' },
    { key: 'customer.city', title: 'City' }, // a value inside an object
    { key: 'lines.0.item', title: 'First item' }, // the first of a list
    { key: 'tags', title: 'Tags', type: 'json' }, // JSON in the cell
  ],
  detail: { rows: 'lines' }, // a list as rows
})
\`\`\`

To start from the columns made by the grid, read them with \`getColumns()\`, change them, and pass them to \`updateOptions\`. For lists inside lists, such as folders, see [Tree rows](#tree).
`, `
JSON をそのまま渡し、\`columns\` を省略します。列はデータから作られます。

{{ex:json}}

| データの中身 | 画面での出方 |
|---|---|
| オブジェクト | 項目ごとの列に分かれ、共通の見出しが付く |
| \`detail.rows\` に書いた配列 | [行の明細](#row-detail)に行として出る。矢印で開く |
| そのほかの配列、形がまちまちな値 | セルに出る（\`type: 'json'\`）。文字や数値だけの配列はカンマ区切り、ほかは JSON のまま |
| 数値、true / false | その型の列 |

列は先頭の1,000行から決めるので、行によって項目が欠けていてもかまいません。データベースの列などにある JSON の文字列も、同じように開きます。編集した値は元と同じ形に戻ります。オブジェクトはオブジェクトのまま、文字列は文字列のままです。長い ID のように、JavaScript で扱える桁数を超える数値がある文字列は、値が変わらないよう、開かずにそのまま出します。

## 出し方を選ぶ

行の下に開く配列は \`detail.rows\` で選びます。ほかの配列はセルに出ます。\`columns\` を自分で書くときは、点でつないだキーで中の値を1つ取り出せます。

\`\`\`ts
const grid = new Grid(element, {
  data,
  columns: [
    { key: 'order', title: '注文' },
    { key: 'customer.city', title: '市' }, // オブジェクトの中の値
    { key: 'lines.0.item', title: '最初の品名' }, // 配列の1つ目
    { key: 'tags', title: 'タグ', type: 'json' }, // セルに JSON で出す
  ],
  detail: { rows: 'lines' }, // 配列を行にする
})
\`\`\`

自動で作られた列をもとに直すには、\`getColumns()\` で読み出して書き換え、\`updateOptions\` に渡します。フォルダーのように同じ形が何段も続くデータは、[ツリー](#tree)を使います。
`],
  },
  columns: {
    title: ['Columns', '列'],
    body: [`
Each column has a \`key\` and usually a \`title\`. Columns with the same \`group\` share a header above them. \`summary\` adds a total to the bottom row, and \`compute\` calculates a value from the rest of the row.

{{ex:columns}}

Users can drag headers to move columns, drag borders to resize them, and hide or freeze them from the header menu. Set \`allowColumnLayout: false\` to stop that.

## Widths

Columns fit their header and values, up to \`maxWidth\`, and widen when a longer value is entered. Large grids measure a sample of the rows, so that they open fast. Set \`width\` to a number for a fixed width, or \`colWidth\` to give all columns the same.

\`\`\`ts
{ key: 'note', title: 'Note', width: 200 } // fixed
{ key: 'name', title: 'Name', minWidth: 80, maxWidth: 240 } // automatic within limits
\`\`\`

A width dragged by the user stays until they double-click the border, or choose the automatic width from the header menu.

## Remember the layout

\`getState()\` returns the sorting, filters, column order, widths set by hand, and the types, formats and colors users chose for columns. Save it and pass it back as \`initialState\`.

\`\`\`ts
const saved = localStorage.getItem('orders-view')
const grid = new Grid(element, { data, columns, initialState: saved ? JSON.parse(saved) : undefined })

const save = () => localStorage.setItem('orders-view', JSON.stringify(grid.getState()))
grid.on('columnsChange', save)
grid.on('sort', save)
grid.on('filter', save)
\`\`\`

See [Column options](#column-options) for everything a column accepts.
`, `
列には \`key\` と、たいていは \`title\` を書きます。同じ \`group\` の列は、上の見出しでまとまります。\`summary\` で最下行に集計が付き、\`compute\` で行のほかの値から計算した列になります。

{{ex:columns}}

利用者は、見出しをつかんで列を動かし、境目をつかんで幅を変え、見出しのメニューから隠したり固定したりできます。\`allowColumnLayout: false\` で止められます。

## 列の幅

幅は、見出しと値に合わせて \`maxWidth\` まで自動で決まり、長い値を入れると広がります。行が多い表では、すぐ開けるように一部の行だけを測ります。幅を決めておくには \`width\` に数を、すべての列を同じ幅にするには \`colWidth\` に数を指定します。

\`\`\`ts
{ key: 'note', title: '備考', width: 200 } // 決めた幅
{ key: 'name', title: '名前', minWidth: 80, maxWidth: 240 } // この範囲で自動
\`\`\`

利用者がドラッグで変えた幅は、境目をダブルクリックするか、見出しのメニューで自動に戻すまで変わりません。

## 見た目を覚えておく

\`getState()\` は、並べ替え、絞り込み、列の順番、手で変えた幅、利用者が選んだ列の型、表示形式、色分けを返します。保存しておき、\`initialState\` で戻します。

\`\`\`ts
const saved = localStorage.getItem('orders-view')
const grid = new Grid(element, { data, columns, initialState: saved ? JSON.parse(saved) : undefined })

const save = () => localStorage.setItem('orders-view', JSON.stringify(grid.getState()))
grid.on('columnsChange', save)
grid.on('sort', save)
grid.on('filter', save)
\`\`\`

列に書けることは、[列の設定](#column-options)にすべてあります。
`],
  },
  'cell-types': {
    title: ['Cell types', 'セルの種類'],
    body: [`
\`type\` decides how a value is edited, checked and shown.

{{ex:types}}

| Type | Stored value | Notes |
|---|---|---|
| \`text\` | string | Default |
| \`numeric\` | number | Shown with [\`format\`](#number-formats) |
| \`checkbox\` | true / false | Change the stored values with \`checkedValue\` and \`uncheckedValue\` |
| \`select\` | string or number | \`strict: false\` also accepts free text. \`options\` can be a function that searches a server |
| \`multiselect\` | array | |
| \`sparkline\` | array of numbers | Drawn as a line. See [Icons, bars and sparklines](#icons-and-bars) |
| \`json\` | object or array, or text with JSON | Edited as JSON. See [JSON](#json) |
| \`date\` | \`'2027-01-05'\` | Accepts \`2027/1/5\` and \`1/5\` (month/day). Opens a calendar. Also takes \`format\` |
| \`time\` / \`datetime\` | \`'09:30'\` / \`'2027-01-05 09:30'\` | Accepts \`9:30 PM\` and similar |
| \`link\` | string | Only http, https, mailto and tel become links |
| \`password\` | string | Shown as dots and never copied |

Text that cannot be read as the type is kept and marked as an error, so users can see and fix it. Set \`allowInvalid: false\` to reject it instead.

## Let users change the type

Users change the type of a column from the toolbar, or from the menu of its header. The values are converted, and one undo brings back both the type and the values.

- Values that do not fit the new type, such as \`abc\` as a number, stay as they are and are marked. Numbers that would lose digits, such as \`007\`, stay too. With \`allowInvalid: false\`, the type does not change if any value does not fit
- Dropdowns and multiple choice ask for the choices. The list starts with the values of the column
- \`change\` reports the converted values, and \`beforeChange\` can stop them. \`columnsChange\` reports the type

\`allowColumnType\` limits this. Read-only, calculated and password columns never change, nor do columns with their own \`renderer\` or \`editor\`.

\`\`\`ts
allowColumnType: false // nobody changes types
allowColumnType: ['text', 'numeric', 'date'] // only these
allowColumnType: (key) => String(key).startsWith('custom') // only some columns
\`\`\`

\`setColumnType\` does the same from code. \`getState()\` includes the types and choices. Save the data together with it, since restoring a state does not convert values.

\`\`\`ts
grid.setColumnType('size', 'select', ['S', 'M', 'L'])
grid.setColumnType('size', null) // back to the settings of the column
\`\`\`
`, `
\`type\` で、値の編集のしかた、確認、見せ方が決まります。

{{ex:types}}

| 種類 | 保存される値 | 補足 |
|---|---|---|
| \`text\` | 文字列 | 既定 |
| \`numeric\` | 数値 | 見せ方は [\`format\`](#number-formats) で決める |
| \`checkbox\` | true / false | \`checkedValue\` と \`uncheckedValue\` で、保存する値を変えられる |
| \`select\` | 文字列か数値 | \`strict: false\` で自由入力も受け付ける。\`options\` を関数にすると、サーバーに候補を問い合わせられる |
| \`multiselect\` | 配列 | |
| \`sparkline\` | 数の配列 | 折れ線で描く。[アイコン、棒、折れ線](#icons-and-bars)を参照 |
| \`json\` | オブジェクトか配列、または JSON の文字列 | JSON として編集する。[JSON](#json) を参照 |
| \`date\` | \`'2027-01-05'\` | \`2027/1/5\`、\`2027年1月5日\`、\`1/5\` も受け付ける。カレンダーが開く。\`format\` も使える |
| \`time\` / \`datetime\` | \`'09:30'\` / \`'2027-01-05 09:30'\` | \`午後9:30\` なども受け付ける |
| \`link\` | 文字列 | http、https、mailto、tel だけがリンクになる |
| \`password\` | 文字列 | 伏せ字で表示し、コピーされない |

その種類として読めない入力は、残したままエラーの印を付けるので、利用者が見て直せます。受け付けないようにするには \`allowInvalid: false\` を指定します。

## 利用者が型を変える

利用者は、ツールバーか見出しのメニューから、列の型を変えられます。値も変換され、1回の「元に戻す」で型と値の両方が戻ります。

- 数値にするときの \`abc\` のように、新しい型に合わない値は、そのまま残って印が付きます。\`007\` のように、数値にすると桁が消える値も残します。\`allowInvalid: false\` では、合わない値が1つでもあれば型を変えません
- 選択リストと複数選択では、選択肢を聞きます。最初は、列に入っている値が並びます
- 変換した値は \`change\` で届き、\`beforeChange\` で止められます。型は \`columnsChange\` で届きます

\`allowColumnType\` で制限できます。読み取り専用、計算、パスワードの列と、独自の \`renderer\` や \`editor\` がある列は、いつも変えられません。

\`\`\`ts
allowColumnType: false // 型を変えさせない
allowColumnType: ['text', 'numeric', 'date'] // この型だけ
allowColumnType: (key) => String(key).startsWith('custom') // 一部の列だけ
\`\`\`

コードからは \`setColumnType\` で同じことができます。\`getState()\` には型と選択肢が入ります。状態を戻しても値は変換しないので、データも一緒に保存してください。

\`\`\`ts
grid.setColumnType('size', 'select', ['S', 'M', 'L'])
grid.setColumnType('size', null) // 列の設定に戻す
\`\`\`
`],
  },
  'number-formats': {
    title: ['Number and date formats', '数と日付の表示形式'],
    body: [`
\`format\` of a column decides how numbers and dates are shown. The stored value does not change, and Excel files keep the format.

{{ex:numbers}}

Write a format as in Excel, or pass the options of \`Intl.NumberFormat\` or \`Intl.DateTimeFormat\`, which follow the language of the grid.

| Format | Shown as |
|---|---|
| \`'#,##0'\` | 1,235 |
| \`'0.00'\` | 1234.50 |
| \`'"$"#,##0.00'\` | $1,234.50 |
| \`'0.0%'\` | 12.5% for 0.125 |
| \`'#,##0;[Red]-#,##0'\` | Negative numbers in red |
| \`'yyyy/m/d'\` | 2027/1/5 |
| \`'d mmm yyyy'\` | 5 Jan 2027 |
| \`'h:mm AM/PM'\` | 9:30 AM |
| \`{ style: 'currency', currency: 'EUR' }\` | €1,234.50, or 1.234,50 € in German |
| \`{ dateStyle: 'medium' }\` | Jan 5, 2027 |

Names of months and weekdays follow the language of the grid. A mark as in Excel fixes the language, such as \`[$-409]\` for English.

## From the toolbar

Users pick a format from the list, and change percent, thousands separators and decimals with buttons. With whole columns selected, the column gets the format, and otherwise only the selected cells. \`currency\` sets the currency that is offered first.

## With methods

\`\`\`ts
grid.setColumnLook('price', { format: '"$"#,##0.00' }) // the whole column. null returns to the settings
grid.setFormat({ numberFormat: '0.0%' }) // only the selected cells
\`\`\`

[Remember the layout](#columns) covers formats of columns, and \`getFormats()\` those of cells.

## Percentages

A percentage is stored as a fraction, as in Excel. In a cell with a percent format, typing \`7\` stores 0.07 and shows 7%.
`, `
列の \`format\` で、数と日付の見せ方を決めます。保存される値は変わらず、Excel ファイルにも残ります。

{{ex:numbers}}

Excel と同じ書き方で指定します。\`Intl.NumberFormat\` や \`Intl.DateTimeFormat\` の設定も渡せて、この場合は表の言語に合わせた形になります。

| 表示形式 | 見え方 |
|---|---|
| \`'#,##0'\` | 1,235 |
| \`'0.00'\` | 1234.50 |
| \`'"¥"#,##0'\` | ¥1,235 |
| \`'0.0%'\` | 0.125 なら 12.5% |
| \`'#,##0;[Red]-#,##0'\` | 負の数を赤で |
| \`'yyyy/m/d'\` | 2027/1/5 |
| \`'yyyy"年"m"月"d"日"(aaa)'\` | 2027年1月5日(火) |
| \`'[$-409]d mmm yyyy'\` | 5 Jan 2027 |
| \`'h:mm'\` | 9:30 |
| \`{ style: 'currency', currency: 'JPY' }\` | ￥1,235 |
| \`{ dateStyle: 'medium' }\` | 2027/01/05 |

月と曜日の名前は、表の言語に合わせます。\`[$-409]\`（英語）のように Excel と同じ印を付けると、その言語に決まります。

## ツールバーから

利用者は、一覧から表示形式を選び、パーセント、桁区切り、小数の桁数をボタンで変えられます。列全体を選んでいれば列に、そうでなければ選んだセルだけに付きます。最初に出す通貨は \`currency\` で決められます。

## メソッドから

\`\`\`ts
grid.setColumnLook('price', { format: '"¥"#,##0' }) // 列全体。null で設定に戻す
grid.setFormat({ numberFormat: '0.0%' }) // 選んだセルだけ
\`\`\`

列の表示形式は[見た目を覚えておく](#columns)方法で、セルの表示形式は \`getFormats()\` で保存できます。

## パーセント

Excel と同じく、割合は小数で保存します。パーセント表示のセルに \`7\` と入力すると、0.07 が保存され、7% と出ます。
`],
  },
  'icons-and-bars': {
    title: ['Icons, bars and sparklines', 'アイコン、棒、折れ線'],
    body: [`
Show the meaning of numbers at a glance with column settings alone.

{{ex:visuals}}

| Setting | Column | What it draws |
|---|---|---|
| \`icons\` | \`type: 'numeric'\` | One of three icons, chosen by the value |
| \`bar\` | \`type: 'numeric'\` | A bar behind the value. Negative values grow to the left |
| \`type: 'sparkline'\` | an array of numbers | A line. \`null\` leaves a gap |

\`icons\` and \`bar\` can be used together. A \`renderer\` replaces all of them.

## Icons

\`icons\` takes \`'arrows'\`, \`'triangles'\`, \`'lights'\` or \`'marks'\`. A name alone splits at 0: above, exactly 0, and below. To split elsewhere, give the smallest values for the middle and the high icon.

\`\`\`ts
{ key: 'done', type: 'numeric', icons: { set: 'marks', limits: [0.5, 0.8] } } // 0.8 and above, 0.5 and above, below 0.5
{ key: 'delay', type: 'numeric', icons: { set: 'lights', limits: [1, 7], reverse: true } } // less is better
\`\`\`

\`'lights'\` differ only by color, so choose another set when color alone is not enough.

## Bars

With \`bar: true\`, the ends fit 0 and the values of the whole column, including rows hidden by a filter. Set \`min\` and \`max\` to fix them, for example \`bar: { min: 0, max: 1 }\` for percentages. Do this with \`dataSource\` too, since only loaded rows are known.

## Sparklines

Each line fits its own smallest and largest value. To compare rows, set the same range with \`sparkline: { min: 0, max: 100 }\`. To draw from other columns, combine it with \`compute\`.

\`\`\`ts
{ key: 'trend', type: 'sparkline', compute: (row) => [row.jan, row.feb, row.mar] }
\`\`\`

Users edit and paste the numbers as text, such as \`3, 5, 4\`.

## In Excel files

\`writeXlsx\` keeps them as features of Excel: icon sets, data bars and sparklines. Icons and bars change with the value there too. The numbers of the lines go to a hidden sheet, so edit that sheet to change a line. \`readXlsx\` reads the values, but not the icon, bar and line settings.
`, `
列の設定だけで、数の意味をひと目で伝えられます。

{{ex:visuals}}

| 設定 | 使う列 | 描くもの |
|---|---|---|
| \`icons\` | \`type: 'numeric'\` | 値に応じた 3 種類のアイコン |
| \`bar\` | \`type: 'numeric'\` | 値の後ろの棒。負の値は左へ伸びる |
| \`type: 'sparkline'\` | 数の配列 | 折れ線。\`null\` の所は線が切れる |

\`icons\` と \`bar\` は一緒に使えます。\`renderer\` を書いた列では、どれも描かれません。

## アイコン

\`icons\` には \`'arrows'\`、\`'triangles'\`、\`'lights'\`、\`'marks'\` を指定します。名前だけなら、0 より上、ちょうど 0、0 より下で分けます。ほかの値で分けるには、中のアイコンと上のアイコンの下限を渡します。

\`\`\`ts
{ key: 'done', type: 'numeric', icons: { set: 'marks', limits: [0.5, 0.8] } } // 0.8 以上、0.5 以上、0.5 未満
{ key: 'delay', type: 'numeric', icons: { set: 'lights', limits: [1, 7], reverse: true } } // 小さいほど良い
\`\`\`

\`'lights'\` は色だけが違うので、色だけでは伝わらないときは、ほかの種類を選んでください。

## 棒

\`bar: true\` では、0 と列全体の値（絞り込みで隠れた行も含む）に両端を合わせます。両端を決めておくには \`min\` と \`max\` を指定します。たとえば割合なら \`bar: { min: 0, max: 1 }\` です。\`dataSource\` では読み込んだ行の値しかわからないので、同じように指定してください。

## 折れ線

線はセルごとに、その最小と最大に合わせて描きます。行どうしを比べるには、\`sparkline: { min: 0, max: 100 }\` のように範囲をそろえます。ほかの列の値から描くには \`compute\` と組み合わせます。

\`\`\`ts
{ key: 'trend', type: 'sparkline', compute: (row) => [row.jan, row.feb, row.mar] }
\`\`\`

利用者は、\`3, 5, 4\` のような文字で数を編集し、貼り付けられます。

## Excel ファイル

\`writeXlsx\` は、Excel の機能（アイコンセット、データバー、スパークライン）として残します。アイコンと棒は、Excel で値を変えても付いてきます。折れ線の元の数は隠しシートに入るので、線を変えるにはそのシートを編集します。\`readXlsx\` は値を読みますが、アイコン、棒、折れ線の設定は読みません。
`],
  },
  heatmap: {
    title: ['Heatmap', 'ヒートマップ'],
    body: [`
Color the background of numbers by their size, with column settings alone.

{{ex:heatmap}}

With \`heatmap: true\`, the smallest value of the column has no color, and the largest has the strongest. Rows hidden by a filter count too. The colors follow every edit. With \`dataSource\`, set \`min\` and \`max\`, since only loaded rows are known.

## Choose the colors

Pass two or three colors, from low to high. The text turns dark or light so that it stays readable.

\`\`\`ts
{ key: 'delay', type: 'numeric', heatmap: { colors: ['#63be7b', '#ffeb84', '#f8696b'] } } // less is better
{ key: 'profit', type: 'numeric', heatmap: { mid: 0, colors: ['#f8696b', '#ffffff', '#5a8ac6'] } } // losses and gains
\`\`\`

\`mid\` is the value of the middle color. Without \`colors\`, the color is the CSS variable \`--rg-heat\`, which also has a value for the dark theme.

## From the toolbar

Users add, change and remove heatmaps, bars and icons with one toolbar button. The choice applies to the whole column and can be undone. \`setColumnLook\` does the same, and \`getState()\` includes the choices so that you can save them.

\`\`\`ts
grid.setColumnLook('profit', { heatmap: true, bar: false }) // null returns to the settings of the column
\`\`\`

## Compare columns

Each column has its own scale. To compare columns, such as the hours of a day, give them the same \`min\` and \`max\`.

\`\`\`ts
const hours = ['9:00', '10:00', '11:00'].map((key) => ({ key, title: key, type: 'numeric', heatmap: { min: 0, max: 50 } }))
\`\`\`

## With other settings

\`heatmap\` can be used together with [\`icons\` and \`bar\`](#icons-and-bars). It covers the background color of the cell itself, as in Excel, but errors, search hits and a \`className\` from \`cells\` show over it. A \`renderer\` replaces it.

## In Excel files

\`writeXlsx\` keeps it as a color scale of Excel, so the colors change with the values there too. Excel keeps the text black, so choose light colors for files. If you export only some rows, the scale fits those rows. \`readXlsx\` reads the values, but not the heatmap setting.
`, `
列の設定だけで、数の大小に応じてセルの背景に色を付けられます。

{{ex:heatmap}}

\`heatmap: true\` では、列の最小の値が色なし、最大の値がいちばん濃い色になります。絞り込みで隠れた行の値も数えます。値を編集すると色も変わります。\`dataSource\` では読み込んだ行の値しかわからないので、\`min\` と \`max\` を指定してください。

## 色を選ぶ

小さい方から順に、2 色か 3 色を渡します。文字は、読みやすいように濃い色か白に変わります。

\`\`\`ts
{ key: 'delay', type: 'numeric', heatmap: { colors: ['#63be7b', '#ffeb84', '#f8696b'] } } // 小さいほど良い
{ key: 'profit', type: 'numeric', heatmap: { mid: 0, colors: ['#f8696b', '#ffffff', '#5a8ac6'] } } // 赤字と黒字
\`\`\`

\`mid\` は、中の色にする値です。\`colors\` を省くと CSS 変数 \`--rg-heat\` の色になります。暗いテーマ用の色もあります。

## ツールバーから

利用者は、ツールバーのボタン1つで、ヒートマップ、棒、アイコンを付けたり、変えたり、外したりできます。選んだものは列全体に付き、元に戻せます。\`setColumnLook\` でも同じことができ、\`getState()\` に含まれるので保存できます。

\`\`\`ts
grid.setColumnLook('profit', { heatmap: true, bar: false }) // null で列の設定に戻す
\`\`\`

## 列どうしを比べる

色の範囲は列ごとに決まります。時間帯のように列どうしを比べるときは、同じ \`min\` と \`max\` を指定します。

\`\`\`ts
const hours = ['9:00', '10:00', '11:00'].map((key) => ({ key, title: key, type: 'numeric', heatmap: { min: 0, max: 50 } }))
\`\`\`

## ほかの設定との関係

[\`icons\` と \`bar\`](#icons-and-bars) と一緒に使えます。Excel と同じく、セルに付けた背景色より優先します。エラー、検索で見つかった印、\`cells\` の \`className\` は、ヒートマップの上に出ます。\`renderer\` を書いた列では色を付けません。

## Excel ファイル

\`writeXlsx\` は Excel のカラースケールとして残すので、Excel で値を変えても色が付いてきます。Excel では文字が黒のままなので、書き出すなら薄めの色を選んでください。一部の行だけを書き出すと、その行の値に合わせた色になります。\`readXlsx\` は値を読みますが、ヒートマップの設定は読みません。
`],
  },
  validation: {
    title: ['Validation', '入力の確認'],
    body: [`
Return \`false\` or a message from \`validator\` to mark a cell. The message shows when the pointer is on the cell, and is read out by screen readers. \`required\` marks empty cells.

{{ex:validation}}

\`grid.validate()\` checks every row, including those hidden by a filter, and returns the invalid cells. Call it before saving. The \`invalid\` event fires when an edit leaves an error in the edited cells.

## Rules that depend on the row

\`required\` and \`readOnly\` also take a function, which decides for each row. It receives the same object as \`cells\`, with the row in \`rowData\`. Clear an item below, or tick Shipped, and the quantity follows at once.

{{ex:rowRules}}

Which setting to use:

| Setting | Use it for |
|---|---|
| \`required\` | A cell that must not be empty |
| \`readOnly\` | A cell that users must not change |
| \`validator\` | Any other rule for the value, or your own message |
| \`cells\` | Rules across several columns, and the look of cells |

- Errors are checked in the order \`required\`, \`type\`, \`validator\`, and the first one is shown.
- A cell is read-only if any setting says so: \`readOnly\` of the grid, the column, \`cells\` or the format. Returning \`false\` in one does not unlock the others.
- Users cannot remove, rename or change the type of a column that has a \`readOnly\` function, as with \`readOnly: true\`.
- Filling in an item can make an empty quantity in the same row an error. The \`invalid\` event does not report it, because the quantity was not edited, but \`grid.validate()\` does.
`, `
\`validator\` から \`false\` か文を返すと、セルに印が付きます。文は、セルにポインターを合わせると出て、スクリーンリーダーでも読まれます。\`required\` は空のセルに印を付けます。

{{ex:validation}}

\`grid.validate()\` は、絞り込みで隠れた行も含めてすべて確かめ、正しくないセルを返します。保存の前に呼んでください。編集したセルにエラーが残ったときは、\`invalid\` イベントが届きます。

## 行の内容で変わる規則

\`required\` と \`readOnly\` には関数も渡せて、行ごとに決められます。関数が受け取るものは \`cells\` と同じで、\`rowData\` にその行が入っています。下の表で品名を消したり、出荷済みにチェックを付けたりすると、数量の扱いがすぐに変わります。

{{ex:rowRules}}

設定の使い分け:

| 設定 | 使いどころ |
|---|---|
| \`required\` | 空にできないセル |
| \`readOnly\` | 利用者に変えさせないセル |
| \`validator\` | 値についてのそのほかの規則、独自のメッセージ |
| \`cells\` | 複数の列にまたがる規則、セルの見た目 |

- エラーは \`required\`、\`type\`、\`validator\` の順に確かめ、最初に見つかったものを出します。
- 表、列、\`cells\`、書式の \`readOnly\` のうち、どれか1つでも当てはまれば編集できません。1つが \`false\` を返しても、ほかの設定は解除されません。
- \`readOnly\` が関数の列は、\`readOnly: true\` と同じく、利用者には削除も、名前や型の変更もできません。
- 品名を入れると、同じ行の空の数量がエラーになることがあります。数量は編集していないので \`invalid\` イベントには出ませんが、\`grid.validate()\` では見つかります。
`],
  },
  'custom-cells': {
    title: ['Custom cells', 'セルの作り込み'],
    body: [`
Start with \`formatter\`, which only changes the text, and use the others when that is not enough.

| Option | Use it for |
|---|---|
| \`formatter\` | Showing other text. Filtering and search use it too |
| \`parser\` | Turning typed or pasted text into your value |
| \`renderer\` | Drawing anything inside the cell |
| \`editor\` | Your own input control |

{{ex:custom}}

When a renderer shows text that users typed, set it with \`textContent\`, not \`innerHTML\`. If you return a string, the grid shows it safely for you.
`, `
まず、文字だけを変える \`formatter\` で足りるか試し、足りないときにほかを使います。

| 設定 | 使いどころ |
|---|---|
| \`formatter\` | 別の文字で見せる。絞り込みと検索もこの文字で行う |
| \`parser\` | 入力や貼り付けの文字を、自分の値に変える |
| \`renderer\` | セルの中を自由に描く |
| \`editor\` | 独自の入力部品 |

{{ex:custom}}

利用者が入力した文字を \`renderer\` で出すときは、\`innerHTML\` ではなく \`textContent\` を使ってください。文字列を返せば、表が安全に表示します。
`],
  },
  events: {
    title: ['Events', 'イベント'],
    body: [`
Write \`onXxx\` in the options, or call \`grid.on('xxx', …)\` later. \`on\` returns a function that stops listening. Options that start with \`before\` run first, and returning \`false\` cancels the action.

{{ex:events}}

\`source\` tells where a change came from: \`edit\`, \`paste\`, \`cut\`, \`clear\`, \`fill\`, \`merge\`, \`move\`, \`undo\`, \`redo\`, \`api\` for your own method calls, or \`auto\` for spare rows added by the grid.

All names are in the [event list](#event-list).
`, `
設定に \`onXxx\` と書くか、あとから \`grid.on('xxx', …)\` で受け取ります。\`on\` の返り値を呼ぶと、受け取りをやめます。\`before\` で始まる設定は直前に呼ばれ、\`false\` を返すと操作を取り消せます。

{{ex:events}}

\`source\` で、変更のきっかけがわかります。\`edit\`、\`paste\`、\`cut\`、\`clear\`、\`fill\`、\`merge\`、\`move\`、\`undo\`、\`redo\` のほか、メソッドによる変更は \`api\`、空き行の自動追加は \`auto\` です。

名前は[イベント一覧](#event-list)にすべてあります。
`],
  },
  selection: {
    title: ['Selection and clipboard', '選択とコピー'],
    body: [`
Drag to select a range, and hold Ctrl to add more. Copy and paste work with Excel and Google Sheets in both directions.

{{ex:copy}}

Things to try:

- Copy the selected range and paste it on the empty rows
- Select a larger area before pasting: the values repeat to fill it
- Drag the small square at the corner: \`10, 20, 30\` and \`Mon, Tue, Wed\` continue
- Drag the edge of the selection to move the cells

## On a phone

- Tap a cell to select it, and tap again to edit
- Drag the round handles at the corners to select a range. Swiping anywhere else scrolls
- Copy, paste and autofill with the buttons next to the selection. After \`Autofill\`, the next drag of the handle fills cells instead of selecting

Set \`touchBar: false\` to hide the buttons.

## Limit what users can do

| Option | Effect |
|---|---|
| \`selectionMode: 'single'\` | Only one cell at a time |
| \`fillHandle: false\` | No autofill. \`'vertical'\` keeps one direction |
| \`allowMoveCells: false\` | No moving by the edge |
| \`beforeCopy\` / \`beforePaste\` | Change or stop the data |
`, `
ドラッグで範囲を選び、Ctrl を押しながらだと範囲を足せます。コピーと貼り付けは、Excel や Google スプレッドシートとの間でも、どちら向きにもできます。

{{ex:copy}}

試せること:

- 選ばれている範囲をコピーして、空の行に貼り付ける
- 広めの範囲を選んでから貼り付ける。範囲いっぱいに繰り返します
- 角の小さな四角をドラッグする。「10、20、30」や「月、火、水」の続きが入ります
- 選択範囲の枠をドラッグして、セルを動かす

## スマートフォンでの操作

- セルを1回触ると選択、もう1回触ると編集
- 角の丸いつまみを引っ張ると、範囲が広がる。それ以外をなぞるとスクロール
- 範囲のそばのボタンで、コピー、貼り付け、オートフィル。「オートフィル」を押すと、次につまみを引いたときだけ、選択の代わりにオートフィルになる

ボタンを出さないようにするには \`touchBar: false\` を指定します。

## できることを制限する

| 設定 | 効果 |
|---|---|
| \`selectionMode: 'single'\` | 1 セルずつしか選べない |
| \`fillHandle: false\` | オートフィルなし。\`'vertical'\` なら縦だけ |
| \`allowMoveCells: false\` | 枠をつかんだ移動なし |
| \`beforeCopy\` / \`beforePaste\` | 内容を差し替える、止める |
`],
  },
  'merge-cells': {
    title: ['Merge cells', 'セル結合'],
    body: [`
Users merge from the toolbar, the context menu or with Ctrl+M. Set \`merges\` to start with merged cells. Merges are kept when copying, also to and from Excel.

{{ex:merge}}

Merging keeps the first value that is not empty. While the grid is sorted, filtered, grouped or split into pages, cells look unmerged, and the merges come back afterwards. Read them with \`getMerges()\`.
`, `
利用者は、ツールバー、右クリック、Ctrl+M で結合できます。最初から結合しておくには \`merges\` を指定します。Excel との間も含めて、コピーしても結合は保たれます。

{{ex:merge}}

結合すると、最初の空でない値が残ります。並べ替え、絞り込み、グループ化、ページ分けの間は結合が外れて見え、戻すとまた現れます。いまの結合は \`getMerges()\` で読めます。
`],
  },
  formatting: {
    title: ['Formatting and comments', '書式とコメント'],
    body: [`
There are two ways to format cells. Formats set by users, from the toolbar or the context menu, or with \`setFormat\` belong to a cell and can be saved. \`cells\` calculates the look from the current values, so it suits conditional formatting.

{{ex:format}}

\`\`\`ts
const saved = JSON.stringify(grid.getFormats())
new Grid(element, { data, columns, formats: JSON.parse(saved) })
\`\`\`

A format can set \`bold\`, \`italic\`, \`underline\`, \`fontSize\`, \`color\`, \`background\`, \`align\`, \`valign\`, \`border\`, [\`numberFormat\`](#number-formats), \`comment\`, \`readOnly\` and \`className\`. Use \`allowFormat: false\` and \`allowComment: false\` to remove these from the toolbar and the menu.

\`fontSize\` is in points, as in Excel. 11 is the normal size of the table, so 22 is twice as large. Rows grow to fit larger text, unless their height was set by hand or \`autoRowHeight\` is off.

\`\`\`ts
grid.setFormat({ fontSize: 16, bold: true })
\`\`\`
`, `
書式の付け方は2つあります。利用者がツールバーや右クリックで付けた書式と、\`setFormat\` で付けた書式はセルに残り、保存できます。\`cells\` はいまの値から見た目を決めるので、条件付き書式に向いています。

{{ex:format}}

\`\`\`ts
const saved = JSON.stringify(grid.getFormats())
new Grid(element, { data, columns, formats: JSON.parse(saved) })
\`\`\`

書式に指定できるのは \`bold\`、\`italic\`、\`underline\`、\`fontSize\`、\`color\`、\`background\`、\`align\`、\`valign\`、\`border\`、[\`numberFormat\`](#number-formats)、\`comment\`、\`readOnly\`、\`className\` です。ツールバーとメニューから外すには、\`allowFormat: false\` と \`allowComment: false\` を指定します。

\`fontSize\` の単位は、Excel と同じポイントです。11 が表のふつうの大きさなので、22 なら 2 倍になります。大きい文字に合わせて行の高さも広がりますが、手で変えた高さや、\`autoRowHeight: false\` のときはそのままです。

\`\`\`ts
grid.setFormat({ fontSize: 16, bold: true })
\`\`\`
`],
  },
  formulas: {
    title: ['Formulas', '数式'],
    body: [`
Set \`formulas: true\` to calculate text that starts with \`=\`. References are A1 style and follow rows and columns when they are inserted, removed or moved.

{{ex:formula}}

<<Change a quantity above to see the total follow. >>The formula bar above the grid shows the formula of the selected cell. \`getValue\` returns the result, and \`getRawValue\` returns the formula.

- More than 110 functions work, including \`SUMIFS\`, \`VLOOKUP\`, \`XLOOKUP\`, \`IF\` and \`TEXT\`. \`formulaFunctions\` lists them all
- Write function names in English, separate arguments with commas and use a decimal point, in every language
- References to other sheets, results that spill over several cells and named ranges are not supported

If a value only depends on its own row, \`compute\` in [Columns](#columns) is simpler.
`, `
\`formulas: true\` にすると、\`=\` で始まる文字を計算します。参照は A1 形式で、行や列を追加、削除、移動しても付いてきます。

{{ex:formula}}

<<上の数量を変えると、合計も変わります。>>表の上の数式バーに、選んだセルの式が出ます。\`getValue\` は計算結果を、\`getRawValue\` は式を返します。

- \`SUMIFS\`、\`VLOOKUP\`、\`XLOOKUP\`、\`IF\`、\`TEXT\` など 110 以上の関数が使えます。一覧は \`formulaFunctions\` で取れます
- 関数名は英語、引数の区切りは \`,\`、小数点は \`.\` です。どの言語でも同じです
- 別のシートへの参照、結果が複数セルに広がる式、名前の定義には対応していません

同じ行の値だけで決まるなら、[列](#columns)の \`compute\` のほうが簡単です。
`],
  },
  'rows-and-columns': {
    title: ['Rows and columns', '行と列の操作'],
    body: [`
Users add, remove, move, hide and freeze rows and columns from the context menu or by dragging the headers. Each has a method too, and all of them can be undone.

{{ex:rows}}

| Rows | Columns |
|---|---|
| \`insertRows\` / \`removeRows\` | \`insertColumns\` / \`removeColumns\` |
| \`moveRows\` | \`moveColumns\` |
| \`hideRows\` / \`showRows\` | \`hideColumns\` / \`showColumns\` |
| \`freezeRows\` | \`freezeColumns\` |
| \`setRowHeight\` | \`setColumnWidth\` / \`fitColumns\` |

Rows grow to fit wrapped text, line breaks and larger text. Double-click the border of a row header to return a height set by hand to automatic. \`autoRowHeight: false\` gives all rows the height of \`rowHeight\`.

New rows get the \`defaultValue\` of each column. Use \`minSpareRows\` to keep empty rows at the end, and \`allowInsertRow\`, \`allowRemoveRow\` and similar options to take actions away from users.
`, `
利用者は、右クリックや見出しのドラッグで、行と列を追加、削除、移動、非表示、固定できます。それぞれにメソッドもあり、どれも元に戻せます。

{{ex:rows}}

| 行 | 列 |
|---|---|
| \`insertRows\` / \`removeRows\` | \`insertColumns\` / \`removeColumns\` |
| \`moveRows\` | \`moveColumns\` |
| \`hideRows\` / \`showRows\` | \`hideColumns\` / \`showColumns\` |
| \`freezeRows\` | \`freezeColumns\` |
| \`setRowHeight\` | \`setColumnWidth\` / \`fitColumns\` |

行の高さは、折り返した文字、改行、大きい文字に合わせて広がります。手で変えた高さは、行番号の境目をダブルクリックすると自動に戻ります。\`autoRowHeight: false\` にすると、どの行も \`rowHeight\` の高さになります。

追加した行には、各列の \`defaultValue\` が入ります。末尾にいつも空の行を置くには \`minSpareRows\` を、利用者に操作させないには \`allowInsertRow\` や \`allowRemoveRow\` などを使います。
`],
  },
  'sort-and-filter': {
    title: ['Sort and filter', '並べ替えと絞り込み'],
    body: [`
Open the menu in a column header to sort, choose values, or set a condition. Rows can be sorted by several columns.

{{ex:sort}}

A filter can have \`values\` (a list of shown texts), \`contains\`, or \`conditions\`. Conditions use \`eq\`, \`neq\`, \`gt\`, \`gte\`, \`lt\`, \`lte\`, \`between\`, \`contains\`, \`notContains\`, \`startsWith\`, \`endsWith\`, \`empty\` and \`notEmpty\`. Totals in the bottom row only count the rows that are left.

## Search

Ctrl+F opens a search box that also finds rows outside the screen. From code, use \`search(text)\` and \`findNext()\`.
`, `
列見出しのメニューから、並べ替え、値での絞り込み、条件での絞り込みができます。並べ替えは複数の列でできます。

{{ex:sort}}

絞り込みには、\`values\`（表示されている文字の一覧）、\`contains\`、\`conditions\` を指定できます。条件は \`eq\`、\`neq\`、\`gt\`、\`gte\`、\`lt\`、\`lte\`、\`between\`、\`contains\`、\`notContains\`、\`startsWith\`、\`endsWith\`、\`empty\`、\`notEmpty\` です。最下行の集計は、残った行だけで計算します。

## 検索

Ctrl+F で検索欄が開き、画面の外の行も見つけます。コードからは \`search(text)\` と \`findNext()\` を使います。
`],
  },
  grouping: {
    title: ['Grouping and subtotals', 'グループ化と小計'],
    body: [`
\`groupBy\` gathers rows with the same value under a heading. Columns with \`summary\` show a subtotal in each heading. \`groupText\` changes what counts as the same, such as dates in the same month.

{{ex:group}}

Users can change the groups from the header menu or the [side panel](#panels-and-menus). Add \`groupFooter: true\` for a subtotal row at the end of each group, and \`groupCollapsed: true\` to start closed. Heading rows exist only on screen: they are not in \`getData()\`, CSV or Excel files.
`, `
\`groupBy\` で、同じ値の行を見出しの下にまとめます。\`summary\` のある列は、見出しに小計が出ます。\`groupText\` で、同じ月の日付をまとめるなど、まとめ方を変えられます。

{{ex:group}}

利用者は、列見出しのメニューか[サイドパネル](#panels-and-menus)で、まとめる列を変えられます。各グループの末尾にも小計の行を出すには \`groupFooter: true\`、最初は閉じておくには \`groupCollapsed: true\` を指定します。見出しの行は画面にだけあり、\`getData()\`、CSV、Excel ファイルには含まれません。
`],
  },
  tree: {
    title: ['Tree rows', '親子の行'],
    body: [`
Keep rows in a flat list and give each one the id of its parent.

{{ex:tree}}

Alt+Right and Alt+Left open and close a row. Removing a parent also removes its children. If your data is nested, \`flattenTree(data, 'children')\` turns it into this form. It names the properties \`id\` and \`parent\`.
`, `
行は平らに並べ、それぞれに親の id を持たせます。

{{ex:tree}}

Alt+→ と Alt+← で開け閉めできます。親を削除すると、子も一緒に消えます。入れ子のデータは \`flattenTree(data, 'children')\` でこの形にできます。項目の名前は \`id\` と \`parent\` になります。
`],
  },
  'row-detail': {
    title: ['Row detail', '行の明細'],
    body: [`
Open a row to show more below it. \`rows\` names a property with a list, and shows the list as a grid. An array, such as \`rows: ['lines', { key: 'payments', title: 'Payments' }]\`, shows several lists one below the other. Edits go back into the row, so undo, \`change\` and \`getChanges()\` work as for a cell. The search, \`toCsv\` and \`writeXlsx\` only cover columns. To include a list there, add a column for it too.

{{ex:lines}}

To show anything else, use \`render\`. It receives an element to fill, and can return a function that cleans up when the detail closes.

{{ex:detail}}
`, `
行を開くと、すぐ下に続きを出せます。\`rows\` に配列の入った項目を書くと、その配列を表で出します。\`rows: ['lines', { key: 'payments', title: '入金' }]\` のように並べて書くと、複数の配列を縦に並べて出します。編集した値は行の中に戻るので、元に戻す操作、\`change\`、\`getChanges()\` は、セルの編集と同じように働きます。検索、\`toCsv\`、\`writeXlsx\` の対象は列だけです。配列も含めるには、その配列の列も書きます。

{{ex:lines}}

ほかの内容を出すには \`render\` を使います。中身を入れる要素を受け取ります。片付けの関数を返すと、閉じるときに呼ばれます。

{{ex:detail}}
`],
  },
  'panels-and-menus': {
    title: ['Panels and menus', 'パネルとメニュー'],
    body: [`
The toolbar and the formula bar are shown above the grid from the start. On narrow screens the toolbar stays in one row and scrolls sideways. Turn them off, or choose the buttons, with options.

{{ex:bars}}

Both are left out while the grid is lower than 240 pixels, so that the rows stay visible. The toolbar is also left out with \`readOnly\`, and buttons follow options such as \`allowFormat\` and \`allowMerge\`.

\`sidePanel\` adds a panel for showing, ordering, grouping and filtering columns. \`statusBar\` shows the row count and the totals of the selection.

{{ex:panels}}

\`contextMenu\` and \`columnMenu\` receive the built-in items and return the ones to show, so you can add, remove or reorder them. Built-in items have an \`id\`. Set either to \`false\` to remove the menu.
`, `
ツールバーと数式バーは、最初から表の上に出ます。狭い画面でもツールバーは1段のままで、横に送れます。設定で消したり、ボタンを選んだりできます。

{{ex:bars}}

表の高さが240px未満のときは、行が隠れないよう、どちらも出ません。\`readOnly\` のときもツールバーは出ません。ボタンは \`allowFormat\` や \`allowMerge\` などの設定に従います。

\`sidePanel\` は、列の表示、順番、グループ化、絞り込みを操作する欄です。\`statusBar\` は、行数と、選択範囲の集計を出します。

{{ex:panels}}

\`contextMenu\` と \`columnMenu\` は、標準の項目を受け取り、出す項目を返す関数にできます。追加、削除、並べ替えができ、標準の項目は \`id\` で見分けられます。\`false\` にするとメニューが出なくなります。
`],
  },
  pagination: {
    title: ['Pagination', 'ページ分け'],
    body: [`
Scrolling handles large data well, so pages are optional.

{{ex:pages}}

To page on a server, add \`remoteData: true\` and tell the grid the total. It then only reports what the user asked for.

\`\`\`ts
const load = async () => {
  grid.setLoading(true)
  const { rows, total } = await fetchOrders({ sort: grid.getSort(), filters: grid.getFilters(), page: grid.getPage().page })
  grid.updateOptions({ data: rows, pagination: { pageSize: 50, total } })
  grid.setLoading(false)
}
const grid = new Grid(element, { columns, remoteData: true, pagination: { pageSize: 50 }, onSort: load, onFilter: load, onPage: load })
load()
\`\`\`
`, `
大量のデータもスクロールで扱えるので、ページ分けは必要なときだけ使います。

{{ex:pages}}

サーバー側で分けるときは、\`remoteData: true\` を付けて全体の行数を渡します。表は、利用者が求めた条件を知らせるだけになります。

\`\`\`ts
const load = async () => {
  grid.setLoading(true)
  const { rows, total } = await fetchOrders({ sort: grid.getSort(), filters: grid.getFilters(), page: grid.getPage().page })
  grid.updateOptions({ data: rows, pagination: { pageSize: 50, total } })
  grid.setLoading(false)
}
const grid = new Grid(element, { columns, remoteData: true, pagination: { pageSize: 50 }, onSort: load, onFilter: load, onPage: load })
load()
\`\`\`
`],
  },
  'server-data': {
    title: ['Load from a server', 'サーバーから読み込む'],
    body: [`
Only the rows on screen are drawn, so up to 1,000,000 rows can be passed as \`data\`. When the data should stay on a server, use \`dataSource\`: rows are requested as the user scrolls.

{{ex:server}}

- \`getRows\` receives \`start\`, \`end\`, \`sort\`, \`filters\` and a \`signal\` to pass to \`fetch\`
- Leave out \`total\` if you do not know it, and the grid grows while there is more
- Return \`summary\` to show totals of all rows
- Sorting or filtering loads the rows again, so save edits in \`onChange\`
- Add and remove rows on the server, then call \`reloadRows()\`
- A failed request is retried up to 3 times. \`loadError\` tells you about it
`, `
画面に見えている行だけを描くので、100 万行までは \`data\` にそのまま渡せます。データをサーバーに置いたままにするなら \`dataSource\` を使います。スクロールに合わせて、必要な行だけを取りに行きます。

{{ex:server}}

- \`getRows\` は \`start\`、\`end\`、\`sort\`、\`filters\` と、\`fetch\` に渡せる \`signal\` を受け取ります
- 全体の行数がわからなければ \`total\` を省きます。続きがある限り、下へ伸びます
- \`summary\` を返すと、全体の集計を最下行に出せます
- 並べ替えや絞り込みをすると取り直すので、編集は \`onChange\` で保存してください
- 行の追加と削除はサーバーで行い、\`reloadRows()\` を呼びます
- 失敗すると、3 回までやり直します。\`loadError\` で知らせます
`],
  },
  'live-updates': {
    title: ['Live updates', 'リアルタイム更新'],
    body: [`
\`syncRows\` applies rows that changed elsewhere. It needs \`rowId\` to find them. Only the properties you pass are updated, and the selection, scroll position and unsaved edits stay.

{{ex:live}}

\`\`\`ts
socket.onmessage = (e) => grid.syncRows({ upsert: JSON.parse(e.data) })
grid.syncRows({ remove: ['S101'] })
\`\`\`

You can call it as often as updates arrive: calls close together are drawn once.

## Streaming

\`stream\` appends rows as they arrive, so the first ones show before the response ends.

\`\`\`ts
import { readNdjson } from 'rangegrid'

await grid.stream(readNdjson(await fetch('/api/logs'))) // one JSON row per line
\`\`\`
`, `
\`syncRows\` は、ほかで変わった行を反映します。行を見分けるために \`rowId\` が必要です。渡した項目だけを書き換え、選択、スクロール、保存していない編集は残ります。

{{ex:live}}

\`\`\`ts
socket.onmessage = (e) => grid.syncRows({ upsert: JSON.parse(e.data) })
grid.syncRows({ remove: ['S101'] })
\`\`\`

届くたびに呼んで構いません。短い間の呼び出しは、まとめて1回で描きます。

## ストリーミング

\`stream\` は、届いた分から行を足します。応答が終わる前に、最初の行が見えます。

\`\`\`ts
import { readNdjson } from 'rangegrid'

await grid.stream(readNdjson(await fetch('/api/logs'))) // 1 行ずつの JSON
\`\`\`
`],
  },
  'excel-and-csv': {
    title: ['Excel and CSV', 'Excel と CSV'],
    body: [`
Reading and writing \`.xlsx\` is in a separate entry, \`rangegrid/xlsx\`, so it is only loaded when you use it. No other library is needed.

{{ex:files}}

Values, types, [number and date formats](#number-formats), formats, [lines, stripes and headers](#lines-and-spacing), merged cells, widths, frozen panes, formulas, [icons, bars and sparklines](#icons-and-bars), and [heatmaps](#heatmap) are written. Pass an array of \`{ grid, options }\` to make several sheets.

## Open a file

\`\`\`ts
import { readXlsx, sheetToOptions } from 'rangegrid/xlsx'

const [sheet] = await readXlsx(file, { formulas: true }) // file: a Blob, such as from <input type="file">
grid.updateOptions(sheetToOptions(sheet, { header: true })) // the first row becomes the titles
\`\`\`

To load into columns you already have, pass \`columns\` to \`sheetToOptions\`: values go to the column with the same title.

## CSV

\`toCsv()\` returns the rows as they are on screen. For a file that opens in Excel, put \`'\\uFEFF'\` at the start, and use \`sanitize: true\` when the data comes from users, so that text such as \`=cmd\` is not run as a formula.
`, `
\`.xlsx\` の読み書きは、別の入口 \`rangegrid/xlsx\` に分けてあり、使うときだけ読み込まれます。ほかのライブラリは要りません。

{{ex:files}}

値、種類、[表示形式](#number-formats)、書式、[線、しま模様、見出し](#lines-and-spacing)、結合、列幅、固定、数式、[アイコン、棒、折れ線](#icons-and-bars)、[ヒートマップ](#heatmap)を書き出します。\`{ grid, options }\` の配列を渡すと、複数のシートになります。

## ファイルを開く

\`\`\`ts
import { readXlsx, sheetToOptions } from 'rangegrid/xlsx'

const [sheet] = await readXlsx(file, { formulas: true }) // file は <input type="file"> などの Blob
grid.updateOptions(sheetToOptions(sheet, { header: true })) // 1 行目を列名にする
\`\`\`

決まった列に読み込むには、\`sheetToOptions\` に \`columns\` を渡します。見出しの名前が同じ列に、値を振り分けます。

## CSV

\`toCsv()\` は、画面と同じ並びで返します。Excel で開くファイルにするときは、先頭に \`'\\uFEFF'\` を付けます。利用者が入力したデータなら \`sanitize: true\` を付けると、\`=cmd\` のような文字が数式として動くのを防げます。
`],
  },
  theme: {
    title: ['Theme', '見た目'],
    body: [`
Set \`theme\` to \`'light'\`, \`'dark'\` or \`'auto'\`, which follows the device.

{{ex:theme}}

Colors and the font are CSS variables. Set them on the container or any element around it.

\`\`\`css
.my-grid {
  --rg-accent: #2e7d32;
  --rg-head: #eef3ee;
  --rg-font: 14px/1.4 system-ui, sans-serif;
}
\`\`\`

| Variable | Used for |
|---|---|
| \`--rg-bg\` / \`--rg-ink\` | Background and text |
| \`--rg-line\` | Lines between cells |
| \`--rg-head\` / \`--rg-head-ink\` | Headers |
| \`--rg-accent\` / \`--rg-accent-ink\` | Selection border and buttons |
| \`--rg-area\` / \`--rg-hit\` | Selected area, highlighted headers |
| \`--rg-invalid\` / \`--rg-invalid-ink\` | Errors |
| \`--rg-readonly\` | Read-only text |
| \`--rg-good\` / \`--rg-fair\` / \`--rg-poor\` | High, middle and low icons |
| \`--rg-bar\` / \`--rg-bar-negative\` | Bars |
| \`--rg-heat\` | Heatmap color of the largest value |
| \`--rg-stripe\` | Every other row with \`stripes: true\` |

[Lines, headers and spacing](#lines-and-spacing) are options.
`, `
\`theme\` に \`'light'\`、\`'dark'\`、\`'auto'\`（端末の設定に合わせる）を指定します。

{{ex:theme}}

色と文字は CSS 変数です。表の置き場所か、その外側の要素に指定します。

\`\`\`css
.my-grid {
  --rg-accent: #2e7d32;
  --rg-head: #eef3ee;
  --rg-font: 14px/1.4 system-ui, sans-serif;
}
\`\`\`

| 変数 | 使われる所 |
|---|---|
| \`--rg-bg\` / \`--rg-ink\` | 背景と文字 |
| \`--rg-line\` | セルの間の線 |
| \`--rg-head\` / \`--rg-head-ink\` | 見出し |
| \`--rg-accent\` / \`--rg-accent-ink\` | 選択の枠とボタン |
| \`--rg-area\` / \`--rg-hit\` | 選択範囲、強調した見出し |
| \`--rg-invalid\` / \`--rg-invalid-ink\` | エラー |
| \`--rg-readonly\` | 読み取り専用の文字 |
| \`--rg-good\` / \`--rg-fair\` / \`--rg-poor\` | 上・中・下のアイコン |
| \`--rg-bar\` / \`--rg-bar-negative\` | 棒 |
| \`--rg-heat\` | ヒートマップで最大の値に付く色 |
| \`--rg-stripe\` | \`stripes: true\` の1行おきの色 |

[線、見出し、余白](#lines-and-spacing)は設定で変えます。
`],
  },
  'lines-and-spacing': {
    title: ['Lines, headers and spacing', '線、見出し、余白'],
    body: [`
Change the look of the whole grid with options. All of them can be changed later with \`updateOptions\`.

{{ex:looks}}

| Option | Examples |
|---|---|
| \`gridLines\` | \`false\`, \`'horizontal'\`, \`{ style: 'dotted', color: '#bbb' }\`, \`{ vertical: false, horizontal: { width: 2 } }\` |
| \`stripes\` | \`true\`, \`'#f4f8ff'\` |
| \`headerStyle\` | \`{ background: '#1f3a5f', color: '#fff', bold: false, align: 'center' }\` |
| \`cellPadding\` | \`12\`, \`{ x: 12, y: 6 }\` |

\`headerStyle\` of a column takes priority over that of the grid. The variable \`--rg-stripe\` sets the color of \`stripes: true\`, also for the dark theme.

## Borders of cells

Users draw borders from the toolbar: all sides, the outside, the inside or one side, with a line style and a color. \`setBorder\` does the same.

\`\`\`ts
grid.setBorder('outer', '2px solid #333')
grid.setBorder('inside', '1px dashed #999', { top: 0, left: 0, bottom: 4, right: 2 })
\`\`\`

## In Excel files

\`writeXlsx\` keeps lines, stripes, headers and borders. Excel has only a few thicknesses, so widths become the closest one. It has no setting for the space inside cells, so \`cellPadding\` is not kept.
`, `
表全体の見た目を設定で変えられます。どれも、あとから \`updateOptions\` で変えられます。

{{ex:looks}}

| 設定 | 例 |
|---|---|
| \`gridLines\` | \`false\`、\`'horizontal'\`、\`{ style: 'dotted', color: '#bbb' }\`、\`{ vertical: false, horizontal: { width: 2 } }\` |
| \`stripes\` | \`true\`、\`'#f4f8ff'\` |
| \`headerStyle\` | \`{ background: '#1f3a5f', color: '#fff', bold: false, align: 'center' }\` |
| \`cellPadding\` | \`12\`、\`{ x: 12, y: 6 }\` |

列の \`headerStyle\` は、表全体の \`headerStyle\` より優先します。\`stripes: true\` の色は CSS 変数 \`--rg-stripe\` で、暗いテーマ用にも変えられます。

## セルの罫線

利用者はツールバーから、すべて、外枠、内側、一辺だけの罫線を、線の種類と色を選んで引けます。\`setBorder\` でも同じことができます。

\`\`\`ts
grid.setBorder('outer', '2px solid #333')
grid.setBorder('inside', '1px dashed #999', { top: 0, left: 0, bottom: 4, right: 2 })
\`\`\`

## Excel ファイル

\`writeXlsx\` は、線、しま模様、見出し、罫線を残します。Excel の線の太さは数種類だけなので、近い太さになります。セルの中の余白は Excel に設定がないため、\`cellPadding\` は残りません。
`],
  },
  language: {
    title: ['Language', '言語'],
    body: [`
The grid uses the \`lang\` of your page, or the language of the browser. Set \`locale\` to choose one. It changes menus and messages, how numbers are written, the calendar, and the sort order of text.

{{ex:language}}

English is built in. Import the others you need:

\`\`\`ts
import { Grid, registerLocales } from 'rangegrid'
import { de, fr } from 'rangegrid/locales'

registerLocales({ de, fr })
const grid = new Grid(element, { data, columns, locale: 'de' })

grid.updateOptions({ locale: 'fr' }) // switch at any time
\`\`\`

| Tag | Language | Import |
|---|---|---|
| \`en\` | English | built in |
| \`zh-CN\` | Chinese, simplified | \`zhCN\` |
| \`zh-TW\` | Chinese, traditional | \`zhTW\` |
| \`ja\` | Japanese | \`ja\` |
| \`ko\` | Korean | \`ko\` |
| \`de\` | German | \`de\` |
| \`fr\` | French | \`fr\` |
| \`es\` | Spanish | \`es\` |
| \`pt-BR\` | Portuguese, Brazil | \`ptBR\` |

To enable all of them, use \`registerLocales(locales)\`. A regional tag such as \`de-AT\` uses the closest text, and unknown languages use English.

## Numbers

In German, 1234.5 is shown and typed as \`1234,5\`, and copied that way so that a German Excel reads it. \`getValue\`, \`getData\` and \`toCsv\` always use plain numbers with a decimal point.

## Change the text or add a language

\`labels\` replaces single texts. For a new language, start from English.

\`\`\`ts
new Grid(element, { data, labels: { empty: 'Nothing here yet' } })

import { en } from 'rangegrid/locales'
registerLocales({ it: { ...en, copy: 'Copia', cut: 'Taglia' } })
\`\`\`

Dates are always shown as \`2027-01-05\`. Use \`formatter\` for another style. Right-to-left layout is not supported.
`, `
表は、ページの \`lang\`、なければブラウザの言語に合わせます。\`locale\` で選ぶこともできます。メニューや知らせの文字、数の書き方、カレンダー、文字の並び順が変わります。

{{ex:language}}

英語は最初から入っています。ほかは、必要なものを読み込みます。

\`\`\`ts
import { Grid, registerLocales } from 'rangegrid'
import { de, fr } from 'rangegrid/locales'

registerLocales({ de, fr })
const grid = new Grid(element, { data, columns, locale: 'de' })

grid.updateOptions({ locale: 'fr' }) // いつでも切り替えられる
\`\`\`

| 指定 | 言語 | 読み込む名前 |
|---|---|---|
| \`en\` | 英語 | 最初から入っている |
| \`zh-CN\` | 中国語（簡体字） | \`zhCN\` |
| \`zh-TW\` | 中国語（繁体字） | \`zhTW\` |
| \`ja\` | 日本語 | \`ja\` |
| \`ko\` | 韓国語 | \`ko\` |
| \`de\` | ドイツ語 | \`de\` |
| \`fr\` | フランス語 | \`fr\` |
| \`es\` | スペイン語 | \`es\` |
| \`pt-BR\` | ポルトガル語（ブラジル） | \`ptBR\` |

すべて使えるようにするには \`registerLocales(locales)\` とします。\`de-AT\` のような地域つきの指定では最も近い文字を使い、用意のない言語では英語になります。

## 数の書き方

ドイツ語では、1234.5 を \`1234,5\` と表示し、同じ書き方で入力できます。コピーも同じ書き方なので、ドイツ語の Excel で正しく読めます。\`getValue\`、\`getData\`、\`toCsv\` は、いつも小数点が \`.\` のふつうの数です。

## 文字を変える、言語を足す

\`labels\` で、一部の文字だけを差し替えられます。新しい言語は、英語を元に作ります。

\`\`\`ts
new Grid(element, { data, labels: { empty: 'まだ何もありません' } })

import { en } from 'rangegrid/locales'
registerLocales({ it: { ...en, copy: 'Copia', cut: 'Taglia' } })
\`\`\`

日付は、いつも \`2027-01-05\` の形で出ます。変えるには \`formatter\` を使います。右から左へ書く言語の配置には対応していません。
`],
  },
  keyboard: {
    title: ['Keyboard and accessibility', 'キー操作と読み上げ'],
    body: [`
Everything can be done from the keyboard. On a Mac, use Cmd in place of Ctrl.

| Key | Action |
|---|---|
| Arrows, Tab, Enter | Move |
| Shift + arrows | Extend the selection |
| Ctrl + arrows | Jump to the edge of the data |
| Home / End, Ctrl + Home / End | Start / end of the row, or of the grid |
| Enter, F2, or just type | Edit |
| Esc | Cancel editing |
| Alt + Enter | New line in a cell |
| Ctrl + Enter while editing | Fill the whole selection |
| Ctrl + C / X / V | Copy, cut, paste |
| Ctrl + Z / Y | Undo, redo |
| Ctrl + D / R | Fill down / right |
| Ctrl + M | Merge or unmerge |
| Ctrl + B / I / U | Bold, italic, underline |
| Ctrl + F | Search |
| Ctrl + A | Select all |
| Shift + Space / Ctrl + Space | Select rows / columns |
| Ctrl + + / Ctrl + - | Insert / remove the selected rows or columns |
| Shift + F10 | Context menu |
| Alt + Shift + Down | Column menu |
| Alt + Down | Open the choices or calendar |
| Alt + Right / Left | Expand / collapse a row |

Set \`enterKey: 'move'\` to go down with Enter as in Excel, and use \`beforeKeyDown\` to stop or replace a key.

## Screen readers

The active cell, the size of the selection, errors and results of sorting are announced. Give the grid a name with \`ariaLabel\`. The structure of rows and cells is not exposed to screen readers yet.
`, `
すべての操作をキーボードだけでできます。Mac では Ctrl の代わりに Cmd を使います。

| キー | 動き |
|---|---|
| 矢印、Tab、Enter | 移動 |
| Shift + 矢印 | 選択範囲を広げる |
| Ctrl + 矢印 | データの端まで移動 |
| Home / End、Ctrl + Home / End | 行の端 / 表の端へ |
| Enter、F2、またはそのまま入力 | 編集 |
| Esc | 編集の取り消し |
| Alt + Enter | セルの中で改行 |
| 編集中に Ctrl + Enter | 選択範囲すべてに入れる |
| Ctrl + C / X / V | コピー、切り取り、貼り付け |
| Ctrl + Z / Y | 元に戻す、やり直す |
| Ctrl + D / R | 下へ / 右へ複製 |
| Ctrl + M | 結合 / 解除 |
| Ctrl + B / I / U | 太字、斜体、下線 |
| Ctrl + F | 検索 |
| Ctrl + A | すべて選択 |
| Shift + Space / Ctrl + Space | 行 / 列を選択 |
| Ctrl + + / Ctrl + - | 選んだ行か列の追加 / 削除 |
| Shift + F10 | 右クリックメニュー |
| Alt + Shift + ↓ | 列のメニュー |
| Alt + ↓ | 選択肢やカレンダーを開く |
| Alt + → / ← | 行を開く / たたむ |

Excel のように Enter で下へ動くには \`enterKey: 'move'\` を指定します。キー操作を止める、置き換えるには \`beforeKeyDown\` を使います。

## スクリーンリーダー

いまのセル、選択範囲の大きさ、エラー、並べ替えの結果などを読み上げます。\`ariaLabel\` で表に名前を付けてください。行とセルの関係を伝える表の構造には、まだ対応していません。
`],
  },
  limits: {
    title: ['Browsers and limits', '動く環境と制限'],
    body: [`
All automated tests run in Chrome. The main operations were also checked in Firefox 162, in WebKit on macOS (the engine of Safari) and in WebKitGTK, and the demo was operated by hand on an Android phone.

Reading and writing \`.xlsx\` needs Chrome 103, Safari 16.4, Firefox 113 or later.

## Good to know

- Merged cells look unmerged, and rows cannot be moved, while the grid is sorted, filtered, grouped, split into pages, or used as a tree
- With \`dataSource\`, adding and removing rows, merging, grouping, trees, pages and formulas are not available
- \`getChanges()\` does not include the order of rows. Use \`rowsMove\` or \`getData()\` if you store it

## Not available yet

Pivot tables, full charts, right-to-left layout, table structure for screen readers, and \`.xls\` files.
`, `
自動テストはすべて Chrome で行っています。主な操作は、Firefox 162、macOS の WebKit（Safari のエンジン）、WebKitGTK でも確かめ、Android の実機でもデモを手で操作して確かめました。

\`.xlsx\` の読み書きには、Chrome 103、Safari 16.4、Firefox 113 以降が必要です。

## 知っておくこと

- 並べ替え、絞り込み、グループ化、ページ分け、親子の行の間は、結合が外れて見え、行の移動もできません
- \`dataSource\` を使うと、行の追加と削除、結合、グループ化、親子の行、ページ分け、数式は使えません
- \`getChanges()\` は行の順番の変化を含みません。順番も保存するなら、\`rowsMove\` か \`getData()\` を使ってください

## まだないもの

ピボット、本格的なグラフ、右から左へ書く言語の配置、スクリーンリーダー向けの表の構造、\`.xls\` 形式。
`],
  },
  options: {
    title: ['Options', '設定'],
    body: [`
Pass these to \`new Grid(element, options)\` or as props. Change them later with \`updateOptions\`. For \`onXxx\`, see the [event list](#event-list).

{{api:options}}
`, `
\`new Grid(element, options)\` か props に渡します。あとから変えるには \`updateOptions\` を使います。\`onXxx\` は[イベント一覧](#event-list)にあります。

{{api:options}}
`],
  },
  'column-options': {
    title: ['Column options', '列の設定'],
    body: [`
Settings for each item of \`columns\`.

{{api:columns}}
`, `
\`columns\` の 1 つずつに書ける設定です。

{{api:columns}}
`],
  },
  methods: {
    title: ['Methods', 'メソッド'],
    body: [`
Methods and properties of \`Grid\`. \`row\` is the row number on screen, starting at 0. See [React](#react), [Vue](#vue) and [Angular](#angular) for how to get the \`Grid\` there.

{{api:methods}}
`, `
\`Grid\` のメソッドと値です。\`row\` は画面上の行番号で、0 から数えます。フレームワークでの \`Grid\` の受け取り方は、[React](#react)、[Vue](#vue)、[Angular](#angular) を見てください。

{{api:methods}}
`],
  },
  'event-list': {
    title: ['Event list', 'イベント一覧'],
    body: [`
Use \`grid.on('change', …)\` or the option \`onChange\`. Nothing fires while the grid is being created.

{{api:events}}

## Before an action

These are options only. Return \`false\` to cancel.

{{api:hooks}}
`, `
\`grid.on('change', …)\` か、設定の \`onChange\` で受け取ります。表を作っている間は届きません。

{{api:events}}

## 直前に呼ばれるもの

設定にだけ書けます。\`false\` を返すと取り消します。

{{api:hooks}}
`],
  },
  types: {
    title: ['Types', '型'],
    body: [`
Objects used by options, methods and events. All of them can be imported from \`rangegrid\`.

{{api:types}}
`, `
設定、メソッド、イベントで使う型です。どれも \`rangegrid\` から読み込めます。

{{api:types}}
`],
  },
}
