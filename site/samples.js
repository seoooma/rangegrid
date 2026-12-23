import { orders } from './examples.js'

/** Grids that can be switched on the demo page. All data is made up */
export const samples = [
  {
    id: 'orders', title: ['Orders', '受注一覧'], file: true,
    about: ['100,000 rows. Select a range and copy it, drag the corner to fill, or merge and color cells from the toolbar.', '10万行の表です。範囲を選んでコピー、角をドラッグして連続入力、ツールバーで結合や色付けを試せます。'],
    options: (t) => ({
      data: orders(100000, t), fixedCols: 1, statusBar: true,
      columns: [
        { key: 'id', title: t('No.', '受注番号'), readOnly: true, width: 100 },
        { key: 'customer', group: t('Order', '注文'), title: t('Customer', '得意先'), width: 170 },
        { key: 'product', group: t('Order', '注文'), title: t('Item', '品名'), width: 160 },
        { key: 'qty', group: t('Order', '注文'), title: t('Qty', '数量'), type: 'numeric', summary: 'sum', width: 110, format: { useGrouping: true }, validator: (v) => v === null || v > 0 || t('Enter 1 or more', '1以上にしてください') },
        { key: 'price', group: t('Order', '注文'), title: t('Price', '単価'), type: 'numeric', summary: 'avg', format: { style: 'currency', currency: t('USD', 'JPY') } },
        { key: 'due', group: t('Progress', '進行'), title: t('Due', '納期'), type: 'date', width: 120 },
        { key: 'status', group: t('Progress', '進行'), title: t('Status', '状態'), type: 'select', options: [t('Quoted', '見積'), t('Ordered', '受注'), t('Shipped', '出荷済'), t('Billed', '請求済')] },
        { key: 'paid', group: t('Progress', '進行'), title: t('Paid', '入金'), type: 'checkbox', width: 80 },
      ],
    }),
    select: { top: 2, left: 2, bottom: 6, right: 4 },
  },
  {
    id: 'estimate', title: ['Estimate', '見積書'], file: true,
    about: ['Formulas. Change a quantity or price and the total follows. Select an amount to see its formula in the formula bar.', '数式の入った表です。数量か単価を変えると、合計も変わります。金額のセルを選ぶと、数式バーに式が出ます。'],
    options: (t) => ({
      formulas: true, minSpareRows: 1, stretchCols: 'last', autoRowHeight: true,
      columns: [
        { key: 'name', title: t('Item', '項目'), width: 220, wrap: true },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric', width: 90 },
        { key: 'unit', title: t('Price', '単価'), type: 'numeric', format: { style: 'currency', currency: t('USD', 'JPY') }, width: 120 },
        { key: 'sum', title: t('Amount', '金額'), type: 'numeric', format: { style: 'currency', currency: t('USD', 'JPY') }, width: 130 },
        { key: 'note', title: t('Notes', '摘要'), width: 260 },
      ],
      data: [
        { name: t('Design', '設計費'), qty: 1, unit: t(1800, 180000), sum: '=B1*C1', note: null },
        { name: t('Control panel\n(parts included)', '制御盤の製作\n（部材費を含む）'), qty: 2, unit: t(2450, 245000), sum: '=B2*C2', note: null },
        { name: t('Installation', '現地での据え付け'), qty: 3, unit: t(380, 38000), sum: '=B3*C3', note: t('3 days', '3日間') },
        { name: t('Delivery', '運搬'), qty: 1, unit: t(260, 26000), sum: '=B4*C4', note: null },
        { name: t('Subtotal', '小計'), qty: null, unit: null, sum: '=SUM(D1:D4)', note: null },
        { name: t('Tax', '消費税'), qty: 0.1, unit: null, sum: '=ROUNDDOWN(D5*B6,0)', note: null },
        { name: t('Total', '合計'), qty: null, unit: null, sum: '=D5+D6', note: t('=IF(D7>=10000,"Needs approval","No approval needed")', '=IF(D7>=1000000,"100万円以上のため要承認","承認不要")') },
      ],
      formats: ['name', 'qty', 'unit', 'sum', 'note'].map((key) => ({ sourceRow: 6, key, format: { bold: true, border: { top: '2px solid #1a5fd0' } } })),
    }),
  },
  {
    id: 'stores', title: ['Heatmap and bars', 'ヒートマップと棒'], file: true,
    about: ['Heatmaps, icons, bars and sparklines, set per column. Change a number and they follow. Saving as Excel keeps them.', 'ヒートマップ、アイコン、棒、折れ線を、列の設定だけで出しています。数を変えると一緒に変わり、Excel に保存しても残ります。'],
    options: (t) => {
      const areas = [t('Shibuya', '渋谷'), t('Ueno', '上野'), t('Umeda', '梅田'), t('Namba', '難波'), t('Sakae', '栄'), t('Tenjin', '天神'), t('Sapporo', '札幌'), t('Sendai', '仙台')]
      const months = [t('Jan', '1月'), t('Feb', '2月'), t('Mar', '3月'), t('Apr', '4月'), t('May', '5月'), t('Jun', '6月')]
      const visitors = [
        [1420, 1380, 1610, 1740, 1690, 1880], [980, 940, 1020, 860, 790, 720], [1210, 1150, 1290, 1340, 1260, 1310], [560, 610, 740, 700, 820, 900],
        [880, 930, 1090, 1240, 1410, 1530], [1130, 1060, 910, 870, 760, 640], [420, 380, 530, 690, 880, 940], [650, 700, 670, 720, 680, 710],
      ]
      const keys = months.map((_, i) => `m${i}`)
      return {
        fixedCols: 1,
        columns: [
          { key: 'shop', title: t('Store', '店舗'), width: 100 },
          ...months.map((title, i) => ({ key: keys[i], group: t('Visitors', '来店数'), title, type: 'numeric', width: 72, heatmap: { min: 0, max: 2000 } })),
          { key: 'trend', title: t('Trend', '推移'), type: 'sparkline', width: 130, compute: (row) => keys.map((k) => row[k]) },
          { key: 'change', title: t('Change', '前年比'), type: 'numeric', format: { style: 'percent' }, width: 100, icons: 'arrows' },
          { key: 'profit', title: t('Profit', '利益'), type: 'numeric', format: { useGrouping: true }, width: 140, bar: true },
        ],
        data: areas.map((shop, r) => ({
          shop, ...Object.fromEntries(keys.map((k, i) => [k, visitors[r][i]])),
          change: [0.12, -0.08, 0, 0.03, 0.21, -0.15, 0.07, 0][r], profit: [380, -150, 210, -40, 520, -210, 160, 90][r],
        })),
      }
    },
  },
  {
    id: 'tasks', title: ['Schedule', '工程表'], file: true,
    about: ['Tree rows. The end date is calculated from the start and the number of days.', '親子の行がある表です。終了日は、開始日と日数から計算しています。'],
    options: (t) => {
      const [a, b, c, d] = [t('Aoi', '佐藤'), t('Ben', '鈴木'), t('Chloe', '高橋'), t('Dan', '田中')]
      return {
        tree: { id: 'id', parent: 'parent' }, rowCheck: true, foldGroups: true, stretchCols: 'last',
        columns: [
          { key: 'name', title: t('Task', '作業'), width: 230 },
          { key: 'owner', group: t('Plan', '予定'), title: t('Owner', '担当'), type: 'multiselect', options: [a, b, c, d], width: 150 },
          { key: 'from', group: t('Plan', '予定'), title: t('Start', '開始'), type: 'date', width: 120 },
          { key: 'days', group: t('Plan', '予定'), title: t('Days', '日数'), type: 'numeric', width: 80 },
          { key: 'end', group: t('Plan', '予定'), title: t('End', '終了'), type: 'date', width: 120, compute: (r) => (r.from && r.days ? new Date(Date.parse(r.from) + (r.days - 1) * 864e5).toISOString().slice(0, 10) : null) },
          { key: 'done', title: t('Progress', '進み'), type: 'numeric', format: { style: 'percent' }, width: 100 },
        ],
        data: [
          ['1', null, t('Design', '設計'), [a], '2027-01-12', 10, 1], ['1a', '1', t('Requirements', '要件の確認'), [a], '2027-01-12', 4, 1], ['1b', '1', t('Screens', '画面の設計'), [a, b], '2027-01-18', 4, 1],
          ['2', null, t('Build', '開発'), [c], '2027-01-25', 30, 0.4], ['2a', '2', t('List view', '一覧画面'), [c], '2027-01-25', 12, 0.8], ['2b', '2', t('Documents', '帳票'), [d], '2027-02-08', 15, 0.1], ['2b1', '2b', t('Invoice', '請求書'), [d], '2027-02-08', 8, 0.2], ['2b2', '2b', t('Delivery note', '納品書'), [d], '2027-02-16', 7, 0],
          ['3', null, t('Test', '試験'), [b], '2027-02-24', 8, 0], ['4', null, t('Release', '公開'), [a], '2027-03-08', 1, 0],
        ].map(([id, parent, name, owner, from, days, done]) => ({ id, parent, name, owner, from, days, done })),
      }
    },
  },
  {
    id: 'sales', title: ['Sales', '売上'], file: true,
    about: ['Groups with subtotals. Change them in the side panel, or open a row for its detail.', 'グループと小計のある表です。まとめ方はサイドパネルで変えられ、行を開くと内訳が出ます。'],
    options: (t) => ({
      groupBy: ['area', 'due'], statusBar: true, sidePanel: innerWidth > 800 ? 'columns' : true, stretchCols: 'last',
      columns: [
        { key: 'customer', title: t('Customer', '得意先'), width: 220 },
        { key: 'area', title: t('Area', '地域') },
        { key: 'due', title: t('Date', '売上日'), type: 'date', width: 120, groupText: (v) => (v ?? '').slice(0, 7) },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric', summary: 'sum', width: 100 },
        { key: 'amount', title: t('Amount', '金額'), type: 'numeric', summary: 'sum', width: 140, format: { style: 'currency', currency: t('USD', 'JPY'), maximumFractionDigits: 0 } },
      ],
      data: orders(600, t).map((r) => ({ ...r, amount: r.qty * r.price })),
      detail: {
        height: 104,
        render: (host, { rowData }) => {
          const box = document.createElement('div')
          box.style.cssText = 'padding:12px 24px;display:grid;gap:4px'
          for (const [name, part] of [[t('Goods', '商品'), 0.7], [t('Labor', '作業費'), 0.2], [t('Shipping', '送料'), 0.1]]) {
            const line = document.createElement('span')
            line.textContent = `${name}: ${Math.round((rowData.amount ?? 0) * part).toLocaleString()}`
            box.append(line)
          }
          host.append(box)
        },
      },
    }),
  },
  {
    id: 'server', title: ['Server data', 'サーバー読み込み'],
    about: ['1,000,000 rows, loaded only where you scroll. This sample server sorts by No. only.', '100万行のうち、スクロールした所だけを取ってきます。この見本のサーバーは、番号順の並べ替えだけに対応しています。'],
    options: (t, { log }) => ({
      statusBar: true, stretchCols: 'last',
      columns: [
        { key: 'id', title: t('No.', '番号'), type: 'numeric', readOnly: true },
        { key: 'name', title: t('Store', '店舗'), width: 200 },
        { key: 'stock', title: t('Stock', '在庫'), type: 'numeric' },
      ],
      dataSource: {
        getRows: async ({ start, end, sort, signal }) => {
          await new Promise((done) => setTimeout(done, 350))
          signal.throwIfAborted()
          const total = 1000000
          const down = sort[0]?.key === 'id' && sort[0].order === 'desc'
          log('getRows', { start, end: Math.min(end, total) })
          return { total, rows: Array.from({ length: Math.min(end, total) - start }, (_, i) => {
            const id = down ? total - start - i : start + i + 1
            return { id, name: t('Store ', '店舗 ') + id, stock: (id * 7919) % 1000 }
          }) }
        },
      },
    }),
  },
  {
    id: 'live', title: ['Live updates', 'リアルタイム更新'],
    about: ['Prices keep changing. Select, sort and type in the memo column while they do.', '価格が変わり続けます。その間も、選択、並べ替え、メモの入力ができます。'],
    options: (t) => ({
      rowId: 'code', flashChanges: true, statusBar: true,
      data: Array.from({ length: 200 }, (_, i) => ({ code: 'S' + (1000 + i), base: 500 + (i * 61) % 4000, price: 500 + (i * 61) % 4000 })),
      columns: [
        { key: 'code', title: t('Code', 'コード'), readOnly: true },
        { key: 'price', title: t('Price', '価格'), type: 'numeric', format: { useGrouping: true }, readOnly: true },
        { key: 'diff', title: t('Change', '前日比'), type: 'numeric', format: { style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 2 }, compute: (r) => r.price / r.base - 1 },
        { key: 'memo', title: t('Memo (editable)', 'メモ（入力できます）'), width: 240 },
      ],
    }),
    start: (grid) => {
      const timer = setInterval(() => grid.syncRows({ upsert: Array.from({ length: 12 }, () => {
        const code = 'S' + (1000 + ((Math.random() * 200) | 0))
        const base = 500 + ((Number(code.slice(1)) - 1000) * 61) % 4000
        return { code, price: Math.max(1, Math.round(base * (0.97 + Math.random() * 0.06))) }
      }) }), 400)
      return () => clearInterval(timer)
    },
  },
]
