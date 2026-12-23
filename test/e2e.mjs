// 実際のブラウザで操作して確かめる。CHROME に実行ファイルのパスを渡すとそれを使う
import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'
import { build } from 'vite'

const dir = await mkdtemp(join(tmpdir(), 'masume-'))
await cp('dist', dir, { recursive: true })
await cp('demo/index.html', join(dir, 'index.html'))
// React ラッパーの確認用ページ
await build({ configFile: false, logLevel: 'error', define: { 'process.env.NODE_ENV': '"development"' }, build: { outDir: dir, emptyOutDir: false, lib: { entry: 'test/react-page.js', formats: ['es'], fileName: 'react-page' } } })
await writeFile(join(dir, 'react.html'), '<!DOCTYPE html><link rel="stylesheet" href="masume.css"><div id="app"></div><script type="module" src="react-page.js"></script>')
await mkdir('test/shots', { recursive: true })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer(async (q, s) => {
  const path = q.url === '/' ? '/index.html' : q.url
  try {
    const body = await readFile(join(dir, path))
    s.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/plain' }).end(body)
  } catch { s.writeHead(404).end() }
}).listen(0)
const base = `http://localhost:${server.address().port}`
const browser = await chromium.launch({ executablePath: process.env.CHROME })
const ctx = await browser.newContext({ viewport: { width: 1200, height: 820 }, permissions: ['clipboard-read', 'clipboard-write'] })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && errors.push(m.text()))

const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k); await settle() }
const val = (r, k) => page.evaluate(([r, k]) => grid.getValue(r, k), [r, k])
const sel = () => page.evaluate(() => { const r = grid.getSelection().at(-1); return [r.top, r.left, r.bottom, r.right] })
const pick = async (top, left, bottom = top, right = left) => {
  await page.evaluate((r) => { grid.select(r); grid.focus() }, { top, left, bottom, right }); await settle()
}
const clip = () => page.evaluate(() => navigator.clipboard.readText())
const setClip = (t) => page.evaluate((t) => navigator.clipboard.writeText(t), t)
/** セルの中心の画面座標（スクロールしていない前提） */
const at = async (r, c) => {
  const b = await page.locator('#grid').boundingBox()
  const w = [110, 140, 170, 100, 110, 120, 110, 80, 220]
  const [side, head] = await page.locator('.msm-pane-origin').evaluate((e) => [e.offsetWidth, e.offsetHeight])
  return [b.x + side + w.slice(0, c).reduce((a, x) => a + x, 0) + w[c] / 2, b.y + head + r * 28 + 14]
}
const dragTo = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await settle(); await page.mouse.up(); await settle() }

// 引数は、名前の一部か「番号/分割数」
const arg = process.argv[2] ?? ''
const shard = /^\d+\/\d+$/.test(arg) ? arg.split('/').map(Number) : null
const only = shard ? '' : arg
let count = 0
let passed = 0
const failed = []
const test = async (name, fn) => {
  if (only && !name.includes(only)) return
  if (shard && count++ % shard[1] !== shard[0] - 1) return
  errors.length = 0
  await page.goto(base)
  await page.waitForFunction(() => window.grid)
  await settle()
  try { await fn(); assert.deepEqual(errors, []); passed++; console.log('ok  ', name) }
  catch (e) { failed.push(name); console.log('FAIL', name, '\n', e.message); await page.screenshot({ path: `test/shots/fail-${failed.length}.png` }) }
}

await test('ドラッグで範囲を選び、コピーして貼り付ける', async () => {
  await dragTo(await at(1, 2), await at(3, 4))
  assert.deepEqual(await sel(), [1, 2, 3, 4])
  const want = [await val(1, 'product'), await val(2, 'qty'), await val(3, 'price')]
  await press('Control+c')
  assert.equal((await clip()).split(/\r?\n/).length, 3)
  await page.mouse.click(...await at(8, 2))
  await press('Control+v')
  assert.deepEqual([await val(8, 'product'), await val(9, 'qty'), await val(10, 'price')], want)
  assert.deepEqual(await sel(), [8, 2, 10, 4])
  await press('Control+z')
  assert.notDeepEqual([await val(8, 'product'), await val(9, 'qty'), await val(10, 'price')], want)
  await press('Control+y')
  assert.deepEqual([await val(8, 'product'), await val(9, 'qty'), await val(10, 'price')], want)
})
await test('広い範囲へ貼ると繰り返す。改行入りのセルも往復できる', async () => {
  await setClip('"改\n行"\t1,200\r\nB\t５\r\n')
  await pick(0, 2, 3, 3); await press('Control+v')
  assert.deepEqual([await val(0, 'product'), await val(2, 'product'), await val(0, 'qty'), await val(3, 'qty')], ['改\n行', '改\n行', 1200, 5])
  await pick(0, 2, 1, 3); await press('Control+c')
  assert.equal((await clip()).replace(/\r/g, ''), '"改\n行"\t1200\nB\t5')
})
await test('読み取り専用の列は、貼り付け・消去・入力で変わらない', async () => {
  const id = await val(0, 'id')
  await setClip('X\t青葉商店'); await pick(0, 0); await press('Control+v')
  assert.equal(await val(0, 'id'), id); assert.equal(await val(0, 'customer'), '青葉商店')
  await pick(0, 0); await press('Delete'); await page.keyboard.type('abc'); await press('Enter')
  assert.equal(await val(0, 'id'), id)
})
await test('末尾を越える貼り付けで行が増え、1回で元に戻る', async () => {
  await page.selectOption('#rows', '1000'); await settle()
  await setClip('a\nb\nc'); await pick(999, 8); await press('Control+v')
  assert.equal(await page.evaluate(() => grid.rowCount), 1002); assert.equal(await val(1001, 'note'), 'c')
  await press('Control+z')
  assert.equal(await page.evaluate(() => grid.rowCount), 1000); assert.equal(await val(999, 'note'), '')
  await press('Control+y')
  assert.equal(await val(1001, 'note'), 'c')
})
await test('切り取り', async () => {
  const v = await val(2, 'product')
  await pick(2, 2); await press('Control+x')
  assert.equal(await clip(), v); assert.equal(await val(2, 'product'), null)
})
await test('打ち始めると置き換え、Enter と Tab で移動、Esc で取り消し', async () => {
  await pick(0, 8); await page.keyboard.type('memo'); await press('Enter')
  assert.equal(await val(0, 'note'), 'memo'); assert.deepEqual(await sel(), [1, 8, 1, 8])
  await pick(0, 3); await page.keyboard.type('1,500'); await press('Tab')
  assert.equal(await val(0, 'qty'), 1500); assert.deepEqual(await sel(), [0, 4, 0, 4])
  await pick(0, 8); await press('F2'); await page.keyboard.type('X'); await press('Escape')
  assert.equal(await val(0, 'note'), 'memo')
  await press('F2'); await page.keyboard.type('2'); await press('Alt+Enter'); await page.keyboard.type('3'); await press('Enter')
  assert.equal(await val(0, 'note'), 'memo2\n3')
})
await test('日本語変換の確定 Enter ではセルが確定しない', async () => {
  await pick(0, 8)
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 })
  await settle()
  assert.equal(await page.locator('.msm-editing').count(), 1)
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Process', code: 'Enter', windowsVirtualKeyCode: 229 })
  await cdp.send('Input.insertText', { text: '日本' })
  await settle()
  assert.equal(await page.locator('.msm-editing').count(), 1)
  assert.equal(await page.locator('.msm-input').inputValue(), '日本')
  await press('Enter')
  assert.equal(await val(0, 'note'), '日本')
})
await test('フィルハンドルで連番と日付を延ばす', async () => {
  await page.evaluate(() => grid.setValues([{ row: 0, key: 'qty', value: 10 }, { row: 1, key: 'qty', value: 20 }]))
  await pick(0, 3, 1, 3)
  const h = await page.locator('.msm-pane-main .msm-handle').boundingBox()
  await dragTo([h.x + 4, h.y + 4], await at(5, 3))
  assert.deepEqual([await val(2, 'qty'), await val(5, 'qty')], [30, 60]); assert.deepEqual(await sel(), [0, 3, 5, 3])
  await press('Control+z')
  assert.notEqual(await val(5, 'qty'), 60); assert.deepEqual(await sel(), [0, 3, 1, 3])
})
await test('キーボードの選択と端までの移動', async () => {
  await pick(0, 1); await press('Shift+ArrowDown', 'Shift+ArrowRight')
  assert.deepEqual(await sel(), [0, 1, 1, 2])
  await pick(0, 1); await press('Control+Shift+ArrowDown')
  assert.deepEqual(await sel(), [0, 1, 99999, 1])
  await press('Control+Home'); assert.deepEqual(await sel(), [0, 0, 0, 0])
  await press('Control+End'); assert.deepEqual(await sel(), [99999, 8, 99999, 8])
  assert.ok(await page.locator('.msm-rownum', { hasText: '100000' }).isVisible())
})
await test('並べ替え・絞り込み中の編集が正しい元データに入る', async () => {
  await page.evaluate(() => grid.setSort({ key: 'price', order: 'desc' }))
  const id = await val(0, 'id')
  await pick(0, 8); await page.keyboard.type('最高値'); await press('Enter')
  await page.evaluate(() => grid.setSort(null))
  const row = await page.evaluate((id) => grid.getData().find((r) => r.id === id), id)
  assert.equal(row.note, '最高値')
  await page.locator('.msm-colname', { hasText: '状態' }).hover()
  await page.locator('.msm-colname', { hasText: '状態' }).locator('.msm-menu').click()
  await page.fill('.msm-search[type=search]', '取消'); await page.screenshot({ path: 'test/shots/filter.png' })
  await press('Enter')
  assert.equal(await page.locator('.msm-editing').count(), 0)
  const n = await page.evaluate(() => grid.rowCount)
  assert.ok(n > 0 && n < 100000); assert.equal(await val(n - 1, 'status'), '取消')
})
await test('右クリックから行を挿入、削除、元に戻す', async () => {
  await page.mouse.click(...await at(9, 2), { button: 'right' })
  await page.screenshot({ path: 'test/shots/menu.png' })
  await page.getByText('上に行を挿入').click(); await settle()
  assert.equal(await page.evaluate(() => grid.rowCount), 100001)
  const first = await page.evaluate(() => grid.getSelection()[0].top)
  assert.equal(await val(first, 'product'), null)
  await press('Control+z')
  assert.equal(await page.evaluate(() => grid.rowCount), 100000)
  const next = await val(4, 'id')
  await pick(2, 2, 3, 2); await page.mouse.click(...await at(3, 2), { button: 'right' })
  await page.getByText('行を削除').click(); await settle()
  assert.equal(await val(2, 'id'), next)
  await press('Control+z')
  assert.equal(await val(4, 'id'), next)
})
await test('React で StrictMode でも1つだけ作られ、props の変更で選択が消えない', async () => {
  await page.goto(base + '/react.html'); await page.waitForSelector('.msm-cell'); await settle()
  assert.equal(await page.locator('.msm-scroll').count(), 1)
  assert.equal(await page.evaluate(() => window.api.rowCount), 2)
  await page.locator('.msm-cell').first().click(); await page.keyboard.type('Z'); await press('Enter')
  assert.equal(await page.evaluate(() => window.api.getValue(0, 'a')), 'Z')
  assert.equal(await page.locator('#n').textContent(), '1')
  assert.deepEqual(await page.evaluate(() => window.api.getSelection()[0].top), 1)
})
await test('チェックボックスと選択肢', async () => {
  const before = await val(1, 'paid')
  await page.mouse.click(...await at(1, 7)); assert.equal(await val(1, 'paid'), !before)
  await press('Space'); assert.equal(await val(1, 'paid'), before)
  await pick(0, 6); await press('Enter'); await page.screenshot({ path: 'test/shots/select.png' })
  await page.locator('.msm-options .msm-item', { hasText: '請求済' }).click(); await settle()
  assert.equal(await val(0, 'status'), '請求済')
  await page.keyboard.type('見'); await press('Enter')
  assert.equal(await val(0, 'status'), '見積')
})
await test('不正な値を示し、validate で見つける', async () => {
  await setClip('abc\n-5'); await pick(0, 3); await press('Control+v')
  assert.equal(await page.locator('.msm-invalid').count(), 2)
  assert.deepEqual((await page.evaluate(() => grid.validate())).map((e) => [e.row, e.key, e.message]), [[0, 'qty', '入力値が正しくありません'], [1, 'qty', '数量は1以上にしてください']])
})
await test('列幅の変更と、狭い画面での表示', async () => {
  const [x, y] = await at(0, 2)
  await dragTo([x + 85, y - 28], [x + 145, y - 28])
  assert.equal(Math.round((await page.locator('.msm-colname', { hasText: '品名' }).boundingBox()).width), 230)
  await page.setViewportSize({ width: 390, height: 800 }); await settle()
  await page.screenshot({ path: 'test/shots/phone.png' })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1200, height: 820 })
})
await test('100万行でも末尾まで行け、DOM は増えない', async () => {
  await page.selectOption('#rows', '1000000'); await settle()
  await page.evaluate(() => grid.focus()); await press('Control+End')
  assert.ok(await page.locator('.msm-rownum', { hasText: '1000000' }).isVisible())
  await press('Control+Home', 'PageDown')
  assert.ok(await page.locator('#grid *').count() < 1500)
  const t = await page.evaluate(async () => {
    const out = {}
    const time = (name, fn) => { const s = performance.now(); fn(); out[name] = Math.round(performance.now() - s) }
    time('sort', () => grid.setSort({ key: 'customer', order: 'asc' }))
    grid.setSort(null)
    const el = document.querySelector('.msm-scroll')
    const costs = []
    for (let i = 0; i < 120; i++) {
      el.scrollTop += 300
      const s = performance.now()
      el.dispatchEvent(new Event('scroll'))
      el.offsetHeight
      costs.push(performance.now() - s)
      await new Promise(requestAnimationFrame)
    }
    costs.sort((a, b) => a - b)
    out.scrollMedian = costs[60].toFixed(1); out.scrollP95 = costs[114].toFixed(1)
    return out
  })
  console.log('     100万行', t)
})
const merges = () => page.evaluate(() => grid.getMerges().map((m) => [m.top, m.left, m.bottom, m.right]))
const own = [[11, 8, 13, 8]] // デモに最初からある結合
await test('結合: 結合、選択、移動、解除、元に戻す', async () => {
  const top = await val(1, 'product')
  await dragTo(await at(1, 2), await at(3, 3)); await press('Control+m')
  assert.deepEqual(await merges(), [...own, [1, 2, 3, 3]])
  assert.deepEqual([await val(1, 'product'), await val(2, 'product'), await val(3, 'qty')], [top, null, null])
  const box = await page.locator('.msm-pane-main .msm-cell', { hasText: top }).first().boundingBox()
  assert.deepEqual([box.width, box.height], [270, 84])
  await page.mouse.click(...await at(3, 3)); await settle()
  assert.deepEqual(await sel(), [1, 2, 3, 3])
  await press('ArrowRight'); assert.deepEqual(await sel(), [1, 4, 1, 4])
  await press('ArrowLeft', 'ArrowDown'); assert.deepEqual(await sel(), [4, 2, 4, 2])
  await press('ArrowUp', 'Enter'); await page.keyboard.type('!'); await page.screenshot({ path: 'test/shots/merge.png' }); await press('Enter')
  assert.equal(await val(1, 'product'), top + '!'); assert.deepEqual(await sel(), [4, 2, 4, 2])
  await pick(0, 2); await press('Shift+ArrowDown'); assert.deepEqual(await sel(), [0, 2, 3, 3])
  await press('Shift+ArrowDown'); assert.deepEqual(await sel(), [0, 2, 4, 3])
  await press('Shift+ArrowUp', 'Shift+ArrowUp'); assert.deepEqual(await sel(), [0, 2, 0, 2])
  await press('Control+z', 'Control+z'); assert.deepEqual(await merges(), own); assert.notEqual(await val(3, 'qty'), null)
  await press('Control+y'); assert.equal((await merges()).length, 2)
  await pick(1, 2); await press('Control+m'); assert.deepEqual(await merges(), own)
})
await test('結合: コピペで結合ごと移り、HTML の表からも貼れる', async () => {
  await pick(1, 2, 2, 3); await press('Control+m', 'Control+c')
  await pick(5, 2); await press('Control+v')
  assert.deepEqual(await merges(), [...own, [1, 2, 2, 3], [5, 2, 6, 3]]); assert.equal(await val(5, 'product'), await val(1, 'product'))
  await pick(5, 2, 8, 3); await press('Control+v')
  assert.deepEqual((await merges()).slice(2), [[5, 2, 6, 3], [7, 2, 8, 3]])
  await setClip('a\nb'); await pick(5, 2); await press('Control+v')
  assert.deepEqual([await val(5, 'product'), await val(6, 'product')], ['a', 'b']); assert.equal((await merges()).length, 3)
  await press('Control+z'); assert.equal((await merges()).length, 4)
  await setClip('Z'); await pick(5, 2); await press('Control+v')
  assert.equal(await val(5, 'product'), 'Z'); assert.equal((await merges()).length, 4)
})
await test('結合: 行の挿入と削除に追従し、フィルでも繰り返す', async () => {
  await page.evaluate(() => { grid.merge({ top: 3, left: 2, bottom: 5, right: 2 }); grid.insertRows(4) })
  assert.deepEqual((await merges()).at(-1), [3, 2, 6, 2])
  const v = await val(3, 'product')
  await page.evaluate(() => grid.removeRows(3)); assert.deepEqual((await merges()).at(-1), [3, 2, 5, 2]); assert.equal(await val(3, 'product'), v)
  await page.evaluate(() => { grid.undo(); grid.undo(); grid.undo() }); assert.deepEqual(await merges(), own)
  await pick(0, 2, 1, 2); await press('Control+m')
  const h = await page.locator('.msm-pane-main .msm-handle').boundingBox()
  await dragTo([h.x + 4, h.y + 4], await at(5, 2))
  assert.deepEqual(await merges(), [...own, [0, 2, 1, 2], [2, 2, 3, 2], [4, 2, 5, 2]]); assert.equal(await val(4, 'product'), await val(0, 'product'))
  await page.evaluate(() => grid.setSort({ key: 'qty', order: 'asc' })); assert.equal(await page.evaluate(() => grid.toggleMerge()), false)
  await page.evaluate(() => grid.setSort(null)); assert.equal((await merges()).length, 4)
})
await test('結合: 左上が見えなくなっても残りが表示される', async () => {
  await page.evaluate(() => grid.merge({ top: 0, left: 2, bottom: 400, right: 2 }))
  await pick(200, 4); await page.evaluate(() => { document.querySelector('.msm-scroll').scrollTop = 28 * 150 }); await settle(); await settle()
  const id = await page.evaluate(() => { const b = document.querySelector('.msm-view').getBoundingClientRect(); return document.elementFromPoint(b.x + 400, b.y + 200).offsetHeight })
  assert.equal(id, 401 * 28)
})
const order = () => page.evaluate(() => grid.getColumnState().order.slice(0, 5).join())
const openMenu = async (title) => { const h = page.locator('.msm-colname', { hasText: title }); await h.hover(); await h.locator('.msm-menu').click() }
await test('列: 見出しをつかんで移動し、元に戻す', async () => {
  const [x, y] = await at(0, 1); const [x3] = await at(0, 3)
  await page.mouse.click(x, y - 28); await settle(); assert.equal((await sel())[1], 1)
  await page.mouse.move(x, y - 28); await page.mouse.down(); await page.mouse.move(x3 + 20, y - 28, { steps: 5 }); await settle()
  await page.screenshot({ path: 'test/shots/move.png' }); await page.mouse.up(); await settle()
  assert.equal(await order(), 'id,product,qty,customer,price'); assert.deepEqual((await sel()).slice(1), [3, 99999, 3])
  await press('Control+z'); assert.equal(await order(), 'id,customer,product,qty,price')
  await page.evaluate(() => grid.merge({ top: 0, left: 2, bottom: 0, right: 3 }))
  assert.equal(await page.evaluate(() => grid.moveColumns(1, 1, 3)), false)
  assert.equal(await page.evaluate(() => grid.moveColumns(1, 1, 4)), true)
  assert.deepEqual((await merges()).at(-1), [0, 1, 0, 2])
})
await test('列: 隠した列はキー移動で飛ばし、表示の設定を保存して戻せる', async () => {
  await openMenu('品名'); await page.getByText('この列を隠す').click(); await settle()
  assert.equal(await page.locator('.msm-colname', { hasText: '品名' }).count(), 0)
  await pick(0, 1); await press('ArrowRight'); assert.deepEqual(await sel(), [0, 3, 0, 3])
  await press('ArrowLeft', 'Tab'); assert.deepEqual(await sel(), [0, 3, 0, 3])
  assert.ok(!(await page.evaluate(() => { grid.setData(grid.getData().slice(0, 3)); return grid.toCsv() })).includes('品名'))
  const saved = await page.evaluate(() => JSON.stringify(grid.getColumnState()))
  await openMenu('得意先'); await page.screenshot({ path: 'test/shots/colmenu.png' }); await page.getByText('隠した列をすべて表示').click(); await settle()
  assert.equal(await page.locator('.msm-colname', { hasText: '品名' }).count(), 1)
  await page.evaluate((s) => grid.setColumnState(JSON.parse(s)), saved); assert.equal(await page.evaluate(() => grid.getColumnState().hidden[0]), 'product')
  await openMenu('得意先'); await page.getByText('この列まで固定').click(); assert.equal(await page.evaluate(() => grid.getColumnState().fixedCols), 2)
})
await test('検索: 画面外も探し、Enter で進む', async () => {
  await pick(0, 1); await press('Control+f'); await page.keyboard.type('a0099998')
  await page.waitForFunction(() => document.querySelector('.msm-find span').textContent === '1')
  await press('Enter'); assert.deepEqual(await sel(), [99997, 0, 99997, 0]); assert.equal(await page.locator('.msm-match').count(), 1)
  assert.equal(await page.locator('.msm-find span').textContent(), '1 / 1')
  await page.fill('.msm-find input', '軸受'); await page.waitForTimeout(300); await press('Enter', 'Enter'); await page.screenshot({ path: 'test/shots/find.png' })
  await press('Escape'); assert.equal(await page.locator('.msm-match').count(), 0); assert.equal(await page.locator('.msm-focus').count(), 1)
})
await test('集計行は編集と絞り込みに追従し、グループ見出しで列をまとめて選ぶ', async () => {
  const total = () => page.locator('.msm-pane-foot .msm-total').evaluateAll((e) => e.map((x) => x.textContent).filter(Boolean))
  const want = () => page.evaluate(() => { let s = 0; for (let r = 0; r < grid.rowCount; r++) s += grid.getValue(r, 'qty') ?? 0; return s.toLocaleString('ja-JP') })
  assert.equal((await total())[0], await want())
  await pick(0, 3); await page.keyboard.type('5000'); await press('Enter'); assert.equal((await total())[0], await want())
  await page.evaluate(() => grid.setFilter('status', { values: ['取消'] })); await settle(); assert.equal((await total())[0], await want())
  await page.locator('.msm-group', { hasText: '進行' }).click(); assert.deepEqual((await sel()).filter((_, i) => i % 2), [5, 7])
  await press('Control+End'); const f = await page.locator('.msm-pane-foot').first().boundingBox(); const a = await page.locator('.msm-pane-main .msm-active').boundingBox()
  assert.ok(a.y + a.height <= f.y + 1)
})
await test('カレンダー、自由入力の候補、複数列の並べ替え', async () => {
  await page.evaluate(() => grid.setValue(0, 'due', '2027-01-05')); await pick(0, 5); await press('Enter'); await page.screenshot({ path: 'test/shots/calendar.png' })
  await page.locator('.msm-day[aria-label="2027-01-20"]').click(); await settle(); assert.equal(await val(0, 'due'), '2027-01-20')
  await press('F2', 'ArrowDown', 'Enter'); assert.equal(await val(0, 'due'), '2027-01-21')
  await pick(0, 2); await page.keyboard.type('軸受'); await press('Enter'); assert.equal(await val(0, 'product'), '軸受')
  await pick(0, 2); await page.keyboard.type('軸受'); await press('ArrowDown', 'Enter'); assert.equal(await val(0, 'product'), '軸受 6204')
  await page.evaluate(() => grid.setSort({ key: 'status', order: 'asc' })); await settle()
  await openMenu('数量'); await page.getByText('次の条件に降順を追加').click(); await settle()
  assert.ok(await page.evaluate(() => { const v = (r, k) => grid.getValue(r, k); for (let r = 1; r < 500; r++) if (v(r, 'status') === v(r - 1, 'status') && v(r, 'qty') > v(r - 1, 'qty')) return false; return true }))
})
const titles = () => page.locator('.msm-colname').evaluateAll((all) => all.map((e) => [e.getBoundingClientRect().x, e.textContent]).sort((a, b) => a[0] - b[0]).map((e) => e[1])) // DOM の順は使い回しで入れ替わる
await test('列の増減: 右クリックで挿入・改名・入力・削除し、全部元に戻る', async () => {
  const before = await page.evaluate(() => JSON.stringify([grid.getData().slice(0, 20).map((r) => Object.entries(r).sort()), grid.getColumns(), grid.getMerges()]))
  await page.mouse.click(...await at(0, 2), { button: 'right' }); await page.screenshot({ path: 'test/shots/menu.png' })
  await page.mouse.click(...await at(0, 0)); // 初期選択を外す
  await page.mouse.click(...await at(0, 3), { button: 'right' }); await page.getByText('左に列を挿入').click(); await settle()
  assert.equal((await titles())[3], '新しい列1'); assert.deepEqual(await merges(), [[11, 9, 13, 9]])
  await page.locator('.msm-colname', { hasText: '新しい列1' }).dblclick(); await page.waitForTimeout(50); await page.keyboard.type('等級'); await page.screenshot({ path: 'test/shots/rename.png' }); await press('Enter')
  assert.equal((await titles())[3], '等級')
  await pick(0, 3); await page.keyboard.type('A級'); await press('Enter'); assert.equal(await page.evaluate(() => grid.getData()[0].column1), 'A級')
  await page.locator('.msm-colname', { hasText: '品名' }).click({ button: 'right' }); assert.equal(await page.getByText('行を削除').count(), 0)
  await page.getByText('列を削除').click(); await settle()
  assert.equal(await page.evaluate(() => 'product' in grid.getData()[0]), false); assert.deepEqual((await titles()).slice(0, 3), ['受注番号', '得意先', '等級'])
  await press('Control+z', 'Control+z', 'Control+z', 'Control+z')
  assert.equal(await page.evaluate(() => JSON.stringify([grid.getData().slice(0, 20).map((r) => Object.entries(r).sort()), grid.getColumns(), grid.getMerges()])), before)
  await press('Control+y', 'Control+y', 'Control+y', 'Control+y'); assert.equal((await titles())[2], '等級'); assert.equal(await page.evaluate(() => grid.getData()[0].column1), 'A級')
})
await test('列の増減: 読み取り専用は画面から消せず、Ctrl+- と Ctrl++ は全体選択のときだけ効く', async () => {
  await page.mouse.click(...await at(0, 0)); await page.mouse.click(...await at(0, 0), { button: 'right' })
  assert.ok(await page.getByText('列を削除').isDisabled()); await press('Escape')
  await page.locator('.msm-colname', { hasText: '状態' }).click(); await press('Control+-'); assert.ok(!(await titles()).includes('状態'))
  await press('Control+z'); assert.ok((await titles()).includes('状態'))
  await page.locator('.msm-colname', { hasText: '状態' }).click(); await press('Control++'); assert.ok((await titles()).includes('新しい列1'))
  await page.locator('.msm-rownum').nth(1).click(); await press('Control+-'); assert.equal(await page.evaluate(() => grid.rowCount), 99999)
})
await test('列の増減: 絞り込み中の列を消すと絞り込みも外れ、結合の値は残る', async () => {
  await page.evaluate(() => { grid.setFilter('status', { values: ['取消'] }); grid.removeColumns(6) }); assert.equal(await page.evaluate(() => grid.rowCount), 100000)
  const v = await val(0, 'customer')
  await page.evaluate(() => { grid.merge({ top: 0, left: 1, bottom: 1, right: 2 }); grid.removeColumns(1) })
  assert.equal(await val(0, 'product'), v); assert.deepEqual((await merges()).at(-1), [0, 1, 1, 1])
})
await test('列の増減: 配列データではデータの位置もずれ、A, B, C を振り直す', async () => {
  await page.evaluate(async () => {
    const { Grid } = await import('./masume.js'); grid.destroy()
    window.grid = new Grid(document.getElementById('grid'), { data: [['a', 'b', 'c'], ['d', 'e', 'f'], ['g']], fixedCols: 1 }); grid.focus()
  }); await settle()
  assert.deepEqual(await titles(), ['A', 'B', 'C'])
  const data = () => page.evaluate(() => JSON.stringify(grid.getData()))
  const original = await data()
  await page.evaluate(() => { grid.moveColumns(2, 1, 1); grid.hideColumns([1]); grid.insertColumns(1); grid.setValue(0, 2, 'X') }); await settle()
  assert.equal(await data(), '[["a","b","X","c"],["d","e",null,"f"],["g"]]')
  assert.deepEqual((await page.evaluate(() => grid.getColumnState())).order, [0, 2, 3, 1])
  await page.evaluate(() => { grid.removeColumns(0); grid.removeRows(0, 3) }); assert.equal(await data(), '[]')
  await settle(); const b = await page.locator('#grid').boundingBox(); await page.mouse.click(b.x + 300, b.y + 200, { button: 'right' })
  await page.getByText('下に行を挿入').click(); await settle(); assert.equal(await page.evaluate(() => grid.rowCount), 1)
  await press('Control+z', 'Control+z', 'Control+z', 'Control+z', 'Control+z', 'Control+z'); assert.equal(await data(), original)
})
/** デモの代わりに、指定した設定のグリッドを作る。log にイベントを記録する */
const mount = async (fn) => {
  await page.evaluate(async (code) => {
    const { Grid } = await import('./masume.js'); grid.destroy(); window.log = []
    window.grid = new Grid(document.getElementById('grid'), (0, eval)(`(${code})`)())
    for (const n of ['change', 'invalid', 'rowsChange', 'select', 'sort', 'filter', 'history', 'editStart', 'editEnd', 'cellClick', 'cellDoubleClick', 'headerClick', 'copy', 'paste', 'formatChange', 'focus', 'blur']) grid.on(n, (...a) => log.push([n, ...a]))
  }, String(fn)); await settle()
}
const names = () => page.evaluate(() => { const n = log.map((l) => l[0]); log.length = 0; return n.join() })
const run = (fn) => page.evaluate(fn)
await test('API: 初期値と initialState', async () => {
  await mount(() => ({ initialRows: 3, columns: [{ key: 'a', defaultValue: 'x' }, { key: 'b', type: 'numeric', defaultValue: () => 7 }, { key: 'c' }], initialState: { columns: { hidden: ['c'], order: ['b', 'a', 'c'] }, sort: [{ key: 'b', order: 'desc' }], selection: { top: 1, left: 0, bottom: 1, right: 0 } } }))
  assert.deepEqual(await run(() => [grid.getData(), grid.getColumnState().order, grid.getSort(), grid.getSelection(), grid.canUndo, grid.isDirty]),
    [Array(3).fill({ a: 'x', b: 7, c: null }), ['b', 'a', 'c'], [{ key: 'b', order: 'desc' }], [{ top: 1, left: 0, bottom: 1, right: 0 }], false, false])
  await run(() => grid.insertRows(0)); assert.deepEqual(await run(() => grid.getRow(0)), { a: 'x', b: 7, c: null })
  const saved = await run(() => JSON.stringify(grid.getState())); await run((s) => grid.setSort(null))
  assert.deepEqual(await page.evaluate((s) => { grid.setState(JSON.parse(s)); return grid.getSort() }, saved), [{ key: 'b', order: 'desc' }])
})
await test('API: 操作に応じてイベントが順に発火し、解除と once が効く', async () => {
  await mount(() => ({ data: [{ a: 1, b: 'p' }, { a: 2, b: 'q' }], columns: [{ key: 'a', type: 'numeric', width: 110 }, { key: 'b', width: 140 }] }))
  await page.mouse.click(...await at(0, 0)); assert.equal(await names(), 'select,focus,cellClick')
  await page.keyboard.type('5'); await press('Enter'); assert.equal(await names(), 'editStart,history,change,editEnd,select')
  await press('F2', 'Escape'); assert.equal(await names(), 'editStart,editEnd')
  await page.keyboard.type('z'); await press('Enter'); assert.equal(await names(), 'editStart,history,change,invalid,editEnd')
  await press('Control+c'); assert.equal(await names(), 'copy')
  await press('Control+z'); assert.equal(await names(), 'change,history')
  await page.locator('.msm-colname').first().click(); assert.equal(await names(), 'select,headerClick')
  await run(() => grid.setSort({ key: 'a', order: 'asc' })); assert.equal(await names(), 'sort')
  assert.deepEqual(await run(() => { const got = []; grid.once('change', () => got.push('once')); const off = grid.on('change', () => got.push('on')); grid.setValue(0, 'a', 8); off(); grid.setValue(0, 'a', 9); return got }), ['once', 'on'])
})
await test('API: 取得、範囲の設定、差分、まとめて変更', async () => {
  await mount(() => ({ data: [{ id: 1, n: 1000 }, { id: 2, n: 20 }, { id: 3, n: 30 }], columns: [{ key: 'id' }, { key: 'n', type: 'numeric', formatter: (v) => `${v}円` }] }))
  assert.deepEqual(await run(() => { grid.setSort({ key: 'n', order: 'asc' }); return [grid.getText(2, 'n'), grid.toSourceRow(0), grid.toVisualRow(0), grid.getColumnValues('id'), grid.getRange({ top: 0, left: 0, bottom: 1, right: 1 })] }),
    ['1000円', 1, 2, [2, 3, 1], [[2, 20], [3, 30]]])
  assert.deepEqual(await run(() => {
    grid.setSort(null)
    grid.batch(() => { grid.setRange(0, 1, [[5], [6]]); grid.insertRows(3, [{ id: 9, n: 9 }]); grid.setValue(3, 'n', 99); grid.removeRows(2) })
    return grid.getChanges()
  }), { added: [{ id: 9, n: 99 }], updated: [{ sourceRow: 0, row: { id: 1, n: 5 }, changes: [{ key: 'n', oldValue: 1000, newValue: 5 }] }, { sourceRow: 1, row: { id: 2, n: 6 }, changes: [{ key: 'n', oldValue: 20, newValue: 6 }] }], removed: [{ id: 3, n: 30 }] })
  assert.deepEqual(await run(() => { grid.undo(); return [grid.canUndo, grid.isDirty, grid.getColumnValues('n')] }), [false, false, [1000, 20, 30]])
  assert.deepEqual(await run(() => { grid.setValue(0, 'n', 1); grid.removeColumns(1); grid.undo(); const c = grid.getChanges().updated[0].changes; grid.markSaved(); return [c, grid.isDirty] }), [[{ key: 'n', oldValue: 1000, newValue: 1 }], false])
  await pick(1, 0, 2, 0); assert.deepEqual((await run(() => grid.getSelectedRows())).map((r) => r.data.id), [2, 3]); assert.equal(await run(() => grid.getActiveCell().value), 2)
})
await test('API: before 系で取り消しと書き換えができ、allowInvalid: false は不正な入力を断る', async () => {
  await mount(() => ({
    data: [{ a: 1, b: 'x' }, { a: 2, b: 'y' }], columns: [{ key: 'a', type: 'numeric', width: 110 }, { key: 'b', width: 140 }], allowInvalid: false,
    beforeEdit: (c) => c.row !== 1, beforeRowsRemove: () => false, beforeColumnsRemove: () => false, beforeCopy: (d) => d.map((r) => r.map((v) => `<${v}>`)), beforePaste: (d) => d.map((r) => r.map((v) => v.toUpperCase())),
  }))
  await pick(0, 0); await page.keyboard.type('abc'); await press('Enter'); assert.equal(await val(0, 'a'), 1); assert.ok((await names()).includes('invalid'))
  await pick(1, 1); await page.keyboard.type('q'); await press('Enter'); assert.equal(await val(1, 'b'), 'y')
  await pick(0, 1); await press('Control+c'); assert.equal(await clip(), '<x>'); await press('Control+v'); assert.equal(await val(0, 'b'), '<X>')
  assert.deepEqual(await run(() => { grid.removeRows(0); grid.removeColumns(0); return [grid.rowCount, grid.colCount] }), [2, 2])
})
await test('API: 独自エディター、受け手の例外、関数だけの updateOptions', async () => {
  await mount(() => ({ data: [{ a: 1 }, { a: 2 }], columns: [{ key: 'a', type: 'numeric', width: 110, editor: (host, ctx) => { const i = document.createElement('input'); i.type = 'range'; i.value = ctx.value; const b = document.createElement('button'); b.id = 'ok'; b.textContent = 'OK'; b.onclick = () => ctx.commit(42); host.append(i, b); i.focus(); return () => (window.cleaned = true) } }, { key: 'b' }] }))
  await pick(0, 0); await press('Enter'); assert.equal(await run(() => grid.isEditing), true)
  await page.click('#ok'); await settle(); assert.deepEqual([await val(0, 'a'), await run(() => window.cleaned), await run(() => grid.isEditing)], [42, true, false])
  await page.mouse.dblclick(...await at(1, 0)); await press('Escape'); assert.deepEqual([await val(1, 'a'), await run(() => grid.isEditing)], [2, false])
  assert.equal(await run(() => { window.reportError = () => (window.reported = true); grid.on('change', () => { throw new Error('x') }); grid.setValue(1, 'a', 3); return window.reported && log.some((l) => l[0] === 'change') }), true)
  await pick(0, 1); await page.keyboard.type('途中'); await run(() => grid.updateOptions({ onChange: () => {} }))
  assert.equal(await page.locator('.msm-input').inputValue(), '途中')
  await run(() => grid.undo()); await settle(); assert.deepEqual(await run(() => [grid.canRedo, grid.getValue(0, 'b') ?? null]), [true, null])
})
const cellAt = async (r, c) => { const [x, y] = await at(r, c); return page.evaluateHandle(([x, y]) => document.elementsFromPoint(x, y).find((e) => e.closest('.msm-cell'))?.closest('.msm-cell'), [x, y]) }
const styleOf = async (r, c, k) => (await cellAt(r, c)).evaluate((e, k) => getComputedStyle(e)[k], k)
await test('書式: メニューとキーで付け、並べ替えと貼り付けでも付いてくる', async () => {
  await pick(0, 2, 1, 3); await press('Control+b'); assert.equal(await styleOf(1, 3, 'fontWeight'), '700')
  await page.mouse.click(...await at(0, 2), { button: 'right' }); await page.getByText('背景の色').click(); await page.locator('.msm-color[aria-label="背景の色 黄"]').click(); await settle()
  assert.equal(await styleOf(0, 2, 'backgroundColor'), 'rgb(255, 241, 168)')
  await page.mouse.click(...await at(0, 2), { button: 'right' }); await page.getByText('罫線').click(); await page.screenshot({ path: 'test/shots/format.png' }); await page.getByText('外枠').click(); await settle()
  assert.equal(await styleOf(0, 2, 'borderTopWidth'), '2px'); assert.notEqual(await styleOf(0, 2, 'borderBottomWidth'), '2px')
  await press('Control+c'); await pick(4, 2); await press('Control+v'); assert.equal(await styleOf(5, 3, 'fontWeight'), '700')
  await press('Control+z'); assert.notEqual(await styleOf(5, 3, 'fontWeight'), '700'); assert.notEqual(await val(4, 'product'), await val(0, 'product'))
  const saved = await page.evaluate(() => JSON.stringify(grid.getFormats())); assert.equal(JSON.parse(saved).length, 4)
  await page.evaluate(() => { grid.setSort({ key: 'id', order: 'desc' }); grid.insertRows(0); grid.setSort(null) }); assert.equal(await page.evaluate(() => JSON.stringify(grid.getFormats())), saved)
  await pick(0, 2, 1, 3); await press('Control+b'); assert.notEqual(await styleOf(1, 3, 'fontWeight'), '700')
  await page.evaluate(() => grid.setFormat({ readOnly: true }, { top: 0, left: 2, bottom: 0, right: 2 })); await pick(0, 2); await page.keyboard.type('q'); await press('Enter'); assert.notEqual(await val(0, 'product'), 'q')
})
await test('コメント: 付ける、重ねると出る、消す、元に戻す', async () => {
  await pick(1, 2); await press('Control+Alt+m'); await page.waitForTimeout(30); await page.keyboard.type('memo 1'); await press('Control+Enter')
  assert.equal(await page.locator('.msm-commented').count(), 1); assert.equal(await page.evaluate(() => grid.getFormat(1, 'product').comment), 'memo 1')
  await page.mouse.move(...await at(1, 2)); await settle(); assert.equal(await page.locator('.msm-tip').textContent(), 'memo 1'); await page.screenshot({ path: 'test/shots/comment.png' })
  await page.mouse.move(...await at(5, 2)); assert.equal(await page.locator('.msm-tip').count(), 0)
  await page.mouse.click(...await at(1, 2), { button: 'right' }); await page.getByText('コメントを削除').click(); await settle(); assert.equal(await page.locator('.msm-commented').count(), 0)
  await press('Control+z'); assert.equal(await page.locator('.msm-commented').count(), 1)
})
await test('型: 複数選択、リンク、パスワード、時刻、label つき選択肢', async () => {
  await mount(() => ({
    data: [{ m: ['a'], l: 'https://example.com', p: 'secret', t: '09:00', s: 1 }, { m: null, l: 'javascript:alert(1)', p: null, t: null, s: null }],
    columns: [{ key: 'm', type: 'multiselect', options: ['a', 'b', 'c'], width: 110 }, { key: 'l', type: 'link', width: 140 }, { key: 'p', type: 'password', width: 170 }, { key: 't', type: 'time', width: 100, placeholder: '未定' }, { key: 's', type: 'select', options: [{ value: 1, label: '東京' }, { value: 2, label: '大阪' }], width: 110, required: true }],
  }))
  await pick(0, 0); await press('Enter'); await page.waitForTimeout(30); await page.screenshot({ path: 'test/shots/multi.png' })
  await page.locator('.msm-checks label', { hasText: 'c' }).click(); await page.mouse.click(...await at(1, 3)); await settle(); assert.deepEqual(await val(0, 'm'), ['a', 'c'])
  await press('Control+z'); assert.deepEqual(await val(0, 'm'), ['a'])
  assert.equal(await page.locator('.msm-cell a').count(), 1); assert.equal(await page.locator('.msm-placeholder').textContent(), '未定')
  await pick(0, 2, 0, 4); await press('Control+c'); assert.equal(await clip(), '\t09:00\t東京')
  await pick(1, 3); await page.keyboard.type('99'); await press('Tab'); assert.equal(await val(1, 't'), '99'); await press('ArrowLeft'); await page.keyboard.type('9:30'); await press('Tab'); assert.equal(await val(1, 't'), '09:30')
  assert.equal(await page.locator('.msm-invalid').count(), 2); await press('Enter'); await page.locator('.msm-options .msm-item', { hasText: '大阪' }).click(); await settle(); assert.equal(await val(1, 's'), 2)
})
await test('候補を非同期で読み込み、古い結果は捨てる', async () => {
  await mount(() => ({ data: [{ a: null }], columns: [{ key: 'a', type: 'select', width: 110, options: (q) => { (window.asked ??= []).push(q); return new Promise((r) => setTimeout(() => r([q + '1', q + '2']), q === '' ? 300 : 50)) } }] }))
  await pick(0, 0); await press('F2'); assert.equal(await page.locator('.msm-wait').count(), 1); await page.waitForTimeout(20)
  await page.keyboard.type('xy'); await page.waitForTimeout(450)
  assert.deepEqual(await page.locator('.msm-options .msm-item').allTextContents(), ['xy1', 'xy2']); assert.deepEqual(await run(() => asked), ['', 'xy'])
  await press('ArrowDown', 'Enter'); assert.equal(await val(0, 'a'), 'xy2')
})
await test('条件での絞り込みとメニューの変更', async () => {
  await openMenu('単価'); await page.selectOption('.msm-popup select', 'gte'); await page.locator('.msm-popup input[type=text]').first().fill('4,000'); await page.screenshot({ path: 'test/shots/condition.png' }); await press('Enter')
  assert.ok(await run(() => grid.rowCount > 0 && grid.getColumnValues('price').every((v) => v >= 4000)))
  assert.deepEqual(await run(() => grid.getFilters()), [['price', { conditions: [{ op: 'gte', value: '4,000' }] }]])
  await openMenu('単価'); assert.equal(await page.locator('.msm-popup select').inputValue(), 'gte'); await page.getByText('絞り込みを解除').click(); assert.equal(await run(() => grid.rowCount), 100000)
  await run(() => grid.updateOptions({ contextMenu: (items) => [{ label: '独自の項目', run: () => (window.hit = 1) }, null, ...items.filter((i) => i?.id === 'copy')] }))
  await page.mouse.click(...await at(9, 2), { button: 'right' }); assert.equal(await page.locator('.msm-popup .msm-item').count(), 2); await page.getByText('独自の項目').click(); assert.equal(await run(() => hit), 1)
})
await test('キー: 一括入力、行と列の選択、メニュー', async () => {
  await pick(0, 8, 2, 8); await page.keyboard.type('all'); await press('Control+Enter'); assert.deepEqual([await val(0, 'note'), await val(2, 'note')], ['all', 'all']); assert.deepEqual(await sel(), [0, 8, 2, 8])
  await press('Shift+Space'); assert.deepEqual(await sel(), [0, 0, 2, 8]); await pick(0, 3); await press('Control+Space'); assert.deepEqual(await sel(), [0, 3, 99999, 3])
  await pick(0, 3); await press('Shift+F10'); assert.equal(await page.locator('.msm-popup').count(), 1); await press('Escape'); await press('Alt+Shift+ArrowDown'); assert.equal(await page.locator('.msm-filter').count(), 1); await press('Escape')
  await run(() => grid.updateOptions({ beforeKeyDown: (e) => e.key !== 'Delete' })); const v = await val(0, 'qty'); await press('Delete'); assert.equal(await val(0, 'qty'), v)
})
await test('選択枠がどの列のセルよりも手前に描かれる', async () => {
  const z = await page.evaluate(() => [...new Set([...document.querySelectorAll('.msm-cell')].map((e) => getComputedStyle(e).zIndex))])
  assert.deepEqual(z, ['auto'])
})
await test('画像', async () => {
  await page.screenshot({ path: 'test/shots/light.png' })
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' }); await settle()
  await page.screenshot({ path: 'test/shots/dark.png' })
})
console.log(`${passed} 件成功、${failed.length} 件失敗`)
await browser.close(); server.close()
process.exit(failed.length ? 1 : 0)
