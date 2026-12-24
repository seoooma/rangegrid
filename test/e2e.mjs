// Checks the grid by operating it in a real browser. Pass the path of the browser in CHROME to use it
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'
import { build } from 'vite'

const dir = await mkdtemp(join(tmpdir(), 'rangegrid-'))
await cp('dist', dir, { recursive: true })
await cp('test/page.html', join(dir, 'index.html'))
// Page for checking the React wrapper
await build({ configFile: false, logLevel: 'error', define: { 'process.env.NODE_ENV': '"development"' }, build: { outDir: dir, emptyOutDir: false, lib: { entry: 'test/react-page.js', formats: ['es'], fileName: 'react-page' } } })
await writeFile(join(dir, 'react.html'), '<!DOCTYPE html><html lang="ja"><link rel="stylesheet" href="style.css"><div id="app"></div><script type="module" src="react-page.js"></script>')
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
/** Coordinates of the center of a cell on screen (assuming no scrolling) */
const at = async (r, c) => {
  const b = await page.locator('.rg-view').boundingBox()
  const w = [110, 140, 170, 100, 110, 120, 110, 80, 220]
  const [side, head] = await page.locator('.rg-pane-origin').evaluate((e) => [e.offsetWidth, e.offsetHeight])
  return [b.x + side + w.slice(0, c).reduce((a, x) => a + x, 0) + w[c] / 2, b.y + head + r * 28 + 14]
}
const dragTo = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await settle(); await page.mouse.up(); await settle() }

// The argument is part of a test name, or "number/shards"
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

await test('select a range by dragging, copy and paste', async () => {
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
await test('pasting to a larger range repeats, and cells with line breaks survive a round trip', async () => {
  await setClip('"改\n行"\t1,200\r\nB\t５\r\n')
  await pick(0, 2, 3, 3); await press('Control+v')
  assert.deepEqual([await val(0, 'product'), await val(2, 'product'), await val(0, 'qty'), await val(3, 'qty')], ['改\n行', '改\n行', 1200, 5])
  await pick(0, 2, 1, 3); await press('Control+c')
  assert.equal((await clip()).replace(/\r/g, ''), '"改\n行"\t1200\nB\t5')
})
await test('read-only columns do not change by pasting, clearing or typing', async () => {
  const id = await val(0, 'id')
  await setClip('X\t青葉商店'); await pick(0, 0); await press('Control+v')
  assert.equal(await val(0, 'id'), id); assert.equal(await val(0, 'customer'), '青葉商店')
  await pick(0, 0); await press('Delete'); await page.keyboard.type('abc'); await press('Enter')
  assert.equal(await val(0, 'id'), id)
})
await test('pasting past the end adds rows, and one undo reverts it', async () => {
  await page.selectOption('#rows', '1000'); await settle()
  await setClip('a\nb\nc'); await pick(999, 8); await press('Control+v')
  assert.equal(await page.evaluate(() => grid.rowCount), 1002); assert.equal(await val(1001, 'note'), 'c')
  await press('Control+z')
  assert.equal(await page.evaluate(() => grid.rowCount), 1000); assert.equal(await val(999, 'note'), '')
  await press('Control+y')
  assert.equal(await val(1001, 'note'), 'c')
})
await test('cut', async () => {
  const v = await val(2, 'product')
  await pick(2, 2); await press('Control+x')
  assert.equal(await clip(), v); assert.equal(await val(2, 'product'), null)
})
await test('typing replaces, Enter and Tab move, Esc cancels', async () => {
  await pick(0, 8); await page.keyboard.type('memo'); await press('Enter')
  assert.equal(await val(0, 'note'), 'memo'); assert.deepEqual(await sel(), [1, 8, 1, 8])
  await pick(0, 3); await page.keyboard.type('1,500'); await press('Tab')
  assert.equal(await val(0, 'qty'), 1500); assert.deepEqual(await sel(), [0, 4, 0, 4])
  await pick(0, 8); await press('F2'); await page.keyboard.type('X'); await press('Escape')
  assert.equal(await val(0, 'note'), 'memo')
  await press('F2'); await page.keyboard.type('2'); await press('Alt+Enter'); await page.keyboard.type('3'); await press('Enter')
  assert.equal(await val(0, 'note'), 'memo2\n3')
})
await test('Enter that confirms Japanese IME input does not confirm the cell', async () => {
  await pick(0, 8)
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 })
  await settle()
  assert.equal(await page.locator('.rg-editing').count(), 1)
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Process', code: 'Enter', windowsVirtualKeyCode: 229 })
  await cdp.send('Input.insertText', { text: '日本' })
  await settle()
  assert.equal(await page.locator('.rg-editing').count(), 1)
  assert.equal(await page.locator('.rg-input').inputValue(), '日本')
  await press('Enter')
  assert.equal(await val(0, 'note'), '日本')
})
await test('the fill handle continues numbers and dates', async () => {
  await page.evaluate(() => grid.setValues([{ row: 0, key: 'qty', value: 10 }, { row: 1, key: 'qty', value: 20 }]))
  await pick(0, 3, 1, 3)
  const h = await page.locator('.rg-pane-main .rg-handle').boundingBox()
  await dragTo([h.x + 4, h.y + 4], await at(5, 3))
  assert.deepEqual([await val(2, 'qty'), await val(5, 'qty')], [30, 60]); assert.deepEqual(await sel(), [0, 3, 5, 3])
  await press('Control+z')
  assert.notEqual(await val(5, 'qty'), 60); assert.deepEqual(await sel(), [0, 3, 1, 3])
})
await test('select and move to the edges by keyboard', async () => {
  await pick(0, 1); await press('Shift+ArrowDown', 'Shift+ArrowRight')
  assert.deepEqual(await sel(), [0, 1, 1, 2])
  await pick(0, 1); await press('Control+Shift+ArrowDown')
  assert.deepEqual(await sel(), [0, 1, 99999, 1])
  await press('Control+Home'); assert.deepEqual(await sel(), [0, 0, 0, 0])
  await press('Control+End'); assert.deepEqual(await sel(), [99999, 8, 99999, 8])
  assert.ok(await page.locator('.rg-rownum', { hasText: '100000' }).isVisible())
})
await test('edits while sorted or filtered go to the right source rows', async () => {
  await page.evaluate(() => grid.setSort({ key: 'price', order: 'desc' }))
  const id = await val(0, 'id')
  await pick(0, 8); await page.keyboard.type('最高値'); await press('Enter')
  await page.evaluate(() => grid.setSort(null))
  const row = await page.evaluate((id) => grid.getData().find((r) => r.id === id), id)
  assert.equal(row.note, '最高値')
  await page.locator('.rg-colname', { hasText: '状態' }).hover()
  await page.locator('.rg-colname', { hasText: '状態' }).locator('.rg-menu').click()
  await page.fill('.rg-search[type=search]', '取消'); await page.screenshot({ path: 'test/shots/filter.png' })
  await press('Enter')
  assert.equal(await page.locator('.rg-editing').count(), 0)
  const n = await page.evaluate(() => grid.rowCount)
  assert.ok(n > 0 && n < 100000); assert.equal(await val(n - 1, 'status'), '取消')
})
await test('insert and remove rows from the context menu, and undo', async () => {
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
await test('React: creates only one grid in StrictMode, and keeps the selection when props change', async () => {
  await page.goto(base + '/react.html'); await page.waitForSelector('.rg-cell'); await settle()
  assert.equal(await page.locator('.rg-scroll').count(), 1)
  assert.equal(await page.evaluate(() => window.api.rowCount), 2)
  await page.locator('.rg-cell').first().click(); await page.keyboard.type('Z'); await press('Enter')
  assert.equal(await page.evaluate(() => window.api.getValue(0, 'a')), 'Z')
  assert.equal(await page.locator('#n').textContent(), '1')
  assert.deepEqual(await page.evaluate(() => window.api.getSelection()[0].top), 1)
})
await test('checkboxes and choices', async () => {
  const before = await val(1, 'paid')
  await page.mouse.click(...await at(1, 7)); assert.equal(await val(1, 'paid'), !before)
  await press('Space'); assert.equal(await val(1, 'paid'), before)
  await pick(0, 6); await press('Enter'); await page.screenshot({ path: 'test/shots/select.png' })
  await page.locator('.rg-options .rg-item', { hasText: '請求済' }).click(); await settle()
  assert.equal(await val(0, 'status'), '請求済')
  await page.keyboard.type('見'); await press('Enter')
  assert.equal(await val(0, 'status'), '見積')
})
await test('marks invalid values, and validate finds them', async () => {
  await setClip('abc\n-5'); await pick(0, 3); await press('Control+v')
  assert.equal(await page.locator('.rg-invalid').count(), 2)
  assert.deepEqual((await page.evaluate(() => grid.validate())).map((e) => [e.row, e.key, e.message]), [[0, 'qty', '入力値が正しくありません'], [1, 'qty', '数量は1以上にしてください']])
})
await test('resize columns, and display on a narrow screen', async () => {
  const [x, y] = await at(0, 2)
  await dragTo([x + 85, y - 28], [x + 145, y - 28])
  assert.equal(Math.round((await page.locator('.rg-colname', { hasText: '品名' }).boundingBox()).width), 230)
  await page.setViewportSize({ width: 390, height: 800 }); await settle()
  await page.screenshot({ path: 'test/shots/phone.png' })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1200, height: 820 })
})
await test('1,000,000 rows: reaches the end without growing the DOM', async () => {
  await page.selectOption('#rows', '1000000'); await settle()
  await page.evaluate(() => grid.focus()); await press('Control+End')
  assert.ok(await page.locator('.rg-rownum', { hasText: '1000000' }).isVisible())
  await press('Control+Home', 'PageDown')
  assert.ok(await page.locator('#grid *').count() < 1500)
  const t = await page.evaluate(async () => {
    const out = {}
    const time = (name, fn) => { const s = performance.now(); fn(); out[name] = Math.round(performance.now() - s) }
    time('sort', () => grid.setSort({ key: 'customer', order: 'asc' }))
    grid.setSort(null)
    const el = document.querySelector('.rg-scroll')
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
  console.log('     1,000,000 rows', t)
})
const merges = () => page.evaluate(() => grid.getMerges().map((m) => [m.top, m.left, m.bottom, m.right]))
const own = [[11, 8, 13, 8]] // merge that the demo starts with
await test('merge: merge, select, move, unmerge, undo', async () => {
  const top = await val(1, 'product')
  await dragTo(await at(1, 2), await at(3, 3)); await press('Control+m')
  assert.deepEqual(await merges(), [...own, [1, 2, 3, 3]])
  assert.deepEqual([await val(1, 'product'), await val(2, 'product'), await val(3, 'qty')], [top, null, null])
  const box = await page.locator('.rg-pane-main .rg-cell', { hasText: top }).first().boundingBox()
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
await test('merge: copy and paste keeps merges, also from an HTML table', async () => {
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
await test('merge: follows inserted and removed rows, and repeats when filling', async () => {
  await page.evaluate(() => { grid.merge({ top: 3, left: 2, bottom: 5, right: 2 }); grid.insertRows(4) })
  assert.deepEqual((await merges()).at(-1), [3, 2, 6, 2])
  const v = await val(3, 'product')
  await page.evaluate(() => grid.removeRows(3)); assert.deepEqual((await merges()).at(-1), [3, 2, 5, 2]); assert.equal(await val(3, 'product'), v)
  await page.evaluate(() => { grid.undo(); grid.undo(); grid.undo() }); assert.deepEqual(await merges(), own)
  await pick(0, 2, 1, 2); await press('Control+m')
  const h = await page.locator('.rg-pane-main .rg-handle').boundingBox()
  await dragTo([h.x + 4, h.y + 4], await at(5, 2))
  assert.deepEqual(await merges(), [...own, [0, 2, 1, 2], [2, 2, 3, 2], [4, 2, 5, 2]]); assert.equal(await val(4, 'product'), await val(0, 'product'))
  await page.evaluate(() => grid.setSort({ key: 'qty', order: 'asc' })); assert.equal(await page.evaluate(() => grid.toggleMerge()), false)
  await page.evaluate(() => grid.setSort(null)); assert.equal((await merges()).length, 4)
})
await test('merge: the rest is shown even when the top left is out of view', async () => {
  await page.evaluate(() => grid.merge({ top: 0, left: 2, bottom: 400, right: 2 }))
  await pick(200, 4); await page.evaluate(() => { document.querySelector('.rg-scroll').scrollTop = 28 * 150 }); await settle(); await settle()
  const id = await page.evaluate(() => { const b = document.querySelector('.rg-view').getBoundingClientRect(); return document.elementFromPoint(b.x + 400, b.y + 200).offsetHeight })
  assert.equal(id, 401 * 28)
})
const order = () => page.evaluate(() => grid.getColumnState().order.slice(0, 5).join())
const openMenu = async (title) => { const h = page.locator('.rg-colname', { hasText: title }); await h.hover(); await h.locator('.rg-menu').click() }
await test('columns: move by dragging the header, and undo', async () => {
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
await test('columns: keys skip hidden columns, and the column state can be saved and restored', async () => {
  await openMenu('品名'); await page.getByText('この列を隠す').click(); await settle()
  assert.equal(await page.locator('.rg-colname', { hasText: '品名' }).count(), 0)
  await pick(0, 1); await press('ArrowRight'); assert.deepEqual(await sel(), [0, 3, 0, 3])
  await press('ArrowLeft', 'Tab'); assert.deepEqual(await sel(), [0, 3, 0, 3])
  assert.ok(!(await page.evaluate(() => { grid.setData(grid.getData().slice(0, 3)); return grid.toCsv() })).includes('品名'))
  const saved = await page.evaluate(() => JSON.stringify(grid.getColumnState()))
  await openMenu('得意先'); await page.screenshot({ path: 'test/shots/colmenu.png' }); await page.getByText('隠した列をすべて表示').click(); await settle()
  assert.equal(await page.locator('.rg-colname', { hasText: '品名' }).count(), 1)
  await page.evaluate((s) => grid.setColumnState(JSON.parse(s)), saved); assert.equal(await page.evaluate(() => grid.getColumnState().hidden[0]), 'product')
  await openMenu('得意先'); await page.getByText('この列まで固定').click(); assert.equal(await page.evaluate(() => grid.getColumnState().fixedCols), 2)
})
await test('search: also finds cells out of view, and Enter goes to the next', async () => {
  await pick(0, 1); await press('Control+f'); await page.keyboard.type('a0099998')
  await page.waitForFunction(() => document.querySelector('.rg-find span').textContent === '1')
  await press('Enter'); assert.deepEqual(await sel(), [99997, 0, 99997, 0]); assert.equal(await page.locator('.rg-match').count(), 1)
  assert.equal(await page.locator('.rg-find span').textContent(), '1 / 1')
  await page.fill('.rg-find input', '軸受'); await page.waitForTimeout(300); await press('Enter', 'Enter'); await page.screenshot({ path: 'test/shots/find.png' })
  await press('Escape'); assert.equal(await page.locator('.rg-match').count(), 0); assert.equal(await page.locator('.rg-focus').count(), 1)
})
await test('totals follow edits and filters, and a group header selects its columns', async () => {
  const total = () => page.locator('.rg-pane-foot .rg-total').evaluateAll((e) => e.map((x) => x.textContent).filter(Boolean))
  const want = () => page.evaluate(() => { let s = 0; for (let r = 0; r < grid.rowCount; r++) s += grid.getValue(r, 'qty') ?? 0; return s.toLocaleString('ja-JP') })
  assert.equal((await total())[0], await want())
  await pick(0, 3); await page.keyboard.type('5000'); await press('Enter'); assert.equal((await total())[0], await want())
  await page.evaluate(() => grid.setFilter('status', { values: ['取消'] })); await settle(); assert.equal((await total())[0], await want())
  await page.locator('.rg-group', { hasText: '進行' }).click(); assert.deepEqual((await sel()).filter((_, i) => i % 2), [5, 7])
  await press('Control+End'); const f = await page.locator('.rg-pane-foot').first().boundingBox(); const a = await page.locator('.rg-pane-main .rg-active').boundingBox()
  assert.ok(a.y + a.height <= f.y + 1)
})
await test('calendar, suggestions with free text, sorting by several columns', async () => {
  await page.evaluate(() => grid.setValue(0, 'due', '2027-01-05')); await pick(0, 5); await press('Enter'); await page.screenshot({ path: 'test/shots/calendar.png' })
  await page.locator('.rg-day[aria-label="2027-01-20"]').click(); await settle(); assert.equal(await val(0, 'due'), '2027-01-20')
  await press('F2', 'ArrowDown', 'Enter'); assert.equal(await val(0, 'due'), '2027-01-21')
  await pick(0, 2); await page.keyboard.type('軸受'); await press('Enter'); assert.equal(await val(0, 'product'), '軸受')
  await pick(0, 2); await page.keyboard.type('軸受'); await press('ArrowDown', 'Enter'); assert.equal(await val(0, 'product'), '軸受 6204')
  await page.evaluate(() => grid.setSort({ key: 'status', order: 'asc' })); await settle()
  await openMenu('数量'); await page.getByText('次の条件に降順を追加').click(); await settle()
  assert.ok(await page.evaluate(() => { const v = (r, k) => grid.getValue(r, k); for (let r = 1; r < 500; r++) if (v(r, 'status') === v(r - 1, 'status') && v(r, 'qty') > v(r - 1, 'qty')) return false; return true }))
})
const titles = () => page.locator('.rg-colname').evaluateAll((all) => all.map((e) => [e.getBoundingClientRect().x, e.textContent]).sort((a, b) => a[0] - b[0]).map((e) => e[1])) // reuse changes the order in the DOM
await test('add and remove columns: insert, rename, type and remove from the context menu, and undo it all', async () => {
  const before = await page.evaluate(() => JSON.stringify([grid.getData().slice(0, 20).map((r) => Object.entries(r).sort()), grid.getColumns(), grid.getMerges()]))
  await page.mouse.click(...await at(0, 2), { button: 'right' }); await page.screenshot({ path: 'test/shots/menu.png' })
  await page.mouse.click(...await at(0, 0)); // clear the initial selection
  await page.mouse.click(...await at(0, 3), { button: 'right' }); await page.getByText('左に列を挿入').click(); await settle()
  assert.equal((await titles())[3], '新しい列1'); assert.deepEqual(await merges(), [[11, 9, 13, 9]])
  await page.locator('.rg-colname', { hasText: '新しい列1' }).dblclick(); await page.waitForTimeout(50); await page.keyboard.type('等級'); await page.screenshot({ path: 'test/shots/rename.png' }); await press('Enter')
  assert.equal((await titles())[3], '等級')
  await pick(0, 3); await page.keyboard.type('A級'); await press('Enter'); assert.equal(await page.evaluate(() => grid.getData()[0].column1), 'A級')
  await page.locator('.rg-colname', { hasText: '品名' }).click({ button: 'right' }); assert.equal(await page.getByText('行を削除').count(), 0)
  await page.getByText('列を削除').click(); await settle()
  assert.equal(await page.evaluate(() => 'product' in grid.getData()[0]), false); assert.deepEqual((await titles()).slice(0, 3), ['受注番号', '得意先', '等級'])
  await press('Control+z', 'Control+z', 'Control+z', 'Control+z')
  assert.equal(await page.evaluate(() => JSON.stringify([grid.getData().slice(0, 20).map((r) => Object.entries(r).sort()), grid.getColumns(), grid.getMerges()])), before)
  await press('Control+y', 'Control+y', 'Control+y', 'Control+y'); assert.equal((await titles())[2], '等級'); assert.equal(await page.evaluate(() => grid.getData()[0].column1), 'A級')
})
await test('add and remove columns: read-only columns cannot be removed from the screen, and Ctrl+- and Ctrl++ work only on whole columns', async () => {
  await page.mouse.click(...await at(0, 0)); await page.mouse.click(...await at(0, 0), { button: 'right' })
  assert.ok(await page.getByText('列を削除').isDisabled()); await press('Escape')
  await page.locator('.rg-colname', { hasText: '状態' }).click(); await press('Control+-'); assert.ok(!(await titles()).includes('状態'))
  await press('Control+z'); assert.ok((await titles()).includes('状態'))
  await page.locator('.rg-colname', { hasText: '状態' }).click(); await press('Control++'); assert.ok((await titles()).includes('新しい列1'))
  await page.locator('.rg-rownum').nth(1).click(); await press('Control+-'); assert.equal(await page.evaluate(() => grid.rowCount), 99999)
})
await test('add and remove columns: removing a filtered column clears its filter, and merged values stay', async () => {
  await page.evaluate(() => { grid.setFilter('status', { values: ['取消'] }); grid.removeColumns(6) }); assert.equal(await page.evaluate(() => grid.rowCount), 100000)
  const v = await val(0, 'customer')
  await page.evaluate(() => { grid.merge({ top: 0, left: 1, bottom: 1, right: 2 }); grid.removeColumns(1) })
  assert.equal(await val(0, 'product'), v); assert.deepEqual((await merges()).at(-1), [0, 1, 1, 1])
})
await test('add and remove columns: with array data, positions shift and A, B, C are assigned again', async () => {
  await page.evaluate(async () => {
    const { Grid } = await import('./index.js'); grid.destroy()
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
/** Creates a grid with the given options in place of the demo. Events are recorded in log */
const mount = async (fn) => {
  await page.evaluate(async (code) => {
    const { Grid } = await import('./index.js'); grid.destroy(); window.log = []
    window.grid = new Grid(document.getElementById('grid'), (0, eval)(`(${code})`)())
    for (const n of ['change', 'invalid', 'rowsChange', 'select', 'sort', 'filter', 'history', 'editStart', 'editEnd', 'cellClick', 'cellDoubleClick', 'headerClick', 'copy', 'paste', 'formatChange', 'focus', 'blur']) grid.on(n, (...a) => log.push([n, ...a]))
  }, String(fn)); await settle()
}
const names = () => page.evaluate(() => { const n = log.map((l) => l[0]); log.length = 0; return n.join() })
const run = (fn) => page.evaluate(fn)
await test('API: default values and initialState', async () => {
  await mount(() => ({ initialRows: 3, columns: [{ key: 'a', defaultValue: 'x' }, { key: 'b', type: 'numeric', defaultValue: () => 7 }, { key: 'c' }], initialState: { columns: { hidden: ['c'], order: ['b', 'a', 'c'] }, sort: [{ key: 'b', order: 'desc' }], selection: { top: 1, left: 0, bottom: 1, right: 0 } } }))
  assert.deepEqual(await run(() => [grid.getData(), grid.getColumnState().order, grid.getSort(), grid.getSelection(), grid.canUndo, grid.isDirty]),
    [Array(3).fill({ a: 'x', b: 7, c: null }), ['b', 'a', 'c'], [{ key: 'b', order: 'desc' }], [{ top: 1, left: 0, bottom: 1, right: 0 }], false, false])
  await run(() => grid.insertRows(0)); assert.deepEqual(await run(() => grid.getRow(0)), { a: 'x', b: 7, c: null })
  const saved = await run(() => JSON.stringify(grid.getState())); await run((s) => grid.setSort(null))
  assert.deepEqual(await page.evaluate((s) => { grid.setState(JSON.parse(s)); return grid.getSort() }, saved), [{ key: 'b', order: 'desc' }])
})
await test('API: events fire in order, and unsubscribing and once work', async () => {
  await mount(() => ({ data: [{ a: 1, b: 'p' }, { a: 2, b: 'q' }], columns: [{ key: 'a', type: 'numeric', width: 110 }, { key: 'b', width: 140 }] }))
  await page.mouse.click(...await at(0, 0)); assert.equal(await names(), 'select,focus,cellClick')
  await page.keyboard.type('5'); await press('Enter'); assert.equal(await names(), 'editStart,history,change,editEnd,select')
  await press('F2', 'Escape'); assert.equal(await names(), 'editStart,editEnd')
  await page.keyboard.type('z'); await press('Enter'); assert.equal(await names(), 'editStart,history,change,invalid,editEnd')
  await press('Control+c'); assert.equal(await names(), 'copy')
  await press('Control+z'); assert.equal(await names(), 'change,history')
  await page.locator('.rg-colname').first().click(); assert.equal(await names(), 'select,headerClick')
  await run(() => grid.setSort({ key: 'a', order: 'asc' })); assert.equal(await names(), 'sort')
  assert.deepEqual(await run(() => { const got = []; grid.once('change', () => got.push('once')); const off = grid.on('change', () => got.push('on')); grid.setValue(0, 'a', 8); off(); grid.setValue(0, 'a', 9); return got }), ['once', 'on'])
})
await test('API: get values, set ranges, changes, batch', async () => {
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
await test('API: before events can cancel and rewrite, and allowInvalid: false refuses invalid input', async () => {
  await mount(() => ({
    data: [{ a: 1, b: 'x' }, { a: 2, b: 'y' }], columns: [{ key: 'a', type: 'numeric', width: 110 }, { key: 'b', width: 140 }], allowInvalid: false,
    beforeEdit: (c) => c.row !== 1, beforeRowsRemove: () => false, beforeColumnsRemove: () => false, beforeCopy: (d) => d.map((r) => r.map((v) => `<${v}>`)), beforePaste: (d) => d.map((r) => r.map((v) => v.toUpperCase())),
  }))
  await pick(0, 0); await page.keyboard.type('abc'); await press('Enter'); assert.equal(await val(0, 'a'), 1); assert.ok((await names()).includes('invalid'))
  await pick(1, 1); await page.keyboard.type('q'); await press('Enter'); assert.equal(await val(1, 'b'), 'y')
  await pick(0, 1); await press('Control+c'); assert.equal(await clip(), '<x>'); await press('Control+v'); assert.equal(await val(0, 'b'), '<X>')
  assert.deepEqual(await run(() => { grid.removeRows(0); grid.removeColumns(0); return [grid.rowCount, grid.colCount] }), [2, 2])
})
await test('API: custom editor, errors in listeners, updateOptions with only functions', async () => {
  await mount(() => ({ data: [{ a: 1 }, { a: 2 }], columns: [{ key: 'a', type: 'numeric', width: 110, editor: (host, ctx) => { const i = document.createElement('input'); i.type = 'range'; i.value = ctx.value; const b = document.createElement('button'); b.id = 'ok'; b.textContent = 'OK'; b.onclick = () => ctx.commit(42); host.append(i, b); i.focus(); return () => (window.cleaned = true) } }, { key: 'b' }] }))
  await pick(0, 0); await press('Enter'); assert.equal(await run(() => grid.isEditing), true)
  await page.click('#ok'); await settle(); assert.deepEqual([await val(0, 'a'), await run(() => window.cleaned), await run(() => grid.isEditing)], [42, true, false])
  await page.mouse.dblclick(...await at(1, 0)); await press('Escape'); assert.deepEqual([await val(1, 'a'), await run(() => grid.isEditing)], [2, false])
  assert.equal(await run(() => { window.reportError = () => (window.reported = true); grid.on('change', () => { throw new Error('x') }); grid.setValue(1, 'a', 3); return window.reported && log.some((l) => l[0] === 'change') }), true)
  await pick(0, 1); await page.keyboard.type('途中'); await run(() => grid.updateOptions({ onChange: () => {} }))
  assert.equal(await page.locator('.rg-input').inputValue(), '途中')
  await run(() => grid.undo()); await settle(); assert.deepEqual(await run(() => [grid.canRedo, grid.getValue(0, 'b') ?? null]), [true, null])
})
const cellAt = async (r, c) => { const [x, y] = await at(r, c); return page.evaluateHandle(([x, y]) => document.elementsFromPoint(x, y).find((e) => e.closest('.rg-cell'))?.closest('.rg-cell'), [x, y]) }
const styleOf = async (r, c, k) => (await cellAt(r, c)).evaluate((e, k) => getComputedStyle(e)[k], k)
await test('formats: set by menu and keys, and follow sorting and pasting', async () => {
  await pick(0, 2, 1, 3); await press('Control+b'); assert.equal(await styleOf(1, 3, 'fontWeight'), '700')
  await page.mouse.click(...await at(0, 2), { button: 'right' }); await page.locator('.rg-popup').getByText('背景の色').click(); await page.locator('.rg-color[aria-label="背景の色 黄"]').click(); await settle()
  assert.equal(await styleOf(0, 2, 'backgroundColor'), 'rgb(255, 241, 168)')
  await page.mouse.click(...await at(0, 2), { button: 'right' }); await page.locator('.rg-popup').getByText('罫線').click(); await page.screenshot({ path: 'test/shots/format.png' }); await page.locator('.rg-popup').getByText('外枠').click(); await settle()
  assert.equal(await styleOf(0, 2, 'borderTopWidth'), '2px'); assert.notEqual(await styleOf(0, 2, 'borderBottomWidth'), '2px')
  await press('Control+c'); await pick(4, 2); await press('Control+v'); assert.equal(await styleOf(5, 3, 'fontWeight'), '700')
  await press('Control+z'); assert.notEqual(await styleOf(5, 3, 'fontWeight'), '700'); assert.notEqual(await val(4, 'product'), await val(0, 'product'))
  const saved = await page.evaluate(() => JSON.stringify(grid.getFormats())); assert.equal(JSON.parse(saved).length, 4)
  await page.evaluate(() => { grid.setSort({ key: 'id', order: 'desc' }); grid.insertRows(0); grid.setSort(null) }); assert.equal(await page.evaluate(() => JSON.stringify(grid.getFormats())), saved)
  await pick(0, 2, 1, 3); await press('Control+b'); assert.notEqual(await styleOf(1, 3, 'fontWeight'), '700')
  await page.evaluate(() => grid.setFormat({ readOnly: true }, { top: 0, left: 2, bottom: 0, right: 2 })); await pick(0, 2); await page.keyboard.type('q'); await press('Enter'); assert.notEqual(await val(0, 'product'), 'q')
})
await test('font size: change by menu and setFormat, with matching row height and editor, and undo', async () => {
  const size = () => styleOf(0, 2, 'fontSize'); const height = async (r) => (await cellAt(r, 2)).evaluate((e) => e.offsetHeight)
  await pick(0, 2); await page.mouse.click(...await at(0, 2), { button: 'right' }); await page.locator('.rg-popup .rg-item', { hasText: '文字サイズ' }).click()
  assert.equal(await page.locator('.rg-popup .rg-sub:visible .rg-checked').textContent(), '11'); await page.screenshot({ path: 'test/shots/font-size-menu.png' })
  await page.locator('.rg-popup .rg-sub:visible .rg-item', { hasText: '24' }).click(); await settle()
  assert.deepEqual(await run(() => grid.getFormat(0, 'product')), { fontSize: 24 }); assert.ok(Math.abs(parseFloat(await size()) - 13 * 24 / 11) < 0.1); const tall = await height(0); assert.ok(tall > 40 && tall < 50, String(tall))
  await press('F2'); assert.equal(await page.locator('.rg-input').evaluate((e) => getComputedStyle(e).fontSize), await size()); await page.screenshot({ path: 'test/shots/font-size.png' }); await press('Escape')
  await press('Control+z'); assert.deepEqual([await size(), await height(0)], ['13px', 28]); await press('Control+y'); assert.equal(await height(0), tall)
  await run(() => grid.setRowHeight(0, 30)); await settle(); assert.equal(await height(0), 30); await run(() => grid.setRowHeight(0, null)); await settle(); assert.equal(await height(0), tall)
  // Vertically merged cells do not make rows taller, and small text does not make them lower than the default
  await run(() => { grid.setFormat({ fontSize: undefined }, { top: 0, left: 2, bottom: 0, right: 2 }); grid.merge({ top: 0, left: 2, bottom: 2, right: 2 }); grid.setFormat({ fontSize: 24 }, { top: 0, left: 2, bottom: 0, right: 2 }); grid.setFormat({ fontSize: 8 }, { top: 4, left: 2, bottom: 4, right: 2 }) }); await settle()
  assert.deepEqual([await height(0), await height(4)], [84, 28])
  await run(() => { grid.updateOptions({ allowFormat: false }) }); await page.mouse.click(...await at(4, 2), { button: 'right' }); assert.equal(await page.locator('.rg-popup .rg-item', { hasText: '文字サイズ' }).count(), 0)
})
await test('font size: hidden columns and sorting, fitting column widths, cells option with autoRowHeight', async () => {
  const rows = () => run(() => [0, 1].map((r) => grid.getCellRect(r, 'a').height))
  await mount(() => ({ data: [{ a: 'wide text', b: 1 }, { a: 'x', b: 2 }], columns: [{ key: 'a', width: 110 }, { key: 'b', type: 'numeric' }], formats: [{ sourceRow: 0, key: 'b', format: { fontSize: 22 } }] }))
  const [tall, low] = await rows(); assert.ok(tall > 38, String(tall)); assert.equal(low, 28)
  await run(() => grid.setSort({ key: 'b', order: 'desc' })); await settle(); assert.deepEqual(await rows(), [28, tall]); await run(() => grid.setSort(null))
  await run(() => grid.hideColumns(['b'])); await settle(); assert.deepEqual(await rows(), [28, 28])
  const fit = () => run(() => { grid.fitColumns(['a']); return grid.getCellRect(0, 'a').width }); const before = await fit()
  await run(() => grid.setFormat({ fontSize: 33 }, { top: 0, left: 0, bottom: 0, right: 0 })); assert.ok(await fit() > before * 1.5)
  await mount(() => ({ autoRowHeight: true, data: [{ a: 'x' }, { a: 'x' }, { a: 'word '.repeat(6) }], columns: [{ key: 'a', width: 110, wrap: true }], cells: ({ row }) => (row === 0 ? { format: { fontSize: 22 } } : undefined) }))
  assert.deepEqual(await rows(), [tall, 28]); const wrapped = () => run(() => grid.getCellRect(2, 'a').height); const small = await wrapped()
  await run(() => grid.setFormat({ fontSize: 22 }, { top: 2, left: 0, bottom: 2, right: 0 })); await settle(); assert.ok(await wrapped() > small * 1.8); await run(() => grid.undo()); await settle(); assert.equal(await wrapped(), small)
})
await test('comments: add, show on hover, remove, undo', async () => {
  await pick(1, 2); await press('Control+Alt+m'); await page.waitForTimeout(30); await page.keyboard.type('memo 1'); await press('Control+Enter')
  assert.equal(await page.locator('.rg-commented').count(), 1); assert.equal(await page.evaluate(() => grid.getFormat(1, 'product').comment), 'memo 1')
  await page.mouse.move(...await at(1, 2)); await settle(); assert.equal(await page.locator('.rg-tip').textContent(), 'memo 1'); await page.screenshot({ path: 'test/shots/comment.png' })
  await page.mouse.move(...await at(5, 2)); assert.equal(await page.locator('.rg-tip').count(), 0)
  await page.mouse.click(...await at(1, 2), { button: 'right' }); await page.getByText('コメントを削除').click(); await settle(); assert.equal(await page.locator('.rg-commented').count(), 0)
  await press('Control+z'); assert.equal(await page.locator('.rg-commented').count(), 1)
})
await test('types: multiple choice, link, password, time, choices with labels', async () => {
  await mount(() => ({
    data: [{ m: ['a'], l: 'https://example.com', p: 'secret', t: '09:00', s: 1 }, { m: null, l: 'javascript:alert(1)', p: null, t: null, s: null }],
    columns: [{ key: 'm', type: 'multiselect', options: ['a', 'b', 'c'], width: 110 }, { key: 'l', type: 'link', width: 140 }, { key: 'p', type: 'password', width: 170 }, { key: 't', type: 'time', width: 100, placeholder: '未定' }, { key: 's', type: 'select', options: [{ value: 1, label: '東京' }, { value: 2, label: '大阪' }], width: 110, required: true }],
  }))
  await pick(0, 0); await press('Enter'); await page.waitForTimeout(30); await page.screenshot({ path: 'test/shots/multi.png' })
  await page.locator('.rg-checks label', { hasText: 'c' }).click(); await page.mouse.click(...await at(1, 3)); await settle(); assert.deepEqual(await val(0, 'm'), ['a', 'c'])
  await press('Control+z'); assert.deepEqual(await val(0, 'm'), ['a'])
  assert.equal(await page.locator('.rg-cell a').count(), 1); assert.equal(await page.locator('.rg-placeholder').textContent(), '未定')
  await pick(0, 2, 0, 4); await press('Control+c'); assert.equal(await clip(), '\t09:00\t東京')
  await pick(1, 3); await page.keyboard.type('99'); await press('Tab'); assert.equal(await val(1, 't'), '99'); await press('ArrowLeft'); await page.keyboard.type('9:30'); await press('Tab'); assert.equal(await val(1, 't'), '09:30')
  assert.equal(await page.locator('.rg-invalid').count(), 2); await press('Enter'); await page.locator('.rg-options .rg-item', { hasText: '大阪' }).click(); await settle(); assert.equal(await val(1, 's'), 2)
})
await test('loads choices asynchronously and discards old results', async () => {
  await mount(() => ({ data: [{ a: null }], columns: [{ key: 'a', type: 'select', width: 110, options: (q) => { (window.asked ??= []).push(q); return new Promise((r) => setTimeout(() => r([q + '1', q + '2']), q === '' ? 300 : 50)) } }] }))
  await pick(0, 0); await press('F2'); assert.equal(await page.locator('.rg-wait').count(), 1); await page.waitForTimeout(20)
  await page.keyboard.type('xy'); await page.waitForTimeout(450)
  assert.deepEqual(await page.locator('.rg-options .rg-item').allTextContents(), ['xy1', 'xy2']); assert.deepEqual(await run(() => asked), ['', 'xy'])
  await press('ArrowDown', 'Enter'); assert.equal(await val(0, 'a'), 'xy2')
})
await test('filter by condition, and customize the menu', async () => {
  await openMenu('単価'); await page.selectOption('.rg-popup select', 'gte'); await page.locator('.rg-popup input[type=text]').first().fill('4,000'); await page.screenshot({ path: 'test/shots/condition.png' }); await press('Enter')
  assert.ok(await run(() => grid.rowCount > 0 && grid.getColumnValues('price').every((v) => v >= 4000)))
  assert.deepEqual(await run(() => grid.getFilters()), [['price', { conditions: [{ op: 'gte', value: '4,000' }] }]])
  await openMenu('単価'); assert.equal(await page.locator('.rg-popup select').inputValue(), 'gte'); await page.getByText('絞り込みを解除').click(); assert.equal(await run(() => grid.rowCount), 100000)
  await run(() => grid.updateOptions({ contextMenu: (items) => [{ label: '独自の項目', run: () => (window.hit = 1) }, null, ...items.filter((i) => i?.id === 'copy')] }))
  await page.mouse.click(...await at(9, 2), { button: 'right' }); assert.equal(await page.locator('.rg-popup .rg-item').count(), 2); await page.getByText('独自の項目').click(); assert.equal(await run(() => hit), 1)
})
await test('keys: enter in all cells, select rows and columns, menu', async () => {
  await pick(0, 8, 2, 8); await page.keyboard.type('all'); await press('Control+Enter'); assert.deepEqual([await val(0, 'note'), await val(2, 'note')], ['all', 'all']); assert.deepEqual(await sel(), [0, 8, 2, 8])
  await press('Shift+Space'); assert.deepEqual(await sel(), [0, 0, 2, 8]); await pick(0, 3); await press('Control+Space'); assert.deepEqual(await sel(), [0, 3, 99999, 3])
  await pick(0, 3); await press('Shift+F10'); assert.equal(await page.locator('.rg-popup').count(), 1); await press('Escape'); await press('Alt+Shift+ArrowDown'); assert.equal(await page.locator('.rg-filter').count(), 1); await press('Escape')
  await run(() => grid.updateOptions({ beforeKeyDown: (e) => e.key !== 'Delete' })); const v = await val(0, 'qty'); await press('Delete'); assert.equal(await val(0, 'qty'), v)
})
/** Coordinates of the center of a row header. side is the distance from the left in px, for choosing the checkbox */
const rowHead = async (r, side) => { const [, y] = await at(r, 0); const b = await page.locator('.rg-pane-origin').boundingBox(); return [b.x + (side ?? b.width - 14), y] }
const small = () => mount(() => ({
  data: Array.from({ length: 8 }, (_, i) => ({ a: `a${i}`, b: i, c: `c${i}` })),
  columns: [{ key: 'a', width: 110 }, { key: 'b', type: 'numeric', width: 140 }, { key: 'c', width: 170 }], rowCheck: true,
}))
const colA = () => run(() => grid.getData().map((r) => r.a).join(''))
await test('rows: move by dragging the header, with formats following, and undo', async () => {
  await small(); await run(() => { window.moves = []; grid.on('rowsMove', (m) => moves.push(m)); grid.setFormat({ bold: true }, { top: 1, left: 0, bottom: 1, right: 0 }) })
  await page.mouse.click(...await rowHead(1)); await page.keyboard.down('Shift'); await page.mouse.click(...await rowHead(2)); await page.keyboard.up('Shift'); await settle(); assert.deepEqual(await sel(), [1, 0, 2, 2])
  const [x, y] = await rowHead(1); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 28 * 4 + 6, { steps: 5 }); await settle(); await page.screenshot({ path: 'test/shots/rowmove.png' }); await page.mouse.up(); await settle()
  assert.equal(await colA(), 'a0a3a4a5a1a2a6a7'); assert.deepEqual(await sel(), [4, 0, 5, 2]); assert.deepEqual(await run(() => moves), [{ from: 1, count: 2, to: 4, source: 'move' }]); assert.equal(await run(() => grid.getFormat(4, 'a').bold), true)
  await press('Control+z'); assert.equal(await colA(), 'a0a1a2a3a4a5a6a7'); await press('Control+y'); assert.equal(await colA(), 'a0a3a4a5a1a2a6a7')
  await run(() => grid.merge({ top: 0, left: 0, bottom: 1, right: 0 })); assert.equal(await run(() => grid.moveRows(3, 1, 1)), false); assert.equal(await run(() => grid.moveRows(0, 2, 4)), true); assert.deepEqual(await merges(), [[2, 0, 3, 0]])
  await run(() => grid.setSort({ key: 'b', order: 'desc' })); assert.equal(await run(() => grid.moveRows(0, 1, 3)), false); await press('Control+z'); await run(() => grid.setSort(null)); assert.deepEqual(await merges(), [[0, 0, 1, 0]])
})
await test('rows: arrow keys skip hidden rows, a mark appears between the numbers, and they can be shown again', async () => {
  await small(); await page.mouse.click(...await rowHead(2)); await page.keyboard.down('Shift'); await page.mouse.click(...await rowHead(3)); await page.keyboard.up('Shift')
  await page.mouse.click(...await rowHead(2), { button: 'right' }); await page.getByText('行を隠す').click(); await settle()
  assert.deepEqual(await run(() => grid.getHiddenRows()), [2, 3]); assert.equal(await page.locator('.rg-pane-main .rg-cell').count(), 18); assert.equal(await page.locator('.rg-rowgap').textContent(), '2')
  await pick(1, 0); await press('ArrowDown'); assert.deepEqual(await sel(), [4, 0, 4, 0]); await press('ArrowUp'); assert.deepEqual(await sel(), [1, 0, 1, 0]); await press('Enter', 'Enter'); assert.deepEqual(await sel(), [4, 0, 4, 0])
  await page.mouse.click(...await rowHead(1)); await page.mouse.click(...await rowHead(1), { button: 'right' }); await page.getByText('隠した行をすべて表示').click(); await settle(); assert.equal(await page.locator('.rg-pane-main .rg-cell').count(), 24)
})
await test('rows: check rows, and keep the checks after sorting', async () => {
  await small(); await run(() => { window.checks = []; grid.on('checkedRowsChange', (c) => checks.push(c)) })
  await page.mouse.click(...await rowHead(1, 28)); await page.keyboard.down('Shift'); await page.mouse.click(...await rowHead(3, 28)); await page.keyboard.up('Shift'); await settle()
  assert.deepEqual(await run(() => checks.at(-1)), [1, 2, 3]); assert.equal(await page.locator('.rg-pane-origin .rg-part').count(), 1); await page.screenshot({ path: 'test/shots/check.png' })
  await run(() => { grid.setSort({ key: 'b', order: 'desc' }); grid.removeRows(0) }); assert.deepEqual(await run(() => grid.getCheckedRows().map((r) => r.data.a)), ['a1', 'a2', 'a3'])
  const o = await page.locator('.rg-pane-origin .rg-check').boundingBox(); await page.mouse.click(o.x + 5, o.y + 5); await settle(); assert.equal(await run(() => grid.getCheckedRows().length), 7); await page.mouse.click(o.x + 5, o.y + 5); assert.equal(await run(() => grid.getCheckedRows().length), 0)
  await page.mouse.click(...await rowHead(0)); await press('Space'); assert.equal(await run(() => grid.getCheckedRows().length), 1)
})
await test('rows: heights fit wrapped text and line breaks, and scrolling back up does not jump', async () => {
  await mount(() => ({ autoRowHeight: true, data: Array.from({ length: 5000 }, (_, i) => ({ a: i, b: i % 3 ? 'x' : 'long text '.repeat(12) })), columns: [{ key: 'a', width: 110 }, { key: 'b', wrap: true, width: 140 }] }))
  const h = () => page.evaluate(() => { const row = (n) => [...document.querySelectorAll('.rg-rownum')].find((e) => e.textContent === String(n)); return [row(1).offsetHeight, row(2).offsetHeight] })
  const [big, line] = await h(); assert.ok(big > 100, String(big)); assert.equal(line, 28)
  await run(() => grid.setValue(1, 'b', 'p\nq\nr')); await settle(); assert.ok((await h())[1] > 50); await pick(0, 0); await press('Control+z'); assert.equal((await h())[1], 28)
  await run(() => grid.setColumnWidth('b', 400)); await settle(); assert.ok((await h())[0] < 70)
  await run(() => grid.scrollTo(3000, 0)); await settle()
  const seen = () => page.evaluate(() => { const v = document.querySelector('.rg-pane-rowhead[data-row=main]').getBoundingClientRect(); return Object.fromEntries([...document.querySelectorAll('.rg-pane-rowhead[data-row=main] .rg-rownum')].map((e) => [e.textContent, e.getBoundingClientRect().top - v.top])) })
  await page.mouse.move(...await at(5, 1)); const a = await seen(); await page.mouse.wheel(0, -60); await page.waitForTimeout(250); const b = await seen()
  const k = Object.keys(a).filter((n) => n in b)[4]; assert.ok(Math.abs(b[k] - a[k] - 60) <= 1, `${a[k]} ${b[k]}`)
})
await test('freeze at the bottom and right', async () => {
  await run(() => grid.updateOptions({ fixedRowsBottom: 2, fixedColsEnd: 1, fixedRows: 1 })); await settle(); await page.screenshot({ path: 'test/shots/pinned.png' })
  const last = page.locator('.rg-pane-rowhead[data-row=bottom] .rg-rownum'); assert.deepEqual((await last.allTextContents()).sort(), ['100000', '99999'])
  const cell = await page.locator('.rg-pane-fixed[data-row=bottom][data-col=right] .rg-cell').last().boundingBox(); await page.mouse.click(cell.x + 20, cell.y + 10); await settle(); assert.deepEqual(await sel(), [99999, 8, 99999, 8])
  assert.equal(await page.locator('.rg-pane-fixed[data-row=bottom][data-col=right] .rg-active').count(), 1); await page.keyboard.type('end'); const i = await page.locator('.rg-input').boundingBox(); assert.ok(Math.abs(i.y - cell.y) <= 1); await press('Enter'); assert.equal(await val(99999, 'note'), 'end')
  await run(() => grid.scrollTo(99997, 7)); await settle(); const r = await page.locator('.rg-pane-main .rg-rownum, .rg-pane-rowhead[data-row=main] .rg-rownum').last().boundingBox(); assert.ok(r.y + r.height <= cell.y + 28)
  await pick(50000, 2); await press('ArrowDown'); assert.equal(await page.locator('.rg-pane-main .rg-active').count(), 1)
})
await test('move cells by dragging the frame, and copy with Ctrl', async () => {
  await small(); await pick(0, 0, 1, 1); await run(() => grid.setFormat({ bold: true }))
  const edge = async (r, c) => { const [x, y] = await at(r, c); return [x, y - 12] }
  await dragTo(await edge(0, 0), await edge(4, 0)); assert.deepEqual(await sel(), [4, 0, 5, 1]); assert.equal(await colA(), 'a2a3a0a1a6a7'); assert.equal(await val(5, 'b'), 1); assert.equal(await run(() => grid.getFormat(5, 'b').bold), true); assert.deepEqual(await run(() => grid.getFormat(0, 'a')), {})
  await press('Control+z'); assert.equal(await colA(), 'a0a1a2a3a4a5a6a7'); assert.equal(await run(() => grid.getFormat(0, 'a').bold), true)
  await pick(0, 0); await page.keyboard.down('Control'); await dragTo(await edge(0, 0), await edge(2, 2)); await page.keyboard.up('Control'); assert.deepEqual([await val(0, 'a'), await val(2, 'c')], ['a0', 'a0'])
  await pick(1, 0, 2, 0); const [x, y] = await at(1, 0); await page.mouse.click(x, y - 13); assert.deepEqual(await sel(), [1, 0, 1, 0]); await page.mouse.dblclick(x, y - 13); assert.equal(await run(() => grid.isEditing), true)
})
await test('spare rows, row limit, selection limits, clicking outside', async () => {
  await mount(() => ({ data: [{ a: 1, b: null }], minSpareRows: 2, maxRows: 5, fillHandle: 'vertical', outsideClickDeselects: true }))
  assert.equal(await run(() => grid.rowCount), 3); assert.equal(await run(() => grid.isDirty), false)
  await pick(1, 0); await page.keyboard.type('x'); await press('Enter'); assert.equal(await run(() => grid.rowCount), 4); assert.equal(await run(() => grid.getChanges().added.length), 1)
  await press('Control+z'); assert.equal(await run(() => grid.rowCount), 3)
  await setClip('1\n2\n3\n4\n5\n6'); await pick(1, 0); await press('Control+v'); assert.equal(await run(() => grid.rowCount), 5)
  await page.mouse.click(5, 5); assert.deepEqual(await run(() => grid.getSelection()), [])
  await run(() => grid.updateOptions({ selectionMode: 'single' })); await dragTo(await at(0, 0), await at(2, 1)); assert.deepEqual(await sel(), [2, 1, 2, 1])
  await run(() => { grid.updateOptions({ selectionMode: 'multiple' }); grid.selectRows(1, 2) }); assert.deepEqual(await sel(), [1, 0, 2, 1])
})
await test('Excel: reading back an exported .xlsx restores values, types, formats, merges and frozen panes', async () => {
  await mount(() => ({
    data: [
      { a: '青葉 <&"', n: 1234.5, d: '2026-02-28', t: '09:30', dt: '2026-01-05 18:45', c: true, s: 1, p: 'x', h: 'hidden' },
      { a: '1行目\n2行目', n: -3, d: null, t: null, dt: null, c: false, s: 2, p: null, h: null }, { a: '007', n: null, d: null, t: '1:x', dt: null, c: false, s: null, p: null, h: null },
    ],
    columns: [{ key: 'a', title: '名前', group: '基本', width: 140 }, { key: 'n', title: '金額', group: '基本', type: 'numeric', format: { style: 'currency', currency: 'JPY' } }, { key: 'd', title: '日', type: 'date' }, { key: 't', title: '時刻', type: 'time' }, { key: 'dt', title: '日時', type: 'datetime' }, { key: 'c', title: '済', type: 'checkbox' }, { key: 's', title: '県', type: 'select', options: [{ value: 1, label: '東京' }, { value: 2, label: '大阪' }] }, { key: 'p', title: '秘密', type: 'password' }, { key: 'h', title: '隠し', hidden: true }],
    merges: [{ top: 1, left: 5, bottom: 2, right: 5 }], fixedCols: 1, formats: [{ sourceRow: 0, key: 'a', format: { bold: true, background: '#fff1a8', color: '#d32f2f', border: { bottom: '2px solid #333333' }, align: 'center' } }],
  }))
  const r = await run(async () => {
    const x = await import('./xlsx.js'); const blob = await x.writeXlsx(grid, { sheetName: '一覧/1' }); const [s] = await x.readXlsx(blob); window.x = x; window.sheet = s
    return { s, b64: btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer()))), o: x.sheetToOptions(s, { header: 2 }) }
  })
  await writeFile('test/shots/out.xlsx', Buffer.from(r.b64, 'base64'))
  assert.equal(r.s.name, '一覧 1'); assert.deepEqual([r.s.fixedRows, r.s.fixedCols, r.s.widths[0]], [2, 1, 140])
  assert.deepEqual(r.s.rows.slice(1), [['名前', '金額', null, null, null, null, null, null], ['青葉 <&"', 1234.5, '2026-02-28', '09:30', '2026-01-05 18:45', true, '東京', null], ['1行目\n2行目', -3, null, null, null, false, '大阪', null], ['007', null, null, '1:x', null, false, null, null]])
  assert.deepEqual(r.s.merges.at(-1), { top: 3, left: 5, bottom: 4, right: 5 })
  assert.deepEqual(r.s.formats.find((f) => f.row === 2 && f.col === 0).format, { bold: true, color: '#d32f2f', background: '#fff1a8', border: { bottom: '2px solid #333333' }, align: 'center' })
  assert.deepEqual(r.o.columns.map((c) => c.type ?? 'text'), ['text', 'numeric', 'date', 'text', 'datetime', 'checkbox', 'text', 'text']); assert.deepEqual(r.o.columns.map((c) => [c.group, c.title].flat().filter(Boolean).join('/')).slice(0, 3), ['基本/名前', '基本/金額', '日'])
  await assert.rejects(run(() => x.readXlsx(new Blob(['nope']))), /Excel/)
  const [d] = await Promise.all([page.waitForEvent('download'), run(() => x.download('a,b', 't.csv'))]); assert.equal(d.suggestedFilename(), 't.csv')
})
await test('Excel: writes and reads font sizes, without setting the default size of the file', async () => {
  await mount(() => ({ data: [['a', 'b', 'c', 'd']], colHeaders: false, formats: [18, 10.5, 9999].map((fontSize, key) => ({ sourceRow: 0, key, format: { fontSize } })) }))
  const [sizes, other] = await run(async () => {
    const x = await import('./xlsx.js'); const read = async (b) => { const [s] = await x.readXlsx(b); return x.sheetToOptions(s).formats.map((f) => [f.key, f.format.fontSize]) }
    const blob = await x.writeXlsx(grid, { headers: false })
    const mine = await read(blob)
    // Read it as if the default of the file were 10
    const parse = DOMParser.prototype.parseFromString; DOMParser.prototype.parseFromString = function (t, m) { return parse.call(this, t.replace('<sz val="11"/>', '<sz val="10"/>').replace('<sz val="18"/>', '<sz val="11"/>'), m) }
    try { return [mine, await read(blob)] } finally { DOMParser.prototype.parseFromString = parse }
  })
  assert.deepEqual(sizes, [[0, 18], [1, 10.5], [2, 409]]); assert.deepEqual(other, [[0, 11], [1, 10.5], [2, 409]])
})
await test('icons, bars and sparklines: drawn from settings alone, and follow edits', async () => {
  await mount(() => ({
    data: [{ d: 5, l: 0.9, b: 100, s: [1, 3, 2] }, { d: 0, l: 0.6, b: -100, s: [4, null, 6] }, { d: -5, l: 0.1, b: 50, s: null }, { d: null, l: 'x', b: 0, s: [1, 'x'] }],
    columns: [{ key: 'd', title: '差', type: 'numeric', icons: 'triangles', bar: { min: -10, max: 10, color: '#00ff00' }, align: 'left' }, { key: 'l', type: 'numeric', icons: { set: 'lights', limits: [0.5, 0.8], showValue: false } }, { key: 'b', type: 'numeric', bar: true }, { key: 's', title: '推移', type: 'sparkline', sparkline: { min: 0 } }, { key: 'r', type: 'numeric', bar: true, compute: (r) => r.b, renderer: () => 'R' }],
  }))
  const cell = (r, c) => page.locator('.rg-pane-main .rg-cell').nth(r * 5 + c)
  const level = async (r, c) => (await cell(r, c).locator('.rg-mark').getAttribute('class').catch(() => null))?.match(/rg-level(\d)/)[1]
  assert.deepEqual([await level(0, 0), await level(1, 0), await level(2, 0), await cell(3, 0).locator('.rg-mark').count()], ['2', '1', '0', 0])
  assert.deepEqual([await level(0, 1), await level(1, 1), await level(2, 1), await cell(3, 1).locator('.rg-mark').count()], ['2', '1', '0', 0])
  assert.deepEqual([await cell(0, 0).textContent(), await cell(0, 1).textContent(), await cell(0, 1).getAttribute('title'), await cell(3, 1).textContent(), await cell(0, 4).textContent()], ['5', '', '0.9', 'x', 'R'])
  const bar = async (r) => { const [b, c] = [await cell(r, 2).locator('.rg-bar').boundingBox(), await cell(r, 2).boundingBox()]; return [Math.round((b.x - c.x) / 10), Math.round(b.width / 10)] }
  assert.deepEqual([await bar(0), await bar(1), await bar(2)], [[5, 5], [0, 5], [5, 3]]); assert.equal(await cell(3, 2).locator('.rg-bar').count(), 0); assert.equal(await cell(0, 4).locator('.rg-bar').count(), 0)
  assert.equal(await cell(0, 0).locator('.rg-bar').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(0, 255, 0)')
  assert.equal(await cell(0, 3).locator('path').getAttribute('d'), 'M0 66.67h0L50 0L100 33.33'); assert.equal(await cell(1, 3).locator('path').getAttribute('d'), 'M0 33.33h0M100 0h0')
  assert.equal(await cell(2, 3).locator('path').count(), 0); assert.match(await cell(3, 3).getAttribute('class'), /rg-invalid/)
  // Changing one value gives the bars of the other rows a new scale too
  await run(() => grid.setValue(0, 'b', 300)); await settle(); assert.deepEqual([await bar(1), await bar(2)], [[0, 3], [3, 1]]); await press('Control+z')
  // Sparklines are edited as text, and can be copied and pasted
  await pick(2, 3); await press('F2'); await page.locator('.rg-input').fill('3, ,１5'); await press('Enter'); assert.deepEqual(await val(2, 's'), [3, null, 15]); await pick(0, 3); await press('Control+c'); assert.equal((await clip()).trim(), '1, 3, 2'); await pick(3, 3); await press('Control+v'); assert.deepEqual(await val(3, 's'), [1, 3, 2])
  await page.screenshot({ path: 'test/shots/visuals.png' })
})
await test('Excel: writes icons, bars and sparklines as Excel features', async () => {
  await mount(() => ({
    data: [{ a: 5, t: 1, b: 100, p: 0.5, s: [1, 3, 2] }, { a: 0, t: 5, b: -40, p: 0.2, s: [4, null, 6] }, { a: -5, t: 9, b: 20, p: 1, s: null }],
    columns: [{ key: 'a', type: 'numeric', icons: 'arrows' }, { key: 't', type: 'numeric', icons: { set: 'triangles', limits: [3, 7], reverse: true } }, { key: 'b', type: 'numeric', bar: true }, { key: 'p', type: 'numeric', icons: 'marks', bar: { min: 0, max: 1, color: '#ffcc00', showValue: false } }, { key: 's', type: 'sparkline', sparkline: { max: 10 } }],
  }))
  const r = await run(async () => {
    const x = await import('./xlsx.js'); const blob = await x.writeXlsx([{ grid, options: { sheetName: '一覧' } }, { grid, options: { headers: false } }]); const sheets = await x.readXlsx(blob)
    return { names: sheets.map((s) => s.name), back: x.sheetToOptions(sheets[0], { header: true, columns: grid.getColumns() }).data, b64: btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer()))) }
  })
  await writeFile('test/shots/visuals.xlsx', Buffer.from(r.b64, 'base64'))
  // The hidden sheet with the numbers of sparklines is not read, and the values are restored
  assert.deepEqual(r.names, ['一覧', 'Sheet2']); assert.deepEqual(r.back.map((x) => x.s), [[1, 3, 2], [4, null, 6], null])
  const read = (path) => execFileSync('unzip', ['-p', 'test/shots/visuals.xlsx', path]).toString()
  const xml = read('xl/worksheets/sheet1.xml')
  assert.match(xml, /sqref="A2:A4"><cfRule type="iconSet" priority="1"><iconSet iconSet="3Arrows"><cfvo type="percent" val="0"\/><cfvo type="num" val="0"\/><cfvo type="num" val="0" gte="0"\/>/)
  assert.match(xml, /<x14:iconSet iconSet="3Triangles" reverse="1">.*?<xm:f>3<\/xm:f>.*?<xm:f>7<\/xm:f>.*?<xm:sqref>B2:B4</)
  assert.match(xml, /<dataBar showValue="0"><cfvo type="num" val="0"\/><cfvo type="num" val="1"\/><color rgb="FFFFCC00"\/>/); assert.match(xml, /<x14:cfvo type="autoMin"\/><x14:cfvo type="autoMax"\/>/)
  assert.match(xml, /manualMax="10".*?<xm:f>'rangegrid lines'!A1:C1<\/xm:f><xm:sqref>E2<\/xm:sqref>.*?!A2:C2<\/xm:f><xm:sqref>E3</); assert.match(read('xl/worksheets/sheet2.xml'), /!A3:C3<\/xm:f><xm:sqref>E1</)
  assert.match(read('xl/workbook.xml'), /name="rangegrid lines" sheetId="3" state="hidden"/); assert.match(read('xl/worksheets/sheet3.xml'), /<row r="2"><c r="A2"><v>4<\/v><\/c><c r="C2"><v>6</)
})
await test('heatmap: colors backgrounds from settings alone, and follows edits and the theme', async () => {
  await mount(() => ({
    data: [{ a: 10, b: -4, c: 1, d: 5 }, { a: 20, b: 0, c: 2, d: 5 }, { a: 30, b: 8, c: 3, d: 5 }, { a: null, b: 'x', c: 9, d: 5 }],
    columns: [
      { key: 'a', title: 'a', type: 'numeric', readOnly: true, heatmap: { colors: ['white', 'hsl(0 100% 50%)'] } },
      { key: 'b', type: 'numeric', heatmap: { mid: 0, colors: ['#ff0000', '#ffffff', '#000080'] } },
      { key: 'c', type: 'numeric', heatmap: true, bar: true, validator: (v) => v !== 9 },
      { key: 'd', type: 'numeric', heatmap: true, renderer: () => 'R' },
    ],
    cells: ({ row, col }) => (row === 0 && col === 0 ? { format: { background: '#00ff00' } } : row === 1 && col === 0 ? { format: { color: '#0000ff' } } : undefined),
  }))
  const look = (r, c) => page.locator('.rg-pane-main .rg-cell').nth(r * 4 + c).evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.color] })
  const ink = 'rgb(27, 30, 36)'
  assert.deepEqual([await look(0, 0), await look(1, 0), await look(2, 0)], [['rgb(255, 255, 255)', ink], ['rgb(255, 128, 128)', 'rgb(0, 0, 255)'], ['rgb(255, 0, 0)', ink]])
  assert.deepEqual([await look(0, 1), await look(1, 1), await look(2, 1)], [['rgb(255, 0, 0)', ink], ['rgb(255, 255, 255)', ink], ['rgb(0, 0, 128)', 'rgb(255, 255, 255)']])
  // No color for empty cells, values that are not numbers, errors, and cells with a renderer
  const heated = (r, c) => page.locator('.rg-pane-main .rg-cell').nth(r * 4 + c).evaluate((e) => e.classList.contains('rg-heat'))
  assert.deepEqual([await heated(3, 0), await heated(3, 1), await heated(3, 2), await heated(0, 3), await heated(0, 2)], [false, false, false, false, true])
  // Changing one value gives the colors of the other rows a new range too
  await run(() => grid.setValue(2, 'a', 210)); await settle(); assert.equal((await look(1, 0))[0], 'rgb(255, 242, 242)')
  await run(() => grid.updateOptions({ theme: 'dark' })); await settle(); assert.equal((await look(0, 0))[0], 'rgb(255, 255, 255)')
  await page.screenshot({ path: 'test/shots/heatmap.png' })
})
await test('Excel: writes heatmaps as color scales', async () => {
  await mount(() => ({
    data: [{ a: 1, b: -5, c: 3, d: 7, e: 1 }, { a: 9, b: 5, c: 4, d: 8, e: 2 }],
    columns: [{ key: 'a', type: 'numeric', heatmap: true }, { key: 'b', type: 'numeric', bar: true, heatmap: { mid: 0, colors: ['red', '#ffffff'] } }, { key: 'c', type: 'numeric', heatmap: { colors: ['#63be7b', '#ffeb84', '#f8696b'] } }, { key: 'd', type: 'numeric', heatmap: { min: 0, colors: ['#63be7b', '#ffeb84', '#f8696b'] } }, { key: 'e', type: 'numeric', heatmap: true, renderer: () => 'R' }],
  }))
  const b64 = await run(async () => { const x = await import('./xlsx.js'); return btoa(String.fromCharCode(...new Uint8Array(await (await x.writeXlsx(grid)).arrayBuffer()))) })
  await writeFile('test/shots/heatmap.xlsx', Buffer.from(b64, 'base64'))
  const xml = execFileSync('unzip', ['-p', 'test/shots/heatmap.xlsx', 'xl/worksheets/sheet1.xml']).toString()
  const scales = Object.fromEntries([...xml.matchAll(/sqref="(\w+):\w+"><cfRule type="colorScale" priority="\d+"><colorScale>(.*?)<\/colorScale>/g)].map((m) => [m[1], m[2]]))
  const colors = (...all) => all.map((c) => `<color rgb="FF${c}"/>`).join('')
  assert.deepEqual(scales, {
    A2: `<cfvo type="min"/><cfvo type="max"/>${colors('FFFFFF', 'F8696B')}`,
    B2: `<cfvo type="min"/><cfvo type="num" val="0"/><cfvo type="max"/>${colors('FF0000', 'FF8080', 'FFFFFF')}`,
    C2: `<cfvo type="min"/><cfvo type="percent" val="50"/><cfvo type="max"/>${colors('63BE7B', 'FFEB84', 'F8696B')}`,
    D2: `<cfvo type="num" val="0"/><cfvo type="formula" val="(0+MAX($D$2:$D$3))/2"/><cfvo type="max"/>${colors('63BE7B', 'FFEB84', 'F8696B')}`,
  })
})
await test('pages: turn pages, change the page size, sort; totals and CSV cover all pages', async () => {
  await mount(() => ({ data: Array.from({ length: 95 }, (_, i) => ({ a: i, b: 95 - i })), columns: [{ key: 'a', type: 'numeric', summary: 'sum' }, { key: 'b', type: 'numeric' }], pagination: { pageSize: 20, pageSizes: [20, 50] } }))
  await run(() => { window.pages = []; grid.on('page', (p) => pages.push(p.page)) })
  const col = () => run(() => [grid.rowCount, grid.getValue(0, 'a')]); assert.deepEqual(await col(), [20, 0]); assert.match(await page.locator('.rg-pager > span').first().textContent(), /1–20 \/ 95/); await page.screenshot({ path: 'test/shots/pager.png' })
  await page.getByLabel('次のページ').click(); assert.deepEqual(await col(), [20, 20]); await page.getByLabel('最後のページ').click(); assert.deepEqual(await col(), [15, 80]); assert.equal(await page.getByLabel('次のページ').isDisabled(), true)
  assert.equal(await page.locator('.rg-pane-foot .rg-total').first().textContent(), '4465'); assert.equal(await run(() => grid.toCsv().split('\r\n').filter(Boolean).length), 96)
  await page.getByLabel('ページ', { exact: true }).fill('２'); await press('Enter'); assert.deepEqual(await col(), [20, 20])
  await page.getByLabel('1ページの行数').selectOption('50'); assert.deepEqual(await run(() => grid.getPage()), { page: 1, pageCount: 2, pageSize: 50, total: 95 }); await run(() => grid.setPage(2)); assert.deepEqual(await run(() => pages), [2, 5, 2, 1, 2])
  await run(() => grid.setSort({ key: 'b', order: 'asc' })); assert.deepEqual(await col(), [50, 94]); await run(() => grid.setSort(null))
  await run(() => grid.removeRows(0, 10)); assert.deepEqual(await col(), [50, 10]); await run(() => { grid.select({ top: 0, left: 0 }); grid.focus() }); await press('Control+z')
  await run(() => grid.insertRows()); assert.deepEqual(await run(() => [grid.rowCount, grid.getData()[50].a, grid.getPage().total]), [50, null, 96])
  await setClip('1\n2\n3'); await pick(48, 0); await press('Control+v'); assert.deepEqual(await run(() => [grid.rowCount, grid.getPage().total, grid.getValue(49, 'a')]), [50, 96, 2])
})
await test('loading and empty states, sorting on the server', async () => {
  await mount(() => ({ data: [{ a: 'x' }], columns: [{ key: 'a' }], loading: true, remoteData: true, pagination: { pageSize: 1, total: 3 } }))
  assert.equal(await page.locator('.rg-loading').textContent(), '読み込み中…'); await run(() => { grid.select({ top: 0, left: 0 }); grid.focus() }); await press('Delete'); assert.equal(await val(0, 'a'), 'x')
  await run(() => { grid.setLoading(false); grid.on('sort', (s) => { window.asked = s; grid.setData([]) }); grid.on('page', (p) => (window.p = p.page)) }); assert.equal(await page.locator('.rg-loading').count(), 0)
  await page.getByLabel('次のページ').click(); assert.equal(await run(() => p), 2); assert.equal(await val(0, 'a'), 'x')
  await run(() => grid.setSort({ key: 'a', order: 'asc' })); assert.deepEqual(await run(() => [asked, grid.getSort(), grid.getPage().page]), [[{ key: 'a', order: 'asc' }], [{ key: 'a', order: 'asc' }], 1]); assert.equal(await page.locator('.rg-cover').textContent(), 'データがありません')
  await run(() => grid.updateOptions({ remoteData: false, pagination: false, data: [{ a: 1 }] })); assert.equal(await page.locator('.rg-cover, .rg-pager').count(), 0); await run(() => grid.setFilter('a', { contains: 'zzz' })); assert.equal(await page.locator('.rg-cover').textContent(), '条件に合う行がありません')
})
await test('tree rows: expand and collapse, sort, filter, add children, remove together', async () => {
  await mount(() => ({
    data: [{ id: 1, up: null, a: '工事' }, { id: 4, up: 2, a: '杭' }, { id: 2, up: 1, a: '基礎' }, { id: 3, up: 1, a: '外装' }, { id: 5, up: null, a: '設計' }],
    columns: [{ key: 'a', width: 110 }, { key: 'id', type: 'numeric', width: 140 }], tree: { id: 'id', parent: 'up' },
  }))
  const col = () => run(() => grid.getColumnValues('a').join()); assert.equal(await col(), '工事,基礎,杭,外装,設計'); await page.screenshot({ path: 'test/shots/tree.png' })
  const pad = async (r) => (await cellAt(r, 0)).evaluate((e) => e.style.paddingLeft); assert.deepEqual([await pad(0), await pad(2)], ['26px', '62px'])
  await page.locator('.rg-toggle').nth(1).click(); await settle(); assert.equal(await col(), '工事,基礎,外装,設計'); await pick(0, 0); await press('Alt+ArrowLeft'); assert.equal(await col(), '工事,設計'); await press('Alt+ArrowRight'); assert.equal(await col(), '工事,基礎,外装,設計')
  await run(() => grid.expandAll()); await run(() => grid.setSort({ key: 'id', order: 'desc' })); assert.equal(await col(), '設計,工事,外装,基礎,杭'); await run(() => { grid.setSort(null); grid.setFilter('a', { contains: '杭' }) }); assert.equal(await col(), '工事,基礎,杭'); await run(() => grid.setFilter('a', null))
  await pick(1, 0); await page.mouse.click(...await at(1, 0), { button: 'right' }); await page.getByText('子の行を追加').click(); await settle(); assert.deepEqual(await sel(), [3, 0, 3, 0]); await page.keyboard.type('型枠'); await press('Enter'); assert.equal(await col(), '工事,基礎,杭,型枠,外装,設計'); assert.equal(await run(() => grid.getRow(3).up), 2)
  await run(() => grid.collapseAll()); await run(() => grid.removeRows(0)); assert.equal(await col(), '設計'); await pick(0, 0); await press('Control+z'); await run(() => grid.expandAll()); assert.equal(await col(), '工事,基礎,杭,型枠,外装,設計')
  await run(() => grid.setValue(2, 'id', 1)); await run(() => grid.setValue(0, 'up', 2)); assert.equal(await run(() => grid.rowCount), 6)
})
await test('collapse header groups', async () => {
  const fold = page.locator('.rg-group', { hasText: '注文' }).locator('.rg-fold'); await run(() => grid.updateOptions({ foldGroups: true })); await settle(); const all = (await titles()).length
  await fold.click(); await settle(); assert.deepEqual((await titles()).slice(0, 3), ['受注番号', '得意先', '納期']); await page.screenshot({ path: 'test/shots/fold.png' }); assert.deepEqual(await run(() => grid.getColumnState().folded), [['注文']])
  await fold.click(); await settle(); assert.equal((await titles()).length, all)
})
const sheetOf = () => mount(() => ({
  formulas: true, data: [{ a: 10, b: 2, c: '=A1*B1', d: null }, { a: 20, b: 3, c: '=A2*B2', d: null }, { a: 30, b: 4, c: '=A3*B3', d: '=SUM(C1:C3)' }, { a: null, b: null, c: null, d: null }],
  columns: [{ key: 'a', title: '単価', type: 'numeric', width: 110 }, { key: 'b', title: '数', type: 'numeric', width: 140 }, { key: 'c', title: '金額', type: 'numeric', summary: 'sum', width: 170 }, { key: 'd', title: '計', type: 'numeric', width: 100 }],
}))
const raw = (r, k) => page.evaluate(([r, k]) => grid.getRawValue(r, k), [r, k])
await test('formulas: calculate, edit, and shift references when pasting and filling', async () => {
  await sheetOf(); assert.deepEqual([await val(0, 'c'), await val(2, 'd')], [20, 200]); assert.equal(await page.locator('.rg-pane-foot .rg-total').nth(2).textContent(), '200')
  await pick(0, 0); await page.keyboard.type('100'); await press('Enter'); assert.equal(await val(2, 'd'), 380); await page.screenshot({ path: 'test/shots/formula.png' })
  await pick(3, 3); await page.keyboard.type('=average(a1:a3)'); await press('Enter'); assert.equal(await val(3, 'd'), 50); await press('F2'); assert.equal(await page.locator('.rg-input').inputValue(), '=average(a1:a3)'); await press('Escape')
  await pick(2, 2); await press('Control+c'); assert.equal(await clip(), '120'); await pick(3, 2); await press('Control+v'); assert.equal(await raw(3, 'c'), '=A4*B4'); await press('Control+z')
  await pick(1, 2, 3, 2); await press('Control+d'); assert.equal(await raw(3, 'c'), '=A4*B4'); await press('Control+z')
  await pick(2, 2); const h = await page.locator('.rg-pane-main .rg-handle').boundingBox(); await dragTo([h.x + 4, h.y + 4], await at(3, 2)); assert.equal(await raw(3, 'c'), '=A4*B4')
  await run(() => grid.setValue(0, 'b', '=1/0')); await settle(); assert.equal(await val(2, 'd'), '#DIV/0!'); assert.ok(await page.locator('.rg-invalid').count() >= 3)
  await run(() => grid.setSort({ key: 'c', order: 'asc' })); assert.deepEqual([await val(0, 'c'), await val(3, 'c')], [0, '#DIV/0!'])
})
await test('formulas: references follow added, removed and moved rows and columns, and undo', async () => {
  await sheetOf(); const all = () => run(() => JSON.stringify(grid.getData().map((r) => Object.entries(r).sort()))); const before = await all()
  await run(() => grid.insertRows(1)); assert.equal(await raw(3, 'd'), '=SUM(C1:C4)'); assert.equal(await raw(2, 'c'), '=A3*B3')
  await run(() => grid.removeRows(0)); assert.equal(await raw(2, 'd'), '=SUM(C1:C3)'); assert.equal(await val(2, 'd'), 180)
  await run(() => grid.moveColumns(0, 1, 3)); assert.equal(await raw(1, 'c'), '=C2*A2'); assert.equal(await val(2, 'd'), 180)
  await run(() => grid.insertColumns(0)); assert.equal(await raw(2, 'd'), '=SUM(C1:C3)'); await run(() => grid.removeColumns(1)); assert.equal(await raw(1, 'c'), '=C2*#REF!'); assert.equal(await val(1, 'c'), '#REF!')
  await run(() => grid.moveRows(1, 1, 3)); await run(() => { for (let i = 0; i < 6; i++) grid.undo() }); assert.equal(await all(), before); await run(() => { for (let i = 0; i < 6; i++) grid.redo(); for (let i = 0; i < 6; i++) grid.undo() }); assert.equal(await all(), before)
  await run(() => grid.moveCells({ top: 0, left: 0, bottom: 0, right: 0 }, 3, 0)); assert.equal(await raw(0, 'c'), '=A4*B1'); assert.equal(await val(0, 'c'), 20)
  await run(() => grid.undo()); const r = await run(async () => { const x = await import('./xlsx.js'); const b = await x.writeXlsx(grid); const [f] = await x.readXlsx(b, { formulas: true }); const [v] = await x.readXlsx(b); return { f: f.rows[3], v: v.rows[3], o: x.sheetToOptions(f, { header: true }).data[2], b64: btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer()))) } })
  await writeFile('test/shots/formula.xlsx', Buffer.from(r.b64, 'base64'))
  assert.deepEqual([r.f, r.v, r.o], [[30, 4, '=A4*B4', '=SUM(C2:C4)'], [30, 4, 120, 200], [30, 4, '=A3*B3', '=SUM(C1:C3)']])
})
await test('computed columns and nested fields', async () => {
  await mount(() => { window.src = [{ n: { p: 100 }, q: 2 }, { n: null, q: 3 }]; return { data: src, columns: [{ key: 'n.p', type: 'numeric', width: 110 }, { key: 'q', type: 'numeric', width: 140 }, { key: 'total', type: 'numeric', compute: (r) => (r.n?.p ?? 0) * r.q, summary: 'sum', width: 170 }] } })
  await pick(1, 0); await page.keyboard.type('5'); await press('Tab', 'Tab'); await page.keyboard.type('9'); await press('Delete'); assert.deepEqual(await run(() => grid.getData()), [{ n: { p: 100 }, q: 2 }, { n: { p: 5 }, q: 3 }]); assert.equal(await val(1, 'total'), 15)
  await run(() => grid.setValue(0, 'n.p', 7)); assert.equal(await run(() => src[0].n.p), 100); await run(() => grid.setSort({ key: 'total', order: 'desc' })); assert.equal(await val(0, 'total'), 15); assert.equal(await page.locator('.rg-pane-foot .rg-total').nth(2).textContent(), '29')
  await run(() => { grid.undo(); grid.undo() }); assert.deepEqual(await run(() => JSON.parse(JSON.stringify(grid.getData()))), [{ n: { p: 100 }, q: 2 }, { n: {}, q: 3 }])
})
await test('column widths: fill the space, fit the content, minimum', async () => {
  await mount(() => ({ data: [{ a: 'x'.repeat(40), b: 1 }], columns: [{ key: 'a' }, { key: 'b', minWidth: 90 }], stretchCols: 'all' }))
  const w = () => page.locator('.rg-colname').evaluateAll((l) => l.map((e) => e.offsetWidth).sort((a, b) => a - b)); const g = await page.locator('#grid').evaluate((e) => e.clientWidth); const side = await page.locator('.rg-pane-origin').evaluate((e) => e.offsetWidth)
  assert.equal((await w()).reduce((a, b) => a + b, 0), g - side); await run(() => grid.updateOptions({ stretchCols: undefined })); await run(() => grid.fitColumns()); await settle(); const [b, a] = await w(); assert.equal(b, 90); assert.ok(a > 200 && a < 400)
  await run(() => grid.setColumnWidth('b', 10)); await settle(); assert.equal((await w())[0], 90)
})
await test('required and readOnly as functions follow the other cells of the row', async () => {
  await mount(() => ({
    data: [{ name: 'x', qty: null, done: false }, { name: null, qty: null, done: false }, { name: 'z', qty: 3, done: true }],
    columns: [{ key: 'name', width: 110 }, { key: 'qty', type: 'numeric', width: 140, required: ({ rowData }) => !!rowData.name, readOnly: ({ rowData }) => rowData.done, validator: (v) => v !== 0 || 'zero' }, { key: 'done', type: 'checkbox', width: 170 }],
  }))
  const look = () => page.locator('.rg-pane-main .rg-cell').evaluateAll((all) => [1, 4, 7].map((i) => ['invalid', 'readonly'].filter((c) => all[i].classList.contains(`rg-${c}`)).join()))
  assert.deepEqual(await look(), ['invalid', '', 'readonly']); assert.deepEqual(await run(() => grid.validate().map((e) => [e.row, e.key, e.message])), [[0, 'qty', '入力してください']])
  // Typing a name marks the empty quantity at once, and undo takes the mark away
  await pick(1, 0); await page.keyboard.type('y'); await press('Enter'); assert.deepEqual(await look(), ['invalid', 'invalid', 'readonly'])
  await press('Control+z'); assert.deepEqual(await look(), ['invalid', '', 'readonly'])
  await pick(0, 0); await press('Delete'); assert.deepEqual(await look(), ['', '', 'readonly'])
  // The lock stops typing, clearing and pasting, and opens with the checkbox
  await pick(2, 1); await page.keyboard.type('9'); await press('Enter'); await pick(2, 1); await press('Delete'); await setClip('8'); await press('Control+v'); assert.equal(await val(2, 'qty'), 3)
  await pick(2, 2); await press('Space'); assert.deepEqual(await look(), ['', '', '']); await pick(2, 1); await page.keyboard.type('0'); await press('Enter'); assert.equal(await run(() => grid.getError(2, 'qty')), 'zero')
  // Only a column that is never locked can be renamed
  await openMenu('name'); assert.equal(await page.getByText('列名を変更').count(), 1); await press('Escape'); await openMenu('qty'); assert.equal(await page.getByText('列名を変更').count(), 0); await press('Escape')
  // Nor can users change its type. setColumnType can, and keeps the rules
  const canType = async (col) => { await pick(0, col); return await page.locator('.rg-toolbar [data-item=columnType]').getAttribute('aria-disabled') !== 'true' }
  await run(() => grid.updateOptions({ toolbar: true })); await settle(); assert.deepEqual([await canType(0), await canType(1)], [true, false])
  await run(() => { grid.setValues([{ row: 0, key: 'name', value: 'x' }, { row: 0, key: 'done', value: true }]); grid.setColumnType('qty', 'text') }); await settle()
  assert.equal(await run(() => grid.getError(0, 'qty')), '入力してください'); await pick(0, 1); await page.keyboard.type('5'); await press('Enter'); assert.equal(await val(0, 'qty'), null)
  await run(() => grid.updateOptions({ groupBy: ['done'] })); assert.deepEqual(await run(() => [grid.getError(0, 'qty'), grid.getError(-1, 'qty')]), ['', ''])
})
await test('allowInvalid: false checks each row as it will be after the change', async () => {
  await mount(() => ({ allowInvalid: false, data: [{ name: 'x', qty: 1 }, { name: null, qty: null }], columns: [{ key: 'name', width: 110 }, { key: 'qty', type: 'numeric', width: 140, required: ({ rowData }) => !!rowData.name }] }))
  await pick(0, 1); await press('Delete'); assert.equal(await val(0, 'qty'), 1)
  await pick(0, 0, 0, 1); await press('Delete'); assert.deepEqual(await run(() => grid.getRow(0)), { name: null, qty: null })
  await press('Control+z'); assert.deepEqual(await run(() => grid.getRow(0)), { name: 'x', qty: 1 })
  await setClip('y\tabc'); await pick(1, 0); await press('Control+v'); assert.deepEqual(await run(() => grid.getRow(1)), { name: 'y', qty: null })
})
await test('API: load more, errors, positions, CSV, custom labels, cancel sorting', async () => {
  await mount(() => ({ data: [{ a: '=1+1', b: -2 }], columns: [{ key: 'a', required: true, width: 110 }, { key: 'b', type: 'numeric', width: 140 }], labels: { copy: '写す' }, beforeSort: () => false }))
  await run(() => grid.appendData([{ a: null, b: 3 }])); assert.deepEqual(await run(() => [grid.rowCount, grid.isDirty, grid.canUndo, grid.getError(1, 'a'), grid.getError(0, 'a')]), [2, false, false, '入力してください', ''])
  assert.equal(await run(() => grid.toCsv({ sanitize: true, separator: '\t' })), "a\tb\r\n'=1+1\t-2\r\n\t3"); assert.equal(await run(() => grid.toCsv({ headers: false })), '=1+1,-2\r\n,3')
  const box = await run(() => grid.getCellRect(1, 'b')); const [x, y] = await at(1, 1); assert.ok(Math.abs(box.x + box.width / 2 - x) < 1 && Math.abs(box.y + 14 - y) <= 1)
  await openMenu('b'); await page.getByText('昇順で並べ替え').click(); assert.deepEqual(await run(() => grid.getSort()), [])
  await pick(0, 0, 0, 1); await page.mouse.click(...await at(0, 0), { button: 'right' }); assert.equal(await page.locator('.rg-item', { hasText: '写す' }).count(), 1); await page.getByText('列名ごとコピー').click(); await settle(); assert.equal((await clip()).replace(/\r/g, ''), 'a\tb\n=1+1\t-2')
})
await test('every demo grid opens, and can be saved to Excel and opened again', async () => {
  for (const n of ['estimate', 'tasks', 'pages']) {
    await page.locator(`[data-sample=${n}]`).click(); await settle(); await page.screenshot({ path: `test/shots/demo-${n}.png` }); assert.ok(await run(() => grid.rowCount > 3))
  }
  await page.locator('[data-sample=estimate]').click(); assert.equal(await val(6, 'sum'), 890000 * 0 + 180000 + 490000 + 114000 + 26000 + 81000)
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]); await d.saveAs('test/shots/demo.xlsx')
  await page.locator('#open').setInputFiles('test/shots/demo.xlsx'); await page.waitForFunction(() => document.getElementById('log').textContent.includes('開きました'))
  assert.equal(await val(6, 3), 891000); assert.equal(await run(() => grid.getFormat(6, 0).bold), true); await run(() => grid.setValue(0, 1, 2)); assert.equal(await val(6, 3), 1089000)
  await page.locator('[data-sample=orders]').click(); const t = Date.now(); const [b] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.locator('#save').click()]); await b.saveAs('test/shots/big.xlsx'); console.log('     writing 100,000 rows', Date.now() - t, 'ms')
})
await test('the selection frame is drawn in front of the cells of every column', async () => {
  const z = await page.evaluate(() => [...new Set([...document.querySelectorAll('.rg-cell')].map((e) => getComputedStyle(e).zIndex))])
  assert.deepEqual(z, ['auto'])
})
await test('screenshots', async () => {
  await page.screenshot({ path: 'test/shots/light.png' })
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' }); await settle()
  await page.screenshot({ path: 'test/shots/dark.png' })
})
const grouped = () => mount(() => {
  window.src = [['東', 'A', 10], ['西', 'A', 5], ['東', 'B', 20], ['西', 'B', 7], ['東', 'A', 30], [null, 'A', 1]].map(([area, item, n], i) => ({ id: i, area, item, n }))
  return { data: src, rowCheck: true, columns: [{ key: 'id', width: 160 }, { key: 'area', width: 110 }, { key: 'item', width: 110 }, { key: 'n', type: 'numeric', summary: 'sum', width: 110 }], groupBy: ['area'] }
})
const column = (k) => page.evaluate((k) => grid.getColumnValues(k), k)
await test('groups: headings and subtotals, expand and collapse, edit and undo', async () => {
  await grouped()
  assert.deepEqual(await column('id'), ['西 (2)', 1, 3, '東 (3)', 0, 2, 4, '（空白） (1)', 5]); assert.deepEqual(await column('n'), [12, 5, 7, 60, 10, 20, 30, 1, 1])
  await page.screenshot({ path: 'test/shots/group.png' })
  await run(() => grid.setValue(4, 'n', 11)); assert.equal(await val(3, 'n'), 61); await settle(); assert.equal(await page.locator('.rg-grouprow.rg-right').nth(1).textContent(), '61')
  await run(() => grid.setValue(4, 'area', '西')); assert.deepEqual(await column('n'), [23, 11, 5, 7, 50, 20, 30, 1, 1]); await run(() => { grid.undo(); grid.undo() }); assert.deepEqual(await column('n'), [12, 5, 7, 60, 10, 20, 30, 1, 1])
  await page.locator('.rg-toggle').first().click(); await settle(); assert.deepEqual(await column('n'), [12, 60, 10, 20, 30, 1, 1]); assert.deepEqual(await run(() => grid.getRowOrder()), [1, 3, 0, 2, 4, 5])
  await run(() => grid.collapseAll()); assert.deepEqual(await column('id'), ['西 (2)', '東 (3)', '（空白） (1)']); await pick(1, 0); await press('Alt+ArrowRight'); assert.equal(await run(() => grid.rowCount), 6); assert.deepEqual(await run(() => grid.getGroup(1)), { key: 'area', path: ['東'], level: 0, open: true, sourceRows: [0, 2, 4] })
  assert.equal(await run(() => grid.getGroup(2)), undefined); await run(() => grid.expandAll())
  await run(() => grid.setSort({ key: 'n', order: 'desc' })); assert.deepEqual(await column('n'), [60, 30, 20, 10, 12, 7, 5, 1, 1])
  await run(() => grid.setSort(null)); await run(() => grid.setFilter('item', { values: ['A'] })); assert.deepEqual(await column('n'), [5, 5, 40, 10, 30, 1, 1])
})
await test('groups: several levels, subtotal rows, copy, add and remove rows, checks, state', async () => {
  await grouped(); await run(() => grid.updateOptions({ groupBy: ['area', 'item'], groupFooter: true }))
  assert.deepEqual((await column('id')).slice(0, 7), ['西 (2)', 'A (1)', 1, 'A 小計', 'B (1)', 3, 'B 小計']); assert.deepEqual((await column('n')).slice(0, 8), [undefined, undefined, 5, 5, undefined, 7, 7, 12])
  await run(() => grid.updateOptions({ groupBy: ['area'], groupFooter: false })); await pick(3, 0, 4, 3); await press('Control+c'); assert.equal((await clip()).replace(/\r/g, ''), '東 (3)\t\t\t60\n0\t東\tA\t10')
  await setClip('9\n9'); await pick(3, 3); await press('Control+v'); assert.deepEqual((await column('n')).slice(3, 5), [59, 9]); await press('Control+z')
  await pick(5, 1); await page.keyboard.press('Shift+Space'); await press('Control++'); assert.equal(await run(() => grid.rowCount), 10); assert.deepEqual(await run(() => grid.getGroup(3).sourceRows.length), 4); assert.equal((await run(() => grid.getData())).filter((r) => r.area === '東').length, 4); await press('Control+z')
  await run(() => { grid.selectRows(3, 4); grid.focus() }); await press('Control+-'); assert.deepEqual((await run(() => grid.getData())).map((r) => r.id), [1, 2, 3, 4, 5]); await press('Control+z'); assert.deepEqual((await run(() => grid.getData())).map((r) => r.id), [0, 1, 2, 3, 4, 5])
  await page.locator('.rg-pane-rowhead .rg-check').nth(3).click(); assert.deepEqual(await run(() => grid.getCheckedRows().map((r) => r.sourceRow)), [0, 2, 4]); await settle(); assert.equal(await page.locator('.rg-pane-rowhead .rg-check.rg-on').count(), 4)
  await run(() => grid.toggleRow(0, false)); const s = await run(() => JSON.stringify(grid.getState())); await run(() => grid.setGroupBy([])); assert.equal(await run(() => grid.rowCount), 6); await page.evaluate((s) => grid.setState(JSON.parse(s)), s); assert.equal(await run(() => grid.rowCount), 7)
  await run(() => grid.toCsv()).then((c) => assert.equal(c.split(/\r?\n/).filter(Boolean).length, 7))
})
await test('groups: change the grouping and totals from the column menu, and group dates by month', async () => {
  await grouped(); await run(() => grid.setGroupBy([])); const menu = async (i, ...names) => { await page.locator('.rg-colname').nth(i).hover(); await page.locator('.rg-colname').nth(i).locator('.rg-menu').click(); for (const n of names) await page.locator('.rg-popup').locator('.rg-item').filter({ hasText: n }).first().click(); await settle() }
  await menu(2, 'この列でグループ化'); assert.deepEqual(await run(() => grid.getGroupBy()), ['item']); assert.deepEqual(await run(() => [grid.getValue(0, 'n')]), [46])
  await menu(3, '集計方法', '平均'); assert.equal(await val(0, 'n'), 11.5); await menu(2, 'グループ化を解除'); assert.equal(await run(() => grid.rowCount), 6)
  await mount(() => ({ data: ['2026-01-05', '2026-02-01', '2026-01-20'].map((d) => ({ d, n: 1 })), columns: [{ key: 'n' }, { key: 'd', type: 'date', groupText: (v) => v.slice(0, 7) }], groupBy: ['d'], groupCollapsed: true })); assert.deepEqual(await column('n'), ['2026-01 (2)', '2026-02 (1)'])
})
await test('row detail: open a row, keep its content while scrolling, and clean up when closed', async () => {
  await mount(() => { window.cleaned = 0; return { data: Array.from({ length: 300 }, (_, i) => ({ a: i, b: `b${i}` })), columns: [{ key: 'a', width: 110 }, { key: 'b', width: 140 }], detail: { height: 120, canOpen: (r) => r.a !== 1, render: (el, { rowData, sourceRow, close }) => { el.innerHTML = '<input><button>x</button>'; el.append(`明細${rowData.b}/${sourceRow}`); el.querySelector('button').onclick = close; return () => { cleaned++ } } } } })
  assert.equal(await page.locator('.rg-toggle').count() > 5, true); await page.locator('.rg-toggle').nth(1).click(); await settle()
  assert.match(await page.locator('.rg-detail').textContent(), /明細b2\/2/); assert.equal(await run(() => grid.rowCount), 301); assert.equal(await run(() => grid.toSourceRow(3)), -1)
  await page.screenshot({ path: 'test/shots/detail.png' }); await page.locator('.rg-detail input').fill('メモ'); await pick(2, 1); await press('ArrowDown'); assert.deepEqual(await sel(), [4, 1, 4, 1]); await press('ArrowUp'); assert.deepEqual(await sel(), [2, 1, 2, 1])
  await run(() => grid.scrollTo(250, 0)); await settle(); assert.equal(await page.locator('.rg-detail').isVisible(), false); await run(() => grid.scrollTo(0, 0)); await settle(); assert.equal(await page.locator('.rg-detail input').inputValue(), 'メモ')
  await run(() => grid.setSort({ key: 'a', order: 'desc' })); assert.equal(await run(() => grid.toVisualRow(2)), 297); await run(() => grid.setSort(null)); await page.locator('.rg-detail button').click(); await settle()
  assert.deepEqual([await run(() => grid.rowCount), await run(() => cleaned), await page.locator('.rg-detail').count()], [300, 1, 0]); await run(() => { grid.toggleDetail(0, true) }); await settle(); await run(() => grid.setData([{ a: 1, b: 2 }])); assert.deepEqual([await run(() => grid.rowCount), await run(() => cleaned)], [1, 2])
})
const nested = () => mount(() => ({ data: [
  { id: 1, to: { city: 'x' }, tags: ['a'], lines: [{ item: 'p', qty: 1 }, { item: 'q', qty: 2 }] },
  { id: 2, to: { city: 'y' }, tags: [], lines: [] },
  { id: 3, to: { city: 'z' }, tags: ['b'], lines: [{ item: 'r', qty: 3, sub: [{ n: 1 }] }] },
], detail: { rows: 'lines' } }))
await test('JSON: columns from nested data, and a list as an editable grid below the row', async () => {
  await nested(); assert.deepEqual(await run(() => grid.getColumns().map((c) => [c.key, c.type])), [['id', 'numeric'], ['to.city', undefined], ['tags', 'json']])
  assert.equal(await page.locator('.rg-toggle').count(), 2); await run(() => grid.toggleDetail(0)); await settle(); await settle()
  const inner = page.locator('.rg-rows'); assert.match(await inner.textContent(), /item.*qty.*p.*1.*q.*2/s)
  const [outer, list] = [await page.locator('.rg-detail').boundingBox(), await inner.boundingBox()]; assert.ok(list.height >= 86 && outer.height < 120 && await inner.evaluate((e) => { const s = e.querySelector('.rg-scroll'); return s.scrollHeight === s.clientHeight }), JSON.stringify([outer, list]))
  await page.screenshot({ path: 'test/shots/json.png' })
  const cell = inner.locator('.rg-pane-main .rg-cell', { hasText: /^q$/ }); await cell.click(); await page.keyboard.type('new'); await press('Enter')
  assert.deepEqual(await run(() => [grid.getData()[0].lines[1], grid.getChanges().updated.length]), [{ item: 'new', qty: 2 }, 1])
  await run(() => grid.undo()); await settle(); assert.match(await inner.textContent(), /q/); assert.equal(await run(() => grid.getData()[0].lines[1].item), 'q'); await run(() => grid.redo()); await settle(); assert.match(await inner.textContent(), /new/)
  await inner.locator('.rg-pane-main .rg-cell', { hasText: /^new$/ }).click(); await press('Control+z'); assert.equal(await run(() => grid.getData()[0].lines[1].item), 'new')
})
await test('JSON: the detail follows its rows, grows with them, and closes with the option', async () => {
  await nested(); await run(() => grid.toggleDetail(2)); await settle(); await settle(); const height = () => page.locator('.rg-detail').first().evaluate((e) => e.offsetHeight); const before = await height()
  assert.match(await page.locator('.rg-rows').textContent(), /"n":1/)
  await run(() => { grid.updateOptions({ rowId: 'id' }); grid.syncRows({ upsert: [{ id: 3, lines: Array.from({ length: 50 }, (_, i) => ({ item: `i${i}`, qty: i })) }] }) }); await settle(); await settle(); assert.match(await page.locator('.rg-rows').first().textContent(), /i1/); assert.ok(await height() > before + 40 && await height() <= 400)
  await run(() => grid.updateOptions({ detail: undefined })); await settle(); assert.equal(await page.locator('.rg-detail, .rg-toggle').count(), 0); assert.ok((await run(() => grid.getColumns().map((c) => c.key))).includes('lines')); assert.equal(await run(() => grid.rowCount), 3)
  await run(() => grid.updateOptions({ detail: { rows: 'lines' } })); await settle(); assert.equal(await page.locator('.rg-toggle').count(), 2)
})
await test('JSON: several lists in one detail, each with its name and columns', async () => {
  await mount(() => ({ data: [{ id: 1, a: [{ x: 1 }], b: [{ y: 2 }, { y: 3 }] }, { id: 2, a: [], b: [{ y: 4 }] }, { id: 3, a: [], b: [] }], detail: { rows: ['a', 'b'] } })); assert.deepEqual(await run(() => grid.getColumns().map((c) => c.key)), ['id']); assert.equal(await page.locator('.rg-toggle').count(), 2)
  await run(() => { grid.toggleDetail(0); grid.toggleDetail(2) }); await settle(); await settle(); const names = () => page.locator('.rg-listname:visible').allTextContents(); assert.deepEqual(await names(), ['a', 'b', 'b'])
  assert.deepEqual(await page.locator('.rg-detail').evaluateAll((all) => all.map((e) => e.scrollHeight - e.clientHeight)), [0, 0]); assert.deepEqual(await page.locator('.rg-rows:visible > .rg-scroll').evaluateAll((all) => all.map((e) => e.scrollHeight - e.clientHeight)), [0, 0, 0])
  await page.locator('.rg-rows .rg-pane-main .rg-cell', { hasText: /^3$/ }).click(); await page.keyboard.type('9'); await press('Enter'); assert.deepEqual(await run(() => grid.getData()[0]), { id: 1, a: [{ x: 1 }], b: [{ y: 2 }, { y: 9 }] })
  await run(() => grid.updateOptions({ detail: { rows: ['a', { key: 'b', title: 'Second', columns: [{ key: 'y', title: 'Why' }] }] } })); await settle(); await run(() => grid.toggleDetail(0)); await settle(); await settle(); assert.deepEqual(await names(), ['a', 'Second']); assert.match(await page.locator('.rg-rows').nth(1).textContent(), /Why/)
  await run(() => grid.updateOptions({ detail: { rows: 'b', height: 90 } })); await settle(); assert.ok((await run(() => grid.getColumns().map((c) => c.key))).includes('a')); await run(() => grid.toggleDetail(0)); await settle(); await settle(); assert.equal(await page.locator('.rg-detail').evaluate((e) => e.offsetHeight), 90); assert.deepEqual(await names(), [])
})
await test('JSON: edit a cell as JSON, keep text as text, and refuse edits of a list', async () => {
  await mount(() => { window.refuse = false; return { data: [{ o: { a: 1 }, s: '{"b":{"c":1}}', l: '[1,2]' }, { o: null, s: null, l: null }], columns: [{ key: 'o', type: 'json', width: 110 }, { key: 's', type: 'json', width: 140 }, { key: 's.b.c', type: 'numeric', width: 170 }], detail: { rows: 'l' }, beforeChange: () => !refuse } })
  await pick(0, 0); assert.equal(await press('F2').then(() => page.locator('.rg-input').first().inputValue()), '{"a":1}'); await page.locator('.rg-input').first().fill('{"a":[2]}'); await press('Enter'); assert.deepEqual(await run(() => grid.getData()[0].o), { a: [2] })
  await pick(0, 2); await page.keyboard.type('5'); await press('Enter'); assert.equal(await run(() => grid.getData()[0].s), '{"b":{"c":5}}')
  await setClip('{"b":1}'); await pick(1, 1); await press('Control+v'); assert.equal(await run(() => grid.getData()[1].s), '{"b":1}'); await pick(1, 0); await press('Control+v'); assert.deepEqual(await run(() => grid.getData()[1].o), { b: 1 })
  await pick(1, 0); await page.keyboard.type('{"b":'); await press('Enter'); assert.equal(await page.locator('.rg-invalid').count(), 1); assert.match(await run(() => grid.toCsv()), /""a"":\[2\]/)
  await run(() => { grid.toggleDetail(0) }); await settle(); await settle(); const two = page.locator('.rg-rows .rg-pane-main .rg-cell', { hasText: /^2$/ }); await two.click(); await page.keyboard.type('7'); await press('Enter'); assert.equal(await run(() => grid.getData()[0].l), '[1,7]')
  await run(() => { refuse = true }); await page.locator('.rg-rows .rg-pane-main .rg-cell', { hasText: /^7$/ }).click(); await page.keyboard.type('8'); await press('Enter'); assert.equal(await run(() => grid.getData()[0].l), '[1,7]'); assert.match(await page.locator('.rg-rows').textContent(), /7/)
})
await test('JSON: an open list takes over new options, locks and values of another shape', async () => {
  await mount(() => { window.lock = false; return { data: [{ id: 1, l: [['a', 1], ['b', 2]] }], columns: [{ key: 'id' }, { key: 'l', type: 'json', readOnly: () => lock }], detail: { rows: 'l' } } })
  const inner = page.locator('.rg-rows'); const cell = (text) => inner.locator('.rg-pane-main .rg-cell', { hasText: text }); const list = () => run(() => grid.getData()[0].l)
  await run(() => grid.toggleDetail(0)); await settle(); await settle(); await cell(/^2$/).click(); await page.keyboard.type('5'); await press('Enter'); assert.deepEqual(await list(), [['a', 1], ['b', 5]])
  await cell(/^b$/).click(); await page.keyboard.type('typed'); await run(() => grid.updateOptions({ readOnly: true, theme: 'dark' })); await settle(); await settle(); assert.deepEqual([await list(), await inner.getAttribute('data-theme')], [[['a', 1], ['typed', 5]], 'dark'])
  await cell(/^typed$/).click(); await page.keyboard.type('x'); await press('Enter'); assert.equal((await list())[1][0], 'typed')
  await run(() => { grid.updateOptions({ readOnly: false }); lock = true; grid.refresh() }); await settle(); await settle(); await cell(/^typed$/).click(); await page.keyboard.type('x'); await press('Enter'); assert.equal((await list())[1][0], 'typed')
  await run(() => { lock = false; grid.setValue(0, 'l', ['p', 'q']) }); await settle(); await settle(); assert.deepEqual(await inner.locator('.rg-pane-main .rg-cell').allTextContents(), ['p', 'q']); await cell(/^q$/).click(); await page.keyboard.type('r'); await press('Enter'); assert.deepEqual(await list(), ['p', 'r'])
  await cell(/^p$/).click(); await page.keyboard.type('late'); await run(() => grid.setValue(0, 'l', [{ x: 1 }, { x: 2 }])); await settle(); await settle(); assert.deepEqual([await list(), await inner.locator('.rg-pane-main .rg-cell').allTextContents()], [[{ x: 1 }, { x: 2 }], ['1', '2']])
  await run(() => { grid.updateOptions({ beforeChange: () => false }) }); await cell(/^2$/).click(); await page.keyboard.type('9'); await press('Enter'); assert.deepEqual(await list(), [{ x: 1 }, { x: 2 }])
  await run(() => grid.undo()); await settle(); await settle(); assert.deepEqual(await inner.locator('.rg-pane-main .rg-cell').allTextContents(), ['p', 'r'])
})
const served = (extra = '') => page.evaluate(async (extra) => {
  const { Grid } = await import('./index.js'); grid.destroy(); window.calls = []; window.fail = 0
  window.grid = new Grid(document.getElementById('grid'), {
    columns: [{ key: 'id', type: 'numeric', width: 110 }, { key: 'name', width: 140, summary: 'count' }],
    dataSource: { blockSize: 50, maxBlocks: 6, getRows: async ({ start, end, sort, filters, signal }) => {
      calls.push(start); await new Promise((r) => setTimeout(r, 20)); if (signal.aborted) throw new Error('aborted'); if (window.fail-- > 0) throw new Error('だめ')
      const total = filters.length ? 30 : 100000; const desc = sort[0]?.order === 'desc'
      const rows = Array.from({ length: Math.max(0, Math.min(end, total) - start) }, (_, i) => { const id = desc ? total - 1 - start - i : start + i; return { id, name: `n${id}` } })
      return extra === 'endless' ? { rows: rows.filter((r) => r.id < 120) } : { rows, total, summary: { name: `${total}件` } }
    } },
  }); await new Promise((r) => setTimeout(r, 150))
}, extra)
const wait = (ms) => page.waitForTimeout(ms)
await test('server data: loads only where scrolled to and releases what is far away; sort and filter', async () => {
  await served(); assert.equal(await run(() => grid.rowCount), 100000); assert.deepEqual(await run(() => calls), [0, 50]); assert.equal(await page.locator('.rg-pane-foot .rg-total').nth(1).textContent(), '100000件')
  await run(() => grid.scrollTo(50000, 0)); await settle(); assert.ok(await page.locator('.rg-pending').count() > 5); await wait(200); assert.equal(await page.locator('.rg-pending').count(), 0); assert.equal(await val(50000, 'name'), 'n50000')
  assert.ok((await run(() => calls)).length <= 6, String(await run(() => calls)))
  await run(() => grid.scrollTo(0, 0)); await wait(200); await run(() => grid.setValue(3, 'name', '編集')); for (const r of [1000, 3000, 6000, 9000, 12000, 15000]) { await page.evaluate((r) => grid.scrollTo(r, 0), r); await wait(130) }
  assert.deepEqual([await run(() => grid.isRowLoaded(50000)), await run(() => grid.isRowLoaded(3)), await val(3, 'name')], [false, true, '編集']); assert.equal((await run(() => grid.getChanges())).updated.length, 1)
  await run(() => grid.setSort({ key: 'id', order: 'desc' })); await wait(150); assert.equal(await val(0, 'id'), 99999); await run(() => grid.setFilter('id', { conditions: [{ op: 'lt', value: 30 }] })); await wait(150); assert.equal(await run(() => grid.rowCount), 30)
})
await test('server data: copy rows not loaded yet, retry after failure, unknown total', async () => {
  await served(); await setClip('前'); await pick(0, 0, 199, 1); await press('Control+c'); assert.equal(await clip(), '前'); await wait(250); assert.match(await page.locator('.rg-notice').textContent(), /もう一度/); await press('Control+c'); assert.equal((await clip()).split(/\r?\n/).at(-1), '199\tn199')
  await page.locator('.rg-colname').first().hover(); await page.locator('.rg-menu').first().click(); assert.equal(await page.locator('.rg-popup .rg-list').count(), 0); assert.equal(await page.locator('.rg-popup select').count(), 1); await press('Escape')
  await run(() => { window.errs = 0; grid.on('loadError', () => errs++); fail = 2; grid.scrollTo(80000, 0) }); await wait(200); assert.ok(await run(() => errs) >= 1); await wait(2600); assert.equal(await run(() => grid.isRowLoaded(80000)), true)
  await served('endless'); assert.equal(await run(() => grid.rowCount), 101); for (let i = 0; i < 4; i++) { await run(() => grid.scrollTo(grid.rowCount - 1, 0)); await wait(200) } assert.equal(await run(() => grid.rowCount), 120)
})
await test('incoming data: adding, updating and removing keeps the selection, edits and scroll position', async () => {
  await mount(() => ({ rowId: 'id', flashChanges: true, data: Array.from({ length: 1000 }, (_, i) => ({ id: i, v: i, t: '' })), columns: [{ key: 'id', type: 'numeric' }, { key: 'v', type: 'numeric', summary: 'sum' }, { key: 't' }] }))
  await run(() => { grid.setValue(2, 'v', -5); grid.syncRows({ upsert: [{ id: 1, v: 100 }, { id: 2, v: 200 }, { id: 5000, v: 1, t: '新' }] }) }); await wait(60)
  assert.deepEqual([await val(1, 'v'), await val(1, 't'), await val(2, 'v'), await run(() => grid.rowCount)], [100, '', -5, 1001]); assert.equal(await page.locator('.rg-flash').count(), 1); assert.deepEqual((await run(() => grid.getChanges())).updated[0].changes, [{ key: 'v', oldValue: 200, newValue: -5 }]); await wait(800); assert.equal(await page.locator('.rg-flash').count(), 0)
  await run(() => grid.setSort({ key: 'v', order: 'desc' })); await run(() => { grid.select({ top: 500, left: 2 }); grid.focus() }); await settle(); const id = await val(500, 'id'); const y = () => page.locator('.rg-marks .rg-active').first().evaluate((e) => e.getBoundingClientRect().top); const y0 = await y()
  await page.keyboard.type('途中'); await run(() => { grid.syncRows({ upsert: [{ id: 9001, v: 99999 }, { id: 9002, v: 99998 }] }); grid.syncRows({ remove: [999] }) }); await wait(60)
  assert.equal((await sel())[0], 501); assert.ok(Math.abs(await y() - y0) < 1); await press('Enter'); assert.deepEqual(await page.evaluate((id) => grid.getData().find((r) => r.id === id).t, id), '途中')
})
await test('streaming: adds rows as they arrive and keeps the selection; reads NDJSON', async () => {
  await mount(() => ({ data: [{ a: 0 }], columns: [{ key: 'a', type: 'numeric' }] })); await pick(0, 0)
  const r = await run(async () => {
    const { readNdjson } = await import('./index.js'); const enc = new TextEncoder(); let n = 1
    const body = new ReadableStream({ async pull(c) { await new Promise((r) => setTimeout(r, 15)); if (n > 3000) return c.close(); let s = ''; for (let i = 0; i < 300; i++) s += JSON.stringify({ a: n++, s: 'あ' }) + '\n'; const b = enc.encode(s); c.enqueue(b.slice(0, 1001)); c.enqueue(b.slice(1001)) } })
    const p = grid.stream(readNdjson(new Response(body))); let mid = 1; while (mid === 1) { await new Promise((r) => setTimeout(r, 5)); mid = grid.rowCount } return [await p, mid, grid.rowCount, grid.getValue(3000, 'a'), grid.canUndo]
  })
  assert.equal(r[0], 3000); assert.ok(r[1] > 1 && r[1] < 3001, String(r[1])); assert.deepEqual(r.slice(2), [3001, 3000, false]); assert.deepEqual(await sel(), [0, 0, 0, 0])
})
await test('status bar and side panel: totals, column visibility and order, grouping, filters', async () => {
  await grouped(); await run(() => grid.updateOptions({ groupBy: [], statusBar: true, sidePanel: 'columns' })); const status = async () => { await wait(90); return (await page.locator('.rg-status').innerText()).replace(/\s+/g, ' ') }
  await run(() => grid.openPanel('columns')); await pick(0, 2, 2, 3); assert.match(await status(), /^6 行 平均: 11.6+7? 件数: 6 合計: 35 最小: 5 最大: 20$/); assert.deepEqual(await run(() => grid.getSelectionStats()), { cells: 6, count: 6, numbers: 3, sum: 35, avg: 35 / 3, min: 5, max: 20 })
  await page.screenshot({ path: 'test/shots/panel.png' }); const panel = page.locator('.rg-side')
  await panel.getByLabel('item', { exact: true }).uncheck(); assert.deepEqual(await run(() => grid.getColumnState().hidden), ['item']); await panel.getByLabel('item', { exact: true }).check()
  await panel.getByRole('button', { name: 'item 上へ' }).focus(); await press('Enter'); assert.deepEqual(await run(() => grid.getColumnState().order), ['id', 'item', 'area', 'n']); await press('Enter'); assert.deepEqual(await run(() => grid.getColumnState().order), ['item', 'id', 'area', 'n'])
  await panel.getByLabel('列を選んで追加').selectOption({ label: 'area' }); assert.equal(await run(() => grid.rowCount), 9); await pick(0, 3, 8, 3); assert.match(await status(), /^6 行 .*合計: 73/); await panel.getByRole('button', { name: 'area グループ化を解除' }).click(); assert.equal(await run(() => grid.rowCount), 6)
  await panel.getByRole('button', { name: '絞り込み', exact: true }).click(); await panel.getByRole('button', { name: 'area' }).click(); await panel.locator('.rg-list label').filter({ hasText: '東' }).click(); await panel.getByRole('button', { name: '適用' }).click()
  assert.equal(await run(() => grid.rowCount), 3); assert.match(await status(), /^6 行中 3 行/); assert.equal(await panel.locator('.rg-sidefilter.rg-checked').count(), 1); await page.screenshot({ path: 'test/shots/panel-filter.png' })
  await panel.getByRole('button', { name: '絞り込み', exact: true }).click(); assert.equal(await page.locator('.rg-sidebody').isVisible(), false); await run(() => grid.updateOptions({ sidePanel: false, statusBar: false })); assert.equal(await page.locator('.rg-side, .rg-status').count(), 0)
})
await test('announcements: moved cell, range, sorting, choices', async () => {
  await mount(() => ({ ariaLabel: '名簿', data: [{ a: 'x', b: null, c: '東' }, { a: 'y', b: 2, c: '西' }], columns: [{ key: 'a', title: '名前', readOnly: true }, { key: 'b', title: '数', type: 'numeric', required: true }, { key: 'c', title: '地域', type: 'select', options: ['東', '西'] }] })); const said = async () => { await wait(110); return page.locator('.rg-live').textContent() }
  assert.deepEqual(await page.locator('#grid').evaluate((e) => [e.getAttribute('role'), e.getAttribute('aria-label')]), ['group', '名簿'])
  await pick(1, 0); await press('ArrowUp'); assert.equal(await said(), 'x, 名前, 1行目, 編集できません'); await press('ArrowRight'); assert.equal(await said(), '（空白）, 数, 1行目, 入力してください'); await press('Shift+ArrowDown'); assert.equal(await said(), '2行 1列を選択')
  await run(() => grid.setSort({ key: 'a', order: 'desc' })); assert.equal(await said(), '名前 降順で並べ替えました'); await pick(0, 2); await press('Enter'); assert.equal(await page.locator('.rg-input').getAttribute('role'), 'combobox')
  const a = await page.locator('.rg-input').getAttribute('aria-activedescendant'); assert.equal(await page.locator(`#${a}`).textContent(), '西'); await press('Escape'); assert.equal(await page.locator('.rg-input').getAttribute('role'), null)
})
await test('touch: the keyboard opens only for typing text, not over the calendar or choices', async () => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); const p = await phone.newPage(); await p.goto(page.url())
  await p.evaluate(async () => {
    const { Grid } = await import('./index.js'); document.body.innerHTML = '<div id="t" style="height:400px"></div>'; window.log = []
    window.g = new Grid(document.getElementById('t'), { data: [{ a: 'x', d: '2026-12-23', s: '東' }, { a: 'y', d: null, s: '西' }], columns: [{ key: 'a', width: 90 }, { key: 'd', type: 'date', width: 120 }, { key: 's', type: 'select', options: ['東', '西'], width: 80 }] })
    for (const n of ['focus', 'blur', 'editStart', 'editEnd']) g.on(n, () => log.push(n))
    // The keyboard opens when an input whose inputmode is not none gets the focus
    window.shown = 0; document.addEventListener('focusin', (e) => { if (e.target.inputMode !== 'none') shown++ })
  })
  const input = p.locator('.rg-input'); const mode = () => input.evaluate((e) => [e.inputMode, document.activeElement === e, shown]); const cell = async (x, y) => { await p.touchscreen.tap(x, y); await p.waitForTimeout(60) }
  const at = await p.evaluate(() => { const b = (t) => { const r = [...document.querySelectorAll('.rg-cell')].find((c) => c.textContent.includes(t)).getBoundingClientRect(); return [r.x + 20, r.y + r.height / 2] }; return { a: b('x'), d: b('2026'), s: b('東') } })
  await cell(...at.d); assert.deepEqual(await mode(), ['none', true, 0]); assert.equal(await p.locator('.rg-calendar').count(), 0)
  await cell(...at.d); assert.equal(await p.locator('.rg-calendar').count(), 1); assert.deepEqual(await mode(), ['none', true, 0]); await p.screenshot({ path: 'test/shots/phone-date.png' })
  await p.locator('.rg-day:not(.rg-other)').getByText('10', { exact: true }).tap(); assert.equal(await p.evaluate(() => g.getValue(0, 'd')), '2026-12-10'); assert.deepEqual(await mode(), ['none', true, 0])
  await cell(...at.d); await input.tap(); await p.waitForTimeout(60); assert.equal(await p.locator('.rg-calendar').count(), 0); assert.deepEqual(await mode(), ['', true, 1]); await input.fill('2027/1/5'); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => g.getValue(0, 'd')), '2027-01-05')
  await cell(...at.s); await cell(...at.s); assert.equal(await p.locator('.rg-options .rg-item').count(), 2); assert.deepEqual(await mode(), ['none', true, 1]); await input.tap(); await p.waitForTimeout(60); assert.equal(await p.locator('.rg-options .rg-item').count(), 2); assert.deepEqual(await mode(), ['', true, 2]); await p.locator('.rg-options .rg-item').nth(1).tap(); assert.equal(await p.evaluate(() => g.getValue(0, 's')), '西')
  await cell(...at.a); assert.deepEqual(await mode(), ['none', true, 2]); await p.evaluate(() => (log.length = 0)); await cell(...at.a); assert.deepEqual(await mode(), ['', true, 3]); await p.keyboard.type('z'); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => g.getValue(0, 'a')), 'xz'); assert.deepEqual(await p.evaluate(() => log), ['editStart', 'editEnd'])
  await phone.close()
})
await test('range selection by touch: expand with handles, copy and paste, switch to autofill', async () => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 640 }, hasTouch: true, isMobile: true, permissions: ['clipboard-read', 'clipboard-write'] }); const p = await phone.newPage(); await p.goto(page.url())
  p.on('pageerror', (e) => errors.push(String(e)))
  await p.evaluate(async () => {
    const { Grid } = await import('./index.js'); document.body.innerHTML = '<div id="t" style="height:400px"></div>'
    window.g = new Grid(document.getElementById('t'), { data: Array.from({ length: 200 }, (_, r) => Object.fromEntries(Array.from({ length: 12 }, (_, c) => [`c${c}`, r * 100 + c]))), columns: Array.from({ length: 12 }, (_, c) => ({ key: `c${c}`, type: 'numeric', width: 80 })) })
  })
  const cdp = await phone.newCDPSession(p); const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const drag = async (from, to, hold = 120) => { await send('touchStart', ...from); for (let i = 1; i <= 8; i++) { await send('touchMove', from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8); await p.waitForTimeout(16) } await p.waitForTimeout(hold); await send('touchEnd'); await p.waitForTimeout(80) }
  const cell = (r, c) => p.evaluate(([r, c]) => { const b = [...document.querySelectorAll('.rg-cell')].find((e) => e.textContent === String(r * 100 + c)).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] }, [r, c])
  const mid = async (q) => { const b = await p.locator(q).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
  const got = () => p.evaluate(() => { const r = g.getSelection().at(-1); return [r.top, r.left, r.bottom, r.right] }); const top = () => p.locator('.rg-scroll').evaluate((e) => [e.scrollLeft, e.scrollTop])
  const press = async (name) => { await p.locator(`.rg-touchbar [data-name=${name}]`).tap(); await p.waitForTimeout(80) }; const tap = async (r, c) => { await p.touchscreen.tap(...await cell(r, c)); await p.waitForTimeout(80) }
  await tap(3, 1); assert.deepEqual(await got(), [3, 1, 3, 1]); assert.equal(await p.locator('.rg-grip:visible').count(), 2); assert.equal(await p.locator('.rg-handle').count(), 0)
  await drag(await mid('.rg-end'), (([x, y]) => [x + 45, y + 8])(await cell(5, 2))); assert.deepEqual(await got(), [3, 1, 5, 2]); assert.deepEqual(await top(), [0, 0])
  await drag(await mid('.rg-start'), (([x, y]) => [x - 38, y - 8])(await cell(2, 0))); assert.deepEqual(await got(), [2, 0, 5, 2]); await p.screenshot({ path: 'test/shots/phone-range.png' })
  await drag(await mid('.rg-end'), (([x, y]) => [x + 38, y + 8])(await cell(2, 0))); assert.deepEqual(await got(), [2, 0, 2, 0])
  // Going past the opposite corner swaps the direction
  await tap(4, 2); await drag(await mid('.rg-end'), (([x, y]) => [x - 38, y - 8])(await cell(3, 1))); assert.deepEqual(await got(), [3, 1, 4, 2])
  await press('copy'); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '301\t302\r\n401\t402'); assert.equal(await p.locator('.rg-copied').count(), 1)
  await tap(7, 0); await press('paste'); await p.waitForTimeout(120); assert.deepEqual(await p.evaluate(() => [g.getValue(7, 'c0'), g.getValue(8, 'c1')]), [301, 402]); await p.evaluate(() => g.undo())
  // Autofill applies only once after pressing the button
  await p.evaluate(() => g.select({ top: 1, left: 1, bottom: 2, right: 1 })); await p.waitForTimeout(60); await press('autofill'); await p.waitForTimeout(60); assert.equal(await p.locator('.rg-grip:visible').count(), 1); assert.equal(await p.locator('[data-name=autofill]').getAttribute('aria-pressed'), 'true'); await p.screenshot({ path: 'test/shots/phone-fill.png' })
  await p.evaluate(() => g.setValue(2, 'c1', 111)); await drag(await mid('.rg-end'), await cell(5, 1)); assert.deepEqual(await p.evaluate(() => [3, 4, 5].map((r) => g.getValue(r, 'c1'))), [121, 131, 141]); assert.equal(await p.locator('.rg-grip:visible').count(), 2)
  await drag(await mid('.rg-end'), await cell(7, 2)); assert.equal(await p.evaluate(() => g.getValue(7, 'c1')), 701)
  // Touching a handle without moving it counts as touching the cell under it
  await p.evaluate(() => { window.edits = 0; g.on('editStart', () => edits++) }); await tap(6, 1); await p.touchscreen.tap(...(([x, y]) => [x + 34, y + 6])(await cell(6, 1))); await p.waitForTimeout(80); assert.equal(await p.evaluate(() => edits), 1); await p.keyboard.press('Escape')
  // Dragging to the edge scrolls, and swiping outside the handles scrolls
  await tap(5, 0); const r = await p.locator('.rg-view').boundingBox(); await drag(await mid('.rg-end'), [200, r.y + r.height - 6], 400); assert.ok((await got())[2] > 14, String(await got())); assert.ok((await top())[1] > 40)
  await p.evaluate(() => g.scrollTo(0, 0)); await p.waitForTimeout(80); const kept = await got(); await drag(await cell(9, 0), await cell(3, 0), 100); assert.ok((await top())[1] > 60); assert.deepEqual(await got(), kept)
  await p.evaluate(() => { g.scrollTo(0, 0); g.updateOptions({ locale: 'en' }) }); await p.waitForTimeout(80)
  // When a column header is selected, only the columns expand
  const head = await p.locator('.rg-pane-colhead .rg-cell, .rg-colname').nth(1).boundingBox(); await p.touchscreen.tap(head.x + 20, head.y + head.height / 2); await p.waitForTimeout(80); const cols = await got(); await drag(await mid('.rg-end'), (([x, y]) => [x + 80, y + 60])(await mid('.rg-end'))); assert.deepEqual(await got(), [0, cols[1], 199, cols[3] + 1])
  await tap(3, 0); await press('moreActions'); assert.ok(await p.locator('.rg-popup').isVisible()); assert.equal(await p.locator('.rg-touchbar').isVisible(), false); await p.screenshot({ path: 'test/shots/phone-menu.png' }); await p.getByRole('menuitem', { name: 'Cut' }).tap(); assert.equal(await p.evaluate(() => g.getValue(3, 'c0')), null)
  await p.evaluate(() => g.updateOptions({ readOnly: true })); await p.waitForTimeout(60); assert.deepEqual(await p.locator('.rg-touchbar button:visible').allTextContents(), ['Copy', '⋯']); await p.evaluate(() => g.updateOptions({ touchBar: false })); await p.waitForTimeout(60); assert.equal(await p.locator('.rg-touchbar').isVisible(), false); assert.equal(await p.locator('.rg-grip:visible').count(), 2)
  await phone.close()
})
await test('language: type and copy German numbers, calendar, switch while running', async () => {
  await run(async () => { const { registerLocales } = await import('./index.js'); const { de } = await import('./locales.js'); registerLocales({ de }) })
  await mount(() => ({ locale: 'de', statusBar: true, sidePanel: 'columns', pagination: { pageSize: 2, pageSizes: [2, 5] }, data: [{ n: 1234.5, p: 0.5, d: '2027-01-05' }, { n: 2, p: 1, d: null }, { n: 3, p: 1, d: null }], columns: [{ key: 'n', type: 'numeric', format: { minimumFractionDigits: 2 } }, { key: 'p', type: 'numeric' }, { key: 'd', type: 'date' }] }))
  assert.deepEqual(await run(() => [grid.getText(0, 'n'), grid.getText(0, 'p')]), ['1.234,50', '0,5']); await pick(0, 0, 0, 1); await press('Control+c'); assert.equal((await clip()).trim(), '1234,5\t0,5'); await pick(1, 0); await press('Control+v'); assert.deepEqual([await val(1, 'n'), await val(1, 'p')], [1234.5, 0.5])
  await pick(0, 0); await press('F2'); assert.equal(await page.locator('.rg-input').inputValue(), '1234,5'); await page.locator('.rg-input').fill('2.000,25'); await press('Enter'); assert.equal(await val(0, 'n'), 2000.25); assert.match(await run(() => grid.toCsv()), /2000\.25,0\.5/)
  await pick(0, 2); await press('F2'); assert.equal(await page.locator('.rg-month strong').textContent(), 'Januar 2027'); assert.equal(await page.locator('.rg-days span').first().textContent(), 'M'); await press('Escape')
  assert.match(await page.locator('.rg-status').textContent(), /3 Zeilen/); await run(() => grid.updateOptions({ locale: 'ja' })); await settle(); assert.match(await page.locator('.rg-status').textContent(), /3 行/); assert.equal(await page.locator('.rg-status').count(), 1); assert.equal(await page.locator('.rg-side').count(), 1); assert.equal(await page.locator('.rg-pager').getAttribute('aria-label'), 'ページ送り'); assert.equal(await run(() => grid.getText(0, 'n')), '2,000.25')
  await run(() => grid.updateOptions({ locale: 'en', pagination: false, sidePanel: false, statusBar: false }))
})
const tool = (name) => page.locator(`.rg-toolbar [data-item=${name}]`)
const barField = () => page.locator('.rg-formula textarea')
await test('toolbar: formats, colors, font size, merging, undo', async () => {
  await pick(1, 1, 2, 2); await tool('bold').click(); await settle()
  assert.deepEqual(await run(() => [grid.getFormat(1, 'customer').bold, grid.getFormat(2, 'product').bold]), [true, true]); assert.equal(await tool('bold').getAttribute('aria-pressed'), 'true')
  assert.ok(await run(() => document.activeElement.classList.contains('rg-input')))
  await tool('color').click(); assert.equal(await tool('color').getAttribute('aria-expanded'), 'true')
  // Pressing the same button again closes the list
  await tool('color').click(); await wait(30); assert.equal(await page.locator('.rg-popup').count(), 0); assert.equal(await tool('color').getAttribute('aria-expanded'), 'false')
  await tool('color').click(); await page.locator('.rg-popup .rg-color').nth(1).click(); assert.equal(await run(() => grid.getFormat(1, 'customer').color), '#d32f2f')
  await tool('fontSize').click(); await page.getByRole('menuitemradio', { name: '18' }).click(); await settle(); assert.equal(await tool('fontSize').textContent(), '18')
  await tool('align').click(); await page.getByRole('menuitemradio', { name: '中央' }).first().click(); await settle(); assert.equal(await run(() => grid.getFormat(2, 'product').align), 'center')
  await tool('merge').click(); await settle(); assert.equal(await tool('merge').getAttribute('aria-pressed'), 'true'); assert.equal(await run(() => grid.getMerges().length), 2); await page.screenshot({ path: 'test/shots/toolbar.png' })
  for (let i = 0; i < 5; i++) await tool('undo').click(); await settle()
  assert.deepEqual(await run(() => [grid.getFormat(1, 'customer'), grid.getMerges().length, grid.canUndo]), [{}, 1, false]); assert.equal(await tool('undo').getAttribute('aria-disabled'), 'true')
  // Pressing an unavailable button keeps the focus in the grid
  await tool('undo').click({ force: true }); assert.ok(await run(() => document.activeElement.classList.contains('rg-input')))
  // A press while editing saves the text first
  await pick(4, 1); await page.keyboard.type('abc'); await tool('italic').click(); assert.deepEqual([await val(4, 'customer'), await run(() => grid.getFormat(4, 'customer').italic)], ['abc', true])
  // Works with the keyboard alone
  await tool('undo').focus(); await press('ArrowLeft', 'ArrowLeft'); assert.equal(await run(() => document.activeElement.dataset.item), 'merge'); await press('ArrowLeft', 'Enter'); await press('Escape'); assert.equal(await page.locator('.rg-popup').count(), 0)
})
await test('formula bar: view, edit, cancel, and move between the cell and the bar', async () => {
  await mount(() => ({ formulas: true, data: [[2, 3, '=A1*B1'], [4, 5, null]], columns: [{ type: 'numeric' }, { type: 'numeric' }, { type: 'numeric' }] }))
  await run(() => { window.fired = []; for (const k of ['editStart', 'editEnd', 'focus', 'blur']) grid.on(k, () => fired.push(k)) })
  await pick(0, 2); assert.equal(await barField().inputValue(), '=A1*B1'); assert.equal(await page.locator('.rg-name').textContent(), 'C1')
  // A click alone does not start editing
  await run(() => { fired.length = 0 }); await barField().click(); assert.deepEqual(await run(() => [fired.join(), grid.isEditing]), ['', false])
  await barField().fill('=A1+B1'); await settle(); assert.equal(await run(() => grid.isEditing), true); assert.equal(await page.locator('.rg-input').inputValue(), '=A1+B1')
  await press('Enter'); assert.equal(await val(0, 2), 5); assert.deepEqual(await sel(), [1, 2, 1, 2]); assert.equal(await run(() => fired.join()), 'editStart,editEnd'); assert.equal(await barField().inputValue(), '')
  await pick(0, 0); await barField().fill('9'); await press('Escape'); assert.equal(await val(0, 0), 2); assert.equal(await barField().inputValue(), '2')
  await barField().fill('8'); await page.getByRole('button', { name: '確定' }).click(); await settle(); assert.equal(await val(0, 0), 8); assert.deepEqual(await sel(), [0, 0, 0, 0]); assert.equal(await page.locator('.rg-formula button:visible').count(), 0)
  // Text typed in the cell is mirrored, and typing can continue in the bar
  await page.keyboard.type('12'); await settle(); assert.equal(await barField().inputValue(), '12'); await barField().click(); await press('End'); await page.keyboard.type('3'); await press('Tab'); assert.equal(await val(0, 0), 123); assert.deepEqual(await sel(), [0, 1, 0, 1])
  // Clicking another cell while editing saves
  await barField().fill('77'); const v = await page.locator('.rg-view').boundingBox(); await page.mouse.click(v.x + 46 + 40, v.y + 30 + 28 + 14); await settle(); assert.equal(await val(0, 1), 77); assert.deepEqual(await sel(), [1, 0, 1, 0]); assert.equal(await run(() => fired.includes('blur')), false)
  // The box grows with line breaks
  await barField().click(); await press('End'); const h = (await barField().boundingBox()).height; await press('Alt+Enter'); await page.keyboard.type('x'); assert.ok((await barField().boundingBox()).height > h + 8); await press('Enter'); assert.equal(await val(1, 0), '4\nx'); assert.ok((await barField().boundingBox()).height <= h)
  await run(() => grid.undo()); await settle(); await pick(1, 0); assert.equal(await barField().inputValue(), '4')
  // Text being composed by an IME stays intact
  await barField().fill(''); const cdp = await ctx.newCDPSession(page); await cdp.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 }); await cdp.send('Input.insertText', { text: '日本' }); await press('Enter'); assert.equal(await val(1, 0), '日本')
})
await test('formula bar: locked cells, choices, dates, passwords', async () => {
  await mount(() => ({ data: [{ id: 1, s: 'a', d: '2027-01-05', p: 'secret', c: true }], columns: [{ key: 'id', title: '番号', readOnly: true }, { key: 's', type: 'select', options: [{ value: 'a', label: '甲' }, { value: 'b', label: '乙' }] }, { key: 'd', type: 'date' }, { key: 'p', type: 'password' }, { key: 'c', type: 'checkbox' }], beforeEdit: (x) => x.column.key !== 'd' || !window.locked }))
  await pick(0, 0); assert.equal(await page.locator('.rg-name').textContent(), '番号 1'); assert.equal(await barField().evaluate((e) => e.readOnly), true); await barField().click(); await press('Enter'); assert.ok(await run(() => document.activeElement.classList.contains('rg-input')))
  await pick(0, 1); assert.equal(await barField().inputValue(), '甲'); await barField().fill('乙'); await press('Enter'); assert.equal(await val(0, 's'), 'b')
  // After moving here from the choices in the cell, the typed text decides
  await pick(0, 1); await press('F2'); assert.equal(await page.locator('.rg-options').count(), 1); await barField().fill('甲'); assert.equal(await page.locator('.rg-options').count(), 0); await press('Enter'); assert.equal(await val(0, 's'), 'a')
  await pick(0, 2); await barField().fill('2027/2/3'); await press('Enter'); assert.equal(await val(0, 'd'), '2027-02-03')
  await run(() => { window.locked = true }); await pick(0, 2); await barField().click(); await page.keyboard.type('9'); assert.equal(await barField().inputValue(), '2027-02-03')
  await pick(0, 3); assert.equal(await barField().inputValue(), '•••'); assert.equal(await barField().evaluate((e) => e.readOnly), true); await pick(0, 4); assert.equal(await barField().evaluate((e) => e.readOnly), true)
})
await test('toolbar and formula bar: options, low grids, language', async () => {
  const seen = () => run(() => [!!document.querySelector('.rg-toolbar'), !!document.querySelector('.rg-formula'), document.querySelector('.rg-scroll').offsetTop])
  const set = async (o) => { await page.evaluate((o) => grid.updateOptions(o), o); await settle() }
  assert.deepEqual(await seen(), [true, true, 68]); await set({ toolbar: false }); assert.deepEqual(await seen(), [false, true, 32]); await set({ formulaBar: false }); assert.deepEqual(await seen(), [false, false, 0])
  await set({ toolbar: true, formulaBar: true, readOnly: true }); assert.deepEqual(await seen(), [false, true, 32]); await set({ readOnly: false, allowFormat: false }); assert.deepEqual(await page.locator('.rg-toolbar > *').evaluateAll((l) => l.map((e) => e.dataset.item ?? '|')), ['undo', 'redo', '|', 'columnType', '|', 'merge'])
  await set({ allowFormat: true, toolbar: ['bold', null, 'undo'] }); assert.deepEqual(await page.locator('.rg-toolbar button').evaluateAll((l) => l.map((e) => e.dataset.item)), ['bold', 'undo'])
  await run(() => { document.getElementById('grid').style.height = '200px' }); await wait(60); assert.deepEqual(await seen(), [false, false, 0]); await run(() => { document.getElementById('grid').style.height = '' }); await wait(60); assert.deepEqual(await seen(), [true, true, 68])
  // The box stays while typing, even if the grid gets lower
  await pick(0, 1); await barField().fill('zz'); await run(() => { document.getElementById('grid').style.height = '200px' }); await wait(60); assert.deepEqual(await seen(), [false, true, 32]); await press('Enter'); assert.equal(await val(0, 'customer'), 'zz'); await run(() => { document.getElementById('grid').style.height = '' }); await wait(60)
  await set({ locale: 'en' }); assert.deepEqual(await run(() => [document.querySelectorAll('.rg-toolbar').length, document.querySelectorAll('.rg-formula').length, document.querySelector('.rg-toolbar button').title]), [1, 1, 'Bold'])
  await run(() => grid.destroy()); assert.equal(await page.locator('#grid > *').count(), 0); await page.goto(base)
})
await test('toolbar and formula bar: phone width', async () => {
  const phone = await browser.newContext({ viewport: { width: 360, height: 700 }, hasTouch: true, isMobile: true }); const p = await phone.newPage(); await p.goto(base); await p.waitForFunction(() => window.grid)
  assert.equal(await p.locator('.rg-toolbar').evaluate((e) => e.offsetHeight), 36); assert.ok(await p.locator('.rg-toolbar.rg-more').count()); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.evaluate(() => grid.select({ top: 1, left: 1 })); await p.locator('[data-item=bold]').tap(); await p.waitForTimeout(60); assert.equal(await p.evaluate(() => grid.getFormat(1, 'customer').bold), true); assert.equal(await p.evaluate(() => document.activeElement.inputMode), 'none')
  await p.locator('.rg-formula textarea').tap(); await p.locator('.rg-formula textarea').fill('スマホ'); await p.waitForTimeout(60); await p.screenshot({ path: 'test/shots/phone-bars.png' })
  await p.getByRole('button', { name: '確定' }).tap(); await p.waitForTimeout(60); assert.equal(await p.evaluate(() => grid.getValue(1, 'customer')), 'スマホ'); assert.equal(await p.evaluate(() => document.activeElement.inputMode), 'none')
  await p.locator('.rg-toolbar').evaluate((e) => { e.scrollLeft = 999 }); await p.waitForTimeout(60); assert.equal(await p.locator('.rg-toolbar.rg-more').count(), 0); await phone.close()
})
const width = (key) => page.evaluate((k) => grid.getCellRect(0, k)?.width, key)
const textAt = (row, key) => page.evaluate(([r, k]) => grid.getText(r, k), [row, key])
const choose = async (...labels) => { for (const l of labels) await page.locator('.rg-popup').getByRole('menuitem', { name: l }).or(page.locator('.rg-popup').getByRole('menuitemradio', { name: l })).or(page.locator('.rg-popup .rg-color').and(page.getByLabel(l))).first().click(); await settle() }
await test('automatic widths: fit the content, stay where set by hand, and grow for new values', async () => {
  await mount(() => ({
    data: Array.from({ length: 3000 }, (_, i) => ({ s: i % 9, name: i === 3 ? 'A customer with quite a long name' : 'x', long: 'word '.repeat(200), n: i === 2500 ? 123456789012 : 1, fix: 1, max: 'wide text here '.repeat(3), e: null })),
    columns: [{ key: 's', type: 'numeric' }, { key: 'name' }, { key: 'long' }, { key: 'n', type: 'numeric', format: '#,##0' }, { key: 'fix', width: 77 }, { key: 'max', maxWidth: 120 }, { key: 'e' }],
  }))
  const [s, name, long, n, fix, max, e] = await run(() => grid.getColumns().map((c) => grid.getColumnWidth(c.key)))
  assert.ok(s < 90 && name > 180 && name < 300, `${s} ${name}`); assert.deepEqual([long, fix, max, e], [400, 77, 120, 110])
  const cut = () => run(() => [...document.querySelectorAll('.rg-pane-main .rg-cell.rg-right')].filter((x) => x.scrollWidth > x.clientWidth).map((x) => [x.textContent, x.scrollWidth, x.clientWidth]))
  // A number that was not in the sample widens the column when it comes into view
  await run(() => { grid.setColumnWidth('long', 60); grid.scrollTo(2500, 3) }); await settle(); assert.deepEqual(await cut(), []); assert.ok(await run(() => grid.getColumnWidth('n')) > n); assert.ok(await page.getByText('123,456,789,012').isVisible())
  await run(() => grid.scrollTo(0, 0)); await settle(); await run(() => grid.setValues([{ row: 0, key: 'e', value: 'typed text that is long' }])); assert.ok(await width('e') > 130)
  // Widths set by hand are part of the state, automatic ones are not
  assert.deepEqual(await run(() => grid.getColumnState().widths), [['long', 60]]); await run(() => grid.setColumnWidth('name', 50)); assert.equal(await width('name'), 50); await run(() => grid.setColumnWidth('name', null)); assert.equal(await width('name'), name); assert.deepEqual(await run(() => grid.getColumnState().widths), [['long', 60]])
  await run(() => grid.setColumnWidth('name', 60)); await settle()
  const head = await page.locator('.rg-colname', { hasText: 'name' }).boundingBox(); await page.mouse.dblclick(head.x + head.width - 1, head.y + 10); await settle(); assert.equal(await width('name'), name)
  await run(() => grid.updateOptions({ colWidth: 90 })); assert.deepEqual([await width('s'), await width('name'), await width('fix')], [90, 90, 77])
})
await test('automatic heights: on by default, follow edits, undo and widths, and stay with their rows', async () => {
  await mount(() => ({ data: [{ a: 'x', b: 'y' }, { a: 'two\nlines', b: 'y' }, { a: 'x', b: 'word '.repeat(40) }, { a: 'x', b: 'y' }], columns: [{ key: 'a' }, { key: 'b', wrap: true, width: 200 }] }))
  const h = () => run(() => [0, 1, 2, 3].map((r) => grid.getCellRect(r, 'a')?.height)); const first = await h()
  assert.deepEqual([first[0], first[3]], [28, 28]); assert.ok(first[1] > 40 && first[2] > first[1])
  await run(() => grid.setValues([{ row: 0, key: 'a', value: '1\n2\n3' }])); await settle(); assert.ok((await h())[0] > first[1]); await run(() => grid.undo()); await settle(); assert.deepEqual(await h(), first)
  await run(() => grid.insertRows(0)); await settle(); assert.deepEqual((await h()).slice(1), first.slice(0, 3)); await run(() => grid.undo()); await settle(); assert.deepEqual(await h(), first)
  await run(() => grid.removeRows(1)); await settle(); assert.deepEqual((await h()).slice(0, 2), [28, first[2]]); await run(() => grid.undo()); await settle(); assert.deepEqual(await h(), first)
  await run(() => grid.setColumnWidth('b', 400)); await settle(); assert.ok((await h())[2] < first[2]); await run(() => grid.setRowHeight(2, 30)); await settle(); assert.equal((await h())[2], 30)
  await run(() => { grid.selectRows(2, 2); grid.focus() }); await page.locator('.rg-rownum').nth(3).click({ button: 'right' }); await choose('行の高さを内容に合わせる'); assert.ok((await h())[2] > 40)
  await run(() => grid.updateOptions({ autoRowHeight: false })); await settle(); assert.deepEqual(await h(), [28, 28, 28, 28])
})
await test('lines, stripes, headers and padding', async () => {
  await mount(() => ({ data: Array.from({ length: 6 }, (_, i) => ({ a: i, b: 'x' })), columns: [{ key: 'a', type: 'numeric' }, { key: 'b', headerStyle: { background: 'gold', align: 'right' } }], gridLines: { color: 'rgb(1, 2, 3)', vertical: false, horizontal: { style: 'double' } }, stripes: true, headerStyle: { background: '#22405f', fontSize: 16 }, cellPadding: { x: 20, y: 10 } }))
  const css = (q, ...names) => page.locator(q).first().evaluate((e, names) => names.map((n) => getComputedStyle(e)[n]), names)
  assert.deepEqual(await css('.rg-pane-main .rg-cell', 'borderBottomStyle', 'borderBottomWidth', 'borderBottomColor', 'borderRightWidth', 'paddingLeft'), ['double', '3px', 'rgb(1, 2, 3)', '0px', '20px'])
  assert.ok(await run(() => grid.getCellRect(0, 'a').height) >= 38)
  assert.deepEqual(await css('.rg-colname', 'backgroundColor', 'color'), ['rgb(34, 64, 95)', 'rgb(255, 255, 255)']); assert.deepEqual(await css('.rg-colname:nth-child(2)', 'backgroundColor', 'textAlign'), ['rgb(255, 215, 0)', 'right'])
  const striped = () => run(() => [0, 1, 2, 3, 4, 5].map((r) => { const b = grid.getCellRect(r, 'b'); return b.height ? Number(document.elementsFromPoint(b.x + 5, b.y + 5).some((e) => e.classList.contains('rg-stripe'))) : '-' }).join(''))
  assert.equal(await striped(), '010101'); await run(() => grid.hideRows([1])); await settle(); assert.equal(await striped(), '0-1010')
  await page.locator('.rg-colname').first().click(); await settle(); assert.notEqual((await css('.rg-colname', 'backgroundColor'))[0], 'rgb(34, 64, 95)')
  for (const [gridLines, want] of [[false, ['0px', '0px']], ['horizontal', ['1px', '0px']], ['vertical', ['0px', '1px']], [true, ['1px', '1px']]]) { await page.evaluate((gridLines) => grid.updateOptions({ gridLines }), gridLines); assert.deepEqual(await css('.rg-pane-main .rg-cell', 'borderBottomWidth', 'borderRightWidth'), want) }
})
await test('borders: sides, inside, and the line and color from the menu', async () => {
  await mount(() => ({ data: Array.from({ length: 4 }, () => ({ a: 1, b: 2, c: 3 })) }))
  const border = (r, k) => page.evaluate(([r, k]) => grid.getFormat(r, k).border, [r, k])
  await run(() => grid.setBorder('inside', '1px solid red', { top: 0, left: 0, bottom: 1, right: 1 })); assert.deepEqual([await border(0, 'a'), await border(0, 'b'), await border(1, 'b')], [undefined, { left: '1px solid red' }, { top: '1px solid red', left: '1px solid red' }]); await run(() => grid.undo())
  await pick(1, 1, 2, 2); await tool('border').click(); await choose('左'); assert.deepEqual([await border(1, 'b'), await border(1, 'c')], [{ left: '2px solid currentColor' }, undefined])
  await tool('border').click(); await choose('線の種類', '破線'); assert.deepEqual(await border(1, 'b'), { left: '1px dashed currentColor' })
  await tool('border').click(); await choose('線の色', '線の色 赤'); assert.deepEqual(await border(1, 'b'), { left: '1px dashed #d32f2f' })
  await tool('border').click(); await choose('格子'); assert.equal((await border(2, 'c')).right, '1px dashed #d32f2f')
})
await test('number formats: settings of columns and cells', async () => {
  await mount(() => ({
    data: [{ n: 1234.5, d: '2026-01-05', t: '15:04', dt: '2026-01-05 15:04', x: '1234', u: 0.5, f: 2 }, { n: -5, d: null, t: null, dt: null, x: 'abc', u: null, f: 3 }],
    columns: [{ key: 'n', type: 'numeric', format: '#,##0.00;[Red]-#,##0.00', summary: 'sum' }, { key: 'd', type: 'date', format: 'yyyy"年"m"月"d"日"(aaa)' }, { key: 't', type: 'time', format: { timeStyle: 'short', hour12: true } }, { key: 'dt', type: 'datetime', format: 'm/d h:mm' }, { key: 'x' }, { key: 'u' }, { key: 'f', type: 'numeric', formatter: (v) => `<${v}>` }],
    formats: [{ sourceRow: 0, key: 'x', format: { numberFormat: '"¥"#,##0' } }, { sourceRow: 1, key: 'x', format: { numberFormat: '0.0' } }, { sourceRow: 0, key: 'f', format: { numberFormat: '0.0' } }], cells: ({ column }) => (column.key === 'u' ? { format: { numberFormat: '0%' } } : undefined),
  }))
  const line = (r) => page.evaluate((r) => grid.getColumns().map((c) => grid.getText(r, c.key)), r)
  assert.deepEqual(await line(0), ['1,234.50', '2026年1月5日(月)', '午後3:04', '1/5 15:04', '¥1,234', '50%', '2.0']); assert.deepEqual(await line(1), ['-5.00', '', '', '', 'abc', '', '<3>'])
  assert.equal(await page.locator('.rg-total').first().textContent(), '1,229.50'); const red = page.getByText('-5.00', { exact: true }); assert.equal(await red.evaluate((e) => getComputedStyle(e).color), 'rgb(210, 59, 44)')
  assert.equal(await val(0, 'x'), '1234'); await pick(0, 0); await press('Control+c'); assert.equal((await clip()).trim(), '1234.5')
})
await test('number formats: toolbar, typing percentages, whole columns, undo, state and filters', async () => {
  await mount(() => ({ data: [{ a: 1234.5, b: 0.25, d: '2026-01-05' }, { a: 2, b: 0.5, d: null }, { a: 3.25, b: 1, d: null }], columns: [{ key: 'a', type: 'numeric', summary: 'sum' }, { key: 'b', type: 'numeric', format: { style: 'percent' } }, { key: 'd', type: 'date' }] }))
  await pick(0, 0); await tool('comma').click(); await settle(); assert.equal(await textAt(0, 'a'), '1,234.5'); assert.equal(await tool('comma').getAttribute('aria-pressed'), 'true')
  await tool('decimalMore').click(); assert.equal(await textAt(0, 'a'), '1,234.50'); await tool('decimalLess').click(); await tool('decimalLess').click(); assert.equal(await textAt(0, 'a'), '1,235'); await tool('comma').click(); assert.equal(await textAt(0, 'a'), '1235')
  await tool('numberFormat').click(); await page.screenshot({ path: 'test/shots/number-format.png' }); await choose('通貨', /USD/); assert.equal(await textAt(0, 'a'), '$1,234.50'); await tool('numberFormat').click(); await choose('自動'); assert.equal(await textAt(0, 'a'), '1234.5')
  await pick(0, 2); assert.equal(await tool('percent').getAttribute('aria-disabled'), 'true'); await tool('numberFormat').click(); await choose('日付', '2026年1月5日月曜日'); assert.equal(await textAt(0, 'd'), '2026年1月5日月曜日'); assert.equal(await val(0, 'd'), '2026-01-05')
  await pick(0, 1); await press('F2'); assert.equal(await page.locator('.rg-input').inputValue(), '25%'); await press('Escape'); await page.keyboard.type('7'); await press('Enter'); assert.equal(await val(0, 'b'), 0.07); await page.keyboard.type('0.5'); await press('Enter'); assert.equal(await val(1, 'b'), 0.5)
  // Typing the same percentage that is shown changes nothing
  await pick(0, 1); await tool('percent').click(); assert.equal(await textAt(0, 'b'), '0.07'); await tool('percent').click(); assert.equal(await textAt(0, 'b'), '7%')
  // A whole column, with a filter on the text shown before
  await pick(1, 0); await tool('comma').click(); await run(() => grid.setFilter('a', { values: ['2', '3.25'] })); assert.equal(await run(() => grid.rowCount), 2)
  await page.locator('.rg-colname').first().click(); await tool('numberFormat').click(); await choose('数値', '1,235'); await page.screenshot({ path: 'test/shots/whole-column.png' }); assert.deepEqual([await run(() => grid.rowCount), await textAt(0, 'a'), await textAt(1, 'a')], [2, '2', '3']); assert.deepEqual(await run(() => grid.getFormats().filter((f) => f.key === 'a' && f.format.numberFormat)), [])
  await run(() => grid.setSort([{ key: 'a', order: 'desc' }])); assert.equal(await run(() => grid.rowCount), 2); await run(() => grid.setSort(null))
  const state = await run(() => JSON.stringify(grid.getState())); assert.deepEqual(JSON.parse(state).columns.looks, [['a', { format: '#,##0' }]])
  await run(() => grid.undo()); assert.deepEqual([await run(() => grid.rowCount), await run(() => grid.getColumnState().looks), await textAt(1, 'a')], [2, undefined, '3.25']); await run(() => grid.setFilter('a', null))
  await page.evaluate((s) => grid.setState({ columns: JSON.parse(s).columns }), state); assert.deepEqual([await textAt(0, 'a'), await page.locator('.rg-total').first().textContent()], ['1,235', '1,240']); await run(() => grid.setColumnLook('a', { format: null })); assert.equal(await textAt(0, 'a'), '1234.5')
})
await test('heatmaps, bars and icons from the toolbar', async () => {
  await mount(() => ({ data: [{ a: 1, b: 10, t: 'x' }, { a: 5, b: 20, t: 'y' }, { a: 9, b: 60, t: 'z' }], columns: [{ key: 'a', type: 'numeric' }, { key: 'b', type: 'numeric', bar: { max: 100 } }, { key: 't' }] }))
  const count = (q) => page.locator(`.rg-pane-main ${q}`).count(); const bg = (r, c) => page.locator('.rg-pane-main .rg-cell').nth(r * 3 + c).evaluate((e) => getComputedStyle(e).backgroundColor)
  await pick(0, 2); assert.equal(await tool('visuals').getAttribute('aria-disabled'), 'true')
  await pick(0, 0, 0, 2); await tool('visuals').click(); await choose('色分け（ヒートマップ）', '色分け（ヒートマップ） 緑 → 黄 → 赤'); assert.equal(await count('.rg-heat'), 6); assert.deepEqual([await bg(0, 0), await bg(1, 0), await bg(2, 0)], ['rgb(99, 190, 123)', 'rgb(255, 235, 132)', 'rgb(248, 105, 107)'])
  await pick(1, 0); await tool('visuals').click(); await choose('アイコン', '信号'); assert.deepEqual([await count('.rg-level0'), await count('.rg-level1'), await count('.rg-level2')], [1, 1, 1])
  await pick(1, 1); await tool('visuals').click(); await choose('棒', '棒 緑'); assert.deepEqual(await run(() => grid.getColumns()[1].bar), { max: 100, color: '#9bd8a8' }); await tool('visuals').click(); await choose('棒', '棒 なし'); assert.equal(await count('.rg-bar'), 0)
  const looks = await run(() => JSON.parse(JSON.stringify(grid.getState())).columns.looks); assert.deepEqual(looks.map(([k, l]) => [k, Object.keys(l)]), [['a', ['heatmap', 'icons']], ['b', ['heatmap', 'bar']]])
  await run(() => { for (let i = 0; i < 4; i++) grid.undo() }); assert.deepEqual([await count('.rg-heat'), await count('.rg-mark'), await count('.rg-bar'), await run(() => grid.getColumnState().looks)], [0, 0, 3, undefined])
  await page.evaluate((looks) => grid.setColumnState({ looks }), looks); assert.deepEqual([await count('.rg-heat'), await count('.rg-mark'), await count('.rg-bar')], [6, 3, 0])
})
await test('column types: from the toolbar and the column menu, with undo, choices and state', async () => {
  await mount(() => ({ data: [{ a: '1,200', b: 'x', n: 5 }, { a: 'abc', b: 'y', n: 1234.5 }, { a: null, b: 'x', n: null }], columns: [{ key: 'a' }, { key: 'b' }, { key: 'n', type: 'numeric', format: '#,##0.00', summary: 'sum' }] }))
  const column = (key) => page.evaluate((key) => grid.getColumns().find((c) => c.key === key), key); const values = (key) => page.evaluate((key) => grid.getData().map((r) => r[key]), key); const bad = () => run(() => grid.validate().map((c) => [c.sourceRow, c.key]))
  await pick(1, 0); assert.equal(await tool('columnType').textContent(), '文字'); await tool('columnType').click(); await page.screenshot({ path: 'test/shots/column-type.png' }); await choose('数値')
  assert.deepEqual([await values('a'), await bad()], [[1200, 'abc', null], [[1, 'a']]]); assert.match(await page.locator('.rg-notice').textContent(), /^1 件/); assert.equal(await tool('columnType').textContent(), '数値'); await page.screenshot({ path: 'test/shots/column-type-misfit.png' })
  await press('Control+z'); assert.deepEqual([await values('a'), (await column('a')).type, await run(() => grid.getColumnState().types)], [['1,200', 'abc', null], undefined, undefined]); await press('Control+y'); assert.deepEqual(await values('a'), [1200, 'abc', null]); await press('Control+z')
  // Choices come from the values, and can be edited
  await page.locator('.rg-colname').nth(1).hover(); await page.locator('.rg-menu').nth(1).click(); await choose('列の型'); await page.screenshot({ path: 'test/shots/column-type-menu.png' }); await choose('選択リスト'); const box = page.locator('.rg-note textarea'); assert.equal(await box.inputValue(), 'x\ny'); await page.screenshot({ path: 'test/shots/column-type-choices.png' })
  assert.equal((await column('b')).type, undefined); await box.fill('x\ny\nz'); await page.locator('.rg-note .rg-primary').click(); await settle(); assert.deepEqual([(await column('b')).options, await bad()], [['x', 'y', 'z'], []])
  await pick(0, 1); await tool('columnType').click(); await choose('選択肢を編集'); await box.fill('x\nz'); await press('Control+Enter'); assert.deepEqual([await bad(), await values('b')], [[[1, 'b']], ['x', 'y', 'x']])
  // The format of numbers is put aside, and comes back
  await pick(0, 2); await tool('columnType').click(); await choose('選択リスト'); await press('Control+Enter'); assert.deepEqual([await textAt(1, 'n'), await values('n')], ['1234.5', [5, 1234.5, null]])
  const state = await run(() => JSON.stringify(grid.getState())); assert.deepEqual(JSON.parse(state).columns.types, [['b', { type: 'select', options: ['x', 'z'] }], ['n', { type: 'select', options: [{ value: 5, label: '5' }, { value: 1234.5, label: '1234.5' }] }]])
  await tool('columnType').click(); await choose('数値'); assert.deepEqual([await textAt(1, 'n'), (await run(() => grid.getColumnState().types)).length], ['1,234.50', 1])
  await run(() => { log.length = 0; grid.setState({ columns: { types: [] } }) }); assert.equal((await column('b')).type, undefined); await page.evaluate((s) => grid.setState(JSON.parse(s)), state); assert.deepEqual([(await column('n')).type, (await column('b')).options, await names()], ['select', ['x', 'z'], 'history,history,filter,sort'])
})
await test('column types: apps can limit them, and refuse a change', async () => {
  await mount(() => ({ data: [{ a: 'x', b: 'y', c: 'z', d: 1, e: 'secret' }], columns: [{ key: 'a' }, { key: 'b', readOnly: true }, { key: 'c' }, { key: 'd', compute: () => 1 }, { key: 'e', type: 'password' }], allowColumnType: (key) => key !== 'c' && ['text', 'numeric'], allowInvalid: false }))
  const off = []; for (const c of [0, 1, 2, 3, 4]) { await pick(0, c); off.push(await tool('columnType').getAttribute('aria-disabled')) }
  assert.deepEqual(off, ['false', 'true', 'true', 'true', 'true'])
  await pick(0, 0); await tool('columnType').click(); assert.deepEqual(await page.locator('.rg-popup .rg-item').allTextContents(), ['文字', '数値']); await choose('数値'); assert.equal(await run(() => grid.getColumns()[0].type), undefined); assert.match(await page.locator('.rg-notice').textContent(), /変更しませんでした/)
  await run(() => grid.updateOptions({ allowInvalid: true, beforeChange: () => false })); await run(() => grid.setValues([{ row: 0, key: 'a', value: '5' }])); assert.equal(await run(() => { grid.updateOptions({ data: [{ a: '5' }] }); return grid.setColumnType('a', 'numeric') }), false); assert.equal(await val(0, 'a'), '5')
  await run(() => grid.updateOptions({ allowColumnType: false })); await settle(); assert.equal(await tool('columnType').count(), 0); await run(() => { grid.updateOptions({ beforeChange: undefined }); grid.setColumnType('a', 'numeric') }); assert.equal(await val(0, 'a'), 5)
})
await test('column types: filters, groups and locked cells', async () => {
  await mount(() => ({ data: [{ a: true, n: 1 }, { a: false, n: 2 }, { a: true, n: 3 }], columns: [{ key: 'a', type: 'checkbox' }, { key: 'n', type: 'numeric' }], formats: [{ sourceRow: 2, key: 'n', format: { readOnly: true } }] }))
  await run(() => { grid.setFilter('a', { values: ['TRUE'] }); grid.setColumnType('a', 'numeric') }); assert.deepEqual(await run(() => [grid.getFilters(), grid.rowCount, grid.getData().map((r) => r.a)]), [[['a', { values: ['1'] }]], 2, [1, 0, 1]])
  await run(() => { grid.undo(); grid.setFilter('a', null); grid.setGroupBy(['a']); grid.setColumnType('a', 'text') }); assert.deepEqual(await run(() => grid.getFilters()), []); assert.match(await page.locator('.rg-view').textContent(), /TRUE/); await run(() => grid.setGroupBy([]))
  await pick(0, 1); await tool('columnType').click(); await choose('文字'); assert.deepEqual(await run(() => grid.getData().map((r) => r.n)), ['1', '2', 3])
})
await test('Excel: keeps number formats, lines, stripes, headers and row heights', async () => {
  await mount(() => ({
    data: [{ n: 1.5, d: '2026-01-05', x: '1234', m: 1, t: 'a' }, { n: 2, d: '2026-02-05', x: '5', m: 2, t: 'b' }],
    columns: [{ key: 'n', type: 'numeric', format: '#,##0.00' }, { key: 'd', type: 'date', format: { dateStyle: 'full' } }, { key: 'x' }, { key: 'm', type: 'numeric' }, { key: 't', headerStyle: { background: 'navy' } }],
    formats: [{ sourceRow: 0, key: 'x', format: { numberFormat: '"¥"#,##0' } }, { sourceRow: 0, key: 'm', format: { numberFormat: '0%' } }, { sourceRow: 1, key: 't', format: { border: { bottom: '3px double #112233' } } }],
    gridLines: { style: 'dotted', color: '#123456', vertical: false }, stripes: '#eeeeff', headerStyle: { align: 'right', italic: true },
  }))
  const r = await run(async () => { grid.setRowHeight(1, 60); const x = await import('./xlsx.js'); const blob = await x.writeXlsx(grid); const [s] = await x.readXlsx(blob); return { b64: btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer()))), s, o: x.sheetToOptions(s, { header: true }) } })
  await writeFile('test/shots/looks.xlsx', Buffer.from(r.b64, 'base64'))
  const f = (row, col) => r.s.formats.find((c) => c.row === row && c.col === col)?.format
  assert.deepEqual(r.s.rows[1], [1.5, '2026-01-05', 1234, 1, 'a']); assert.deepEqual([f(1, 0).numberFormat, f(1, 1).numberFormat, f(1, 2).numberFormat, f(1, 3).numberFormat, f(2, 3).numberFormat], ['#,##0.00', '[$-411]yyyy"年"m"月"d"日"dddd', '"¥"#,##0', '0%', undefined])
  assert.deepEqual([f(1, 0).border, f(2, 4).border, f(1, 0).background, f(2, 0).background], [{ bottom: '1px dotted #123456' }, { bottom: '3px double #112233' }, undefined, '#eeeeff'])
  assert.deepEqual([f(0, 0).align, f(0, 0).italic, f(0, 4).background, f(0, 4).color], ['right', true, '#000080', '#ffffff']); assert.equal(r.o.gridLines, false); assert.deepEqual(r.o.columns.map((c) => c.format), ['#,##0.00', '[$-411]yyyy"年"m"月"d"日"dddd', undefined, undefined, undefined])
  await page.evaluate((o) => grid.updateOptions({ ...o, stripes: false }), r.o); assert.deepEqual([await textAt(0, 0), await textAt(0, 1), await textAt(0, 2), await textAt(1, 2)], ['1.50', '2026年1月5日月曜日', '¥1,234', '5'])
})
await test('menu items: low with a mouse, finger-sized by touch, whatever the page sets for buttons', async () => {
  const height = async (p) => { await p.addStyleTag({ content: 'button{min-height:50px}' }); await p.evaluate(() => { grid.select({ top: 0, left: 1, bottom: 0, right: 1 }); grid.focus() }); await p.keyboard.press('Shift+F10'); return p.locator('.rg-popup .rg-item').first().evaluate((e) => e.offsetHeight) }
  assert.equal(await height(page), 26)
  const phone = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); const p = await phone.newPage(); await p.goto(base); await p.waitForFunction(() => window.grid); assert.equal(await height(p), 44); await phone.close()
})
await test('API: spare rows and the side panel can be turned on later', async () => {
  await mount(() => ({ data: [{ a: 1 }] })); await run(() => grid.updateOptions({ minSpareRows: 2, sidePanel: 'filters' })); assert.equal(await run(() => grid.rowCount), 3); assert.ok(await page.locator('.rg-sidebody').isVisible())
  await run(() => grid.updateOptions({ sidePanel: 'columns' })); assert.equal(await page.locator('.rg-sidetabs [aria-expanded=true]').textContent(), '列')
})
await test('React: columns written inside the component keep the selection, widths, sorting and typing on every render', async () => {
  await page.goto(base + '/react.html#inline'); await page.reload(); await page.waitForSelector('.rg-cell'); await settle()
  await run(() => { api.setColumnWidth('a', 133); api.setSort([{ key: 'a', order: 'desc' }]); api.select({ top: 1, left: 0 }); api.focus() })
  await page.keyboard.type('typing'); await run(() => setN(5)); await settle()
  assert.deepEqual(await run(() => [api.isEditing, document.activeElement.value, api.getColumnWidth('a'), api.getSort().length, api.getSelection()[0]?.top, api.getText(0, 'a')]), [true, 'typing', 133, 1, 1, 'y5'])
  // A real change is still applied
  await run(() => setN(10)); await settle(); assert.equal(await run(() => api.getColumnTitle('a')), 'B')
})
// Headless browsers hide scroll bars unless told otherwise, and these problems only show with bars that take up space
const withBars = async (fn) => {
  const own = await chromium.launch({ executablePath: process.env.CHROME, ignoreDefaultArgs: ['--hide-scrollbars'] })
  try {
    const p = await own.newPage({ viewport: { width: 1000, height: 700 } })
    await p.addInitScript(() => { window.loops = 0; addEventListener('error', (e) => { if (/ResizeObserver/.test(e.message)) loops++ }) })
    await p.goto(base); await p.waitForFunction(() => window.grid)
    await p.evaluate(async () => {
      window.frames2 = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame) }
      window.make = async (options) => { const { Grid } = await import('./index.js'); grid.destroy(); window.host = document.getElementById('grid'); host.style.cssText = 'width:900px;height:500px;max-width:none'; window.grid = new Grid(host, options); window.box = host.querySelector('.rg-scroll') }
      await frames2(); loops = 0
    })
    await fn(p); assert.equal(await p.evaluate(() => loops), 0, 'ResizeObserver loop')
  } finally { await own.close() }
}
await test('size: columns that fill the width leave room for the scroll bar at once, without a ResizeObserver loop', async () => withBars(async (p) => {
  const r = await p.evaluate(async () => {
    const rows = (n) => Array.from({ length: n }, (_, i) => ({ a: i, b: 'some words that wrap in a narrow cell '.repeat(3) }))
    const out = []; const over = () => out.push(box.scrollWidth - box.clientWidth)
    for (const stretchCols of ['all', 'last']) {
      await make({ data: rows(300), stretchCols, columns: [{ key: 'a' }, { key: 'b', wrap: true }] }); over(); await frames2(); over()
      grid.setData(rows(2)); over(); await frames2(); over()
      for (let i = 0; i < 40; i++) { host.style.width = `${900 - i * 11}px`; host.style.height = `${500 - i * 9}px`; await frames2(1) }
      await frames2(); over()
    }
    // Rows that only turn out to be tall when drawn bring the scroll bar
    await make({ data: rows(9), stretchCols: 'all', columns: [{ key: 'a' }, { key: 'b', wrap: true, maxWidth: 200 }] })
    for (let w = 350; w < 900; w += 7) { host.style.width = `${w}px`; await frames2(2); over() }
    return out
  })
  assert.deepEqual([...new Set(r)], [0])
}))
await test('size: resizing draws only the cells that come into view', async () => withBars(async (p) => {
  const r = await p.evaluate(async () => {
    let painted = 0; await make({ data: Array.from({ length: 300 }, (_, i) => ({ a: i, b: 'b' })), cells: () => { painted++; return {} } }); await frames2(); painted = 0
    host.style.height = '400px'; await frames2(); const less = painted; host.style.height = '456px'; await frames2(); return [less, painted > 0 && painted < 20]
  })
  assert.deepEqual(r, [0, true])
}))
await test('size: hiding and showing keeps the position and the toolbar, and a grid made while hidden measures its columns', async () => withBars(async (p) => {
  const r = await p.evaluate(async () => {
    const options = { data: Array.from({ length: 500 }, (_, i) => ({ a: 1234567890 + i, b: `b${i}` })), columns: [{ key: 'a', type: 'numeric' }, { key: 'b' }] }
    await make(options); await frames2(); const width = grid.getColumnWidth('a'); const bar = host.querySelector('.rg-toolbar'); box.scrollTop = 3000; await frames2(); const seen = grid.getVisibleRows().first
    host.style.display = 'none'; await frames2(); grid.setValues([{ row: 0, key: 'b', value: 'x' }]); await frames2(); host.style.display = ''; await frames2()
    const kept = [grid.getVisibleRows().first === seen, box.scrollTop, bar === host.querySelector('.rg-toolbar')]
    grid.destroy(); host.style.display = 'none'; const { Grid } = await import('./index.js'); window.grid = new Grid(host, options); await frames2(); host.style.display = ''; await frames2()
    // Shown again within the same frame, which the browser does not report
    const late = grid.getColumnWidth('a') === width; host.style.display = 'none'; grid.setData(options.data); host.style.display = ''; await frames2()
    return [...kept, late, host.querySelectorAll('.rg-cell').length > 10]
  })
  assert.deepEqual(r, [true, 3000, true, true, true])
}))
await test('size: rows in view stay when text wraps differently, and the cell being edited stays visible', async () => withBars(async (p) => {
  const r = await p.evaluate(async () => {
    await make({ data: Array.from({ length: 2000 }, (_, i) => ({ a: i, b: 'some words to wrap in this cell '.repeat(i % 5 + 2) })), columns: [{ key: 'a', width: 60 }, { key: 'b', wrap: true }], stretchCols: 'all' }); await frames2()
    for (let y = 0; y < 9000; y += 400) { box.scrollTop = y; await frames2(1) }
    const first = grid.getVisibleRows().first; host.style.width = '420px'; await frames2(); const narrow = grid.getVisibleRows().first; host.style.width = '900px'; await frames2()
    return [first > 100, narrow - first, grid.getVisibleRows().first - first]
  })
  assert.deepEqual(r, [true, 0, 0])
  await p.evaluate(async () => { await make({ data: Array.from({ length: 300 }, (_, i) => ({ a: i })) }); grid.select({ top: 12, left: 0 }); grid.focus() })
  await p.keyboard.type('77'); await p.evaluate(async () => { host.style.height = '260px'; await frames2() })
  assert.ok(await p.evaluate(() => { const i = document.activeElement.getBoundingClientRect(); const v = box.getBoundingClientRect(); return grid.isEditing && i.top >= v.top && i.bottom <= v.bottom + 2 }))
}))
await test('size: choices and menus follow the grid when the page scrolls or changes size', async () => withBars(async (p) => {
  await p.evaluate(async () => { document.body.style.minHeight = '3000px'; await make({ data: Array.from({ length: 50 }, () => ({ a: 'x' })), columns: [{ key: 'a', type: 'select', options: ['x', 'y'] }] }); grid.select({ top: 2, left: 0 }); grid.focus() })
  const gap = () => p.evaluate(async () => { await frames2(); const a = host.querySelector('.rg-popup').getBoundingClientRect(); const b = grid.getCellRect(2, 'a'); return [Math.round(a.left - b.x), Math.round(a.top - b.y)] })
  await p.keyboard.press('Enter'); const first = await gap()
  await p.evaluate(() => scrollBy(0, 60)); assert.deepEqual(await gap(), first)
  await p.evaluate(() => { document.body.style.paddingLeft = '40px' }); await p.setViewportSize({ width: 960, height: 690 }); assert.deepEqual(await gap(), first)
}))
await test('demo: added samples', async () => {
  for (const k of ['sales', 'server', 'live']) { await page.locator(`[data-sample=${k}]`).click(); await wait(900); await page.screenshot({ path: `test/shots/demo-${k}.png` }) }
  assert.ok(await run(() => grid.rowCount) === 200); await page.locator('[data-sample=server]').click(); await wait(600); assert.equal(await run(() => grid.rowCount), 1000000); await page.locator('#save').click(); await wait(200); assert.match(await page.locator('#log').textContent(), /書き出せません|大きすぎる/)
  await run(() => grid.insertRows(0)); assert.equal(await run(() => grid.rowCount), 1000000); await run(() => grid.updateOptions({ dataSource: undefined, data: [{ id: 1 }] })); assert.equal(await run(() => grid.rowCount), 1)
})
console.log(`${passed} passed, ${failed.length} failed`)
await browser.close(); server.close()
process.exit(failed.length ? 1 : 0)
