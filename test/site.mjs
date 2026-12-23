// Opens every page of the documentation site in English and Japanese, at desktop and phone widths. Run npm run site first
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'
import { groups } from '../site/pages.js'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer(async (q, s) => {
  const path = q.url === '/' ? '/index.html' : q.url
  const body = await readFile(join('site-dist', path)).catch(() => null)
  s.writeHead(body ? 200 : 404, { 'content-type': types[extname(path)] ?? 'text/plain' }).end(body)
}).listen(0)
const browser = await chromium.launch({ executablePath: process.env.CHROME })
const ids = ['home', 'demo', ...groups.flatMap((g) => g.pages)]
await Promise.all([['en', 1280], ['ja', 1280], ['en', 360], ['ja', 390]].map(async ([lang, width]) => {
  const context = await browser.newContext({ viewport: { width, height: 800 }, locale: lang, hasTouch: width < 500, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  // The site starts in English, whatever the language of the browser
  await page.goto(`http://localhost:${server.address().port}/`)
  assert.equal(await page.locator('#lang').inputValue(), 'en')
  await page.locator('#lang').selectOption(lang)
  for (const id of ids) {
    await page.goto(`http://localhost:${server.address().port}/#${id}`)
    await page.waitForTimeout(120)
    const at = `${id} ${lang} ${width}px`
    const seen = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth, lang: document.documentElement.lang, title: document.querySelector('h1').textContent,
      grids: document.querySelectorAll('.rg').length, places: document.querySelectorAll('.example, .stage').length,
      empty: [...document.querySelectorAll('pre')].some((p) => !p.textContent.trim()), raw: /\{\{(ex|api):|\*\*|<<|\bt\('/.test(document.getElementById('page').textContent),
      dead: [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href').slice(1)),
    }))
    assert.ok(seen.over <= 0 && seen.lang === lang && seen.title && seen.grids === seen.places && !seen.empty && !seen.raw, `${at}: ${JSON.stringify(seen)}`)
    assert.deepEqual(seen.dead.filter((x) => !ids.includes(x)), [], at)
    if (id.endsWith('options') || ['methods', 'event-list', 'types'].includes(id)) assert.ok(await page.locator('.api > div').count() > 10, at)
    for (const b of await page.locator('.example .bar button').all()) await b.click()
    for (const b of await page.locator('.tabs button').all()) { await b.click(); await page.waitForTimeout(100) }
    if (id === 'demo') {
      const parts = () => page.evaluate(() => ['.rg-toolbar', '.rg-formula', '.rg-status', '.rg-side'].map((x) => !!document.querySelector(x)))
      const before = await parts()
      for (const b of (await page.locator('.settings button').all()).slice(0, 4)) await b.click()
      assert.deepEqual(await parts(), before.map((x) => !x), at)
      assert.match(await page.locator('.now').textContent(), /updateOptions\(\{ sidePanel: (true|false) \}\)/)
    }
    assert.deepEqual(errors, [], at)
  }
  await page.goto(`http://localhost:${server.address().port}/#language`)
  await page.locator('#lang').selectOption(lang === 'en' ? 'ja' : 'en')
  assert.equal(await page.locator('h1').textContent(), lang === 'en' ? '言語' : 'Language')
}))
console.log(`${ids.length} pages x 4 variations passed`)
await browser.close()
server.close()
