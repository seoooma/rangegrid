# API

行番号は 2 種類あります。`row` は画面上の順（並べ替え・絞り込み後）、`sourceRow` は元データの順です。どちらも 0 から数えます。
列は `key`（行オブジェクトのキー、行が配列なら位置）で指定します。範囲は `{ top, left, bottom, right }` で、両端を含みます。

## 初期値

```ts
import { Grid } from 'masume'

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

`source` は `edit` `paste` `cut` `clear` `fill` `merge` `undo` `redo` `api` のどれかです。メソッドによる変更は `api` になります。

### 直前に止める

オプションに書き、`false` を返すと取り消します。

| 名前 | できること |
|---|---|
| `beforeChange(changes, source)` | `changes[i].newValue` を書き換えられる |
| `beforeEdit(cell)` | 編集を始めさせない |
| `beforeCopy(data, range)` / `beforePaste(data, range)` | 別の 2 次元配列を返すと差し替わる |
| `beforeRowsRemove(sourceRows, source)` / `beforeColumnsRemove(keys, source)` | 削除を止める |

## 値の取得

| メソッド | 返すもの |
|---|---|
| `getData()` | 元データの順の全行 |
| `getRow(row)` / `getValue(row, key)` | 1 行 / 1 セルの値 |
| `getText(row, key)` | 画面に出る文字列 |
| `getRange(range?)` | 範囲の値。省略すると選択範囲 |
| `getColumnValues(key)` | 1 列分の値 |
| `getSelection()` / `getActiveCell()` / `getSelectedRows()` | 選択範囲 / 入力を受けるセル / 選択に含まれる行 |
| `getChanges()` / `isDirty` | 読み込み後に追加、更新、削除した行 / 変更の有無 |
| `validate()` | 正しくないセルの一覧 |
| `getSort()` / `getFilters()` / `getMerges()` / `getColumns()` | 現在の状態 |
| `getState()` / `getColumnState()` | 保存用の状態 |
| `getVisibleRows()` / `rowCount` / `colCount` / `isEditing` / `canUndo` / `canRedo` | 現在の状態 |
| `toSourceRow(row)` / `toVisualRow(sourceRow)` | 行番号の変換 |
| `toCsv()` | 画面と同じ並びの CSV |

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
| `setValue(row, key, value)` / `setValues([...])` / `setRange(row, col, values)` | 値を入れる。読み取り専用のセルにも入る |
| `batch(() => { ... })` | 中の変更を「元に戻す」1 回分にまとめる |
| `insertRows(row?, rows?)` / `removeRows(row, count?)` | 行の増減 |
| `insertColumns(at?, count?)` / `removeColumns(at, count?)` / `renameColumn(key, title)` | 列の増減と改名 |
| `moveColumns(from, count, to)` / `hideColumns(keys)` / `showColumns(keys?)` / `freezeColumns(count)` | 列の見た目 |
| `merge(range)` / `unmerge(range)` / `toggleMerge()` | 結合 |
| `setSort(sort)` / `setFilter(key, filter)` / `setState(state)` / `setColumnState(state)` | 状態を変える |
| `select(range)` / `scrollTo(row, col)` / `focus()` | 選択と移動 |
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
