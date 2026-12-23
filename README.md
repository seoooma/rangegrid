# masume（仮称）

Excel のように編集できる、依存ゼロの TypeScript 製データグリッドです。素の JS/TS でも React でも使えます。
Handsontable のソースコードは使わず、ゼロから書いています。

```ts
import { Grid } from 'masume'
import 'masume/style.css'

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

```tsx
import { DataGrid } from 'masume/react'

<DataGrid data={rows} columns={columns} style={{ height: 400 }} onChange={save} />
```

`data` と `columns` は参照が変わると読み込み直すので、コンポーネントの外か `useMemo` で作ってください。

## できること

- 範囲選択（ドラッグ、Shift、Ctrl で複数範囲、行・列全体）
- コピー、切り取り、貼り付け（Excel 形式のタブ区切り。繰り返し貼り付け、末尾での行の自動追加）
- セル結合（右クリックか Ctrl+M。コピペと行の増減に追従。並べ替え・絞り込み中は一時的に外れる）
- オートフィル（数値、日付、連番つき文字列、曜日、月）、Ctrl+D / Ctrl+R
- 日本語入力（1文字目から変換でき、変換確定の Enter ではセルが確定しない）
- 元に戻す / やり直す（200回）
- 並べ替え（複数列）、値での絞り込み、右クリックメニュー、行の挿入と削除
- 列の移動、非表示、固定と、その状態の保存（`getColumnState` / `setColumnState`）
- 見出しのグループ化（`group`）、集計行（`summary`）、表の中の検索（Ctrl+F）
- 行・列の固定、列幅と行高の変更、100万行の仮想スクロール
- セルの型: text / numeric / checkbox / select（`strict: false` で自由入力も可） / date（カレンダーつき）。検証、読み取り専用、独自の描画
- ライト / ダークテーマ（`--msm-*` の CSS 変数で変更可）、日本語 / 英語

設定の一覧は `src/types.ts` の `GridOptions` と `Column` にあります。

## まだないもの

数式、列の追加と削除、行の移動、セルのコメント、独自エディター、Excel ファイルの読み書き、スクリーンリーダー向けの表構造。

## 主なメソッド

`getData` `setData` `getValue` `setValue` `setValues` `insertRows` `removeRows` `undo` `redo` `setSort` `setFilter`
`merge` `unmerge` `getMerges` `moveColumns` `hideColumns` `showColumns` `freezeColumns` `search` `findNext`
`select` `getSelection` `scrollTo` `pasteText` `validate` `toCsv` `updateOptions` `focus` `destroy`

渡した `data` は書き換えません。最新の内容は `getData()` か `onChange` / `onRowsChange` で受け取ります。
行番号は、`row` が画面上の順、`sourceRow` が元データの順です。

## 開発

```sh
npm install
npm run dev        # デモを開く
npm run typecheck
npm test           # ロジックのテスト
npm run test:e2e   # 実ブラウザの操作テスト（CHROME=/path/to/chrome で実行ファイルを指定可）
```
