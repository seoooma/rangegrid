# rangegrid

Excel のように使える、無料の Web 用データグリッドです。範囲を選んでコピーと貼り付け、セル結合、数式が使えます。

[![npm](https://img.shields.io/npm/v/rangegrid)](https://www.npmjs.com/package/rangegrid) [![MIT license](https://img.shields.io/npm/l/rangegrid)](LICENSE) ![TypeScript](https://img.shields.io/badge/types-included-3178c6)

[使い方と API](API.ja.md) · [変更履歴](CHANGELOG.md) · [English](README.md)

![rangegrid で範囲を選んでコピーし、連続入力と結合をしているところ](https://unpkg.com/rangegrid/media/demo.gif)

- **Excel のように使える**: 範囲選択、Excel や Google スプレッドシートとのコピーと貼り付け、オートフィル、元に戻す、キー操作
- **すべて無料**: セル結合、数式、`.xlsx` の読み書き、グループ化、サーバーからの読み込みまで MIT ライセンス
- **外部ライブラリなし**: TypeScript だけで動き、React、Vue、Angular 用の部品付き
- **9つの言語**: メニュー、数の書き方、カレンダーが、ページの言語に合います

## クイックスタート

```sh
npm install rangegrid
```

置き場所の高さを決めて、その中に表を作ります。

```html
<div id="grid" style="height: 400px"></div>
```

```ts
import { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const grid = new Grid(document.getElementById('grid')!, {
  data: [
    { name: '六角ボルト M8', qty: 120, due: '2027-01-15' },
    { name: 'ステンレス板', qty: 15, due: '2027-01-22' },
  ],
  columns: [
    { key: 'name', title: '品名', width: 160 },
    { key: 'qty', title: '数量', type: 'numeric' },
    { key: 'due', title: '納期', type: 'date' },
  ],
  onChange: (changes) => console.log(changes),
})
```

### React

```tsx
import { DataGrid } from 'rangegrid/react'

<DataGrid data={rows} columns={columns} style={{ height: 400 }} onChange={save} />
```

### Vue

```vue
<script setup>
import { DataGrid } from 'rangegrid/vue'
</script>
<template>
  <DataGrid :data="rows" :columns="columns" style="height: 400px" @change="save" />
</template>
```

### Angular

```ts
import { RangeGrid } from 'rangegrid/angular' // 部品の imports に足す
```

```html
<range-grid [data]="rows" [columns]="columns" (gridChange)="save($event.changes)" />
```

`rangegrid/style.css` は、アプリで1回だけ読み込みます。React と Vue では、`data` と `columns` を描画のたびに作り直さないでください。参照が変わると、表を読み込み直します。詳しくは [React](API.ja.md#react)、[Vue](API.ja.md#vue)、[Angular](API.ja.md#angular) を見てください。

## できること

| 分野 | 内容 |
|---|---|
| [編集](API.ja.md#選択とコピー) | 範囲選択、コピーと貼り付け、オートフィル、セルの移動、元に戻す・やり直す |
| [セル](API.ja.md#セルの種類) | 文字、数値、日付、時刻、選択肢、チェック、リンク、[入力の確認](API.ja.md#入力の確認)、[独自の表示と入力部品](API.ja.md#セルの作り込み) |
| [結合と書式](API.ja.md#セル結合) | セル結合、色、罫線、[コメント](API.ja.md#書式とコメント) |
| [数式](API.ja.md#数式) | 110以上の関数。行や列を動かしても参照が付いてくる |
| [行と列](API.ja.md#行と列の操作) | 追加、削除、移動、非表示、固定、大きさの変更 |
| [並べ替えと絞り込み](API.ja.md#並べ替えと絞り込み) | 複数の列、条件、検索、集計 |
| [構造](API.ja.md#グループ化と小計) | グループと小計、[親子の行](API.ja.md#親子の行)、[行の明細](API.ja.md#行の明細)、[ページ分け](API.ja.md#ページ分け) |
| [大量データ](API.ja.md#サーバーから読み込む) | 100万行の仮想スクロール、スクロールに合わせた読み込み、[リアルタイム更新](API.ja.md#リアルタイム更新) |
| [ファイル](API.ja.md#excel-と-csv) | `.xlsx` の読み書き、CSV の書き出し |
| [見た目](API.ja.md#見た目) | ライトとダーク、CSS 変数、サイドパネル、ステータスバー |

ピボット、グラフ、右から左へ書く言語の配置はありません。

## 言語

英語と日本語は最初から入っています。ほかの言語は読み込んで足し、いつでも切り替えられます。

```ts
import { Grid, registerLocales } from 'rangegrid'
import { de, fr } from 'rangegrid/locales'

registerLocales({ de, fr })
new Grid(element, { data, columns, locale: 'de' })
```

中国語（簡体字、繁体字）、韓国語、スペイン語、ポルトガル語もあります。詳しくは[言語](API.ja.md#言語)を見てください。

## 動く環境

Chrome、Edge、Firefox、Safari の現在の版を対象にしています。自動テストは Chrome で行い、主な操作は Firefox 162 と WebKitGTK でも確かめました。Safari そのものとスマートフォンの実機では確かめていません。[動く環境と制限](API.ja.md#動く環境と制限)も見てください。

## 開発

```sh
npm install
npm run dev        # 動くデモ付きの説明サイト
npm test
npm run test:e2e   # CHROME=/path/to/chrome でブラウザを指定できる
npm run site       # サイトを site-dist に作り、API.md を更新する
```

ほかのグリッドライブラリのソースコードは使わず、ゼロから書いています。

## ライセンス

[MIT](LICENSE)
