// Records the animation of the README (media/demo.gif) again. Run npm run site first. Needs Chrome and ffmpeg
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const page0 = `<!DOCTYPE html><html lang="en"><link rel="stylesheet" href="/lib/style.css"><style>body{margin:0}#grid{height:428px}#pointer{position:fixed;left:0;top:0;z-index:99;pointer-events:none;width:20px}</style><div id="grid"></div><svg id="pointer" viewBox="0 0 20 24"><path d="M2 1v18l5-4 3 7 3-1-3-7h7z" fill="#111" stroke="#fff" stroke-width="1.5"/></svg><script type="module">
import { Grid } from '/lib/index.js'
const rows = [['Mon', 'Tokyo', 120, 100], ['Tue', null, 80, 200], ['', 'Osaka', 95], ['', null, 140], ['', null, null], ['', null, null], ['', null, null], ['', null, null], ['', null, null], ['', null, null]]
window.grid = new Grid(document.getElementById('grid'), { formulas: true, statusBar: true, data: rows.map((r) => [...r, ...Array(6 - r.length).fill(null)]),
  columns: [{ title: 'Day' }, { title: 'City', width: 120 }, { title: 'Orders', type: 'numeric' }, { title: 'Target', type: 'numeric' }, { title: 'Total', type: 'numeric' }, { title: 'Notes', width: 130 }] })
addEventListener('mousemove', (e) => { document.getElementById('pointer').style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)' }, true)
</script></html>`
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' }
const server = createServer(async (q, s) => {
  const body = q.url === '/' ? page0 : await readFile(join('site-dist', q.url)).catch(() => null)
  s.writeHead(body ? 200 : 404, { 'content-type': types[q.url.split('.').at(-1)] ?? 'text/html' }).end(body)
}).listen(0)
const browser = await chromium.launch({ executablePath: process.env.CHROME })
const context = await browser.newContext({ viewport: { width: 760, height: 428 }, permissions: ['clipboard-read', 'clipboard-write'] })
const page = await context.newPage()
await page.goto(`http://localhost:${server.address().port}/`)
const dir = await mkdtemp(join(tmpdir(), 'gif-'))
let n = 0
const shot = async (times = 1) => {
  const file = join(dir, `${String(n).padStart(4, '0')}.png`)
  await page.screenshot({ path: file })
  n++
  for (let i = 1; i < times; i++) execFileSync('cp', [file, join(dir, `${String(n++).padStart(4, '0')}.png`)])
}
let at = [400, 330]
const move = async (x, y, steps = 5) => {
  const [a, b] = at
  for (let i = 1; i <= steps; i++) { await page.mouse.move(a + ((x - a) * i) / steps, b + ((y - b) * i) / steps); await shot() }
  at = [x, y]
}
const cell = async (row, key) => { const r = await page.evaluate(([row, key]) => grid.getCellRect(row, key), [row, key]); return [r.x + r.width / 2, r.y + r.height / 2] }
const drag = async (from, to) => { await move(...from); await page.mouse.down(); await move(...to); await page.mouse.up(); await shot(4) }
const key = async (k, wait = 5) => { await page.keyboard.press(k); await page.waitForTimeout(40); await shot(wait) }
await page.mouse.move(...at)
await shot(4)
// Select, copy and paste
await drag(await cell(0, 1), await cell(3, 2))
await key('Control+c')
await move(...await cell(5, 1)); await page.mouse.down(); await page.mouse.up(); await shot(2)
await key('Control+v', 7)
// Autofill
for (const [from, to, end] of [[0, 1, 6], [0, 1, 6]].entries().map(([i, [a, b, e]]) => [[a, i ? 3 : 0], [b, i ? 3 : 0], e])) {
  await page.evaluate(([a, b, c]) => { grid.select({ top: a, left: c, bottom: b, right: c }) }, [from[0], to[0], from[1]]); await page.waitForTimeout(40); await shot(2)
  const r = await page.locator('.rg-handle').first().boundingBox()
  await drag([r.x + r.width / 2, r.y + r.height / 2], await cell(end, from[1]))
}
// Formula
await move(...await cell(0, 4)); await page.mouse.down(); await page.mouse.up()
for (const c of '=SUM(C1:C9)') { await page.keyboard.type(c); await shot() }
await key('Enter', 6)
// Show the formula in the formula bar again
const click = async (point, wait = 4) => { await move(...point); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(40); await shot(wait) }
await click(await cell(0, 4), 8)
// Merge and format from the toolbar
const middle = async (selector, i = 0) => { const r = await page.locator(selector).nth(i).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2] }
const tool = (name) => middle(`.rg-toolbar [data-item=${name}]`)
await drag(await cell(0, 1), await cell(1, 1))
await click(await tool('merge'))
await click(await tool('bold'))
await click(await tool('background'))
await click(await middle('.rg-popup .rg-color', 3), 3)
await click(await cell(6, 5), 14)
await mkdir('media', { recursive: true })
execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '10', '-i', join(dir, '%04d.png'), '-vf', 'split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', 'media/demo.gif'])
console.log(`${n} frames`)
await browser.close()
server.close()
