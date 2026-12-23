<!-- scripts/site.mjs -->
# rangegrid の使い方と API

[English](API.md) / [README](README.ja.md)

- はじめに: [クイックスタート](#クイックスタート)、[React](#react)、[Vue](#vue)、[Angular](#angular)
- データと列: [データ](#データ)、[列](#列)、[セルの種類](#セルの種類)、[入力の確認](#入力の確認)、[セルの作り込み](#セルの作り込み)、[イベント](#イベント)
- 編集: [選択とコピー](#選択とコピー)、[セル結合](#セル結合)、[書式とコメント](#書式とコメント)、[数式](#数式)、[行と列の操作](#行と列の操作)
- 見せ方: [並べ替えと絞り込み](#並べ替えと絞り込み)、[グループ化と小計](#グループ化と小計)、[親子の行](#親子の行)、[行の明細](#行の明細)、[パネルとメニュー](#パネルとメニュー)、[ページ分け](#ページ分け)
- 大量データとファイル: [サーバーから読み込む](#サーバーから読み込む)、[リアルタイム更新](#リアルタイム更新)、[Excel と CSV](#excel-と-csv)
- 見た目と言語: [見た目](#見た目)、[言語](#言語)、[キー操作と読み上げ](#キー操作と読み上げ)、[動く環境と制限](#動く環境と制限)
- API 一覧: [設定](#設定)、[列の設定](#列の設定)、[メソッド](#メソッド)、[イベント一覧](#イベント一覧)、[型](#型)

## クイックスタート

3つの手順で、編集できる表をページに置けます。

### 1. インストール

```sh
npm install rangegrid
```

### 2. 置き場所を作る

表は置き場所いっぱいに広がるので、高さを決めておきます。

```html
<div id="grid" style="height: 400px"></div>
```

### 3. 表を作る

行を `data` に、列の設定を `columns` に渡します。

```ts
import { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const grid = new Grid(element, {
  data: [
    { name: '六角ボルト M8', qty: 120, price: 40, due: '2027-01-15' },
    { name: 'ステンレス板', qty: 15, price: 3250, due: '2027-01-22' },
    { name: '軸受 6204', qty: 40, price: 680, due: '2027-02-03' },
  ],
  columns: [
    { key: 'name', title: '品名', width: 160 },
    { key: 'qty', title: '数量', type: 'numeric' },
    { key: 'price', title: '単価', type: 'numeric', format: { style: 'currency', currency: 'JPY' } },
    { key: 'due', title: '納期', type: 'date' },
  ],
})
```

### 次に読むページ

- [列](#列): 幅、見出しのグループ、集計、計算列
- [選択とコピー](#選択とコピー): 範囲を選んでできること
- [データ](#データ): 内容の取り出しと、変わった分だけの保存

## React

`rangegrid/react` の `DataGrid` を使います。設定はすべて props で渡し、`ref` から `Grid` の[メソッド](#メソッド)を呼べます。React 18 以上が必要です。

```tsx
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
```

### data と columns は作り直さない

`data` か `columns` の参照が変わると読み込み直すので、選択と「元に戻す」の履歴が消えます。部品の外に書くか、`useState` や `useMemo` で持ってください。編集のたびに `data` へ書き戻す必要はありません。保存するときに `getData()` か `getChanges()` で読み出します。イベントの関数は、描画のたびに変わっても構いません。

### Next.js

部品には `'use client'` が付いています。サーバーでも import でき、描画はブラウザで行います。

## Vue

`rangegrid/vue` の `DataGrid` を使います。設定は props で、イベントは `@` で受け取り、[メソッド](#メソッド)は `ref.value.grid` から呼びます。Vue 3.3 以上が必要です。

```vue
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
```

`data` か `columns` を新しい配列に差し替えると読み込み直します。配列の中身を書き換えても反映しないので、`setValue` か `syncRows` を使ってください。

## Angular

`rangegrid/angular` の `RangeGrid`（standalone の部品）を使います。Angular 20 以上が必要です。

```ts
import { Component } from '@angular/core'
import type { Grid } from 'rangegrid'
import { RangeGrid } from 'rangegrid/angular'

@Component({
  selector: 'app-orders',
  imports: [RangeGrid],
  styles: 'range-grid { height: 400px }',
  template: `
    <button (click)="grid?.undo()">元に戻す</button>
    <range-grid [data]="rows" [columns]="columns" [options]="options"
      (ready)="grid = $event" (gridChange)="save($event.changes)" />`,
})
export class Orders {
  grid?: Grid
  rows = [{ name: 'ボルト', qty: 10 }]
  columns = [{ key: 'name', title: '品名' }, { key: 'qty', title: '数量', type: 'numeric' as const }]
  options = { fixedCols: 1 }
  save(changes: unknown[]) { console.log(changes) }
}
```

スタイルは `angular.json` の `styles` に `"node_modules/rangegrid/dist/style.css"` を足して読み込みます。

| 出力 | 受け取るもの |
|---|---|
| `ready` | メソッドを呼ぶための `Grid` |
| `gridChange` | `{ changes, source }` |
| `gridSelect` | 選択範囲 |
| `gridSort` / `gridFilter` | いまの並べ替え / 絞り込み |

ほかのイベントは、`options` に `onXxx` を書いて受け取ります。入力は、参照が変わったときに反映します。

## データ

行はオブジェクトでも配列でも渡せます。渡した配列は書き換えません。表の中に写しを持ち、内容はメソッドで読み出します。`'address.city'` のようなキーで、入れ子の中も指せます。

```ts
const grid = new Grid(element, {
  data: [
    { id: 1, name: '森のカフェ', address: { city: '京都' } },
    { id: 2, name: '港書店', address: { city: '神戸' } },
  ],
  columns: [
    { key: 'id', title: 'ID', width: 60, readOnly: true },
    { key: 'name', title: '名前', width: 160 },
    { key: 'address.city', title: '都市' },
  ],
  onChange: () => console.log('unsaved changes'),
})

// 差分を取得
const { added, updated, removed } = grid.getChanges()
console.log({ added, updated, removed })

// 保存済みにする
grid.markSaved()
```

### 変わった分だけ保存する

```ts
const { added, updated, removed } = grid.getChanges()
await fetch('/api/orders', { method: 'POST', body: JSON.stringify({ added, updated, removed }) })
grid.markSaved() // 次の差分は、ここが起点になる
```

### 行番号

2種類あります。`row` は並べ替えと絞り込みをした後の画面上の位置、`sourceRow` は元データでの位置です。どちらも 0 から数えます。`toSourceRow` と `toVisualRow` で変換できます。

### よく使うメソッド

| メソッド | すること |
|---|---|
| `getData()` / `setData(rows)` | 全体を読む / 入れ替える |
| `getValue(row, key)` / `setValue(row, key, value)` | 1 セル |
| `getRange(range)` / `setRange(row, col, values)` | 範囲を 2 次元配列で |
| `batch(() => { … })` | 複数の変更を、元に戻す 1 回分にまとめる |
| `undo()` / `redo()` | 履歴 |

## 列

列には `key` と、たいていは `title` を書きます。同じ `group` の列は、上の見出しでまとまります。`summary` で最下行に集計が付き、`compute` で行のほかの値から計算した列になります。

```ts
const grid = new Grid(element, {
  data: [
    { name: '佐藤', math: 82, english: 91 },
    { name: '鈴木', math: 74, english: 68 },
    { name: '高橋', math: 95, english: 88 },
  ],
  fixedCols: 1,
  columns: [
    { key: 'name', title: '名前', width: 130 },
    { key: 'math', group: '点数', title: '数学', type: 'numeric', summary: 'avg' },
    { key: 'english', group: '点数', title: '英語', type: 'numeric', summary: 'avg' },
    { key: 'total', title: '合計', type: 'numeric', compute: (row) => row.math + row.english, summary: 'max' },
  ],
})

// 合計を先頭へ
grid.moveColumns(3, 1, 0)

// 数学を隠す
grid.hideColumns(['math'])

// すべて表示
grid.showColumns()
```

利用者は、見出しをつかんで列を動かし、境目をつかんで幅を変え、見出しのメニューから隠したり固定したりできます。`allowColumnLayout: false` で止められます。

### 見た目を覚えておく

`getState()` は、並べ替え、絞り込み、列の順番や幅を返します。保存しておき、`initialState` で戻します。

```ts
const saved = localStorage.getItem('orders-view')
const grid = new Grid(element, { data, columns, initialState: saved ? JSON.parse(saved) : undefined })

const save = () => localStorage.setItem('orders-view', JSON.stringify(grid.getState()))
grid.on('columnsChange', save)
grid.on('sort', save)
grid.on('filter', save)
```

列に書けることは、[列の設定](#列の設定)にすべてあります。

## セルの種類

`type` で、値の編集のしかた、確認、見せ方が決まります。

```ts
const grid = new Grid(element, {
  data: [
    { text: '椅子', num: 12800, check: true, one: 'm', many: ['a', 'b'], date: '2027-04-01', time: '09:30', link: 'https://example.com' },
    { text: '机', num: 34500, check: false, one: 's', many: ['c'], date: '2027-04-08', time: '14:00', link: null },
    { text: null, num: null, check: false, one: null, many: null, date: null, time: null, link: null },
  ],
  columns: [
    { key: 'text', title: 'text', placeholder: '入力' },
    { key: 'num', title: 'numeric', type: 'numeric', format: { useGrouping: true } },
    { key: 'check', title: 'checkbox', type: 'checkbox', width: 90 },
    { key: 'one', title: 'select', type: 'select', options: [{ value: 's', label: '小' }, { value: 'm', label: '中' }] },
    { key: 'many', title: 'multiselect', type: 'multiselect', options: [{ value: 'a', label: '赤' }, { value: 'b', label: '青' }, { value: 'c', label: '緑' }] },
    { key: 'date', title: 'date', type: 'date' },
    { key: 'time', title: 'time', type: 'time', width: 80 },
    { key: 'link', title: 'link', type: 'link', width: 160 },
  ],
})
```

| 種類 | 保存される値 | 補足 |
|---|---|---|
| `text` | 文字列 | 既定 |
| `numeric` | 数値 | `format` に `Intl.NumberFormat` の設定を渡せる |
| `checkbox` | true / false | `checkedValue` と `uncheckedValue` で、保存する値を変えられる |
| `select` | 文字列か数値 | `strict: false` で自由入力も受け付ける。`options` を関数にすると、サーバーに候補を問い合わせられる |
| `multiselect` | 配列 | |
| `date` | `'2027-01-05'` | `2027/1/5`、`2027年1月5日`、`1/5` も受け付ける。カレンダーが開く |
| `time` / `datetime` | `'09:30'` / `'2027-01-05 09:30'` | `午後9:30` なども受け付ける |
| `link` | 文字列 | http、https、mailto、tel だけがリンクになる |
| `password` | 文字列 | 伏せ字で表示し、コピーされない |

その種類として読めない入力は、残したままエラーの印を付けるので、利用者が見て直せます。受け付けないようにするには `allowInvalid: false` を指定します。

## 入力の確認

`validator` から `false` か文を返すと、セルに印が付きます。文は、セルにポインターを合わせると出て、スクリーンリーダーでも読まれます。`required` は空のセルに印を付けます。

```ts
const grid = new Grid(element, {
  data: [
    { email: 'aoi@example.com', age: 34 },
    { email: 'ben.example.com', age: 210 },
    { email: null, age: 27 },
  ],
  columns: [
    { key: 'email', title: 'メール', width: 200, required: true, validator: (v) => /@/.test(String(v)) || 'メールアドレスを入力してください' },
    { key: 'age', title: '年齢', type: 'numeric', validator: (v) => v === null || (v >= 0 && v <= 130) || '0から130で入力してください' },
  ],
})

// すべて確認
console.log(grid.validate())
```

`grid.validate()` は、絞り込みで隠れた行も含めてすべて確かめ、正しくないセルを返します。保存の前に呼んでください。編集でエラーが残ったときは、`invalid` イベントが届きます。

## セルの作り込み

まず、文字だけを変える `formatter` で足りるか試し、足りないときにほかを使います。

| 設定 | 使いどころ |
|---|---|
| `formatter` | 別の文字で見せる。絞り込みと検索もこの文字で行う |
| `parser` | 入力や貼り付けの文字を、自分の値に変える |
| `renderer` | セルの中を自由に描く |
| `editor` | 独自の入力部品 |

```ts
const grid = new Grid(element, {
  data: [
    { task: '設計', done: 100 },
    { task: '開発', done: 45 },
    { task: '試験', done: 10 },
  ],
  columns: [
    { key: 'task', title: '作業', width: 140 },
    { key: 'done', title: '進み（ダブルクリック）', type: 'numeric', width: 230,
      renderer: (el, value) => {
        const bar = document.createElement('div')
        bar.style.cssText = `width:${value}%;height:12px;margin-top:4px;background:#1a5fd0`
        el.replaceChildren(bar)
      },
      editor: (host, { value, commit }) => {
        const input = document.createElement('input')
        input.type = 'range'
        input.value = value
        input.addEventListener('change', () => commit(Number(input.value)))
        host.append(input)
        input.focus()
      } },
  ],
})
```

利用者が入力した文字を `renderer` で出すときは、`innerHTML` ではなく `textContent` を使ってください。文字列を返せば、表が安全に表示します。

## イベント

設定に `onXxx` と書くか、あとから `grid.on('xxx', …)` で受け取ります。`on` の返り値を呼ぶと、受け取りをやめます。`before` で始まる設定は直前に呼ばれ、`false` を返すと操作を取り消せます。

```ts
const grid = new Grid(element, {
  data: [['りんご', 3], ['梨', 5], ['すもも', 8]],
  columns: [{ title: '果物', width: 140 }, { title: '個数', type: 'numeric' }],
  onChange: (changes, source) => console.log('change', source, changes),
  onSelect: (ranges) => console.log('select', ranges),
  // Return false to cancel
  beforeRowsRemove: (rows) => rows.length < 3,
})
```

`source` で、変更のきっかけがわかります。`edit`、`paste`、`cut`、`clear`、`fill`、`merge`、`move`、`undo`、`redo` のほか、メソッドによる変更は `api`、空き行の自動追加は `auto` です。

名前は[イベント一覧](#イベント一覧)にすべてあります。

## 選択とコピー

ドラッグで範囲を選び、Ctrl を押しながらだと範囲を足せます。コピーと貼り付けは、Excel や Google スプレッドシートとの間でも、どちら向きにもできます。

```ts
const grid = new Grid(element, {
  data: [
    ['月', 10, 100], ['火', 20, 200], ['水', 30, 300],
    [null, null, null], [null, null, null], [null, null, null],
  ],
  columns: [{ title: '曜日' }, { title: 'A', type: 'numeric' }, { title: 'B', type: 'numeric' }],
})
```

試せること:

- 選ばれている範囲をコピーして、空の行に貼り付ける
- 広めの範囲を選んでから貼り付ける。範囲いっぱいに繰り返します
- 角の小さな四角をドラッグする。「10、20、30」や「月、火、水」の続きが入ります
- 選択範囲の枠をドラッグして、セルを動かす

スマートフォンでは、セルを1回触ると選択、もう1回触ると編集です。

### できることを制限する

| 設定 | 効果 |
|---|---|
| `selectionMode: 'single'` | 1 セルずつしか選べない |
| `fillHandle: false` | オートフィルなし。`'vertical'` なら縦だけ |
| `allowMoveCells: false` | 枠をつかんだ移動なし |
| `beforeCopy` / `beforePaste` | 内容を差し替える、止める |

## セル結合

利用者は Ctrl+M か右クリックで結合できます。最初から結合しておくには `merges` を指定します。Excel との間も含めて、コピーしても結合は保たれます。

```ts
const grid = new Grid(element, {
  data: [
    ['東京', '渋谷', 420], [null, '上野', 380],
    ['大阪', '梅田', 510], [null, '難波', 470],
  ],
  columns: [{ title: '都市' }, { title: '店舗' }, { title: '売上', type: 'numeric' }],
  merges: [
    { top: 0, left: 0, bottom: 1, right: 0 },
    { top: 2, left: 0, bottom: 3, right: 0 },
  ],
})

// 選択範囲を結合 / 解除
grid.toggleMerge()
```

結合すると、最初の空でない値が残ります。並べ替え、絞り込み、グループ化、ページ分けの間は結合が外れて見え、戻すとまた現れます。いまの結合は `getMerges()` で読めます。

## 書式とコメント

書式の付け方は2つあります。利用者や `setFormat` が付けた書式はセルに残り、保存できます。`cells` はいまの値から見た目を決めるので、条件付き書式に向いています。

```ts
const grid = new Grid(element, {
  data: [
    { item: '家賃', plan: 1200, actual: 1200 },
    { item: '旅費', plan: 300, actual: 460 },
    { item: '消耗品', plan: 150, actual: 90 },
  ],
  columns: [
    { key: 'item', title: '項目', width: 140 },
    { key: 'plan', title: '予算', type: 'numeric' },
    { key: 'actual', title: '実績', type: 'numeric' },
  ],
  formats: [{ sourceRow: 1, key: 'actual', format: { comment: '展示会の分を含む' } }],
  cells: ({ column, rowData }) => (column.key === 'actual' && rowData.actual > rowData.plan ? { format: { color: '#a32014', bold: true } } : undefined),
})

// 選択範囲に色を付ける
grid.setFormat({ background: '#fff1a8' })

// 外枠を付ける
grid.setBorder('outer', '2px solid #333')
```

```ts
const saved = JSON.stringify(grid.getFormats())
new Grid(element, { data, columns, formats: JSON.parse(saved) })
```

書式に指定できるのは `bold`、`italic`、`underline`、`color`、`background`、`align`、`valign`、`border`、`comment`、`readOnly`、`className` です。メニューから外すには、`allowFormat: false` と `allowComment: false` を指定します。

## 数式

`formulas: true` にすると、`=` で始まる文字を計算します。参照は A1 形式で、行や列を追加、削除、移動しても付いてきます。

```ts
const grid = new Grid(element, {
  formulas: true,
  data: [
    { name: '設計費', qty: 1, price: 1800, total: '=B1*C1' },
    { name: '組み立て', qty: 3, price: 450, total: '=B2*C2' },
    { name: '合計', qty: null, price: null, total: '=SUM(D1:D2)' },
  ],
  columns: [
    { key: 'name', title: '項目', width: 140 },
    { key: 'qty', title: '数量', type: 'numeric' },
    { key: 'price', title: '単価', type: 'numeric' },
    { key: 'total', title: '金額', type: 'numeric', format: { useGrouping: true } },
  ],
})
```

`getValue` は計算結果を、`getRawValue` は式を返します。

- `SUMIFS`、`VLOOKUP`、`XLOOKUP`、`IF`、`TEXT` など 110 以上の関数が使えます。一覧は `formulaFunctions` で取れます
- 関数名は英語、引数の区切りは `,`、小数点は `.` です。どの言語でも同じです
- 別のシートへの参照、結果が複数セルに広がる式、名前の定義には対応していません

同じ行の値だけで決まるなら、[列](#列)の `compute` のほうが簡単です。

## 行と列の操作

利用者は、右クリックや見出しのドラッグで、行と列を追加、削除、移動、非表示、固定できます。それぞれにメソッドもあり、どれも元に戻せます。

```ts
const grid = new Grid(element, {
  data: Array.from({ length: 12 }, (_, i) => ({ no: i + 1, task: '作業' + (i + 1) })),
  columns: [{ key: 'no', title: 'No.', type: 'numeric', width: 70 }, { key: 'task', title: '作業', width: 180 }],
  fixedRows: 1,
  rowCheck: true,
})

// 2行目に追加
grid.insertRows(1, [{ no: 0, task: 'New' }])

// 2行目を削除
grid.removeRows(1)

// 元に戻す
grid.undo()
```

| 行 | 列 |
|---|---|
| `insertRows` / `removeRows` | `insertColumns` / `removeColumns` |
| `moveRows` | `moveColumns` |
| `hideRows` / `showRows` | `hideColumns` / `showColumns` |
| `freezeRows` | `freezeColumns` |
| `setRowHeight` | `setColumnWidth` / `fitColumns` |

追加した行には、各列の `defaultValue` が入ります。末尾にいつも空の行を置くには `minSpareRows` を、利用者に操作させないには `allowInsertRow` や `allowRemoveRow` などを使います。

## 並べ替えと絞り込み

列見出しのメニューから、並べ替え、値での絞り込み、条件での絞り込みができます。並べ替えは複数の列でできます。

```ts
const grid = new Grid(element, {
  data: rows,
  columns: [
    { key: 'customer', title: '得意先', width: 170 },
    { key: 'area', title: '地域' },
    { key: 'qty', title: '数量', type: 'numeric', summary: 'sum' },
    { key: 'due', title: '納期', type: 'date' },
  ],
  initialState: { sort: [{ key: 'area', order: 'asc' }, { key: 'qty', order: 'desc' }] },
})

// 数量150以上
grid.setFilter('qty', { conditions: [{ op: 'gte', value: 150 }] })

// 解除
grid.setFilter('qty', null)
grid.setSort(null)
```

絞り込みには、`values`（表示されている文字の一覧）、`contains`、`conditions` を指定できます。条件は `eq`、`neq`、`gt`、`gte`、`lt`、`lte`、`between`、`contains`、`notContains`、`startsWith`、`endsWith`、`empty`、`notEmpty` です。最下行の集計は、残った行だけで計算します。

### 検索

Ctrl+F で検索欄が開き、画面の外の行も見つけます。コードからは `search(text)` と `findNext()` を使います。

## グループ化と小計

`groupBy` で、同じ値の行を見出しの下にまとめます。`summary` のある列は、見出しに小計が出ます。`groupText` で、同じ月の日付をまとめるなど、まとめ方を変えられます。

```ts
const grid = new Grid(element, {
  data: rows,
  groupBy: ['area', 'due'],
  columns: [
    { key: 'customer', title: '得意先', width: 200 },
    { key: 'area', title: '地域' },
    { key: 'due', title: '納期', type: 'date', groupText: (date) => date.slice(0, 7) },
    { key: 'qty', title: '数量', type: 'numeric', summary: 'sum' },
  ],
})

// すべてたたむ
grid.collapseAll()

// 地域だけでまとめる
grid.setGroupBy(['area'])

// 解除
grid.setGroupBy([])
```

利用者は、列見出しのメニューか[サイドパネル](#パネルとメニュー)で、まとめる列を変えられます。各グループの末尾にも小計の行を出すには `groupFooter: true`、最初は閉じておくには `groupCollapsed: true` を指定します。見出しの行は画面にだけあり、`getData()`、CSV、Excel ファイルには含まれません。

## 親子の行

行は平らに並べ、それぞれに親の id を持たせます。

```ts
const grid = new Grid(element, {
  tree: { id: 'id', parent: 'parentId' },
  data: [
    { id: 1, parentId: null, name: '設計', days: 8 },
    { id: 2, parentId: 1, name: '要件の確認', days: 3 },
    { id: 3, parentId: 1, name: '画面の設計', days: 5 },
    { id: 4, parentId: null, name: '開発', days: 20 },
    { id: 5, parentId: 4, name: '一覧画面', days: 20 },
  ],
  columns: [{ key: 'name', title: '作業', width: 220 }, { key: 'days', title: '日数', type: 'numeric' }],
})

// すべて開く
grid.expandAll()

// すべてたたむ
grid.collapseAll()
```

Alt+→ と Alt+← で開け閉めできます。親を削除すると、子も一緒に消えます。入れ子のデータは `flattenTree(data, 'children')` でこの形にできます。項目の名前は `id` と `parent` になります。

## 行の明細

行を開くと、すぐ下に好きな内容を出せます。別の表を置くこともできます。`render` は中身を入れる要素を受け取ります。片付けの関数を返すと、閉じるときに呼ばれます。

```ts
const grid = new Grid(element, {
  data: [
    { order: 'A001', total: 3200, lines: [['ボルト', 2000], ['送料', 1200]] },
    { order: 'A002', total: 800, lines: [['ケース', 800]] },
    { order: 'A003', total: 0, lines: [] },
  ],
  columns: [{ key: 'order', title: '注文', width: 160 }, { key: 'total', title: '合計', type: 'numeric' }],
  detail: {
    height: 90,
    canOpen: (row) => row.lines.length > 0,
    render: (host, { rowData }) => {
      const list = document.createElement('ul')
      for (const [name, amount] of rowData.lines) {
        const li = document.createElement('li')
        li.textContent = `${name}: ${amount}`
        list.append(li)
      }
      host.append(list)
    },
  },
})
```

## パネルとメニュー

`sidePanel` は、列の表示、順番、グループ化、絞り込みを操作する欄です。`statusBar` は、行数と、選択範囲の集計を出します。

```ts
const grid = new Grid(element, {
  data: rows,
  sidePanel: 'columns',
  statusBar: true,
  columns: [
    { key: 'customer', title: '得意先', width: 170 },
    { key: 'area', title: '地域' },
    { key: 'qty', title: '数量', type: 'numeric' },
    { key: 'price', title: '単価', type: 'numeric' },
  ],
  // Add your own item to the context menu
  contextMenu: (items) => [...items, null, { label: '独自の操作', run: () => {} }],
})
```

`contextMenu` と `columnMenu` は、標準の項目を受け取り、出す項目を返す関数にできます。追加、削除、並べ替えができ、標準の項目は `id` で見分けられます。`false` にするとメニューが出なくなります。

## ページ分け

大量のデータもスクロールで扱えるので、ページ分けは必要なときだけ使います。

```ts
const grid = new Grid(element, {
  data: rows,
  pagination: { pageSize: 20, pageSizes: [10, 20, 50] },
  columns: [
    { key: 'id', title: 'ID' },
    { key: 'customer', title: '得意先', width: 180 },
    { key: 'status', title: '状態' },
  ],
})
```

サーバー側で分けるときは、`remoteData: true` を付けて全体の行数を渡します。表は、利用者が求めた条件を知らせるだけになります。

```ts
const load = async () => {
  grid.setLoading(true)
  const { rows, total } = await fetchOrders({ sort: grid.getSort(), filters: grid.getFilters(), page: grid.getPage().page })
  grid.updateOptions({ data: rows, pagination: { pageSize: 50, total } })
  grid.setLoading(false)
}
const grid = new Grid(element, { columns, remoteData: true, pagination: { pageSize: 50 }, onSort: load, onFilter: load, onPage: load })
load()
```

## サーバーから読み込む

画面に見えている行だけを描くので、100 万行までは `data` にそのまま渡せます。データをサーバーに置いたままにするなら `dataSource` を使います。スクロールに合わせて、必要な行だけを取りに行きます。

```ts
const grid = new Grid(element, {
  columns: [
    { key: 'id', title: 'ID', type: 'numeric', readOnly: true },
    { key: 'name', title: '店舗', width: 200 },
  ],
  dataSource: {
    blockSize: 100,
    getRows: async ({ start, end, sort, signal }) => {
      // In a real app: await fetch('/api/stores', { method: 'POST', body: JSON.stringify({ start, end, sort }), signal })
      await new Promise((done) => setTimeout(done, 300))
      signal.throwIfAborted()
      const total = 1_000_000
      const down = sort[0]?.order === 'desc'
      const rows = Array.from({ length: Math.min(end, total) - start }, (_, i) => {
        const id = down ? total - start - i : start + i + 1
        return { id, name: '店舗 ' + id }
      })
      return { rows, total }
    },
  },
  statusBar: true,
})
```

- `getRows` は `start`、`end`、`sort`、`filters` と、`fetch` に渡せる `signal` を受け取ります
- 全体の行数がわからなければ `total` を省きます。続きがある限り、下へ伸びます
- `summary` を返すと、全体の集計を最下行に出せます
- 並べ替えや絞り込みをすると取り直すので、編集は `onChange` で保存してください
- 行の追加と削除はサーバーで行い、`reloadRows()` を呼びます
- 失敗すると、3 回までやり直します。`loadError` で知らせます

## リアルタイム更新

`syncRows` は、ほかで変わった行を反映します。行を見分けるために `rowId` が必要です。渡した項目だけを書き換え、選択、スクロール、保存していない編集は残ります。

```ts
const grid = new Grid(element, {
  rowId: 'code',
  flashChanges: true,
  data: Array.from({ length: 30 }, (_, i) => ({ code: 'S' + (100 + i), price: 1000 + i * 10 })),
  columns: [
    { key: 'code', title: 'コード' },
    { key: 'price', title: '価格', type: 'numeric', format: { useGrouping: true } },
    { key: 'memo', title: 'メモ（入力できます）', width: 200 },
  ],
})

// 更新を受け取る
const code = 'S' + (100 + Math.floor(Math.random() * 7))
grid.syncRows({ upsert: [{ code, price: Math.round(900 + Math.random() * 400) }] })
```

```ts
socket.onmessage = (e) => grid.syncRows({ upsert: JSON.parse(e.data) })
grid.syncRows({ remove: ['S101'] })
```

届くたびに呼んで構いません。短い間の呼び出しは、まとめて1回で描きます。

### ストリーミング

`stream` は、届いた分から行を足します。応答が終わる前に、最初の行が見えます。

```ts
import { readNdjson } from 'rangegrid'

await grid.stream(readNdjson(await fetch('/api/logs'))) // 1 行ずつの JSON
```

## Excel と CSV

`.xlsx` の読み書きは、別の入口 `rangegrid/xlsx` に分けてあり、使うときだけ読み込まれます。ほかのライブラリは要りません。

```ts
const grid = new Grid(element, {
  data: [
    { item: '椅子', qty: 4, price: 128 },
    { item: '机', qty: 2, price: 345 },
  ],
  columns: [
    { key: 'item', title: '品名', width: 140 },
    { key: 'qty', title: '数量', type: 'numeric' },
    { key: 'price', title: '単価', type: 'numeric' },
  ],
})

// .xlsx で保存
download(await writeXlsx(grid, { sheetName: 'Orders' }), 'orders.xlsx')

// CSV を表示
console.log(grid.toCsv())
```

値、種類、書式、結合、列幅、固定、数式を書き出します。`{ grid, options }` の配列を渡すと、複数のシートになります。

### ファイルを開く

```ts
import { readXlsx, sheetToOptions } from 'rangegrid/xlsx'

const [sheet] = await readXlsx(file, { formulas: true }) // file は <input type="file"> などの Blob
grid.updateOptions(sheetToOptions(sheet, { header: true })) // 1 行目を列名にする
```

決まった列に読み込むには、`sheetToOptions` に `columns` を渡します。見出しの名前が同じ列に、値を振り分けます。

### CSV

`toCsv()` は、画面と同じ並びで返します。Excel で開くファイルにするときは、先頭に `'\uFEFF'` を付けます。利用者が入力したデータなら `sanitize: true` を付けると、`=cmd` のような文字が数式として動くのを防げます。

## 見た目

`theme` に `'light'`、`'dark'`、`'auto'`（端末の設定に合わせる）を指定します。

```ts
const grid = new Grid(element, {
  theme: 'dark',
  data: [{ name: '佐藤', score: 82 }, { name: '鈴木', score: 74 }],
  columns: [{ key: 'name', title: '名前' }, { key: 'score', title: '点数', type: 'numeric' }],
})

// ライト
grid.updateOptions({ theme: 'light' })

// ダーク
grid.updateOptions({ theme: 'dark' })

// 端末に合わせる
grid.updateOptions({ theme: 'auto' })
```

色と文字は CSS 変数です。表の置き場所か、その外側の要素に指定します。

```css
.my-grid {
  --rg-accent: #2e7d32;
  --rg-head: #eef3ee;
  --rg-font: 14px/1.4 system-ui, sans-serif;
}
```

| 変数 | 使われる所 |
|---|---|
| `--rg-bg` / `--rg-ink` | 背景と文字 |
| `--rg-line` | セルの間の線 |
| `--rg-head` / `--rg-head-ink` | 見出し |
| `--rg-accent` / `--rg-accent-ink` | 選択の枠とボタン |
| `--rg-area` / `--rg-hit` | 選択範囲、強調した見出し |
| `--rg-invalid` / `--rg-invalid-ink` | エラー |
| `--rg-readonly` | 読み取り専用の文字 |

行と見出しの高さは、設定の `rowHeight` と `headerHeight` で変えます。

## 言語

表は、ページの `lang`、なければブラウザの言語に合わせます。`locale` で選ぶこともできます。メニューや知らせの文字、数の書き方、カレンダー、文字の並び順が変わります。

```ts
const grid = new Grid(element, {
  locale: 'de',
  statusBar: true,
  data: [{ date: '2027-01-05', amount: 1234.5 }, { date: '2027-01-12', amount: 980 }],
  columns: [
    { key: 'date', title: '日付', type: 'date' },
    { key: 'amount', title: '金額', type: 'numeric', width: 150, format: { style: 'currency', currency: 'EUR' } },
  ],
})
```

英語と日本語は最初から入っています。ほかは、必要なものを読み込みます。

```ts
import { Grid, registerLocales } from 'rangegrid'
import { de, fr } from 'rangegrid/locales'

registerLocales({ de, fr })
const grid = new Grid(element, { data, columns, locale: 'de' })

grid.updateOptions({ locale: 'fr' }) // いつでも切り替えられる
```

| 指定 | 言語 | 読み込む名前 |
|---|---|---|
| `en` | 英語 | 最初から入っている |
| `ja` | 日本語 | 最初から入っている |
| `zh-CN` | 中国語（簡体字） | `zhCN` |
| `zh-TW` | 中国語（繁体字） | `zhTW` |
| `ko` | 韓国語 | `ko` |
| `de` | ドイツ語 | `de` |
| `fr` | フランス語 | `fr` |
| `es` | スペイン語 | `es` |
| `pt-BR` | ポルトガル語（ブラジル） | `ptBR` |

すべて使えるようにするには `registerLocales(locales)` とします。`de-AT` のような地域つきの指定では最も近い文字を使い、用意のない言語では英語になります。

### 数の書き方

ドイツ語では、1234.5 を `1234,5` と表示し、同じ書き方で入力できます。コピーも同じ書き方なので、ドイツ語の Excel で正しく読めます。`getValue`、`getData`、`toCsv` は、いつも小数点が `.` のふつうの数です。

### 文字を変える、言語を足す

`labels` で、一部の文字だけを差し替えられます。新しい言語は、英語を元に作ります。

```ts
new Grid(element, { data, labels: { empty: 'まだ何もありません' } })

import { en } from 'rangegrid/locales'
registerLocales({ it: { ...en, copy: 'Copia', cut: 'Taglia' } })
```

日付は、いつも `2027-01-05` の形で出ます。変えるには `formatter` を使います。右から左へ書く言語の配置には対応していません。

## キー操作と読み上げ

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

Excel のように Enter で下へ動くには `enterKey: 'move'` を指定します。キー操作を止める、置き換えるには `beforeKeyDown` を使います。

### スクリーンリーダー

いまのセル、選択範囲の大きさ、エラー、並べ替えの結果などを読み上げます。`ariaLabel` で表に名前を付けてください。行とセルの関係を伝える表の構造には、まだ対応していません。

## 動く環境と制限

自動テストはすべて Chrome で行っています。主な操作は、Firefox 162 と、Safari と同じ系統のエンジンの WebKitGTK でも確かめました。Safari そのもの、スマートフォンの実機、個々のスクリーンリーダー、本物の Excel では確かめていません。

`.xlsx` の読み書きには、Chrome 103、Safari 16.4、Firefox 113 以降が必要です。

### 知っておくこと

- 並べ替え、絞り込み、グループ化、ページ分け、親子の行の間は、結合が外れて見え、行の移動もできません
- `dataSource` を使うと、行の追加と削除、結合、グループ化、親子の行、ページ分け、数式は使えません
- `getChanges()` は行の順番の変化を含みません。順番も保存するなら、`rowsMove` か `getData()` を使ってください

### まだないもの

ピボット、グラフ、右から左へ書く言語の配置、スクリーンリーダー向けの表の構造、`.xls` 形式。

## 設定

`new Grid(element, options)` か props に渡します。あとから変えるには `updateOptions` を使います。`onXxx` は[イベント一覧](#イベント一覧)にあります。

| 名前 | 型 | 説明 |
|---|---|---|
| `data` | `Row[]` | 行のデータ。オブジェクトか配列。渡した配列は書き換えない |
| `columns` | `Column[]` | 省略時はデータの1行目から作る |
| `colHeaders` | `boolean` | 列見出し (既定: `true`) |
| `rowHeaders` | `boolean \| ((row: { row: number; sourceRow: number; rowData: any }) => string)` | 行番号。関数にすると、返した文字を出す (既定: `true`) |
| `rowHeaderWidth` | `number` | 行番号の幅 |
| `rowCheck` | `boolean` | 行番号の横に、行を選ぶチェックを出す (既定: `false`) |
| `autoRowHeight` | `boolean` | wrap の列と改行を含むセルに合わせて、行の高さを広げる。手で変えた高さは優先する (既定: `false`) |
| `rowHeight` | `number` | 行の高さ（px） (既定: `28`) |
| `colWidth` | `number` | 幅を指定していない列の幅 (既定: `110`) |
| `headerHeight` | `number` | 見出し 1 段の高さ (既定: `30`) |
| `stretchCols` | `'last' \| 'all'` | 横に余白があるとき、最後の列（last）か、すべての列（all）を広げて埋める |
| `fixedRows` | `number` | 上端に固定する行の数 (既定: `0`) |
| `fixedCols` | `number` | 左端に固定する列の数 (既定: `0`) |
| `fixedRowsBottom` | `number` | 下端に固定する行の数 (既定: `0`) |
| `fixedColsEnd` | `number` | 右端に固定する列の数 (既定: `0`) |
| `readOnly` | `boolean` | 利用者の編集をすべて止める (既定: `false`) |
| `contextMenu` | `boolean \| ((items: (MenuItem \| null)[], cell: CellEvent \| null) => (MenuItem \| null)[])` | 右クリックメニュー。関数にすると、標準の項目を受け取って並べ替えや追加ができる (既定: `true`) |
| `columnMenu` | `boolean \| ((items: (MenuItem \| null)[], key: Key) => (MenuItem \| null)[])` | 列見出しの並べ替え・絞り込みメニュー (既定: `true`) |
| `allowFormat` | `boolean` | 利用者による書式とコメント（右クリックメニュー、Ctrl+B / I / U、Ctrl+Alt+M） (既定: `true`) |
| `allowComment` | `boolean` | 利用者によるコメント（右クリックメニュー、Ctrl+Alt+M） (既定: `true`) |
| `formats` | `FormattedCell[]` | 最初から付けておく書式とコメント。setData のたびに適用し直す |
| `allowInsertRow` | `boolean` | 行の追加（貼り付けでの自動追加を含む）と削除 (既定: `true`) |
| `allowRemoveRow` | `boolean` | 行の削除 (既定: `true`) |
| `allowInsertColumn` | `boolean` | 列の追加、削除、列名の変更。画面からは、読み取り専用の列は削除も改名もできない (既定: `true`) |
| `allowRemoveColumn` | `boolean` | 列の削除。読み取り専用の列は、画面からは削除できない (既定: `true`) |
| `allowRenameColumn` | `boolean` | 列名の変更。読み取り専用の列は、画面からは改名できない (既定: `true`) |
| `merges` | `Range[]` | 結合しておくセル。行は元データの行番号、列は左からの番号。setData のたびに適用し直す |
| `allowMerge` | `boolean` | 利用者による結合と解除（右クリックメニュー、Ctrl+M） (既定: `true`) |
| `enterKey` | `'edit' \| 'move'` | 選択中に Enter を押したとき。Excel と同じ動きにするなら 'move' (既定: `'edit'`) |
| `allowColumnLayout` | `boolean` | 列見出しのメニューとドラッグによる、列の移動・非表示・固定 (既定: `true`) |
| `search` | `boolean` | Ctrl+F で、グリッド内の検索欄を開く（画面外の行はブラウザの検索では見つからないため） (既定: `true`) |
| `theme` | `'light' \| 'dark' \| 'auto'` | 配色。'auto' は端末の設定に合わせる (既定: `'light'`) |
| `locale` | `'auto' \| 'en' \| 'ja' \| (string & {})` | 画面の言語。'auto' はページの lang、なければブラウザの言語に合わせる。en と ja のほかは registerLocales で足す (既定: `'auto'`) |
| `labels` | `Partial<Labels>` | 画面の文字の差し替え。locale の文字に重ねる |
| `createRow` | `() => Row` | 追加する行の中身を作る |
| `createColumn` | `() => Column` | 追加する列の設定。key を省略すると、重ならない名前を付ける |
| `cells` | `(ctx: CellContext) => CellMeta \| undefined` | セルごとの設定 |
| `allowRowLayout` | `boolean` | 行の移動、非表示、固定（行見出しのドラッグと右クリックメニュー） (既定: `true`) |
| `allowMoveCells` | `boolean` | 選択範囲の枠をドラッグして、セルを移動する（Ctrl を押しながらなら複製） (既定: `true`) |
| `fillHandle` | `boolean \| 'vertical' \| 'horizontal'` | フィルハンドル。'vertical' / 'horizontal' にすると、その向きにだけ延ばせる (既定: `true`) |
| `selectionMode` | `'single' \| 'range' \| 'multiple'` | 選べる範囲。single は 1 セル、range は 1 つの範囲、multiple は Ctrl で複数の範囲 (既定: `'multiple'`) |
| `outsideClickDeselects` | `boolean` | グリッドの外を押したら選択を外す (既定: `false`) |
| `minSpareRows` | `number` | 末尾に、常に空けておく行の数 (既定: `0`) |
| `minRows` | `number` | 行数の下限 (既定: `0`) |
| `maxRows` | `number` | 行数の上限 |
| `maxCols` | `number` | 列数の上限 (既定: `16383`) |
| `loading` | `boolean \| string` | 読み込み中の表示。文字を渡すと、その文字を出す。表示中は操作できない (既定: `false`) |
| `emptyText` | `string \| false` | 行が 1 つもないときの文字。false で出さない |
| `tree` | `TreeOptions` | 行を親子で並べて、開け閉めできるようにする。結合と行の移動は使えなくなる |
| `groupBy` | `Key[]` | この列の値が同じ行をまとめ、見出しの行に件数と小計（summary のある列）を出す。並べるほど段が深くなる (既定: `[]`) |
| `groupFooter` | `boolean` | 小計を、各グループの末尾に行を足して出す (既定: `false`) |
| `groupCollapsed` | `boolean` | 最初からグループを閉じておく (既定: `false`) |
| `dataSource` | `DataSource` | スクロールに合わせて、行をサーバーから取ってくる。data の代わりに渡す。並べ替えと絞り込みもサーバーに任せる。行の追加と削除、結合、グループ化、親子の行、ページ分け、数式は使えない |
| `rowId` | `Key` | 行を見分ける項目。syncRows で使う |
| `flashChanges` | `boolean` | syncRows で値が変わったセルを、少しの間だけ光らせる (既定: `false`) |
| `allowGrouping` | `boolean` | 列見出しのメニューとサイドパネルによる、グループ化と集計方法の変更 (既定: `true`) |
| `detail` | `DetailOptions` | 行を開くと、すぐ下に明細を出す。開いている間は結合が外れて見える。tree とは一緒に使えない |
| `sidePanel` | `boolean \| 'columns' \| 'filters'` | 右端に、列の表示と並び、グループ化、絞り込みを操作する欄を付ける。名前を渡すと、最初から開いておく (既定: `false`) |
| `statusBar` | `boolean \| StatusItem[]` | 下端に、行数と、選択範囲の合計や平均を出す。配列で項目と順番を選べる (既定: `false`) |
| `ariaLabel` | `string` | 表の名前。スクリーンリーダーが読み上げる |
| `foldGroups` | `boolean` | 見出しのグループをたためるようにする。たたむと、先頭の列だけが残る (既定: `false`) |
| `formulas` | `boolean` | = で始まる文字を数式として計算する。A1 形式で書き、行は元データの行番号、列は左からの順 (既定: `false`) |
| `pagination` | `boolean \| PaginationOptions` | ページに分けて表示する。結合と行の移動は使えなくなる (既定: `false`) |
| `remoteData` | `boolean` | 並べ替え、絞り込み、ページ送りをサーバーに任せる。グリッドは条件を覚えて知らせるだけになるので、onSort、onFilter、onPage を受けて setData で入れ替える (既定: `false`) |
| `initialRows` | `number` | データがないとき、最初に並べる空行の数 |
| `initialState` | `GridState` | 最初の並べ替え、絞り込み、列の見た目、選択。あとから変えても反映しない（setState を使う） |
| `allowInvalid` | `boolean` | false にすると、検証に通らない入力や貼り付けを受け付けない（既定は受け付けて印を付ける） (既定: `true`) |

## 列の設定

`columns` の 1 つずつに書ける設定です。

| 名前 | 型 | 説明 |
|---|---|---|
| `key` | `Key` | 行オブジェクトのキー、または配列の添字。'address.city' のように書くと入れ子の中を指す。省略時は列番号 |
| `title` | `string` | 見出しの文字。省略時は A、B、C… |
| `type` | `'text' \| 'numeric' \| 'checkbox' \| 'select' \| 'multiselect' \| 'date' \| 'time' \| 'datetime' \| 'password' \| 'link'` | time は HH:MM、datetime は YYYY-MM-DD HH:MM の文字列、multiselect は文字列の配列を値に持つ |
| `width` | `number` | 列の幅（px） |
| `minWidth` | `number` | 手で狭められる下限。stretchCols で広げるときの下限にもなる |
| `readOnly` | `boolean` | 利用者に編集させない |
| `align` | `'left' \| 'center' \| 'right'` | 文字の配置。数値は既定で右揃え |
| `format` | `Intl.NumberFormatOptions` | type: 'numeric' の表示形式。例 { style: 'currency', currency: 'JPY' } |
| `options` | `(string \| Option)[] \| ((query: string, ctx: CellContext) => (string \| Option)[] \| Promise<(string \| Option)[]>)` | type: 'select' / 'multiselect' の選択肢。value と label を分けると、label を表示して value を保存する。関数にすると、打った文字を受け取って候補を返せる（Promise も可。select だけ） |
| `checkedValue` | `unknown` | type: 'checkbox' で true / false の代わりに保存する値 |
| `uncheckedValue` | `unknown` | チェックを外したときに、false の代わりに保存する値 |
| `placeholder` | `string` | 空のときに薄く出す文字 |
| `maxLength` | `number` | 入力できる文字数の上限 |
| `required` | `boolean` | 空をエラーにする |
| `wrap` | `boolean` | 長い文字を折り返す |
| `strict` | `boolean` | type: 'select' で false にすると、選択肢にない値も入力できる（候補つきの自由入力） |
| `group` | `string \| string[]` | 列見出しの上に置くグループ名。隣り合う同じ名前がまとまる。配列にすると多段になる |
| `summary` | `'sum' \| 'avg' \| 'min' \| 'max' \| 'count' \| ((values: unknown[]) => string \| number)` | 最下行に出す集計。絞り込み中は、表示している行だけを数える |
| `groupText` | `(value: any) => string` | groupBy でまとめるときの見出し。同じ文字の行が 1 つにまとまる。例: 日付を月ごとにまとめる |
| `hidden` | `boolean` | 最初から隠しておく。画面のメニューで表示できる |
| `validator` | `(value: any, ctx: CellContext) => boolean \| string` | false かメッセージを返すと、そのセルをエラー表示にする |
| `defaultValue` | `unknown` | 追加した行に最初から入れる値。関数にすると行ごとに呼ぶ |
| `compute` | `(row: any) => unknown` | 行のほかの値から求める列。データには保存されず、編集もできない。並べ替えや集計はできる |
| `formatter` | `(value: any) => string` | 表示用の文字列を作る。絞り込みと検索もこの文字列で行う |
| `parser` | `(text: string) => unknown` | 入力・貼り付けされた文字列を値に変換する |
| `editor` | `(host: HTMLElement, ctx: EditorContext) => (() => void) \| void` | 独自エディター。host に部品を置き、片付ける関数を返す。Enter、F2、ダブルクリックで開く |
| `renderer` | `(el: HTMLElement, value: any, ctx: CellContext) => string \| void` | セルの中身を自分で描く。文字列を返すとテキストとして表示する（HTMLとしては解釈しない） |

## メソッド

`Grid` のメソッドと値です。`row` は画面上の行番号で、0 から数えます。フレームワークでの `Grid` の受け取り方は、[React](#react)、[Vue](#vue)、[Angular](#angular) を見てください。

| 名前 | 型 | 説明 |
|---|---|---|
| `on()` | `(name: K, listener: (...args: GridEvents[K]) => void): () => void` | イベントを受け取る。返り値を呼ぶと解除する |
| `once()` | `(name: K, listener: (...args: GridEvents[K]) => void): () => void` | イベントを 1 回だけ受け取る |
| `off()` | `(name: K, listener: (...args: GridEvents[K]) => void): void` | イベントの受け取りをやめる |
| `rowCount` | `number` | 並べ替え・絞り込み後の行数 |
| `colCount` | `number` | 列の数 |
| `canUndo` | `boolean` | 元に戻せるか |
| `canRedo` | `boolean` | やり直せるか |
| `isDirty` | `boolean` | 読み込み、または markSaved のあとに変更があるか |
| `isEditing` | `boolean` | 編集中か |
| `getChanges()` | `(): DataChanges` | 追加、更新、削除された行だけを返す。サーバーへの差分保存に使う |
| `markSaved()` |  | いまの内容を保存済みとして、差分の起点にする |
| `getRow()` | `(row: number): Row` | 1 行分のコピー |
| `getColumnValues()` | `(key: Key): unknown[]` | 1 列分の値を、画面の行順で返す |
| `getRange()` | `(range?: Range): unknown[][]` | 範囲の値。省略時は、最後に選択した範囲 |
| `setRange()` | `(row: number, col: number, values: unknown[][]): void` | 左上を (row, col) として、2 次元配列の値を入れる。表からはみ出す分は捨てる |
| `getSelectedRows()` | `(): { row: number; sourceRow: number; data: Row; }[]` | 選択に含まれる行（重複なし、画面の順） |
| `getActiveCell()` | `(): CellEvent \| null` | 入力を受けるセル。選択がなければ null |
| `getText()` | `(row: number, key: Key): string` | 画面に出る文字列（桁区切りや formatter を通したもの） |
| `toSourceRow()` | `(row: number): number` | 画面の行番号を元データの行番号にする。グループの見出しなど、データにない行なら -1 |
| `toVisualRow()` | `(sourceRow: number): number` | 元データの行番号を画面の行番号にする。絞り込みで隠れていれば -1 |
| `getSort()` | `(): Sort[]` | いまの並べ替え |
| `getFilters()` | `(): [Key, Filter][]` | いまの絞り込み |
| `getState()` | `(): GridState` | 並べ替え、絞り込み、列の見た目、選択をまとめて返す。JSON にして保存できる |
| `setState()` | `(state: GridState): void` | getState の結果を戻す。含まれない項目は変えない |
| `batch()` | `(fn: () => void): void` | fn の中の変更を、「元に戻す」1 回分にまとめる |
| `clearHistory()` |  | 「元に戻す」の履歴を消す |
| `getFormat()` | `(row: number, key: Key): CellFormat` | 1 セルの書式 |
| `getFormats()` | `(): FormattedCell[]` | 書式やコメントのあるセルをすべて返す。formats オプションにそのまま渡せる |
| `setFormat()` | `(format: CellFormat, ranges?: Range \| Range[], source?: ChangeSource): void` | 範囲（省略時は選択範囲）の書式を変える。渡した項目だけが変わり、undefined を渡した項目は消える |
| `clearFormat()` | `(ranges?: Range \| Range[]): void` | 書式を消す。コメントは残す |
| `setBorder()` | `(kind: 'outer' \| 'all' \| 'bottom' \| 'none', css?: string, ranges?: Range \| Range[]): void` | 範囲に罫線を引く。none はその範囲の罫線を消す |
| `openComment()` |  | アクティブなセルのコメントを書く欄を開く |
| `startEdit()` | `(row?: number, key?: Key): boolean` | 指定したセル（省略時は選択中のセル）の編集を始める。編集できないセルなら false |
| `stopEdit()` | `(commit?: boolean): void` | 編集を終える。commit に false を渡すと取り消す |
| `refresh()` |  | cells や renderer が参照する外の値が変わったときに、描き直す |
| `getData()` | `(): Row[]` | 元データの順の全行（コピー） |
| `setData()` | `(data: Row[]): void` | データを入れ替える。選択と履歴は消え、並べ替えと絞り込みは残る |
| `updateOptions()` | `(options: GridOptions): void` | 設定をあとから変える |
| `getColumns()` | `(): Column[]` | いまの列の設定を、画面の順（隠した列も含む）で返す |
| `insertColumns()` | `(at?: number, count?: number): void` | at の位置に列を挿入する。省略時は右端。行が配列なら、データもその位置に 1 つ増える |
| `removeColumns()` | `(at: number, count?: number): boolean` | at から count 列を、データごと削除する。見えている列が 1 つも残らない場合は何もせず false を返す |
| `getColumnTitle()` | `(key: Key): string` | 画面に出ている列名。title のない列は A、B、C… |
| `renameColumn()` | `(key: Key, title: string): void` | 列名を変える |
| `moveColumns()` | `(from: number, count: number, to: number): boolean` | 列をまとめて to の位置（移動前の番号）の手前へ動かす。結合が分断される場合は何もせず false を返す |
| `hideColumns()` | `(keys: Key[]): void` | 列を隠す |
| `showColumns()` | `(keys?: Key[]): void` | 省略時は、隠した列をすべて表示する |
| `freezeColumns()` | `(count: number): void` | 左から count 列を固定する |
| `getColumnState()` | `(): ColumnState` | 列の順番、表示、幅、固定 |
| `setColumnState()` | `(state: Partial<ColumnState>): void` | getColumnState の結果を戻す。保存後に増えた列は末尾に付き、なくなった列は無視する |
| `search()` | `(query: string): void` | 表の中を検索して、当たったセルに印を付ける。空文字で解除 |
| `findNext()` | `(dir?: 1 \| -1): boolean` | 検索で当たった次（-1 で前）のセルへ移る |
| `openSearch()` |  | 検索欄を開く |
| `getValue()` | `(row: number, key: Key): unknown` | 数式や計算列は、計算した値を返す |
| `getRawValue()` | `(row: number, key: Key): unknown` | 計算する前の値。数式のセルなら '=A1*2' のような文字 |
| `setValue()` | `(row: number, key: Key, value: unknown): void` | 1 セルの値を変える。読み取り専用のセルにも入る |
| `setValues()` | `(cells: { row: number; key: Key; value: unknown; }[]): void` | まとめて変更する。「元に戻す」では1回分になる |
| `insertRows()` | `(row?: number, rows?: Row[]): void` | row の位置に行を挿入する。省略時は末尾 |
| `removeRows()` | `(row: number, count?: number): void` | 行を削除する |
| `moveRows()` | `(from: number, count: number, to: number): boolean` | 行をまとめて to の位置（移動前の番号）の手前へ動かす。元データの並びも変わる。並べ替え・絞り込み中や、結合が分断される場合は何もせず false を返す。 |
| `hideRows()` | `(rows: number[]): void` | 行を隠す |
| `showRows()` | `(sourceRows?: number[]): void` | sourceRows（元データの行番号）を省略すると、隠した行をすべて表示する |
| `getHiddenRows()` | `(): number[]` | 隠した行の、元データでの行番号 |
| `fixedRows` | `number` | 上端に固定している行の数 |
| `freezeRows()` | `(count: number): void` | 上から count 行を固定する |
| `setRowHeight()` | `(row: number, height: number \| null): void` | null で既定の高さに戻す |
| `setColumnWidth()` | `(key: Key, width: number): void` | 列の幅を変える |
| `getCheckedRows()` | `(): { sourceRow: number; data: Row; }[]` | チェックを付けた行（rowCheck）。並べ替えや絞り込みで見えない行も含む |
| `setCheckedRows()` | `(sourceRows: number[]): void` | 行のチェックを付け直す |
| `moveCells()` | `(from: Range, row: number, col: number, copy?: boolean): boolean` | 範囲の値、書式、結合を、左上が (row, col) になる位置へ動かす。copy なら元も残す。表からはみ出す、読み取り専用のセルがかかる、移動先の結合が分断される場合は何もせず false を返す。 |
| `getMerges()` | `(): Range[]` | いまの結合。行は元データの行番号 |
| `merge()` | `(range: Range): boolean` | セルを結合する。最初の空でない値だけが左上に残り、ほかの値は消える。並べ替え・絞り込み中や、読み取り専用の値が消えてしまう場合は何もせず false を返す。 |
| `unmerge()` | `(range: Range): boolean` | 範囲に触れている結合をすべて解除する |
| `toggleMerge()` | `(): boolean` | 選択範囲がちょうど1つの結合なら解除し、そうでなければ結合する |
| `undo()` |  | 元に戻す |
| `redo()` |  | やり直す |
| `setSort()` | `(sort: Sort \| Sort[] \| null): void` | 配列にすると、前の条件で同じ順位の行を次の条件で並べる。null で解除 |
| `setFilter()` | `(key: Key, filter: Filter \| null): void` | null で解除。複数列に設定すると、すべてを満たす行だけが残る |
| `select()` | `(range: Partial<Range> & { top: number; left: number; }): void` | セルか範囲を選ぶ |
| `selectRows()` | `(from: number, to?: number): void` | 行全体を選ぶ |
| `selectColumns()` | `(from: number, to?: number): void` | 列全体を選ぶ |
| `deselect()` |  | 選択を外す |
| `getSelection()` | `(): Range[]` | 選択範囲 |
| `focus()` |  | フォーカスを入れる |
| `scrollTo()` | `(row: number, col: number): void` | セルが見える位置まで、必要な分だけスクロールする |
| `getError()` | `(row: number, key: Key): string` | そのセルのエラーの文。正しければ空文字 |
| `getCellRect()` | `(row: number, key: Key): { x: number; y: number; width: number; height: number; } \| null` | 画面に出ているセルの位置と大きさ（ウィンドウの左上から）。自前の吹き出しなどを出すときに使う |
| `fitColumns()` | `(keys?: Key[]): void` | 見えている行の中身に合わせて列幅を決める。keys を省略するとすべての列 |
| `appendData()` | `(rows: Row[]): void` | 末尾にデータを足す。スクロールに合わせた読み足し用で、「元に戻す」にも変更の差分にも入らない |
| `reloadRows()` |  | dataSource の行を、いまの条件ですべて取り直す。保存していない編集は消える |
| `isRowLoaded()` | `(row: number): boolean` | 画面の行が届いているか。dataSource を使わないときは常に true |
| `loadRows()` | `(first: number, last: number): Promise<void>` | first から last までの行を、見えていなくても取ってくる |
| `syncRows()` | `({ upsert, remove }: RowsSync): void` | ほかで変わった行を反映する。rowId の設定が必要。短い間に何度呼んでも、まとめて 1 回で描く。選択、スクロール、利用者の未保存の編集は残り、「元に戻す」にも変更の差分にも入らない |
| `flushSync()` |  | syncRows で待っている分を、すぐに反映する |
| `stream()` | `(source: AsyncIterable<Row \| Row[]>, { signal }?: { signal?: AbortSignal; }): Promise<number>` | 届いた分から順に末尾へ足す。readNdjson や、行の配列を返す非同期の繰り返しを渡す。足した行数を返す |
| `validate()` | `(): InvalidCell[]` | 正しくない値を全行から探す（絞り込みで隠れた行も含み、その row は -1） |
| `getRowOrder()` | `(): number[]` | 並べ替えと絞り込みを当てた順の、元データの行番号。ページに分けていても全ページ分 |
| `getSourceRowCount()` | `(): number` | 絞り込みなどで見えていない行も含む行数 |
| `getSourceCell()` | `(sourceRow: number, key: Key): { value: unknown; text: string; format: CellFormat; formula?: string; }` | 元データの行番号で 1 セルを読む。いまのページや絞り込みで見えていない行も読める |
| `assertLoaded()` |  | 届いていない行を空のまま書き出してしまわないよう、確かめる |
| `toCsv()` | `({ separator, headers, sanitize }?: CsvOptions): string` | 画面と同じ並びの CSV（隠した列は含まない）。Excel で開くファイルにするときは先頭に \uFEFF を付ける |
| `destroy()` |  | 表を片付ける |
| `getPage()` | `(): PageState` | いまのページ、行数、全体の数 |
| `setPage()` | `(page: number): void` | ページを移る。1 から数える |
| `setPageSize()` | `(size: number): void` | 1 ページの行数を変える |
| `openPanel()` | `(name: PanelName \| null): void` | サイドパネルを開く。null で閉じる |
| `getSelectionStats()` | `(): SelectionStats` | 選択範囲の件数、合計、平均、最小、最大 |
| `toggleRow()` | `(row: number, open?: boolean): void` | 親子の行、グループ、明細を開け閉めする。行は画面上の番号。open を省略すると反対にする |
| `expandAll()` |  | すべて開く |
| `collapseAll()` |  | すべてたたむ |
| `getGroupBy()` | `(): Key[]` | まとめている列 |
| `setGroupBy()` | `(keys: Key[]): void` | この列の値が同じ行をまとめる。空の配列で解除する |
| `getGroup()` | `(row: number): GroupInfo` | グループの見出しの行なら、その内容 |
| `setSummary()` | `(key: Key, summary: Column['summary'] \| null): void` | 列の集計方法を変える。null でやめる |
| `toggleDetail()` | `(row: number, open?: boolean): void` | 行の明細を開け閉めする。open を省略すると反対にする |
| `setLoading()` | `(loading: boolean \| string): void` | 読み込み中の表示を出す、消す |
| `toggleGroup()` | `(path: string[], fold?: boolean): void` | 見出しのグループをたたむ・開く（foldGroups）。path は上の段からの名前。fold を省略すると反対にする |
| `getVisibleRows()` | `(): { first: number; last: number; }` | 画面に見えている行の範囲（固定行を除く） |
| `pasteText()` | `(text: string, html?: string): void` | タブ区切りテキストを、選択範囲の左上から貼り付ける。html に表があれば、その結合も再現する |

## イベント一覧

`grid.on('change', …)` か、設定の `onChange` で受け取ります。表を作っている間は届きません。

| 名前 | 型 | 説明 |
|---|---|---|
| `change` | `changes: Change[], source: ChangeSource` | 値が変わった |
| `invalid` | `cells: InvalidCell[], source: ChangeSource` | 変更後の値が検証に通らなかった |
| `rowsChange` | `change: RowsChange` | 行が増減した |
| `rowsMove` | `move: RowsMove` | 行を移動した |
| `hiddenRowsChange` | `sourceRows: number[]` | 隠している行が変わった。元データの行番号をすべて渡す |
| `checkedRowsChange` | `sourceRows: number[]` | チェックを付けた行が変わった。元データの行番号をすべて渡す |
| `rowResize` | `sourceRow: number, height: number \| null` | 行の高さを変えた。null は既定の高さに戻した |
| `fieldsChange` | `change: FieldChange` | 列が増減した。いまの列の設定は getColumns で取れる |
| `columnsChange` | `state: ColumnState` | 列の順番、表示、幅、固定、見出しが変わった |
| `mergesChange` | `merges: Range[], source: ChangeSource` | 結合が変わった。いまの結合をすべて渡す |
| `formatChange` | `cells: FormattedCell[], source: ChangeSource` | 書式かコメントが変わった |
| `select` | `ranges: Range[]` | 選択が変わった |
| `sort` | `sort: Sort[]` | 並べ替えが変わった |
| `filter` | `filters: [Key, Filter][]` | 絞り込みが変わった |
| `history` | `state: { canUndo: boolean; canRedo: boolean }` | 元に戻す・やり直すができるかどうかが変わったかもしれない |
| `editStart` | `cell: CellEvent` | 編集が始まった |
| `editEnd` | `cell: CellEvent, committed: boolean` | value は編集後の値 |
| `cellClick` | `cell: CellEvent, event: MouseEvent` | セルを押した |
| `cellDoubleClick` | `cell: CellEvent, event: MouseEvent` | セルをダブルクリックした |
| `headerClick` | `key: Key, event: MouseEvent` | 列見出しを押した |
| `copy` | `data: string[][], range: Range, cut: boolean` | コピーか切り取りをした |
| `paste` | `data: string[][], range: Range` | 貼り付けた |
| `visibleRowsChange` | `rows: VisibleRows` | 見えている行が変わった。続きの読み込みなどに使う |
| `collapse` | `ids: unknown[]` | 親子の行を開け閉めした。閉じている行の id をすべて渡す |
| `loadError` | `error: unknown, range: { start: number; end: number }` | dataSource の読み込みに失敗した。少し待って 3 回までやり直す |
| `group` | `keys: Key[]` | まとめる列が変わった |
| `detail` | `sourceRows: number[]` | 明細を開け閉めした。開いている行（元データの行番号）をすべて渡す |
| `page` | `state: PageState` | ページか、1 ページの行数が変わった |
| `focus` |  | フォーカスが入った |
| `blur` |  | フォーカスが外れた |

### 直前に呼ばれるもの

設定にだけ書けます。`false` を返すと取り消します。

| 名前 | 型 | 説明 |
|---|---|---|
| `beforeChange` | `(changes: Change[], source: ChangeSource) => boolean \| void` | 値を変える前。newValue の書き換えもできる |
| `beforeSort` | `(sort: Sort[]) => boolean \| void` | 利用者が並べ替える前 |
| `beforeFilter` | `(key: Key, filter: Filter \| null) => boolean \| void` | 利用者が絞り込む前 |
| `beforeKeyDown` | `(event: KeyboardEvent) => boolean \| void` | キー操作の前。false を返すと、グリッドは何もしない |
| `beforeEdit` | `(ctx: CellContext) => boolean \| void` | 編集を始める前 |
| `beforeCopy` | `(data: string[][], range: Range) => string[][] \| false \| void` | 別の表を返すと、その内容をコピーする |
| `beforePaste` | `(data: string[][], range: Range) => string[][] \| false \| void` | 別の表を返すと、その内容を貼り付ける |
| `beforeRowsRemove` | `(sourceRows: number[], source: ChangeSource) => boolean \| void` | 行を削除する前 |
| `beforeRowsMove` | `(from: number, count: number, to: number) => boolean \| void` | 行を移動する前。to は、動かしたあとの先頭の位置 |
| `beforeColumnsRemove` | `(keys: Key[], source: ChangeSource) => boolean \| void` | 列を削除する前 |

## 型

設定、メソッド、イベントで使う型です。どれも `rangegrid` から読み込めます。

### Key

```ts
type Key = string | number
```

### Row

```ts
type Row = Record<Key, unknown> | unknown[]
```

### ChangeSource

```ts
type ChangeSource = 'edit' | 'paste' | 'cut' | 'clear' | 'fill' | 'merge' | 'move' | 'auto' | 'undo' | 'redo' | 'api'
```

### CellContext

| 名前 | 型 | 説明 |
|---|---|---|
| `row` | `number` | 画面上の行番号（並べ替え・絞り込み後） |
| `sourceRow` | `number` | 元データでの行番号 |
| `col` | `number` |  |
| `column` | `Column` |  |
| `rowData` | `any` |  |

### Option

| 名前 | 型 | 説明 |
|---|---|---|
| `value` | `string \| number` |  |
| `label` | `string` |  |

### CellFormat

セルごとの書式とコメント。行に付いているので、並べ替えや行の移動でも一緒に動く

| 名前 | 型 | 説明 |
|---|---|---|
| `align` | `'left' \| 'center' \| 'right'` |  |
| `valign` | `'top' \| 'middle' \| 'bottom'` |  |
| `bold` | `boolean` |  |
| `italic` | `boolean` |  |
| `underline` | `boolean` |  |
| `color` | `string` |  |
| `background` | `string` |  |
| `border` | `{ top?: string; right?: string; bottom?: string; left?: string }` | 各辺の CSS。例 '2px solid #333' |
| `comment` | `string` |  |
| `readOnly` | `boolean` |  |
| `className` | `string` |  |

### FormattedCell

| 名前 | 型 | 説明 |
|---|---|---|
| `sourceRow` | `number` |  |
| `key` | `Key` |  |
| `format` | `CellFormat` |  |

### MenuItem

右クリックメニューと列メニューの項目。null は区切り線

| 名前 | 型 | 説明 |
|---|---|---|
| `id` | `string` | 標準の項目を見分ける名前 |
| `label` | `string` |  |
| `hint` | `string` |  |
| `disabled` | `boolean` |  |
| `checked` | `boolean` |  |
| `items` | `(MenuItem \| null)[]` | 押すと下に開く項目 |
| `colors` | `{ value: string \| undefined; label: string }[]` | 項目の代わりに色の見本を並べる |
| `run` | `(value?: string) => void` |  |

### Condition

| 名前 | 型 | 説明 |
|---|---|---|
| `op` | `'empty' \| 'notEmpty' \| 'eq' \| 'neq' \| 'contains' \| 'notContains' \| 'startsWith' \| 'endsWith' \| 'gt' \| 'gte' \| 'lt' \| 'lte' \| 'between'` |  |
| `value` | `unknown` |  |
| `value2` | `unknown` | between の上限 |

### CellMeta

| 名前 | 型 | 説明 |
|---|---|---|
| `readOnly` | `boolean` |  |
| `className` | `string` |  |
| `format` | `CellFormat` | 書式。画面から付けた書式のほうが優先される |

### Change

| 名前 | 型 | 説明 |
|---|---|---|
| `row` | `number` |  |
| `sourceRow` | `number` |  |
| `key` | `Key` |  |
| `oldValue` | `unknown` |  |
| `newValue` | `unknown` |  |

### FieldChange

| 名前 | 型 | 説明 |
|---|---|---|
| `type` | `'insert' \| 'remove'` |  |
| `key` | `Key` | 行が配列のときは位置。以降の列の key は 1 つずつずれる |
| `source` | `ChangeSource` |  |

### RowsChange

| 名前 | 型 | 説明 |
|---|---|---|
| `type` | `'insert' \| 'remove'` |  |
| `sourceRows` | `number[]` | 元データでの行番号 |
| `source` | `ChangeSource` |  |

### RowsMove

| 名前 | 型 | 説明 |
|---|---|---|
| `from` | `number` | 動かした先頭の行と行数。to は動かしたあとの先頭の位置（どれも元データの行番号） |
| `count` | `number` |  |
| `to` | `number` |  |
| `source` | `ChangeSource` |  |

### CsvOptions

| 名前 | 型 | 説明 |
|---|---|---|
| `separator` | `string` | 既定はカンマ |
| `headers` | `boolean` | false にすると列名の行を付けない |
| `sanitize` | `boolean` | Excel で開いたときに数式として動かないよう、= や @ などで始まる文字の前に ' を付ける |

### Range

| 名前 | 型 | 説明 |
|---|---|---|
| `top` | `number` |  |
| `left` | `number` |  |
| `bottom` | `number` |  |
| `right` | `number` |  |

### Sort

| 名前 | 型 | 説明 |
|---|---|---|
| `key` | `Key` |  |
| `order` | `'asc' \| 'desc'` |  |

### Filter

| 名前 | 型 | 説明 |
|---|---|---|
| `values` | `string[]` | 表示文字列がこの中にある行だけ残す |
| `contains` | `string` | 表示文字列がこれを含む行だけ残す |
| `conditions` | `Condition[]` | すべて（match: 'any' なら、どれか）を満たす行だけ残す |
| `match` | `'all' \| 'any'` |  |

### ColumnState

利用者が変えた列の見た目。JSON にして保存し、次に開いたとき setColumnState で戻せる

| 名前 | 型 | 説明 |
|---|---|---|
| `order` | `Key[]` |  |
| `hidden` | `Key[]` |  |
| `widths` | `[Key, number][]` |  |
| `fixedCols` | `number` |  |
| `folded` | `string[][]` | たたんだ見出しグループ。上の段からの名前 |

### InvalidCell

| 名前 | 型 | 説明 |
|---|---|---|
| `row` | `number` |  |
| `sourceRow` | `number` |  |
| `key` | `Key` |  |
| `value` | `unknown` |  |
| `message` | `string` |  |

### EditorContext

セルの上に開く独自エディターに渡すもの

| 名前 | 型 | 説明 |
|---|---|---|
| `value` | `any` |  |
| `setValue` | `(value: unknown) => void` | 値を入れておく。外側を押して閉じたときに、この値で確定する |
| `commit` | `(value: unknown) => void` | 値を入れて閉じる |
| `cancel` | `() => void` |  |

### GridState

保存して復元できる画面の状態

| 名前 | 型 | 説明 |
|---|---|---|
| `columns` | `Partial<ColumnState>` |  |
| `sort` | `Sort[]` |  |
| `filters` | `[Key, Filter][]` |  |
| `selection` | `Range` |  |
| `hiddenRows` | `number[]` | 元データの行番号 |
| `checkedRows` | `number[]` |  |
| `rowHeights` | `[number, number][]` |  |
| `collapsedRows` | `unknown[]` | 閉じている行の id。groupBy の見出しでは、上の段からの見出しをつないだ文字 |
| `groupBy` | `Key[]` |  |
| `page` | `number` |  |

### DataChanges

読み込み、または markSaved からの差分

| 名前 | 型 | 説明 |
|---|---|---|
| `added` | `Row[]` |  |
| `updated` | `{ sourceRow: number; row: Row; changes: { key: Key; oldValue: unknown; newValue: unknown }[] }[]` |  |
| `removed` | `Row[]` |  |

### TreeOptions

行の親子。行は平らに並べ、親の id を持たせる

| 名前 | 型 | 説明 |
|---|---|---|
| `id` | `Key` | 行を見分ける項目 |
| `parent` | `Key` | 親の id を入れた項目。空か、見つからない id なら最上位になる |
| `column` | `Key` | 開閉の印を出す列。省略時は左端の列 |
| `collapsed` | `boolean` | 最初から閉じておく |

### GroupInfo

groupBy でできた見出しの行

| 名前 | 型 | 説明 |
|---|---|---|
| `key` | `Key` |  |
| `path` | `string[]` | 上の段からの見出し。最後がこの行の見出し |
| `level` | `number` |  |
| `open` | `boolean` |  |
| `sourceRows` | `number[]` | 含まれる行（元データの行番号） |

### StatusItem

ステータスバーの項目

```ts
type StatusItem = 'rows' | 'checked' | 'count' | 'sum' | 'avg' | 'min' | 'max'
```

### SelectionStats

選択範囲の集計。グループの見出しと小計の行は数えない

| 名前 | 型 | 説明 |
|---|---|---|
| `cells` | `number` |  |
| `count` | `number` | 空でないセル |
| `numbers` | `number` | 数値のセル |
| `sum` | `number` |  |
| `avg` | `number \| null` |  |
| `min` | `number \| null` |  |
| `max` | `number \| null` |  |

### RowsRequest

| 名前 | 型 | 説明 |
|---|---|---|
| `start` | `number` | start 以上 end 未満の行が必要 |
| `end` | `number` |  |
| `sort` | `Sort[]` |  |
| `filters` | `[Key, Filter][]` |  |
| `signal` | `AbortSignal` | もう要らなくなったときに中断される。fetch にそのまま渡せる |

### RowsResult

| 名前 | 型 | 説明 |
|---|---|---|
| `rows` | `Row[]` |  |
| `total` | `number` | 条件に合う全体の行数。わからなければ省略する（続きがある限り、下へ伸びていく） |
| `summary` | `Record<Key, unknown>` | 最下行に出す集計。全体の値はグリッドではわからないので、サーバーで求める |

### DataSource

スクロールに合わせて、必要な行だけをサーバーから取ってくる

| 名前 | 型 | 説明 |
|---|---|---|
| `getRows` | `(request: RowsRequest) => Promise<RowsResult>` |  |
| `blockSize` | `number` | 1 回に取る行数。既定は 100 |
| `maxBlocks` | `number` | 覚えておく回数分。超えると、離れた所から手放す。編集した行は手放さない。既定は 100 |

### RowsSync

| 名前 | 型 | 説明 |
|---|---|---|
| `upsert` | `Row[]` | 同じ rowId の行があれば渡した項目だけを書き換え、なければ末尾に足す |
| `remove` | `unknown[]` | 消す行の rowId |

### DetailContext

| 名前 | 型 | 説明 |
|---|---|---|
| `sourceRow` | `number` |  |
| `rowData` | `any` |  |
| `close` | `() => void` | 明細を閉じる |

### DetailOptions

行を開いて、すぐ下に出す明細

| 名前 | 型 | 説明 |
|---|---|---|
| `render` | `(host: HTMLElement, ctx: DetailContext) => (() => void) \| void` | host に中身を置く。返した関数は、閉じるときに呼ばれる |
| `height` | `number \| ((rowData: any) => number)` | 既定は 200 |
| `canOpen` | `(rowData: any) => boolean` | false を返した行には、開く印を出さない |

### PageState

| 名前 | 型 | 説明 |
|---|---|---|
| `page` | `number` | 1 から数える |
| `pageCount` | `number` |  |
| `pageSize` | `number` |  |
| `total` | `number` | 絞り込み後の行数 |

### PaginationOptions

| 名前 | 型 | 説明 |
|---|---|---|
| `pageSize` | `number` | 既定は 100 |
| `pageSizes` | `number[]` | 利用者が選べる行数。2 つ以上あると選択欄が出る |
| `total` | `number` | remoteData のときの、全体の行数 |

### VisibleRows

画面に見えている行の範囲（固定行を除く）

| 名前 | 型 | 説明 |
|---|---|---|
| `first` | `number` |  |
| `last` | `number` |  |

### CellEvent

| 名前 | 型 | 説明 |
|---|---|---|
| `value` | `any` |  |
