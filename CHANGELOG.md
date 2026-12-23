# 変更履歴

## 0.6.0

- 画面の言語を 9 つに増やした（`rangegrid/locales`、`registerLocales`）。英語と日本語は最初から入っている
- `locale` の既定を、日本語から、ページの `lang` かブラウザの言語に合わせる `'auto'` に変えた。日本語に固定するには `locale: 'ja'` を指定する
- 数の書き方、カレンダーの週の始まり、文字の並び順が言語に合うようにした。小数点が `,` の言語では、入力とコピーも同じ書き方になる
- 曜日と月のオートフィルが英語でも続くようにした
- 型定義の説明を英語にした
- README と API の説明を英語と日本語で作り直し、動くデモ付きの説明サイトを加えた（https://seoooma.github.io/rangegrid/ ）
- 幅が狭いとき、ステータスバーの文字が重なるのを直した

## 0.5.1

- スマートフォンで、日付のカレンダーや選択肢の一覧と画面のキーボードが重なって出るのを直した。キーボードは文字を打つときだけ出る
- 入力欄を触ると選択肢の一覧が消えたままになるのを直した

## 0.5.0

- 行のグループ化と小計（`groupBy`、`groupFooter`、列の `groupText`）、行の明細（`detail`）
- スクロールに合わせたサーバーからの読み込み（`dataSource`）
- 届いたデータの反映（`syncRows`、`stream`、`readNdjson`、`flashChanges`）
- Vue の部品（`rangegrid/vue`）と Angular の部品（`rangegrid/angular`）
- サイドパネル（`sidePanel`）とステータスバー（`statusBar`）
- スクリーンリーダーへの読み上げ（`ariaLabel`）

## 0.4.0

- 書式、罫線、コメント
- 数式（`formulas`）、計算列（`compute`）、入れ子の項目（`'address.city'`）
- Excel ファイルの読み書き（`rangegrid/xlsx`）
- 行の移動、非表示、チェック、高さの自動調整。下端と右端の固定
- 枠をつかんでのセル移動、`minSpareRows`、`maxRows`、`selectionMode`
- 親子の行（`tree`）、見出しグループの折りたたみ（`foldGroups`）、ページ分け（`pagination`）
- サーバー側での並べ替えと絞り込み（`remoteData`）、読み込み中と空の表示
- 型の追加: multiselect、time、datetime、link、password。条件での絞り込み
- 名前を rangegrid に決定。CSS の接頭辞を `rg-`、変数を `--rg-*` に変更
- 配布ファイルの名前を `index.js` と `style.css` に変更

## 0.3.0

- 行と列の追加・削除、列名の変更、イベント、初期値、値の取得の API

## 0.2.0

- 列の移動、非表示、固定、見出しのグループ、集計行、検索、複数列の並べ替え

## 0.1.0

- 範囲選択、コピーと貼り付け、セル結合、オートフィル、仮想スクロール
