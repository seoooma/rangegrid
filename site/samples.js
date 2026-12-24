// Samples of the demo page, one for each kind of work. The playground shows the body of code and data as text, and runs that text, so these are written to be read.
// t('English', 'Japanese') is replaced with the text of the current language, also in comments.
// title and about say who uses the grid for what, and uses names the features in it.
// tries are the buttons above the grid: run does one step of the work, and done says what to look at afterwards. log: true opens the log.
// rows is the number of made-up orders used as data, for samples without their own
/** Headings of the list of samples */
export const kinds = { edit: ['Enter and manage', '入力・管理する'], see: ['Compare and watch', '比べる・見守る'], connect: ['Connect to data', 'データにつなぐ'] }

/** Grids that can be switched on the demo page. All data is made up */
export const samples = [
  {
    id: 'orders', kind: 'edit', title: ['Manage orders', '受注を管理する'], uses: ['100,000 rows, filters, checks', '10万行、絞り込み、入力チェック'], file: true, rows: 100000,
    about: ['100,000 orders of a parts dealer, from quote to payment. The amount of a billed order stays red until it is paid.', '部品を扱う会社の受注10万件を、見積から入金まで1つの表で追います。請求したのに未入金の注文は、金額が赤くなります。'],
    tries: [
      {
        label: ['Find unpaid bills', '未入金の請求だけを出す'],
        done: ['Only billed orders without a payment are left. The bottom row adds up what is still owed.', '請求済みで未入金の注文だけになりました。いちばん下の行に、未回収の合計が出ています。'],
        run: (grid, { t }) => {
          grid.setFilter('status', { values: [t('Billed', '請求済')] })
          grid.setFilter('paid', { conditions: [{ op: 'eq', value: false }] })
          grid.select({ top: 0, left: 5 })
        },
      },
      {
        label: ['Sort by amount', '金額の大きい順に並べる'],
        done: ['The largest orders are at the top. A click on a column header sorts too.', '金額の大きい注文が上に来ました。列の見出しを押しても並べ替えられます。'],
        run: (grid) => {
          grid.setSort({ key: 'amount', order: 'desc' })
          grid.select({ top: 0, left: 5 })
        },
      },
    ],
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data,
        theme: 'auto', // t('Light or dark, like the device', '端末に合わせて明るさを変える')
        fixedCols: 1, // t('The first column stays while scrolling', '最初の列は、横に動かしても残る')
        statusBar: true,
        // t('Marks billed orders that are not paid yet', '請求したのに未入金の注文に、色を付ける')
        cells: ({ rowData, column }) => (['amount', 'paid'].includes(column.key) && rowData.status === t('Billed', '請求済') && !rowData.paid ? { format: { background: '#e5484d55' } } : undefined),
        columns: [
          { key: 'id', title: t('No.', '受注番号'), width: 96, readOnly: true },
          { key: 'customer', title: t('Customer', '得意先'), group: t('Order', '注文'), width: 100 },
          { key: 'product', title: t('Item', '品名'), group: t('Order', '注文'), width: 134 },
          {
            key: 'qty',
            title: t('Qty', '数量'),
            group: t('Order', '注文'),
            type: 'numeric', // t('Anything but a number is an error', '数値でない入力はエラーになる')
            validator: (v) => v === null || v > 0 || t('Enter 1 or more', '1以上にしてください'), // t('Your own rule', '独自の規則')
            format: { useGrouping: true }, // t('1234 is shown as 1,234', '1234 を 1,234 と表示する')
            width: 72,
          },
          {
            key: 'price',
            title: t('Price', '単価'),
            group: t('Order', '注文'),
            type: 'numeric',
            format: { style: 'currency', currency: t('USD', 'JPY') }, // t('Shown as money, stored as a number', '通貨で表示する。データは数値のまま')
            width: 78,
          },
          {
            key: 'amount',
            title: t('Amount', '金額'),
            group: t('Order', '注文'),
            type: 'numeric',
            compute: (row) => row.qty * row.price,
            format: { style: 'currency', currency: t('USD', 'JPY'), maximumFractionDigits: 0 },
            summary: 'sum', // t('Adds up the rows left by the filter', '絞り込みで残った行だけを合計する')
            width: 138,
          },
          { key: 'due', title: t('Due', '納期'), group: t('Progress', '進行'), type: 'date', width: 112 },
          {
            key: 'status',
            title: t('Status', '状態'),
            group: t('Progress', '進行'),
            type: 'select', // t('Only the choices below are valid', '下の選択肢だけを受け付ける')
            options: [t('Quoted', '見積'), t('Ordered', '受注'), t('Shipped', '出荷済'), t('Billed', '請求済')],
            width: 96,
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
    id: 'products', kind: 'edit', title: ['Paste products from Excel', '商品をExcelから取り込む'], uses: ['Range paste, input checks', '範囲の貼り付け、入力チェック'], file: true,
    about: ['A shop adds new products from a list in Excel. Pasted rows are checked at once, and wrong cells turn red.', 'お店の新商品を、Excelの一覧からまとめて登録する画面です。貼り付けた行はその場で確かめ、間違ったセルを赤くします。'],
    tries: [
      {
        label: ['Paste 6 rows from Excel', 'Excelの6行を貼り付ける'],
        done: ['Six rows were added, and two cells are red: a price that is not a number, and a category that is not in the list.', '6行が増え、2つのセルが赤くなりました。数値でない価格と、選択肢にない分類です。自分のExcelからもCtrl+Vで貼れます。'],
        run: (grid, { t }) => {
          const copied = [
            ['T-101', t('Linen apron', 'リネンのエプロン'), t('Clothes', '衣類'), t('48', '4,800'), '12', '2027-02-01'],
            ['T-102', t('Oak tray', 'オークのトレー'), t('Kitchen', 'キッチン'), t('32', '3,200'), '20', '2027-02-01'],
            ['T-103', t('Glass carafe', 'ガラスの水差し'), t('Kitchen', 'キッチン'), t('ask', '未定'), '8', '2027-02-08'],
            ['T-104', t('Wool blanket', 'ウールのひざ掛け'), t('Living', 'リビング'), t('75', '7,500'), '15', '2027-02-08'],
            ['T-105', t('Brass hook', '真ちゅうのフック'), t('Hardware', '金物'), t('9', '900'), '60', '2027-02-15'],
            ['T-106', t('Soy candle', 'ソイキャンドル'), t('Living', 'リビング'), t('18', '1,800'), '40', '2027-02-15'],
          ]
          grid.select({ top: 3, left: 0 })
          grid.pasteText(copied.map((row) => row.join('\t')).join('\n'))
        },
      },
      {
        label: ['Go to the first mistake', '間違いへ移動'],
        done: ['The first red cell is selected. Type a valid value, and the red goes away.', '赤いセルを選びました（なければ、先に貼り付けてください）。正しい値を入れると、赤色が消えます。'],
        run: (grid) => {
          const [first] = grid.validate()
          if (first) grid.select({ top: first.row, left: grid.getColumns().findIndex((c) => c.key === first.key) })
        },
      },
      {
        label: ['Get only the changes', '差分だけを取り出す'],
        done: ['The log below the grid shows what an app would send to its server: only new and changed rows.', '表の下のログを見てください。サーバーに送る、追加と変更のあった行だけが取れます。'],
        log: true,
        run: (grid, { log }) => {
          const { added, updated } = grid.getChanges()
          log({ added, updated })
        },
      },
    ],
    data: (t) => {
      const data = [
        { code: 'T-098', name: t('Cotton towel', '綿のタオル'), category: t('Living', 'リビング'), price: t(14, 1400), stock: 85, from: '2026-11-02' },
        { code: 'T-099', name: t('Enamel mug', 'ほうろうのマグ'), category: t('Kitchen', 'キッチン'), price: t(16, 1600), stock: 42, from: '2026-11-16' },
        { code: 'T-100', name: t('Canvas bag', '帆布のバッグ'), category: t('Clothes', '衣類'), price: t(39, 3900), stock: 18, from: '2026-12-01' },
      ]
    },
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data,
        theme: 'auto',
        statusBar: true,
        minSpareRows: 1, // t('Always keeps an empty row at the end, to type or paste into', '末尾にいつも空の行を1つ置く。ここに入力や貼り付けができる')
        columns: [
          {
            key: 'code',
            title: t('Code', '商品コード'),
            required: ({ rowData }) => !!rowData.name, // t('Empty is an error once the row has a name', '商品名があるのに空だと、エラーになる')
            validator: (v) => !v || /^[A-Z]-\d{3}$/.test(v) || t('Write it like T-101', 'T-101 の形で入れてください'),
            width: 116,
          },
          { key: 'name', title: t('Product', '商品名'), required: ({ rowData }) => !!rowData.code, width: 142 },
          {
            key: 'category',
            title: t('Category', '分類'),
            type: 'select',
            options: [t('Kitchen', 'キッチン'), t('Living', 'リビング'), t('Clothes', '衣類')],
            width: 110,
          },
          {
            key: 'price',
            title: t('Price', '価格'),
            type: 'numeric',
            format: { style: 'currency', currency: t('USD', 'JPY') },
            validator: (v) => v === null || v > 0 || t('Enter 1 or more', '1以上にしてください'),
            width: 86,
          },
          { key: 'stock', title: t('Stock', '在庫'), type: 'numeric', width: 78 },
          { key: 'from', title: t('Release', '発売日'), type: 'date', width: 112 },
        ],
      })
    },
  },
  {
    id: 'shifts', kind: 'edit', title: ['Plan staff shifts', 'シフト表を作る'], uses: ['Colors, totals, merged cells', '色分け、人数の集計、セル結合'], file: true,
    about: ['Two weeks at a cafe. Each cell is a shift, and the bottom row counts who is working. A day with fewer than 5 people shows how many are missing, such as -1.', 'カフェの2週間のシフト表です。セルごとに勤務を選びます。いちばん下の行は出勤の人数で、5人に足りない日は「あと1」のように出ます。'],
    tries: [
      {
        label: ['Copy this week to the next', '今週を来週にコピーする'],
        done: ['The whole week was pasted at once. By hand, select the week, then Ctrl+C and Ctrl+V.', '1週間分をまとめて貼り付けました。手でするときは、範囲を選んでCtrl+C、貼り先でCtrl+Vです。'],
        run: (grid) => {
          const week = grid.getRange({ top: 0, left: 3, bottom: 6, right: 9 })
          grid.setRange(0, 10, week)
          grid.select({ top: 0, left: 10, bottom: 6, right: 16 })
        },
      },
      {
        label: ['Give Mia Friday off', '高橋さんの金曜を休みにする'],
        done: ['Friday now shows -1: one more person is needed.', '金曜の人数が「あと1」に変わりました。'],
        run: (grid, { t }) => {
          grid.setValue(2, 'd22', t('Off', '休'))
          grid.select({ top: 2, left: 7 })
        },
      },
    ],
    data: (t) => {
      const E = t('AM', '早'), L = t('PM', '遅'), O = t('Off', '休')
      const data = [
        { team: t('Floor', 'ホール'), name: t('Aoi', '佐藤'), d18: E, d19: E, d20: O, d21: E, d22: E, d23: L, d24: O },
        { team: t('Floor', 'ホール'), name: t('Ben', '鈴木'), d18: L, d19: O, d20: L, d21: L, d22: O, d23: E, d24: L },
        { team: t('Floor', 'ホール'), name: t('Mia', '高橋'), d18: E, d19: L, d20: E, d21: O, d22: L, d23: O, d24: E },
        { team: t('Floor', 'ホール'), name: t('Dan', '田中'), d18: O, d19: L, d20: L, d21: L, d22: O, d23: L, d24: L },
        { team: t('Kitchen', '調理'), name: t('Eve', '伊藤'), d18: E, d19: E, d20: O, d21: E, d22: E, d23: E, d24: O },
        { team: t('Kitchen', '調理'), name: t('Finn', '渡辺'), d18: L, d19: O, d20: L, d21: O, d22: L, d23: L, d24: L },
        { team: t('Kitchen', '調理'), name: t('Gus', '山本'), d18: O, d19: L, d20: E, d21: L, d22: L, d23: O, d24: E },
      ]
    },
    code: ({ Grid, element, data, t }) => {
      const NEEDED = 5 // t('People needed each day', '1日に必要な人数')
      const shifts = [t('AM', '早'), t('PM', '遅'), t('Off', '休')]
      const colors = ['#ffe3a3', '#bcd3ff', '#e3e5e9']
      const works = (v) => v === shifts[0] || v === shifts[1]

      // t('One column for each day from Monday 18 to Sunday 31 January', '1月18日（月）から31日（日）まで、1日に1列')
      const days = Array.from({ length: 14 }, (_, i) => ({
        key: `d${18 + i}`,
        title: `${18 + i} ${[t('Mo', '月'), t('Tu', '火'), t('We', '水'), t('Th', '木'), t('Fr', '金'), t('Sa', '土'), t('Su', '日')][i % 7]}`,
        group: i < 7 ? t('This week', '今週') : t('Next week', '来週'),
        type: 'select',
        options: shifts,
        align: 'center',
        width: 57,
        summary: (values) => {
          const count = values.filter(works).length
          return count === 0 ? '' : count < NEEDED ? t('-', 'あと') + (NEEDED - count) : count + t('', '人')
        },
      }))

      const grid = new Grid(element, {
        data,
        theme: 'auto',
        fixedCols: 3,
        columnMenu: false, // t('No sort and filter menu, which leaves room for narrow headers', '並べ替えのメニューを出さず、狭い見出しを読めるようにする')
        merges: [{ top: 0, left: 0, bottom: 3, right: 0 }, { top: 4, left: 0, bottom: 6, right: 0 }],
        // t('Colors each shift', '勤務ごとに色を付ける')
        cells: ({ rowData, column }) => {
          const color = colors[shifts.indexOf(rowData[column.key])]
          return color && { format: { background: color, color: '#1b1e24' } }
        },
        columns: [
          { key: 'team', title: t('Team', '持ち場'), width: 72 },
          { key: 'name', title: t('Name', '名前'), width: 62 },
          { key: 'count', title: t('Days', '出勤'), type: 'numeric', compute: (row) => days.filter((day) => works(row[day.key])).length, width: 56 },
          ...days,
        ],
      })
    },
    select: { top: 0, left: 3 },
  },
  {
    id: 'estimate', kind: 'edit', title: ['Write an estimate', '見積書を作る'], uses: ['Formulas, added rows', '数式、行の追加'], file: true,
    about: ['An estimate for a customer. Amounts, tax and total are formulas, and the last line says whether a manager has to approve it.', 'お客さんに出す見積書です。金額、消費税、合計は数式で計算し、金額が大きいと「要承認」と出ます。'],
    tries: [
      {
        label: ['Raise the panels to 3', '制御盤を3台に増やす'],
        done: ['The total went up, and it now needs approval. Select an amount to see its formula above the grid.', '合計が増えて「要承認」に変わりました。金額のセルを選ぶと、表の上に数式が出ます。'],
        run: (grid) => {
          grid.setValue(1, 'qty', 3)
          grid.select({ top: 1, left: 1 })
        },
      },
      {
        label: ['Add a discount line', '値引きの行を足す'],
        done: ['The formulas moved down with their rows, and the subtotal includes the new line.', '下の行の数式は自動でずれ、小計には足した行も入っています。'],
        run: (grid, { t }) => {
          grid.insertRows(3, [{ name: t('Discount', '値引き'), qty: 1, unit: t(-500, -50000), sum: '=B4*C4' }])
          grid.select({ top: 3, left: 3 })
        },
      },
    ],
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
          { key: 'name', title: t('Item', '項目'), width: 180, wrap: true },
          { key: 'qty', title: t('Qty', '数量'), type: 'numeric', width: 80 },
          {
            key: 'unit',
            title: t('Price', '単価'),
            type: 'numeric',
            format: { style: 'currency', currency: t('USD', 'JPY') },
            width: 105,
          },
          {
            key: 'sum',
            title: t('Amount', '金額'),
            type: 'numeric',
            format: { style: 'currency', currency: t('USD', 'JPY') },
            width: 115,
          },
          { key: 'note', title: t('Notes', '摘要'), width: 180 },
        ],
        // t('Formats of single cells: the row of the total', 'セルごとの書式。合計の行に付けている')
        formats: ['name', 'qty', 'unit', 'sum', 'note'].map((key) => ({ sourceRow: 6, key, format: line })),
      })
    },
    select: { top: 6, left: 3 },
  },

  {
    id: 'tasks', kind: 'edit', title: ['Plan a project', '開店準備の工程を組む'], uses: ['Tree rows, calculated dates', '親子の行、日付の計算と確認'], file: true,
    about: ['Getting a shop ready to open on March 19. The end date comes from the start and the number of days, and a task that would end too late turns red.', '3月19日の開店に向けた工程表です。終了日は開始日と日数から計算し、開店に間に合わない作業は日数が赤くなります。'],
    tries: [
      {
        label: ['Delay the building work by 2 weeks', '内装工事を2週間延ばす'],
        done: ['The end date moved past the opening, so the number of days turned red. Point at it to see why.', '終了日が開店日を過ぎたので、日数が赤くなりました。重ねると理由が出ます。'],
        run: (grid) => {
          grid.setValue(3, 'days', 49)
          grid.select({ top: 3, left: 2 })
        },
      },
      {
        label: ['Close the finished part', '終わった作業をたたむ'],
        done: ['The tasks below "Place" are folded into one line. The arrow opens them again.', '「物件」の下の作業が1行にまとまりました。矢印で開けます。'],
        run: (grid) => {
          grid.toggleRow(0, false)
          grid.select({ top: 0, left: 0 })
        },
      },
    ],
    data: (t) => {
      const data = [
        { id: '1', parent: null, name: t('Place', '物件') },
        { id: '1a', parent: '1', name: t('Sign the lease', '賃貸契約'), owner: [t('Aoi', '佐藤')], from: '2027-01-12', days: 7, done: 1 },
        { id: '1b', parent: '1', name: t('Draw the layout', '店内の設計'), owner: [t('Aoi', '佐藤'), t('Ben', '鈴木')], from: '2027-01-19', days: 12, done: 1 },
        { id: '1c', parent: '1', name: t('Building work', '内装工事'), owner: [t('Ben', '鈴木')], from: '2027-02-01', days: 35, done: 0.4 },
        { id: '2', parent: null, name: t('People', '人') },
        { id: '2a', parent: '2', name: t('Hire staff', '採用'), owner: [t('Mia', '高橋')], from: '2027-01-25', days: 28, done: 0.7 },
        { id: '2b', parent: '2', name: t('Train staff', '研修'), owner: [t('Mia', '高橋')], from: '2027-03-01', days: 14, done: 0 },
        { id: '3', parent: null, name: t('Goods', '商品') },
        { id: '3a', parent: '3', name: t('Choose suppliers', '仕入先を決める'), owner: [t('Dan', '田中')], from: '2027-01-25', days: 21, done: 0.9 },
        { id: '3b', parent: '3', name: t('First order', '最初の発注'), owner: [t('Dan', '田中')], from: '2027-02-15', days: 5, done: 0.2 },
        { id: '3c', parent: '3', name: t('Fill the shelves', '品出し'), owner: [t('Dan', '田中'), t('Mia', '高橋')], from: '2027-03-15', days: 4, done: 0 },
        { id: '4', parent: null, name: t('Opening day', '開店'), owner: [t('Aoi', '佐藤')], from: '2027-03-19', days: 1, done: 0 },
      ]
    },
    code: ({ Grid, element, data, t }) => {
      const OPENING = '2027-03-19'
      const DAY = 24 * 60 * 60 * 1000
      const endDate = (from, days) => new Date(Date.parse(from) + (days - 1) * DAY).toISOString().slice(0, 10)

      const grid = new Grid(element, {
        data,
        theme: 'auto',
        tree: { id: 'id', parent: 'parent' }, // t('Each row holds the id of its parent', '行ごとに、親の id を持たせる')
        // t('Rows at the top level are bold', 'いちばん上の段の行は太字にする')
        cells: ({ rowData }) => (rowData.parent ? undefined : { format: { bold: true } }),
        columns: [
          { key: 'name', title: t('Task', '作業'), width: 160 },
          { key: 'from', title: t('Start', '開始'), type: 'date', width: 108 },
          {
            key: 'days',
            title: t('Days', '日数'),
            type: 'numeric',
            // t('A rule that also reads the start in the same row', '同じ行の開始日も使う規則')
            validator: (v, { rowData }) => !v || !rowData.from || endDate(rowData.from, v) <= OPENING || t('Ends after the opening day', '開店日に間に合いません'),
            width: 76,
          },
          {
            key: 'end',
            title: t('End', '終了'),
            type: 'date',
            compute: (row) => (row.from && row.days ? endDate(row.from, row.days) : null),
            width: 108,
          },
          { key: 'done', title: t('Progress', '進み'), type: 'numeric', format: { style: 'percent' }, bar: { max: 1 }, width: 100 },
          {
            key: 'owner',
            title: t('Owner', '担当'),
            type: 'multiselect',
            options: [t('Aoi', '佐藤'), t('Ben', '鈴木'), t('Mia', '高橋'), t('Dan', '田中')],
            width: 120,
          },
        ],
      })
    },
    select: { top: 3, left: 2 },
  },
  {
    id: 'stores', kind: 'see', title: ['Compare stores', '店舗の成績を比べる'], uses: ['Heatmap, sparklines, bars', 'ヒートマップ、折れ線、棒'], file: true,
    about: ['Eight stores over four months, for the monthly meeting. Colors show the busy ones, and lines, arrows and bars show who is growing and who is losing money.', '月次会議で見る、8店舗の4か月分の成績です。来店の多さは色で、伸びは折れ線と矢印で、赤字は棒の向きでわかります。'],
    tries: [
      {
        label: ['Worst change first', '前年比の悪い順に並べる'],
        done: ['The stores to talk about first are at the top.', '先に話し合いたい店舗が、上に並びました。'],
        run: (grid) => {
          grid.setSort({ key: 'change', order: 'asc' })
          grid.select({ top: 0, left: 6 })
        },
      },
      {
        label: ['Show profit as colors', '利益を色で見せる'],
        done: ['Losses are red and gains are green. The change is also written into the code on this page.', '赤字は赤、黒字は緑になりました。この変更は、このページのコードにも書き込まれます。'],
        run: (grid) => {
          grid.setColumnLook('profit', { bar: false, heatmap: { mid: 0, colors: ['#f8696b', '#ffffff', '#63be7b'] } })
          grid.select({ top: 0, left: 7 })
        },
      },
    ],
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
          { key: 'shop', title: t('Store', '店舗'), width: 78 },
          // t('Colors run from 0 (first color) to 2000 (last color). Without min and max, from the smallest to the largest value of each column', '0 が最初の色、2000 が最後の色になる。min と max を書かなければ、列ごとの最小から最大まで')
          { key: 'jan', title: t('Jan', '1月'), group: t('Visitors', '来店数'), type: 'numeric', width: 68, heatmap: { min: 0, max: 2000 } },
          { key: 'feb', title: t('Feb', '2月'), group: t('Visitors', '来店数'), type: 'numeric', width: 68, heatmap: { min: 0, max: 2000 } },
          { key: 'mar', title: t('Mar', '3月'), group: t('Visitors', '来店数'), type: 'numeric', width: 68, heatmap: { min: 0, max: 2000 } },
          { key: 'apr', title: t('Apr', '4月'), group: t('Visitors', '来店数'), type: 'numeric', width: 68, heatmap: { min: 0, max: 2000 } },
          {
            key: 'trend',
            title: t('Trend', '推移'),
            type: 'sparkline', // t('Draws an array of numbers as a line', '数の配列を、折れ線で描く')
            // t('The line is made from the four months in the same row', '折れ線の元は、同じ行の1月から4月の値')
            compute: (row) => [row.jan, row.feb, row.mar, row.apr],
            width: 80,
          },
          {
            key: 'change',
            title: t('Change', '前年比'),
            type: 'numeric',
            format: { style: 'percent' }, // t('0.12 is shown as 12%', '0.12 を 12% と表示する')
            icons: 'arrows', // t('Up above 0, down below 0', '0 より上は上向き、下は下向き')
            width: 108,
          },
          {
            key: 'profit',
            title: t('Profit', '利益'),
            type: 'numeric',
            bar: true, // t('Draws a bar behind the number', '数字の後ろに棒を描く')
            width: 110,
          },
        ],
      })
    },
    select: { top: 0, left: 5 },
  },
  {
    id: 'sales', kind: 'see', title: ['Sum up sales', '売上を集計する'], uses: ['Groups, subtotals, side panel', 'グループ化、小計、サイドパネル'], file: true, rows: 600,
    about: ['600 sales, summed up by area and month. Regroup them like a pivot table, without going back to Excel.', '売上600件を、地域と月ごとに集計しています。Excelに戻らなくても、その場でまとめ方を変えられます。'],
    tries: [
      {
        label: ['Show only the subtotals', '小計だけを見る'],
        done: ['Each area is one line. The arrows open them again.', '地域ごとに1行になりました。矢印を押すと内訳が開きます。'],
        run: (grid) => {
          grid.collapseAll()
          grid.select({ top: 0, left: 2 })
        },
      },
      {
        label: ['Group by item', '商品ごとにまとめ直す'],
        done: ['The same sales, now by item. The panel at the right edge does this by hand.', '同じ売上が、商品別の集計になりました。右端のパネルからも変えられます。'],
        run: (grid) => {
          grid.setGroupBy(['product'])
          grid.collapseAll()
          grid.select({ top: 0, left: 2 })
        },
      },
    ],
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data,
        theme: 'auto',
        groupBy: ['area', 'due'],
        statusBar: true,
        sidePanel: true,
        columns: [
          { key: 'customer', title: t('Customer', '得意先'), width: 200 },
          { key: 'qty', title: t('Qty', '数量'), type: 'numeric', format: { useGrouping: true }, summary: 'sum', width: 80 },
          {
            key: 'amount',
            title: t('Amount', '金額'),
            type: 'numeric',
            compute: (row) => row.qty * row.price,
            format: { style: 'currency', currency: t('USD', 'JPY'), maximumFractionDigits: 0 },
            summary: 'sum',
            width: 120,
          },
          { key: 'product', title: t('Item', '商品'), width: 140 },
          {
            key: 'due',
            title: t('Date', '売上日'),
            type: 'date',
            groupText: (v) => (v ?? '').slice(0, 7), // t('Groups dates by month', '日付を月ごとにまとめる')
            width: 110,
          },
          { key: 'area', title: t('Area', '地域'), width: 90 },
        ],
      })
    },
  },
  {
    id: 'live', kind: 'see', title: ['Watch machines', '工場の設備を見守る'], uses: ['Live updates, status lights', 'リアルタイム更新、信号、メモ'],
    about: ['Temperatures of 40 machines, arriving all the time. Select, sort and write notes while the numbers change.', '40台の機械の温度が、次々に届きます。数字が変わっている間も、選択、並べ替え、メモの入力ができます。'],
    tries: [
      {
        label: ['Hottest first', '温度の高い順に並べる'],
        done: ['The machines to check are at the top, with a red light from 80 °C.', '点検したい機械が上に並びました。80℃以上は赤い印です。'],
        run: (grid) => {
          grid.setSort({ key: 'temp', order: 'desc' })
          grid.select({ top: 0, left: 2 })
        },
      },
      {
        label: ['Write a note', 'メモを書く'],
        done: ['Type a note and press Enter. The updates do not interrupt you.', '文字を入れてEnterで決まります。入力中に更新が来ても、じゃまされません。'],
        run: (grid) => {
          grid.startEdit(0, 'memo')
        },
      },
    ],
    data: (t) => {
      const kinds = [t('Press', 'プレス機'), t('Lathe', '旋盤'), t('Welder', '溶接機'), t('Oven', '乾燥炉')]
      const data = Array.from({ length: 40 }, (_, i) => {
        const base = 48 + ((i * 17) % 36)
        const trend = Array.from({ length: 20 }, (_, k) => base + Math.round(4 * Math.sin(i + k / 2)))
        return { id: 'M-' + (101 + i), name: `${kinds[i % 4]} ${1 + Math.floor(i / 4)}`, temp: trend.at(-1), trend }
      })
    },
    code: ({ Grid, element, data, t }) => {
      const grid = new Grid(element, {
        data,
        theme: 'auto',
        rowId: 'id', // t('syncRows finds rows by this property', 'syncRows は、この項目で行を探す')
        flashChanges: true, // t('Lights up changed cells for a moment', '変わったセルを、少しの間だけ光らせる')
        statusBar: true,
        columns: [
          { key: 'id', title: t('No.', '番号'), readOnly: true, width: 76 },
          { key: 'name', title: t('Machine', '設備'), readOnly: true, width: 120 },
          {
            key: 'temp',
            title: t('Temp. (°C)', '温度（℃）'),
            type: 'numeric',
            icons: { set: 'lights', limits: [70, 80], reverse: true }, // t('Yellow from 70, red from 80', '70 以上は黄、80 以上は赤')
            readOnly: true,
            width: 128,
          },
          { key: 'trend', title: t('Last readings', '最近の動き'), type: 'sparkline', readOnly: true, width: 130 },
          { key: 'memo', title: t('Notes', 'メモ'), placeholder: t('Write here', '入力できます'), width: 200 },
        ],
      })

      // t('Stands in for a WebSocket: 6 machines report at a time', 'WebSocket の代わり。一度に 6 台分の温度が届く')
      const trends = new Map(data.map((row) => [row.id, row.trend]))
      setInterval(() => {
        const ids = Array.from({ length: 6 }, () => data[Math.floor(Math.random() * data.length)].id)
        grid.syncRows({
          upsert: [...new Set(ids)].map((id) => {
            const old = trends.get(id)
            const temp = Math.max(40, Math.min(95, old.at(-1) + Math.round(Math.random() * 6 - 3)))
            const trend = [...old.slice(1), temp]
            trends.set(id, trend)
            return { id, temp, trend }
          }),
        })
      }, 700)
    },
    select: { top: 0, left: 2 },
  },
  {
    id: 'server', kind: 'connect', title: ['Browse a large stock list', '100万件の在庫を見る'], uses: ['Rows loaded from a server', 'サーバーからの分割読み込み'],
    about: ['The stock of every warehouse, 1,000,000 rows on a server. Only the part you scroll to is loaded.', '全倉庫の在庫100万件が、サーバーにある想定です。スクロールした所だけを読み込むので、すぐに開きます。'],
    tries: [
      {
        label: ['Jump to row 900,000', '90万行目へ飛ぶ'],
        done: ['Only the rows around it were loaded. The log below the grid lists the requests.', 'その前後の行だけを読み込みました。表の下のログに、サーバーへの要求が出ています。'],
        log: true,
        run: (grid) => {
          grid.select({ top: 899999, left: 0 })
        },
      },
      {
        label: ['Newest first', '新しい順に並べる'],
        done: ['The server did the sorting, and sent only the first rows.', '並べ替えはサーバーが行い、先頭の行だけを送ってきました。'],
        run: (grid) => {
          grid.setSort({ key: 'id', order: 'desc' })
          grid.select({ top: 0, left: 0 })
        },
      },
    ],
    code: ({ Grid, element, t }) => {
      const products = [t('Desk lamp', 'デスクライト'), t('Office chair', 'オフィスチェア'), t('Bookshelf', '本棚'), t('Notebook', 'ノート'), t('Paper box', '紙の箱')]
      const places = [t('Tokyo', '東京'), t('Osaka', '大阪'), t('Fukuoka', '福岡')]

      // t('Stands in for a server. In a real app, call fetch here. This one can only sort by No.', 'サーバーの代わり。実際のアプリでは、ここで fetch を呼ぶ。この見本は番号順の並べ替えだけに対応')
      async function getRows({ start, end, sort, signal }) {
        await new Promise((done) => setTimeout(done, 350))
        signal.throwIfAborted()
        const total = 1000000
        const down = sort[0]?.key === 'id' && sort[0].order === 'desc'
        console.log('getRows', { start, end: Math.min(end, total) })
        const rows = Array.from({ length: Math.min(end, total) - start }, (_, i) => {
          const id = down ? total - start - i : start + i + 1
          return { id, product: products[id % 5], place: places[id % 3], stock: (id * 7919) % 400 }
        })
        return { rows, total }
      }

      const grid = new Grid(element, {
        dataSource: { getRows },
        theme: 'auto',
        statusBar: true,
        columns: [
          { key: 'id', title: t('No.', '番号'), type: 'numeric', readOnly: true, width: 90 },
          { key: 'product', title: t('Product', '商品'), width: 160 },
          { key: 'place', title: t('Warehouse', '倉庫'), width: 110 },
          {
            key: 'stock',
            title: t('Stock', '在庫'),
            type: 'numeric',
            icons: { set: 'lights', limits: [20, 80] }, // t('Red below 20, yellow below 80', '20 未満は赤、80 未満は黄')
            width: 100,
          },
        ],
      })
    },
  },
  {
    id: 'json', kind: 'connect', title: ['Look into an API response', 'APIのJSONを見て直す'], uses: ['Nested data, no column setup', '列の設定なし、入れ子のデータ'], file: true,
    about: ['Orders from a web shop, just as its API returned them. Nested objects become columns, and the items and payments of an order open below its row.', 'ネットショップのAPIから届いた注文を、そのまま渡しています。入れ子の項目は列に分かれ、注文ごとの明細と入金は行の下に開きます。'],
    tries: [
      {
        label: ['Open the items of the second order', '2件目の明細を開く'],
        done: ['The items opened below the row. They can be edited there too.', '行の下に明細が開きました。明細もその場で直せます。'],
        run: (grid) => {
          grid.toggleDetail(0, false)
          grid.toggleDetail(1, true)
          grid.select({ top: 1, left: 0 })
        },
      },
      {
        label: ['Change a city and get the JSON', '都市を直してJSONで受け取る'],
        done: ['The log below the grid shows the order in the same shape as before, with the new city.', '表の下のログを見てください。元と同じ形のJSONに、直した都市が入っています。'],
        log: true,
        run: (grid, { t, log }) => {
          grid.setValue(0, 'customer.address.city', t('Salem', '千葉'))
          log(grid.getData()[0].customer)
        },
      },
    ],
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

]
