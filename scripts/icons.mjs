// Draws the PNG icons of the site again from site/icon.svg. Run it after changing that file. Needs Chrome
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const svg = await readFile('site/icon.svg', 'utf8')
// Phones cut the corners themselves, so their icon fills the square and has more space around the cells
const full = svg.replace('viewBox="0 0 16 16"', 'viewBox="-2 -2 20 20"').replace('<rect width="16" height="16" rx="3"', '<rect x="-2" y="-2" width="20" height="20"')
const browser = await chromium.launch({ executablePath: process.env.CHROME })
const page = await browser.newPage()
for (const [name, size, image] of [['icon.png', 96, svg], ['apple-touch-icon.png', 180, full]]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${image}`)
  await page.screenshot({ path: `site/${name}`, omitBackground: true })
}
await browser.close()
