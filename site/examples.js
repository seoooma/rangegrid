// Examples shown in the docs. The code on the page is the body of these functions, so the text and the behavior stay the same.
// t('English', 'Japanese') is replaced with the text of the current language.
/** Made-up order data for the docs */
export function orders(count, t) {
  const customers = [t('Aoba Stores', '青葉商店'), t('Konan Works', '港南製作所'), t('Green Industry', 'みどり工業'), t('North Star Electric', '北斗電機'), t('Sakura Foods', 'さくら食品'), t('Birch Lumber', '白樺木材')]
  const products = [[t('Hex bolt M8', '六角ボルト M8'), t(0.4, 40)], [t('Steel plate 2 mm', 'ステンレス板 2mm'), t(32.5, 3250)], [t('Plastic case S', '樹脂ケース 小'), t(4.2, 420)], [t('Cable duct', '配線ダクト'), t(9.8, 980)], [t('Bearing 6204', '軸受 6204'), t(6.8, 680)], [t('Packing set', '梱包材セット'), t(1.5, 150)]]
  const states = [t('Quoted', '見積'), t('Ordered', '受注'), t('Shipped', '出荷済'), t('Billed', '請求済')]
  const areas = [t('East', '東日本'), t('West', '西日本'), t('Overseas', '海外')]
  return Array.from({ length: count }, (_, i) => {
    const r = (k) => (((((i + 1) * 2654435761) % 4294967296) / 65536) | 0) * k % 9973
    const [product, price] = products[r(7) % 6]
    // The sooner an order is due, the further along it is. Only billed orders can be paid
    const day = r(17) % 180
    const step = Math.max(0, (day < 45 ? 3 : day < 80 ? 2 : day < 140 ? 1 : 0) - (r(19) % 8 ? 0 : 1))
    return {
      id: 'A' + String(i + 1).padStart(6, '0'),
      customer: customers[r(3) % 6],
      product,
      area: areas[r(29) % 3],
      qty: r(11) % 200 + 1,
      price,
      due: new Date(Date.UTC(2027, 0, 5 + day)).toISOString().slice(0, 10),
      status: states[step],
      paid: step === 3 && r(23) % 3 > 0,
    }
  })
}

export const examples = {
  start: {
    options: (t) => ({
      data: [
        { name: t('Hex bolt M8', '六角ボルト M8'), qty: 120, price: t(0.4, 40), due: '2027-01-15' },
        { name: t('Steel plate', 'ステンレス板'), qty: 15, price: t(32.5, 3250), due: '2027-01-22' },
        { name: t('Bearing 6204', '軸受 6204'), qty: 40, price: t(6.8, 680), due: '2027-02-03' },
      ],
      columns: [
        { key: 'name', title: t('Item', '品名'), width: 160 },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric' },
        { key: 'price', title: t('Price', '単価'), type: 'numeric', format: { style: 'currency', currency: t('USD', 'JPY') } },
        { key: 'due', title: t('Due', '納期'), type: 'date' },
      ],
    }),
  },
  data: {
    options: (t, { log }) => ({
      data: [
        { id: 1, name: t('Mori Cafe', '森のカフェ'), address: { city: t('Kyoto', '京都') } },
        { id: 2, name: t('Harbor Books', '港書店'), address: { city: t('Kobe', '神戸') } },
      ],
      columns: [
        { key: 'id', title: 'ID', width: 60, readOnly: true },
        { key: 'name', title: t('Name', '名前'), width: 160 },
        { key: 'address.city', title: t('City', '都市') },
      ],
      onChange: () => log('unsaved changes'),
    }),
    actions: [
      { label: ['Get changes', '差分を取得'], run: (grid, { log }) => {
        const { added, updated, removed } = grid.getChanges()
        log({ added, updated, removed })
      } },
      { label: ['Mark as saved', '保存済みにする'], run: (grid) => {
        grid.markSaved()
      } },
    ],
  },
  columns: {
    options: (t) => ({
      data: [
        { name: t('Aoi', '佐藤'), math: 82, english: 91 },
        { name: t('Ben', '鈴木'), math: 74, english: 68 },
        { name: t('Chloe', '高橋'), math: 95, english: 88 },
      ],
      fixedCols: 1,
      columns: [
        { key: 'name', title: t('Name', '名前'), width: 130 },
        { key: 'math', group: t('Scores', '点数'), title: t('Math', '数学'), type: 'numeric', summary: 'avg' },
        { key: 'english', group: t('Scores', '点数'), title: t('English', '英語'), type: 'numeric', summary: 'avg' },
        { key: 'total', title: t('Total', '合計'), type: 'numeric', compute: (row) => row.math + row.english, summary: 'max' },
      ],
    }),
    actions: [
      { label: ['Move the total first', '合計を先頭へ'], run: (grid) => {
        grid.moveColumns(3, 1, 0)
      } },
      { label: ['Hide Math', '数学を隠す'], run: (grid) => {
        grid.hideColumns(['math'])
      } },
      { label: ['Show all', 'すべて表示'], run: (grid) => {
        grid.showColumns()
      } },
    ],
  },
  types: {
    height: 230,
    options: (t) => ({
      data: [
        { text: t('Chair', '椅子'), num: 12800, check: true, one: 'm', many: ['a', 'b'], date: '2027-04-01', time: '09:30', link: 'https://example.com' },
        { text: t('Desk', '机'), num: 34500, check: false, one: 's', many: ['c'], date: '2027-04-08', time: '14:00', link: null },
        { text: null, num: null, check: false, one: null, many: null, date: null, time: null, link: null },
      ],
      columns: [
        { key: 'text', title: 'text', placeholder: t('Type here', '入力') },
        { key: 'num', title: 'numeric', type: 'numeric', format: { useGrouping: true } },
        { key: 'check', title: 'checkbox', type: 'checkbox', width: 90 },
        { key: 'one', title: 'select', type: 'select', options: [{ value: 's', label: t('Small', '小') }, { value: 'm', label: t('Medium', '中') }] },
        { key: 'many', title: 'multiselect', type: 'multiselect', options: [{ value: 'a', label: t('Red', '赤') }, { value: 'b', label: t('Blue', '青') }, { value: 'c', label: t('Green', '緑') }] },
        { key: 'date', title: 'date', type: 'date' },
        { key: 'time', title: 'time', type: 'time', width: 80 },
        { key: 'link', title: 'link', type: 'link', width: 160 },
      ],
    }),
  },
  visuals: {
    options: (t) => ({
      data: [
        { shop: t('Shibuya', '渋谷'), diff: 0.12, sales: 4200, profit: 380, done: 0.95, trend: [12, 14, 13, 18, 21, 24] },
        { shop: t('Ueno', '上野'), diff: -0.08, sales: 2600, profit: -150, done: 0.4, trend: [20, 19, 15, 16, 12, 11] },
        { shop: t('Umeda', '梅田'), diff: 0, sales: 3900, profit: 210, done: 0.7, trend: [15, 17, 14, 16, 15, 16] },
        { shop: t('Namba', '難波'), diff: 0.03, sales: 1300, profit: -40, done: 0.82, trend: [6, 9, 8, null, 10, 13] },
      ],
      columns: [
        { key: 'shop', title: t('Store', '店舗'), width: 100 },
        { key: 'diff', title: t('Change', '前月比'), type: 'numeric', format: { style: 'percent' }, width: 100, icons: 'arrows' },
        { key: 'done', title: t('Target', '達成率'), type: 'numeric', format: { style: 'percent' }, width: 100, icons: { set: 'lights', limits: [0.5, 0.8] } },
        { key: 'sales', title: t('Sales', '売上'), type: 'numeric', format: { useGrouping: true }, width: 130, bar: true },
        { key: 'profit', title: t('Profit', '利益'), type: 'numeric', width: 130, bar: true },
        { key: 'trend', title: t('6 months', '6か月の推移'), type: 'sparkline', width: 150 },
      ],
    }),
  },
  numbers: {
    options: (t) => ({
      data: [
        { item: t('Rent', '家賃'), amount: 1200, share: 0.72, change: 0, due: '2027-01-05' },
        { item: t('Travel', '旅費'), amount: 316.5, share: 0.19, change: -48.2, due: '2027-01-18' },
        { item: t('Supplies', '消耗品'), amount: 150, share: 0.09, change: 12.75, due: '2027-02-01' },
      ],
      columns: [
        { key: 'item', title: t('Item', '項目') },
        { key: 'amount', title: t('Amount', '金額'), type: 'numeric', format: t('"$"#,##0.00', '"¥"#,##0') },
        { key: 'share', title: t('Share', '割合'), type: 'numeric', format: '0%' },
        { key: 'change', title: t('Change', '増減'), type: 'numeric', format: '+0.0;[Red]-0.0;0' },
        { key: 'due', title: t('Due', '期日'), type: 'date', format: t('ddd, mmm d', 'm"月"d"日"(aaa)') },
      ],
    }),
    actions: [
      { label: ['Amount in euros', '金額をユーロに'], run: (grid) => {
        grid.setColumnLook('amount', { format: '[$€]#,##0.00' })
      } },
      { label: ['Undo', '元に戻す'], run: (grid) => {
        grid.undo()
      } },
    ],
  },
  heatmap: {
    options: (t) => ({
      data: [
        { shop: t('Shibuya', '渋谷'), visitors: 1840, profit: 380, wait: 4 },
        { shop: t('Ueno', '上野'), visitors: 960, profit: -150, wait: 12 },
        { shop: t('Umeda', '梅田'), visitors: 1520, profit: 210, wait: 7 },
        { shop: t('Namba', '難波'), visitors: 610, profit: -40, wait: 2 },
        { shop: t('Sakae', '栄'), visitors: 1180, profit: 90, wait: 9 },
      ],
      columns: [
        { key: 'shop', title: t('Store', '店舗'), width: 100 },
        { key: 'visitors', title: t('Visitors', '来店数'), type: 'numeric', format: { useGrouping: true }, heatmap: true },
        { key: 'profit', title: t('Profit', '利益'), type: 'numeric', heatmap: { mid: 0, colors: ['#f8696b', '#ffffff', '#5a8ac6'] } },
        { key: 'wait', title: t('Wait (min)', '待ち時間（分）'), type: 'numeric', width: 160, heatmap: { colors: ['#63be7b', '#ffeb84', '#f8696b'] } },
      ],
    }),
  },
  events: {
    options: (t, { log }) => ({
      data: [[t('Apple', 'りんご'), 3], [t('Pear', '梨'), 5], [t('Plum', 'すもも'), 8]],
      columns: [{ title: t('Fruit', '果物'), width: 140 }, { title: t('Count', '個数'), type: 'numeric' }],
      onChange: (changes, source) => log('change', source, changes),
      onSelect: (ranges) => log('select', ranges),
      // Return false to cancel
      beforeRowsRemove: (rows) => rows.length < 3,
    }),
  },
  validation: {
    options: (t) => ({
      data: [
        { email: 'aoi@example.com', age: 34 },
        { email: 'ben.example.com', age: 210 },
        { email: null, age: 27 },
      ],
      columns: [
        { key: 'email', title: t('Email', 'メール'), width: 200, required: true, validator: (v) => /@/.test(String(v)) || t('Enter an email address', 'メールアドレスを入力してください') },
        { key: 'age', title: t('Age', '年齢'), type: 'numeric', validator: (v) => v === null || (v >= 0 && v <= 130) || t('Enter 0 to 130', '0から130で入力してください') },
      ],
    }),
    actions: [
      { label: ['Check all', 'すべて確認'], run: (grid, { log }) => {
        log(grid.validate())
      } },
    ],
  },
  rowRules: {
    options: (t) => ({
      data: [
        { item: t('Paper', '用紙'), qty: 10, shipped: true },
        { item: t('Ink', 'インク'), qty: null, shipped: false },
        { item: null, qty: null, shipped: false },
      ],
      columns: [
        { key: 'item', title: t('Item', '品名'), width: 140 },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric', width: 100,
          required: ({ rowData }) => !!rowData.item, // Only when the row has an item
          readOnly: ({ rowData }) => rowData.shipped }, // No changes after shipping
        { key: 'shipped', title: t('Shipped', '出荷済み'), type: 'checkbox', width: 100 },
      ],
    }),
  },
  custom: {
    options: (t) => ({
      data: [
        { task: t('Design', '設計'), done: 100 },
        { task: t('Build', '開発'), done: 45 },
        { task: t('Test', '試験'), done: 10 },
      ],
      columns: [
        { key: 'task', title: t('Task', '作業'), width: 140 },
        { key: 'done', title: t('Progress (double-click)', '進み（ダブルクリック）'), type: 'numeric', width: 230,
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
    }),
  },
  copy: {
    options: (t) => ({
      data: [
        [t('Mon', '月'), 10, 100], [t('Tue', '火'), 20, 200], [t('Wed', '水'), 30, 300],
        [null, null, null], [null, null, null], [null, null, null],
      ],
      columns: [{ title: t('Day', '曜日') }, { title: 'A', type: 'numeric' }, { title: 'B', type: 'numeric' }],
    }),
    after: (grid) => grid.select({ top: 0, left: 0, bottom: 2, right: 2 }),
  },
  merge: {
    options: (t) => ({
      data: [
        [t('Tokyo', '東京'), t('Shibuya', '渋谷'), 420], [null, t('Ueno', '上野'), 380],
        [t('Osaka', '大阪'), t('Umeda', '梅田'), 510], [null, t('Namba', '難波'), 470],
      ],
      columns: [{ title: t('City', '都市') }, { title: t('Store', '店舗') }, { title: t('Sales', '売上'), type: 'numeric' }],
      merges: [
        { top: 0, left: 0, bottom: 1, right: 0 },
        { top: 2, left: 0, bottom: 3, right: 0 },
      ],
    }),
    actions: [
      { label: ['Merge / unmerge the selection', '選択範囲を結合 / 解除'], run: (grid) => {
        grid.toggleMerge()
      } },
    ],
  },
  format: {
    options: (t) => ({
      data: [
        { item: t('Rent', '家賃'), plan: 1200, actual: 1200 },
        { item: t('Travel', '旅費'), plan: 300, actual: 460 },
        { item: t('Supplies', '消耗品'), plan: 150, actual: 90 },
      ],
      columns: [
        { key: 'item', title: t('Item', '項目'), width: 140 },
        { key: 'plan', title: t('Plan', '予算'), type: 'numeric' },
        { key: 'actual', title: t('Actual', '実績'), type: 'numeric' },
      ],
      formats: [{ sourceRow: 1, key: 'actual', format: { comment: t('Includes the trade show', '展示会の分を含む') } }],
      cells: ({ column, rowData }) => (column.key === 'actual' && rowData.actual > rowData.plan ? { format: { color: '#a32014', bold: true } } : undefined),
    }),
    actions: [
      { label: ['Highlight the selection', '選択範囲に色を付ける'], run: (grid) => {
        grid.setFormat({ background: '#fff1a8' })
      } },
      { label: ['Outline', '外枠を付ける'], run: (grid) => {
        grid.setBorder('outer', '2px solid #333')
      } },
    ],
  },
  formula: {
    height: 260,
    options: (t) => ({
      formulas: true,
      data: [
        { name: t('Design', '設計費'), qty: 1, price: 1800, total: '=B1*C1' },
        { name: t('Assembly', '組み立て'), qty: 3, price: 450, total: '=B2*C2' },
        { name: t('Total', '合計'), qty: null, price: null, total: '=SUM(D1:D2)' },
      ],
      columns: [
        { key: 'name', title: t('Item', '項目'), width: 140 },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric' },
        { key: 'price', title: t('Price', '単価'), type: 'numeric' },
        { key: 'total', title: t('Amount', '金額'), type: 'numeric', format: { useGrouping: true } },
      ],
    }),
  },
  rows: {
    options: (t) => ({
      data: Array.from({ length: 12 }, (_, i) => ({ no: i + 1, task: t('Task ', '作業') + (i + 1) })),
      columns: [{ key: 'no', title: 'No.', type: 'numeric', width: 70 }, { key: 'task', title: t('Task', '作業'), width: 180 }],
      fixedRows: 1,
      rowCheck: true,
    }),
    actions: [
      { label: ['Insert a row at 2', '2行目に追加'], run: (grid) => {
        grid.insertRows(1, [{ no: 0, task: 'New' }])
      } },
      { label: ['Remove row 2', '2行目を削除'], run: (grid) => {
        grid.removeRows(1)
      } },
      { label: ['Undo', '元に戻す'], run: (grid) => {
        grid.undo()
      } },
    ],
  },
  sort: {
    height: 300,
    options: (t, { rows }) => ({
      data: rows,
      columns: [
        { key: 'customer', title: t('Customer', '得意先'), width: 170 },
        { key: 'area', title: t('Area', '地域') },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric', summary: 'sum' },
        { key: 'due', title: t('Due', '納期'), type: 'date' },
      ],
      initialState: { sort: [{ key: 'area', order: 'asc' }, { key: 'qty', order: 'desc' }] },
    }),
    rows: 200,
    actions: [
      { label: ['Qty 150 or more', '数量150以上'], run: (grid) => {
        grid.setFilter('qty', { conditions: [{ op: 'gte', value: 150 }] })
      } },
      { label: ['Clear', '解除'], run: (grid) => {
        grid.setFilter('qty', null)
        grid.setSort(null)
      } },
    ],
  },
  group: {
    height: 340,
    options: (t, { rows }) => ({
      data: rows,
      groupBy: ['area', 'due'],
      columns: [
        { key: 'customer', title: t('Customer', '得意先'), width: 200 },
        { key: 'area', title: t('Area', '地域') },
        { key: 'due', title: t('Due', '納期'), type: 'date', groupText: (date) => date.slice(0, 7) },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric', summary: 'sum' },
      ],
    }),
    rows: 120,
    actions: [
      { label: ['Collapse all', 'すべてたたむ'], run: (grid) => {
        grid.collapseAll()
      } },
      { label: ['Group by area only', '地域だけでまとめる'], run: (grid) => {
        grid.setGroupBy(['area'])
      } },
      { label: ['Ungroup', '解除'], run: (grid) => {
        grid.setGroupBy([])
      } },
    ],
  },
  tree: {
    options: (t) => ({
      tree: { id: 'id', parent: 'parentId' },
      data: [
        { id: 1, parentId: null, name: t('Design', '設計'), days: 8 },
        { id: 2, parentId: 1, name: t('Requirements', '要件の確認'), days: 3 },
        { id: 3, parentId: 1, name: t('Screens', '画面の設計'), days: 5 },
        { id: 4, parentId: null, name: t('Build', '開発'), days: 20 },
        { id: 5, parentId: 4, name: t('List view', '一覧画面'), days: 20 },
      ],
      columns: [{ key: 'name', title: t('Task', '作業'), width: 220 }, { key: 'days', title: t('Days', '日数'), type: 'numeric' }],
    }),
    actions: [
      { label: ['Expand all', 'すべて開く'], run: (grid) => {
        grid.expandAll()
      } },
      { label: ['Collapse all', 'すべてたたむ'], run: (grid) => {
        grid.collapseAll()
      } },
    ],
  },
  json: {
    height: 300,
    options: (t) => ({
      data: [
        { order: 'A001', customer: { name: t('Aoi', '青井'), city: t('Boston', '東京') }, tags: ['web'], lines: [{ item: t('Bolt', 'ボルト'), qty: 20 }, { item: t('Nut', 'ナット'), qty: 50 }] },
        { order: 'A002', customer: { name: t('Ben', '別府'), city: t('Denver', '仙台') }, tags: [], lines: [{ item: t('Case', 'ケース'), qty: 1 }] },
      ],
      detail: { rows: 'lines' },
    }),
    after: (grid) => grid.toggleDetail(0),
  },
  lines: {
    height: 300,
    options: (t) => ({
      data: [
        { order: 'A001', total: 3200, lines: [{ item: t('Bolt', 'ボルト'), amount: 2000 }, { item: t('Shipping', '送料'), amount: 1200 }] },
        { order: 'A002', total: 800, lines: [{ item: t('Case', 'ケース'), amount: 800 }] },
        { order: 'A003', total: 0, lines: [] },
      ],
      columns: [{ key: 'order', title: t('Order', '注文'), width: 160 }, { key: 'total', title: t('Total', '合計'), type: 'numeric' }],
      detail: {
        rows: {
          key: 'lines',
          columns: [{ key: 'item', title: t('Item', '品名'), width: 160 }, { key: 'amount', title: t('Amount', '金額'), type: 'numeric' }],
        },
      },
    }),
    after: (grid) => grid.toggleDetail(0),
  },
  detail: {
    height: 240,
    options: (t) => ({
      data: [
        { name: t('Bolt', 'ボルト'), stock: 120, note: t('Keep dry.', '湿気を避けて保管する。') },
        { name: t('Case', 'ケース'), stock: 8, note: t('Fragile. Do not stack.', '割れ物。重ねない。') },
      ],
      columns: [{ key: 'name', title: t('Name', '名前'), width: 160 }, { key: 'stock', title: t('Stock', '在庫'), type: 'numeric' }],
      detail: {
        height: 60,
        canOpen: (row) => !!row.note,
        render: (host, { rowData }) => {
          const p = document.createElement('p')
          p.textContent = rowData.note
          host.append(p)
        },
      },
    }),
    after: (grid) => grid.toggleDetail(0),
  },
  bars: {
    height: 300,
    options: (t) => ({
      formulas: true,
      // true, false, or the buttons to show. null is a divider
      toolbar: ['undo', 'redo', null, 'bold', 'color', 'background', null, 'merge'],
      formulaBar: true,
      columns: [
        { key: 'item', title: t('Item', '品名'), width: 150 },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric', width: 90 },
        { key: 'price', title: t('Price', '単価'), type: 'numeric', width: 90 },
        { key: 'sum', title: t('Amount', '金額'), type: 'numeric' },
      ],
      data: [
        { item: t('Hex bolt M8', '六角ボルト M8'), qty: 120, price: 40, sum: '=B1*C1' },
        { item: t('Bearing 6204', '軸受 6204'), qty: 40, price: 680, sum: '=B2*C2' },
        { item: t('Total', '合計'), sum: '=SUM(D1:D2)' },
      ],
    }),
    after: (grid) => grid.select({ top: 2, left: 3 }),
  },
  panels: {
    height: 360,
    options: (t, { rows }) => ({
      data: rows,
      sidePanel: 'columns',
      statusBar: true,
      columns: [
        { key: 'customer', title: t('Customer', '得意先'), width: 170 },
        { key: 'area', title: t('Area', '地域') },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric' },
        { key: 'price', title: t('Price', '単価'), type: 'numeric' },
      ],
      // Add your own item to the context menu
      contextMenu: (items) => [...items, null, { label: t('My action', '独自の操作'), run: () => {} }],
    }),
    rows: 200,
    after: (grid) => grid.select({ top: 0, left: 2, bottom: 4, right: 3 }),
  },
  pages: {
    height: 330,
    options: (t, { rows }) => ({
      data: rows,
      pagination: { pageSize: 20, pageSizes: [10, 20, 50] },
      columns: [
        { key: 'id', title: 'ID' },
        { key: 'customer', title: t('Customer', '得意先'), width: 180 },
        { key: 'status', title: t('Status', '状態') },
      ],
    }),
    rows: 500,
  },
  server: {
    height: 330,
    options: (t) => ({
      columns: [
        { key: 'id', title: 'ID', type: 'numeric', readOnly: true },
        { key: 'name', title: t('Store', '店舗'), width: 200 },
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
            return { id, name: t('Store ', '店舗 ') + id }
          })
          return { rows, total }
        },
      },
      statusBar: true,
    }),
  },
  live: {
    height: 260,
    options: (t) => ({
      rowId: 'code',
      flashChanges: true,
      data: Array.from({ length: 30 }, (_, i) => ({ code: 'S' + (100 + i), price: 1000 + i * 10 })),
      columns: [
        { key: 'code', title: t('Code', 'コード') },
        { key: 'price', title: t('Price', '価格'), type: 'numeric', format: { useGrouping: true } },
        { key: 'memo', title: t('Memo (editable)', 'メモ（入力できます）'), width: 200 },
      ],
    }),
    actions: [
      { label: ['Receive an update', '更新を受け取る'], run: (grid) => {
        const code = 'S' + (100 + Math.floor(Math.random() * 7))
        grid.syncRows({ upsert: [{ code, price: Math.round(900 + Math.random() * 400) }] })
      } },
    ],
  },
  files: {
    options: (t) => ({
      data: [
        { item: t('Chair', '椅子'), qty: 4, price: 128 },
        { item: t('Desk', '机'), qty: 2, price: 345 },
      ],
      columns: [
        { key: 'item', title: t('Item', '品名'), width: 140 },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric' },
        { key: 'price', title: t('Price', '単価'), type: 'numeric' },
      ],
    }),
    actions: [
      { label: ['Download .xlsx', '.xlsx で保存'], run: async (grid, { download, writeXlsx }) => {
        download(await writeXlsx(grid, { sheetName: 'Orders' }), 'orders.xlsx')
      } },
      { label: ['Show CSV', 'CSV を表示'], run: (grid, { log }) => {
        log(grid.toCsv())
      } },
    ],
  },
  looks: {
    options: (t) => ({
      gridLines: { vertical: false, horizontal: { color: '#c9d3df' } },
      stripes: true,
      headerStyle: { background: '#1f3a5f', color: '#ffffff' },
      cellPadding: { x: 14, y: 4 },
      data: [
        { name: t('Hex bolt M8', '六角ボルト M8'), qty: 120, price: 40 },
        { name: t('Bearing 6204', '軸受 6204'), qty: 40, price: 680 },
        { name: t('Aluminum plate', 'アルミ板'), qty: 8, price: 3200 },
        { name: t('Control panel', '制御盤'), qty: 1, price: 96000 },
      ],
      columns: [
        { key: 'name', title: t('Item', '品名') },
        { key: 'qty', title: t('Qty', '数量'), type: 'numeric' },
        { key: 'price', title: t('Price', '単価'), type: 'numeric', format: '#,##0' },
      ],
    }),
    actions: [
      { label: ['Dotted lines', '点線'], run: (grid) => {
        grid.updateOptions({ gridLines: { style: 'dotted', color: '#8a97a8' } })
      } },
      { label: ['No lines', '線なし'], run: (grid) => {
        grid.updateOptions({ gridLines: false })
      } },
      { label: ['Stripes off', 'しま模様なし'], run: (grid) => {
        grid.updateOptions({ stripes: false })
      } },
    ],
  },
  theme: {
    options: (t) => ({
      theme: 'dark',
      data: [{ name: t('Aoi', '佐藤'), score: 82 }, { name: t('Ben', '鈴木'), score: 74 }],
      columns: [{ key: 'name', title: t('Name', '名前') }, { key: 'score', title: t('Score', '点数'), type: 'numeric' }],
    }),
    actions: [
      { label: ['Light', 'ライト'], run: (grid) => {
        grid.updateOptions({ theme: 'light' })
      } },
      { label: ['Dark', 'ダーク'], run: (grid) => {
        grid.updateOptions({ theme: 'dark' })
      } },
      { label: ['Match the device', '端末に合わせる'], run: (grid) => {
        grid.updateOptions({ theme: 'auto' })
      } },
    ],
  },
  language: {
    height: 260,
    options: (t) => ({
      locale: 'de',
      statusBar: true,
      data: [{ date: '2027-01-05', amount: 1234.5 }, { date: '2027-01-12', amount: 980 }],
      columns: [
        { key: 'date', title: t('Date', '日付'), type: 'date' },
        { key: 'amount', title: t('Amount', '金額'), type: 'numeric', width: 150, format: { style: 'currency', currency: 'EUR' } },
      ],
    }),
    after: (grid) => grid.select({ top: 0, left: 1, bottom: 1, right: 1 }),
    languages: true,
  },
}
