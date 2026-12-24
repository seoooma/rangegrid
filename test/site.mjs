// Opens every page of the documentation site in English and Japanese, at desktop and phone widths. Run npm run site first
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'
import { examples } from '../site/examples.js'
import { groups, pages } from '../site/pages.js'
import { samples } from '../site/samples.js'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }
const server = createServer(async (q, s) => {
  const path = q.url === '/' ? '/index.html' : q.url
  const body = await readFile(join('site-dist', path)).catch(() => null)
  s.writeHead(body ? 200 : 404, { 'content-type': types[extname(path)] ?? 'text/plain' }).end(body)
}).listen(0)

/** What the grid shows after each button of a sample, where the text tells. Only on wide screens, since columns out of view are not drawn */
const expected = {
  products: [/Canvas bag.*Glass carafe|帆布のバッグ.*ガラスの水差し/],
  shifts: [/5人.*5人|5.*5/, /-1|あと1/],
  estimate: [/Needs approval|要承認/, /Discount|値引き/],
  tasks: [/2027-03-21/],
  json: [/Paper cups|紙コップ/, /Salem|千葉/],
  sales: [/\(198\)/, /Hex bolt M8 \(\d+\)|六角ボルト M8 \(\d+\)/],
}

/** The code, the lists of settings and the grid of the playground must always agree */
async function tryPlayground(page, at) {
  const problem = page.locator('.problem')
  const wait = () => page.waitForTimeout(60)
  // The lists of settings share a tab, and so do the settings and the data in the code
  const tab = async (name) => {
    if (name === 'data') {
      await tab('code')
      if (await page.locator('.data-box').getAttribute('open') === null) await page.locator('.data-box summary').click()
    } else {
      if (name !== 'code') await page.locator('#tab-settings').click()
      await page.locator(`#tab-${name}`).click()
    }
    await wait()
  }
  const set = (name) => page.locator(`#set-${name}`)
  // On narrow screens the list of samples is folded into one line, and closes after a choice
  const sample = async (id) => {
    if (await page.locator('.samples').getAttribute('open') === null) await page.locator('.samples summary').click()
    await page.locator(`.tabs button[data-id=${id}]`).click()
    await wait()
    assert.equal(await page.locator('.tabs').isVisible(), page.viewportSize().width > 1100, at)
  }
  const has = (selector) => page.locator(`#demo-grid ${selector}`).count()
  // The editor only draws the lines in view, so the text comes from the Copy button
  const code = async () => { const now = await page.locator('.settings').isVisible(); await tab('code'); await page.locator('.code-tools button').first().click(); await wait(); if (now) await page.locator('#tab-settings').click(); return page.evaluate(() => window.copied) }
  await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copied = text } })
  const type = async (view, text) => { await tab(view); await page.locator(view === 'data' ? '.data-box .cm-content' : '#view-code > .editor .cm-content').click(); await page.keyboard.press('Control+a'); await page.evaluate((text) => { const data = new DataTransfer(); data.setData('text/plain', text); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })) }, text); await page.waitForTimeout(550) }

  for (const { id, title, about, tries } of samples) {
    await sample(id)
    await page.waitForTimeout(100)
    assert.ok(await problem.isHidden(), `${at}: ${await problem.textContent()}`)
    assert.equal(await has('> .rg-scroll'), 1, at)
    assert.ok(await page.locator('.inspector > *').count(), at)
    for (const name of ['data', 'options', 'columns', 'code']) await tab(name)
    // Each button does its step on the grid, also after the others, and says what happened
    const scene = page.locator('.scene p'), again = page.locator('.tries .small')
    const at2 = `${at}: ${title[0]}`
    assert.ok(about.includes(await scene.textContent()) && await again.isHidden(), at2)
    for (const [i, x] of tries.entries()) {
      await page.locator('.tries button').nth(i).click()
      await wait()
      assert.ok(x.done.includes(await scene.textContent()), `${at2}: ${await page.locator('#demo-log').textContent()}`)
      assert.ok(await problem.isHidden(), at2)
      const text = await page.locator('#demo-grid').textContent()
      const seen = expected[id]?.[i]
      if (seen && page.viewportSize().width > 1100) assert.match(text, seen, `${at2}: ${x.label[0]}`)
    }
    await again.click()
    await wait()
    assert.ok(about.includes(await scene.textContent()) && await again.isHidden() && await has('> .rg-scroll') === 1, at2)
  }

  // Below the grid: the selected column or the log, in a place that keeps its height
  const height = () => page.locator('.foot-view').evaluate((node) => node.offsetHeight)
  const tall = await height()
  await page.locator('.foot-heads button').nth(1).click()
  assert.ok(await page.locator('#demo-log').isVisible() && await page.locator('.inspector').isHidden(), at)
  assert.equal(await height(), tall, at)
  await page.locator('.foot-heads button').first().click()

  // Hiding the code gives its room to the grid. Links to a setting bring it back
  const size = () => page.locator('#demo-grid').evaluate((node) => [node.offsetWidth, node.querySelector('.rg-scroll').clientWidth, node.offsetHeight])
  const wide = page.viewportSize().width > 1100
  const [w, inner, h] = await size()
  await page.locator('.code-switch').click()
  await wait()
  assert.ok(await page.locator('#demo-code .heads').isHidden(), at)
  const [w2, inner2, h2] = await size()
  assert.ok(wide ? w2 > w + 300 && inner2 - inner === w2 - w : h2 > h, `${at}: ${[w, inner, h, w2, inner2, h2]}`)
  await page.locator('.chipline .small').click()
  assert.ok(await page.locator('#view-columns').isVisible(), at)
  await tab('code')

  // The line between the grid and the code can be dragged, moved with the keys, and put back
  const splitter = page.locator('.splitter')
  assert.equal(await splitter.isVisible(), wide, at)
  if (wide) {
    // The frame fills the window, without a scrollbar of the page
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), `${at}: the page scrolls`)
    const drag = async (by) => {
      const box = await splitter.boundingBox()
      await page.mouse.move(box.x + 4, 500)
      await page.mouse.down()
      await page.mouse.move(box.x + 4 + by / 2, 500)
      await page.mouse.move(box.x + 4 + by, 500)
      await page.mouse.up()
      await wait()
      return size()
    }
    assert.deepEqual((await drag(30)).slice(0, 2), [w + 30, inner + 30], at)
    const [least] = await drag(-900)
    assert.ok(least >= 439 && least < w, `${at}: ${least}`)
    await splitter.press('ArrowRight')
    assert.equal((await size())[0], least + 32, at)
    await splitter.dblclick()
    assert.equal((await size())[0], w, at)
  }

  // Two tabs: the lists of settings, and all of the code. Long data folds into a line that still tells what it is
  assert.equal(await page.locator('.heads button').count(), 2, at)
  await sample('orders')
  await tab('code')
  assert.ok(await page.locator('.settings').isHidden() && await page.locator('.data-box .cm-editor').isHidden(), at)
  assert.match(await page.locator('.data-box summary').textContent(), /const data = orders\(100000\).*100,000/, at)
  await tab('options')
  assert.ok(await page.locator('#view-options').isVisible() && await page.locator('#view-code').isHidden(), at)
  await page.locator('#tab-options').press('ArrowRight')
  assert.ok(await page.locator('#view-columns').isVisible(), at)

  // Settings of the grid: switching one off and on again brings the code back
  await sample('orders')
  await tab('options')
  const before = await code()
  assert.match(before, /^import \{ Grid/, at)
  await set('options-toolbar').selectOption('false')
  assert.equal(await has('.rg-toolbar'), 0, at)
  assert.match(await code(), /^  toolbar: false,$/m, at)
  await page.locator('[data-name=toolbar] .used .small').click()
  assert.equal(await has('.rg-toolbar'), 1, at)
  assert.equal(await code(), before, at)
  await page.locator('#view-options input[type=search]').fill('onSelect')
  await set('options-onSelect').click()
  assert.match(await code(), /onSelect: \(ranges\) => \{/, at)

  // Rules and display of columns
  await tab('columns')
  await page.locator('.chips button', { hasText: 'qty' }).click()
  assert.match(await page.locator('.inspector').textContent(), /type: 'numeric'.*validator:/, at)
  await page.locator('[data-name=type] .used .small').click()
  await page.locator('.chips button', { hasText: 'paid' }).click()
  await set('columns-renderer').selectOption({ index: 1 })
  assert.match(await page.locator('#demo-grid').textContent(), /Yes|済/, at)
  const edited = await code()
  assert.ok(!/key: 'qty',[^}]*type:/.test(edited) && /key: 'paid',[^}]*renderer: /.test(edited), `${at}: ${edited}`)

  // Charts: where values come from, the range of colors, and switching
  await sample('stores')
  await tab('columns')
  await page.locator('.chips button', { hasText: 'trend' }).click()
  assert.match(await page.locator('.inspector').textContent(), /Jan, Feb, Mar, Apr|1月、2月、3月、4月/, at)
  await page.locator('.chips button', { hasText: 'jan' }).click()
  assert.match(await page.locator('.range').textContent(), /0.*min.*2,000.*max/, at)
  await set('columns-heatmap-max').fill('')
  assert.ok(await page.locator('#demo-grid').evaluate((node) => node.querySelector('.rg-scroll').offsetHeight <= node.offsetHeight), `${at}: the grid leaves its box`)
  assert.match(await page.locator('.range').textContent(), /1,420/, at)
  await set('columns-heatmap-colors').selectOption({ index: 1 })
  await page.locator('.inspector select').selectOption('bar')
  await wait()
  assert.match(await code(), /key: 'jan',[^}]*bar: true/, at)

  // What is picked in the toolbar goes into the code, and undoing it takes it out again
  const plain = await code()
  await page.locator('#demo-grid [data-item=visuals]').click()
  await page.locator('.rg-popup button').first().click()
  await page.locator('.rg-popup .rg-color:visible').nth(2).click()
  assert.match(await code(), /key: 'jan',[^}]*heatmap: \{ colors: \[/, at)
  assert.equal(await page.locator('.inspector select').inputValue(), 'many', at)
  await page.locator('#demo-grid [data-item=undo]').click()
  // A long line stays split, which changes only spaces and the last comma
  const bare = (text) => text.replace(/\s/g, '').replace(/,\}/g, '}')
  assert.equal(bare(await code()), bare(plain), at)
  await page.locator('#demo-grid [data-item=columnType]').click()
  await page.locator('.rg-popup .rg-item').first().click()
  assert.match(await code(), /key: 'jan',[^}]*type: 'text'/, at)
  await page.locator('#demo-grid [data-item=undo]').click()
  assert.equal(bare(await code()), bare(plain), at)
  // Choosing a list without choices offers to add them
  await tab('columns')
  await set('columns-type').selectOption(`'select'`)
  await wait()
  assert.ok(await page.locator('.inspector .bad').count() > 0, at)
  await page.locator('[data-name=type] .note button').click()
  await wait()
  assert.equal(await page.locator('.inspector .bad').count(), 0, at)
  assert.match(await code(), /key: 'jan',[^}]*options: \[/, at)

  // Typing code. Mistakes keep the last grid, and say where they are
  await type('data', `const data = [{ a: 'typed by hand', b: 2 }]`)
  assert.ok(await problem.isHidden(), at)
  await type('code', `new Grid(element, { data, statusBar: true })`)
  assert.match(await page.locator('#demo-grid').textContent(), /typed by hand/, at)
  await type('code', `new Grid(element, {\n  data,\n  statusBar: ,\n})`)
  assert.match(await problem.textContent(), /line 3|3行目/, at)
  assert.equal(await has('.rg-status'), 1, at)
  await type('code', `new Grid(element, { data, statusBr: true })`)
  assert.match(await problem.textContent(), /statusBr/, at)
  await tab('columns')
  await page.locator('#view-columns > button').click()
  assert.match(await code(), /columns: \[/, at)

  // Names of settings are suggested while typing
  await type('code', `new Grid(element, { data,  })`)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft')
  await page.keyboard.type(' stat')
  await page.locator('.cm-tooltip-autocomplete li', { hasText: 'statusBar' }).click()
  await page.keyboard.type('true')
  await page.waitForTimeout(550)
  assert.equal(await has('.rg-status'), 1, at)

  // Edits in the grid go back into the code
  await tab('data')
  await page.locator('.data-box .bar button').click()
  assert.match(await code(), /const data = \[\n  \{ a: 'typed by hand', b: 2 \},\n\]/, at)
  await tab('code')
  await page.locator('.code-tools button').nth(1).click()
  await wait()
  assert.match(await code(), /heatmap: \{ min: 0, max: 2000 \}/, at)
}
// Scroll bars that take up space, as on most desktops
const browser = await chromium.launch({ executablePath: process.env.CHROME, ignoreDefaultArgs: ['--hide-scrollbars'] })
const ids = ['home', 'demo', ...groups.flatMap((g) => g.pages)]
await Promise.all([['en', 1280], ['ja', 1280], ['en', 360], ['ja', 390]].map(async ([lang, width]) => {
  const context = await browser.newContext({ viewport: { width, height: 800 }, locale: lang, hasTouch: width < 500, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  // The browser reports this one only to the page itself
  await page.exposeFunction('reportLoop', (message) => errors.push(message))
  await page.addInitScript(() => addEventListener('error', (e) => { if (/ResizeObserver/.test(e.message)) reportLoop(e.message) }))
  // The site starts in English, whatever the language of the browser
  await page.goto(`http://localhost:${server.address().port}/`)
  const icons = await page.evaluate(() => Promise.all([...document.querySelectorAll('link[rel$=icon]')].map(async ({ href }) => { const image = new Image(); image.src = href; await image.decode(); return image.naturalWidth })))
  assert.equal(icons.length, 3)
  assert.equal(await page.locator('#lang').inputValue(), 'en')
  await page.locator('#lang').selectOption(lang)
  for (const id of ids) {
    await page.goto(`http://localhost:${server.address().port}/#${id}`)
    if (id === 'demo') await page.locator('.cm-editor').first().waitFor({ state: 'attached' })
    await page.waitForTimeout(120)
    const at = `${id} ${lang} ${width}px`
    const seen = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth, lang: document.documentElement.lang, title: document.querySelector('h1').textContent,
      grids: document.querySelectorAll('.rg:not(.rg .rg)').length, places: document.querySelectorAll('.example, .stage').length,
      empty: [...document.querySelectorAll('pre')].some((p) => !p.textContent.trim()), raw: /\{\{(ex|api):|\*\*|<<|\bt\('/.test(document.getElementById('page').textContent),
      dead: [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href').slice(1)),
    }))
    assert.ok(seen.over <= 0 && seen.lang === lang && seen.title && seen.grids === seen.places && !seen.empty && !seen.raw, `${at}: ${JSON.stringify(seen)}`)
    assert.deepEqual(seen.dead.filter((x) => !ids.includes(x)), [], at)
    if (id.endsWith('options') || ['methods', 'event-list', 'types'].includes(id)) assert.ok(await page.locator('.api > div').count() > 10, at)
    for (const b of await page.locator('.example .bar button').all()) await b.click()
    if (id === 'demo') await tryPlayground(page, at)
    assert.deepEqual(errors, [], at)
  }
  // Every example of the docs also runs in the playground
  for (const name of Object.keys(examples)) {
    const id = groups.flatMap((g) => g.pages).find((p) => pages[p].body[0].includes(`{{ex:${name}}}`))
    if (!id) continue
    await page.goto(`http://localhost:${server.address().port}/#${id}`)
    await page.locator(`#example-${name} .try`).click()
    await page.locator('#demo-grid > .rg-scroll').waitFor()
    await page.waitForTimeout(80)
    assert.ok(await page.locator('.problem').isHidden(), `${name}: ${await page.locator('.problem').textContent()}`)
    assert.deepEqual(errors, [], name)
  }
  await page.goto(`http://localhost:${server.address().port}/#language`)
  await page.locator('#lang').selectOption(lang === 'en' ? 'ja' : 'en')
  assert.equal(await page.locator('h1').textContent(), lang === 'en' ? '言語' : 'Language')
}))
console.log(`${ids.length} pages x 4 variations passed`)
await browser.close()
server.close()
