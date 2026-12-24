// Samples of the demo page. The playground shows the body of code and data as text, and runs that text, so these are written to be read.
// t('English', 'Japanese') is replaced with the text of the current language, also in comments.
// rows is the number of made-up orders used as data, for samples without their own
/** Grids that can be switched on the demo page. All data is made up */
export const samples = [
  {
    id: 'orders', title: ['Orders', '受注一覧'], file: true, rows: 100000,
    about: ['100,000 rows. Select a cell to see how its column is set up below the grid, such as the number check of Qty.', '10万行の表です。セルを選ぶと、その列の設定が表の下に出ます。たとえば「数量」には、数値だけを受け付ける設定が入っています。'],
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data,
        theme: 'auto', // t('Light or dark, like the device', '端末に合わせて明るさを変える')
        fixedCols: 1, // t('The first column stays while scrolling', '最初の列は、横に動かしても残る')
        statusBar: true,
        columns: [
          { key: 'id', title: t('No.', '受注番号'), width: 100, readOnly: true },
          { key: 'customer', title: t('Customer', '得意先'), group: t('Order', '注文'), width: 170 },
          { key: 'product', title: t('Item', '品名'), group: t('Order', '注文'), width: 160 },
          {
            key: 'qty',
            title: t('Qty', '数量'),
            group: t('Order', '注文'),
            type: 'numeric', // t('Anything but a number is an error', '数値でない入力はエラーになる')
            validator: (v) => v === null || v > 0 || t('Enter 1 or more', '1以上にしてください'), // t('Your own rule', '独自の規則')
            format: { useGrouping: true }, // t('1234 is shown as 1,234', '1234 を 1,234 と表示する')
            summary: 'sum',
          },
          {
            key: 'price',
            title: t('Price', '単価'),
            group: t('Order', '注文'),
            type: 'numeric',
            format: { style: 'currency', currency: t('USD', 'JPY') }, // t('Shown as money, stored as a number', '通貨で表示する。データは数値のまま')
            summary: 'avg',
          },
          { key: 'due', title: t('Due', '納期'), group: t('Progress', '進行'), type: 'date', width: 120 },
          {
            key: 'status',
            title: t('Status', '状態'),
            group: t('Progress', '進行'),
            type: 'select', // t('Only the choices below are valid', '下の選択肢だけを受け付ける')
            options: [t('Quoted', '見積'), t('Ordered', '受注'), t('Shipped', '出荷済'), t('Billed', '請求済')],
          },
          {
            key: 'paid',
            title: t('Paid', '入金'),
            group: t('Progress', '進行'),
            type: 'checkbox', // t('true and false are shown as a checkbox', 'true と false をチェックボックスで表示する')
            width: 80,
          },
        ],
      })
    },
    select: { top: 2, left: 3 },
  },
  {
    id: 'estimate', title: ['Estimate', '見積書'], file: true,
    about: ['Formulas. Change a quantity or price and the total follows. Select an amount to see its formula in the formula bar.', '数式の入った表です。数量か単価を変えると、合計も変わります。金額のセルを選ぶと、数式バーに式が出ます。'],
    data: (t) => {
      const data = [
        { name: t('Design', '設計費'), qty: 1, unit: t(1800, 180000), sum: '=B1*C1' },
        { name: t('Control panel\n(parts included)', '制御盤の製作\n（部材費を含む）'), qty: 2, unit: t(2450, 245000), sum: '=B2*C2' },
        { name: t('Installation', '現地での据え付け'), qty: 3, unit: t(380, 38000), sum: '=B3*C3', note: t('3 days', '3日間') },
        { name: t('Delivery', '運搬'), qty: 1, unit: t(260, 26000), sum: '=B4*C4' },
        { name: t('Subtotal', '小計'), sum: '=SUM(D1:D4)' },
        { name: t('Tax', '消費税'), qty: 0.1, sum: '=ROUNDDOWN(D5*B6,0)' },
        { name: t('Total', '合計'), sum: '=D5+D6', note: t('=IF(D7>=10000,"Needs approval","No approval needed")', '=IF(D7>=1000000,"100万円以上のため要承認","承認不要")') },
      ]
    },
    code: ({ Grid, element, data, t }) => {
      const line = { bold: true, border: { top: '2px solid #1a5fd0' } }

      const grid = new Grid(element, {
        data,
        theme: 'auto',
        formulas: true, // t('Calculates text that starts with =', '= で始まる文字を計算する')
        minSpareRows: 1,
        stretchCols: 'last',
        autoRowHeight: true,
        columns: [
          { key: 'name', title: t('Item', '項目'), width: 220, wrap: true },
          { key: 'qty', title: t('Qty', '数量'), type: 'numeric', width: 90 },
          {
            key: 'unit',
            title: t('Price', '単価'),
            type: 'numeric',
            format: { style: 'currency', currency: t('USD', 'JPY') },
            width: 120,
          },
          {
            key: 'sum',
            title: t('Amount', '金額'),
            type: 'numeric',
            format: { style: 'currency', currency: t('USD', 'JPY') },
            width: 130,
          },
          { key: 'note', title: t('Notes', '摘要'), width: 260 },
        ],
        // t('Formats of single cells: the row of the total', 'セルごとの書式。合計の行に付けている')
        formats: ['name', 'qty', 'unit', 'sum', 'note'].map((key) => ({ sourceRow: 6, key, format: line })),
      })
    },
    select: { top: 6, left: 3 },
  },
  {
    id: 'stores', title: ['Heatmap and bars', 'ヒートマップと棒'], file: true,
    about: ['Heatmaps, icons, bars and sparklines, set per column. Select a cell to see below the grid where its values come from and which range the colors cover, and to switch the chart.', 'ヒートマップ、アイコン、棒、折れ線を、列ごとの設定で出しています。セルを選ぶと、値の出どころと色の計算範囲が表の下に出て、グラフの種類も切り替えられます。'],
    data: (t) => {
      const data = [
        { shop: t('Shibuya', '渋谷'), jan: 1420, feb: 1380, mar: 1610, apr: 1740, change: 0.12, profit: 380 },
        { shop: t('Ueno', '上野'), jan: 980, feb: 940, mar: 1020, apr: 720, change: -0.08, profit: -150 },
        { shop: t('Umeda', '梅田'), jan: 1210, feb: 1150, mar: 1290, apr: 1340, change: 0, profit: 210 },
        { shop: t('Namba', '難波'), jan: 560, feb: 610, mar: 740, apr: 900, change: 0.03, profit: -40 },
        { shop: t('Sakae', '栄'), jan: 880, feb: 930, mar: 1240, apr: 1530, change: 0.21, profit: 520 },
        { shop: t('Tenjin', '天神'), jan: 1130, feb: 1060, mar: 870, apr: 640, change: -0.15, profit: -210 },
        { shop: t('Sapporo', '札幌'), jan: 420, feb: 380, mar: 690, apr: 940, change: 0.07, profit: 160 },
        { shop: t('Sendai', '仙台'), jan: 650, feb: 700, mar: 670, apr: 710, change: 0, profit: 90 },
      ]
    },
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data,
        theme: 'auto',
        fixedCols: 1,
        columns: [
          { key: 'shop', title: t('Store', '店舗'), width: 100 },
          // t('Colors run from 0 (first color) to 2000 (last color). Without min and max, from the smallest to the largest value of each column', '0 が最初の色、2000 が最後の色になる。min と max を書かなければ、列ごとの最小から最大まで')
          { key: 'jan', title: t('Jan', '1月'), group: t('Visitors', '来店数'), type: 'numeric', width: 76, heatmap: { min: 0, max: 2000 } },
          { key: 'feb', title: t('Feb', '2月'), group: t('Visitors', '来店数'), type: 'numeric', width: 76, heatmap: { min: 0, max: 2000 } },
          { key: 'mar', title: t('Mar', '3月'), group: t('Visitors', '来店数'), type: 'numeric', width: 76, heatmap: { min: 0, max: 2000 } },
          { key: 'apr', title: t('Apr', '4月'), group: t('Visitors', '来店数'), type: 'numeric', width: 76, heatmap: { min: 0, max: 2000 } },
          {
            key: 'trend',
            title: t('Trend', '推移'),
            type: 'sparkline', // t('Draws an array of numbers as a line', '数の配列を、折れ線で描く')
            // t('The line is made from the four months in the same row', '折れ線の元は、同じ行の1月から4月の値')
            compute: (row) => [row.jan, row.feb, row.mar, row.apr],
            width: 130,
          },
          {
            key: 'change',
            title: t('Change', '前年比'),
            type: 'numeric',
            format: { style: 'percent' }, // t('0.12 is shown as 12%', '0.12 を 12% と表示する')
            icons: 'arrows', // t('Up above 0, down below 0', '0 より上は上向き、下は下向き')
            width: 100,
          },
          {
            key: 'profit',
            title: t('Profit', '利益'),
            type: 'numeric',
            bar: true, // t('Draws a bar behind the number', '数字の後ろに棒を描く')
            width: 140,
          },
        ],
      })
    },
    select: { top: 0, left: 5 },
  },
  {
    id: 'tasks', title: ['Schedule', '工程表'], file: true,
    about: ['Tree rows. The end date is calculated from the start and the number of days.', '親子の行がある表です。終了日は、開始日と日数から計算しています。'],
    data: (t) => {
      const data = [
        { id: '1', parent: null, name: t('Design', '設計'), owner: [t('Aoi', '佐藤')], from: '2027-01-12', days: 10, done: 1 },
        { id: '1a', parent: '1', name: t('Requirements', '要件の確認'), owner: [t('Aoi', '佐藤')], from: '2027-01-12', days: 4, done: 1 },
        { id: '1b', parent: '1', name: t('Screens', '画面の設計'), owner: [t('Aoi', '佐藤'), t('Ben', '鈴木')], from: '2027-01-18', days: 4, done: 1 },
        { id: '2', parent: null, name: t('Build', '開発'), owner: [t('Chloe', '高橋')], from: '2027-01-25', days: 30, done: 0.4 },
        { id: '2a', parent: '2', name: t('List view', '一覧画面'), owner: [t('Chloe', '高橋')], from: '2027-01-25', days: 12, done: 0.8 },
        { id: '2b', parent: '2', name: t('Documents', '帳票'), owner: [t('Dan', '田中')], from: '2027-02-08', days: 15, done: 0.1 },
        { id: '2b1', parent: '2b', name: t('Invoice', '請求書'), owner: [t('Dan', '田中')], from: '2027-02-08', days: 8, done: 0.2 },
        { id: '2b2', parent: '2b', name: t('Delivery note', '納品書'), owner: [t('Dan', '田中')], from: '2027-02-16', days: 7, done: 0 },
        { id: '3', parent: null, name: t('Test', '試験'), owner: [t('Ben', '鈴木')], from: '2027-02-24', days: 8, done: 0 },
        { id: '4', parent: null, name: t('Release', '公開'), owner: [t('Aoi', '佐藤')], from: '2027-03-08', days: 1, done: 0 },
      ]
    },
    code: ({ Grid, element, data, t }) => {
      const DAY = 24 * 60 * 60 * 1000
      const endDate = (row) => new Date(Date.parse(row.from) + (row.days - 1) * DAY).toISOString().slice(0, 10)

      const grid = new Grid(element, {
        data,
        theme: 'auto',
        tree: { id: 'id', parent: 'parent' }, // t('Each row holds the id of its parent', '行ごとに、親の id を持たせる')
        rowCheck: true,
        foldGroups: true,
        stretchCols: 'last',
        columns: [
          { key: 'name', title: t('Task', '作業'), width: 230 },
          {
            key: 'owner',
            title: t('Owner', '担当'),
            group: t('Plan', '予定'),
            type: 'multiselect',
            options: [t('Aoi', '佐藤'), t('Ben', '鈴木'), t('Chloe', '高橋'), t('Dan', '田中')],
            width: 150,
          },
          { key: 'from', title: t('Start', '開始'), group: t('Plan', '予定'), type: 'date', width: 120 },
          { key: 'days', title: t('Days', '日数'), group: t('Plan', '予定'), type: 'numeric', width: 80 },
          {
            key: 'end',
            title: t('End', '終了'),
            group: t('Plan', '予定'),
            type: 'date',
            compute: (row) => (row.from && row.days ? endDate(row) : null),
            width: 120,
          },
          { key: 'done', title: t('Progress', '進み'), type: 'numeric', format: { style: 'percent' }, width: 100 },
        ],
      })
    },
  },
  {
    id: 'sales', title: ['Sales', '売上'], file: true, rows: 600,
    about: ['Groups with subtotals. Change them in the side panel.', 'グループと小計のある表です。まとめ方はサイドパネルで変えられます。'],
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data,
        theme: 'auto',
        groupBy: ['area', 'due'],
        statusBar: true,
        sidePanel: true,
        stretchCols: 'last',
        columns: [
          { key: 'customer', title: t('Customer', '得意先'), width: 220 },
          { key: 'area', title: t('Area', '地域') },
          {
            key: 'due',
            title: t('Date', '売上日'),
            type: 'date',
            groupText: (v) => (v ?? '').slice(0, 7), // t('Groups dates by month', '日付を月ごとにまとめる')
            width: 120,
          },
          { key: 'qty', title: t('Qty', '数量'), type: 'numeric', summary: 'sum', width: 100 },
          {
            key: 'amount',
            title: t('Amount', '金額'),
            type: 'numeric',
            compute: (row) => row.qty * row.price,
            format: { style: 'currency', currency: t('USD', 'JPY'), maximumFractionDigits: 0 },
            summary: 'sum',
            width: 140,
          },
        ],
      })
    },
  },
  {
    id: 'json', title: ['JSON', 'JSON'], file: true,
    about: ['JSON as it came from an API, without column settings. Nested objects become columns. The lists named in detail open below their row. Edits go back into the same shape.', 'API から届いた JSON を、列の設定なしでそのまま渡しています。入れ子のオブジェクトは列に分かれます。detail に書いた配列は、行を開くと下に出ます。編集した値は、元と同じ形の中に戻ります。'],
    data: (t) => {
      const data = [
        {
          id: 'A-1001', customer: { name: t('Aoi Books', 'あおい書店'), address: { city: t('Boston', '東京'), zip: '02108' } }, paid: true, tags: ['web', 'gift'],
          lines: [{ item: t('Notebook', 'ノート'), qty: 20, price: 3 }, { item: t('Pen', 'ペン'), qty: 50, price: 1.5 }, { item: t('Stapler', 'ホチキス'), qty: 2, price: 12 }],
          payments: [{ date: '2027-01-05', amount: 100 }, { date: '2027-01-20', amount: 59 }],
        },
        {
          id: 'A-1002', customer: { name: t('Bay Cafe', 'ベイカフェ'), address: { city: t('Oakland', '横浜'), zip: '94607' } }, paid: false, tags: ['phone'],
          lines: [{ item: t('Paper cups', '紙コップ'), qty: 500, price: 0.1 }, { item: t('Coffee beans', 'コーヒー豆'), qty: 8, price: 18 }],
          payments: [],
        },
        {
          id: 'A-1003', customer: { name: t('Cedar School', '杉の子学園'), address: { city: t('Denver', '仙台'), zip: '80202' } }, paid: true, tags: [],
          lines: [{ item: t('Desk', '机'), qty: 30, price: 85 }],
          payments: [{ date: '2027-01-12', amount: 2550 }],
        },
        { id: 'A-1004', customer: { name: t('Dune Hotel', '砂丘ホテル'), address: { city: t('Phoenix', '鳥取'), zip: '85004' } }, paid: false, tags: ['web'], lines: [], payments: [] },
      ]
    },
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data, // t('No columns: they are made from the data', '列の設定は書かない。データから作られる')
        detail: { rows: ['lines', { key: 'payments', title: t('Payments', '入金') }] }, // t('Lists to show below a row. Without this, they stay in cells', '行の下に出す配列。書かなければセルに出る')
        theme: 'auto',
        statusBar: true,
      })

      grid.toggleDetail(0) // t('Opens the first row', '最初の行を開いておく')
    },
  },
  {
    id: 'server', title: ['Server data', 'サーバー読み込み'],
    about: ['1,000,000 rows, loaded only where you scroll. This sample server sorts by No. only.', '100万行のうち、スクロールした所だけを取ってきます。この見本のサーバーは、番号順の並べ替えだけに対応しています。'],
    code: ({ Grid, element, t }) => {
      // t('Stands in for a server. In a real app, call fetch here', 'サーバーの代わり。実際のアプリでは、ここで fetch を呼ぶ')
      async function getRows({ start, end, sort, signal }) {
        await new Promise((done) => setTimeout(done, 350))
        signal.throwIfAborted()
        const total = 1000000
        const down = sort[0]?.key === 'id' && sort[0].order === 'desc'
        console.log('getRows', { start, end: Math.min(end, total) })
        const rows = Array.from({ length: Math.min(end, total) - start }, (_, i) => {
          const id = down ? total - start - i : start + i + 1
          return { id, name: t('Store ', '店舗 ') + id, stock: (id * 7919) % 1000 }
        })
        return { rows, total }
      }

      const grid = new Grid(element, {
        dataSource: { getRows },
        theme: 'auto',
        statusBar: true,
        stretchCols: 'last',
        columns: [
          { key: 'id', title: t('No.', '番号'), type: 'numeric', readOnly: true },
          { key: 'name', title: t('Store', '店舗'), width: 200 },
          { key: 'stock', title: t('Stock', '在庫'), type: 'numeric' },
        ],
      })
    },
  },
  {
    id: 'live', title: ['Live updates', 'リアルタイム更新'],
    about: ['Prices keep changing. Select, sort and type in the memo column while they do.', '価格が変わり続けます。その間も、選択、並べ替え、メモの入力ができます。'],
    data: () => {
      const data = Array.from({ length: 200 }, (_, i) => {
        const base = 500 + ((i * 61) % 4000)
        return { code: 'S' + (1000 + i), base, price: base }
      })
    },
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data,
        theme: 'auto',
        rowId: 'code', // t('syncRows finds rows by this property', 'syncRows は、この項目で行を探す')
        flashChanges: true,
        statusBar: true,
        columns: [
          { key: 'code', title: t('Code', 'コード'), readOnly: true },
          {
            key: 'price',
            title: t('Price', '価格'),
            type: 'numeric',
            format: { useGrouping: true },
            readOnly: true,
          },
          {
            key: 'diff',
            title: t('Change', '前日比'),
            type: 'numeric',
            compute: (row) => row.price / row.base - 1,
            format: { style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 2 },
          },
          { key: 'memo', title: t('Memo (editable)', 'メモ（入力できます）'), width: 240 },
        ],
      })

      // t('Changes 12 prices at a time', '一度に 12 件の価格を変える')
      setInterval(() => {
        const rows = Array.from({ length: 12 }, () => data[Math.floor(Math.random() * data.length)])
        grid.syncRows({
          upsert: rows.map((row) => ({ code: row.code, price: Math.round(row.base * (0.97 + Math.random() * 0.06)) })),
        })
      }, 400)
    },
  },
]
