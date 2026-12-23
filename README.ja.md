# rangegrid

Excel のように編集できる、依存ゼロの TypeScript 製データグリッドです。素の JavaScript / TypeScript でも React でも使えます。MIT ライセンスで、商用でも無料です。

[English](README.md) / [API](API.md) / [変更履歴](CHANGELOG.md)

```sh
npm install rangegrid
```

```ts
import { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const grid = new Grid(document.getElementById('grid')!, {   // 高さは CSS で指定する
  data: [{ name: 'ボルト', qty: 10, due: '2027-01-05' }],
  columns: [
    { key: 'name', title: '品名', width: 160 },
    { key: 'qty', title: '数量', type: 'numeric', validator: (v) => Number(v) > 0 || '1以上にしてください' },
    { key: 'due', title: '納期', type: 'date' },
  ],
  fixedCols: 1,
  onChange: (changes, source) => console.log(source, changes),
})
```

## React

```tsx
import { useState } from 'react'
import { DataGrid } from 'rangegrid/react'
import 'rangegrid/style.css'

export function Orders({ rows }) {
  const [columns] = useState([{ key: 'name', title: '品名' }])
  return <DataGrid data={rows} columns={columns} style={{ height: 400 }} onChange={(changes) => console.log(changes)} />
}
```

`data` と `columns` は参照が変わると読み込み直すので、コンポーネントの外か `useMemo` / `useState` で作ってください。`ref` で `Grid` のメソッドを呼べます。

## Vue など

生成と破棄だけつなげば、どのフレームワークでも使えます。

```vue
<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const host = ref()
let grid
onMounted(() => (grid = new Grid(host.value, { data: [{ name: 'ボルト' }] })))
onBeforeUnmount(() => grid.destroy())
</script>
<template><div ref="host" style="height: 400px" /></template>
```

## できること

- **選択とコピペ**: 範囲選択（Ctrl で複数範囲、行・列全体）、Excel との相互の貼り付け、繰り返し貼り付け、オートフィル、枠をつかんでのセル移動
- **編集**: 日本語入力（1文字目から変換できる）、元に戻す / やり直す、検証、読み取り専用、独自のエディターと描画
- **セルの型**: 文字、数値、チェック、選択、複数選択、日付、日時、時刻、リンク、パスワード
- **セル結合、書式、罫線、コメント**: 右クリックのメニューか API から
- **数式**: `=SUM(A1:A10)`、`=VLOOKUP(...)` など110 以上の関数。行や列を増減しても参照が付いてくる
- **Excel ファイル**: `.xlsx` の書き出しと読み込み（値、書式、結合、列幅、固定、数式）。CSV も
- **行と列**: 追加、削除、移動、非表示、上下左右の固定、幅と高さの変更、折り返しに合わせた高さ、行のチェック
- **表示**: 並べ替え（複数列）、条件や値での絞り込み、検索、集計行、見出しのグループと折りたたみ、親子の行、ページ分け
- **大きなデータ**: 見えている分だけを描くので、100万行でもスクロールできる。サーバー側での並べ替えと絞り込みにも対応
- **見た目**: ライト / ダーク、CSS 変数での変更、日本語 / 英語、文字の差し替え

## 動く環境

Chrome で自動テストをしています。Safari と Firefox は、必要な機能（`ResizeObserver`、`overflow: clip` など）のある版で動く想定ですが、まだ確認していません。
Excel ファイルの読み書きには `CompressionStream` の `deflate-raw` が必要です（Chrome 103、Safari 16.4、Firefox 113 以降）。
サーバー側では import だけができ、描画はブラウザで行います。

## まだないもの

スクリーンリーダー向けの表構造、右から左へ書く言語、グラフ、`.xls` 形式。

## 開発

```sh
npm install
npm run dev        # デモを開く
npm run typecheck
npm test           # ロジックのテスト
npm run test:e2e   # 実ブラウザの操作テスト（CHROME=/path/to/chrome で実行ファイルを指定可）
```

ほかのグリッドライブラリのソースコードは使わず、ゼロから書いています。

## ライセンス

[MIT](LICENSE)
