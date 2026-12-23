import { Grid, registerLocales } from './lib/index.js'
import { locales } from './lib/locales.js'
import { download as saveFile, readXlsx, sheetToOptions, writeXlsx } from './lib/xlsx.js'
import { examples, orders } from './examples.js'
import { groups, pages } from './pages.js'
import { reference } from './reference.js'
import { samples } from './samples.js'

registerLocales(locales)
const GRID_LANGS = { en: 'English', ja: '日本語', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', ko: '한국어', de: 'Deutsch', fr: 'Français', es: 'Español', 'pt-BR': 'Português' }
const FRAMEWORKS = ['JavaScript', 'React', 'Vue', 'Angular']
const $ = (id) => document.getElementById(id)

const store = {
  get: (key) => { try { return localStorage.getItem(`rangegrid-${key}`) } catch { return null } },
  set: (key, value) => { try { localStorage.setItem(`rangegrid-${key}`, value) } catch { /* where nothing can be stored, it is just not remembered */ } },
}
let lang = store.get('lang') ?? 'en'
let framework = FRAMEWORKS.includes(store.get('framework')) ? store.get('framework') : 'JavaScript'
const t = (en, ja) => (lang === 'ja' ? ja : en)
const pick = (pair) => t(pair[0], pair[1])
const theme = () => document.documentElement.dataset.theme || 'auto'

/** Things to clean up when moving to another page */
let cleanup = []
const mount = (host, options) => {
  const grid = new Grid(host, { theme: theme(), ...options })
  cleanup.push(() => grid.destroy())
  return grid
}

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...kids)
  return node
}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

async function download(blob, name) {
  // Inside claude.ai, files can only be saved through its own function
  const box = await window.claude?.use?.('downloads').catch(() => null)
  if (box) await box.save({ filename: name, data: blob })
  else saveFile(blob, name)
}

// ---------------------------------------------------------------- Code

const TOKENS = /(\/\/.*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(import|from|export|const|let|new|return|async|await|for|of|if|else|function|class|type|null|undefined|true|false)\b|\b(\d[\d_.]*)\b/g
const highlight = (code) => {
  let out = '', at = 0
  for (const m of code.matchAll(TOKENS)) {
    // The // of a URL is not a comment
    if (m[1]?.startsWith('//') && code[m.index - 1] === ':') continue
    out += esc(code.slice(at, m.index)) + `<span class="${m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : 'n'}">${esc(m[0])}</span>`
    at = m.index + m[0].length
  }
  return out + esc(code.slice(at))
}
function codeBox(code, tabs) {
  const pre = el('pre', { tabIndex: 0 })
  const show = () => { pre.innerHTML = `<code>${highlight(typeof code === 'function' ? code() : code)}</code>` }
  const copy = el('button', { type: 'button', className: 'cp', textContent: t('Copy', 'コピー') })
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(pre.textContent); copy.textContent = t('Copied', 'コピーしました') } catch { copy.textContent = t('Select and copy the text', '文字を選んでコピーしてください') }
    setTimeout(() => { copy.textContent = t('Copy', 'コピー') }, 1800)
  }
  if (!tabs) {
    show()
    return el('div', { className: 'code plain' }, pre, copy)
  }
  const bar = el('div')
  for (const name of FRAMEWORKS) {
    const b = el('button', { type: 'button', textContent: name })
    b.onclick = () => { framework = name; store.set('framework', name); dispatchEvent(new Event('framework')) }
    bar.append(b)
  }
  const sync = () => { for (const b of bar.querySelectorAll('button:not(.cp)')) b.setAttribute('aria-pressed', String(b.textContent === framework)); show() }
  addEventListener('framework', sync)
  cleanup.push(() => removeEventListener('framework', sync))
  sync()
  bar.append(copy)
  return el('div', { className: 'code' }, bar, pre)
}

const dedent = (s) => {
  const lines = s.replace(/^\n+|\s+$/g, '').split('\n')
  const n = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)[0].length))
  return lines.map((l) => l.slice(n)).join('\n')
}
/** Turns the body of an example into code that readers can paste into their own */
const readable = (s) => s
  .replace(/\bt\('((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'\)/g, (_, en, ja) => `'${t(en, ja)}'`)
  .replace(/\bt\(([\d.]+), ([\d.]+)\)/g, (_, en, ja) => t(en, ja))
  .replace(/(?<![.\w])log\(/g, 'console.log(')
const optionsSource = (ex) => {
  const s = ex.options.toString()
  const body = dedent(s.slice(s.indexOf('=> ({') + 5, s.lastIndexOf('})')))
  return readable(body).replace(/^data: rows,/m, `data: rows, // ${t(`${ex.rows} sample orders`, `見本の受注 ${ex.rows} 件`)}`)
}
const actionSource = (a) => {
  const s = a.run.toString()
  return `// ${pick(a.label)}\n${readable(dedent(s.slice(s.indexOf('=> {') + 4, s.lastIndexOf('}'))))}`
}
const indent = (s, n = 2) => s.replace(/^(?=.)/gm, ' '.repeat(n))
function exampleCode(ex) {
  const body = indent(optionsSource(ex))
  const extra = ex.languages ? `import { locales } from 'rangegrid/locales'\n` : ''
  const setup = ex.languages ? `registerLocales(locales)\n\n` : ''
  const uses = (ex.actions ?? []).map(actionSource).join('\n\n')
  const names = ex.languages ? ', registerLocales' : ''
  const height = ex.height ?? 200
  const xlsx = uses.includes('writeXlsx') ? `import { download, writeXlsx } from 'rangegrid/xlsx'\n` : ''
  if (framework === 'JavaScript') {
    return `import { Grid${names} } from 'rangegrid'\n${extra}${xlsx}import 'rangegrid/style.css'\n\n${setup}const grid = new Grid(document.getElementById('grid'), {\n${body}\n})${uses && `\n\n${uses}`}\n`
  }
  const head = `import ${ex.languages ? '{ registerLocales, type GridOptions }' : 'type { GridOptions }'} from 'rangegrid'\n${extra}`
  const options = `${setup}const options: GridOptions = {\n${body}\n}\n`
  const note = uses && `\n// ${t('Call these on the Grid. See the', 'Grid に対して呼びます。受け取り方は')} ${framework} ${t('page for how to get it', 'のページを見てください')}\n\n${uses}\n`
  if (framework === 'React') return `import { DataGrid } from 'rangegrid/react'\n${head}${xlsx}import 'rangegrid/style.css'\n\n${options}\nexport const Example = () => <DataGrid {...options} style={{ height: ${height} }} />\n${note}`
  if (framework === 'Vue') return `<script setup lang="ts">\nimport { DataGrid } from 'rangegrid/vue'\n${head}${xlsx}import 'rangegrid/style.css'\n\n${options}${note}</script>\n\n<template>\n  <DataGrid v-bind="options" style="height: ${height}px" />\n</template>\n`
  return `import { Component } from '@angular/core'\nimport { RangeGrid } from 'rangegrid/angular'\n${head}${xlsx}\n${options}\n@Component({\n  selector: 'app-example',\n  imports: [RangeGrid],\n  styles: 'range-grid { height: ${height}px }',\n  template: '<range-grid [options]="options" />',\n})\nexport class Example {\n  options = options\n}\n${note}`
}

// ---------------------------------------------------------------- Examples

const plain = (v) => (typeof v === 'string' ? v : JSON.stringify(v))
const logger = (out) => (...args) => {
  out.textContent = `${[...out.textContent.split('\n').filter(Boolean), args.map(plain).join(' ')].slice(-8).join('\n')}`
  out.scrollTop = out.scrollHeight
}
function example(name) {
  const ex = examples[name]
  const host = el('div', { className: 'grid' })
  host.style.height = `${ex.height ?? 200}px`
  const out = el('output')
  const tools = { log: logger(out), download, writeXlsx }
  const bar = el('div', { className: 'bar' })
  const box = el('div', { className: 'example', id: `example-${name}` }, host)
  // Create it after the size of its container is known
  queueMicrotask(() => {
    const grid = mount(host, ex.options(t, { ...tools, rows: ex.rows && orders(ex.rows, t) }))
    ex.after?.(grid)
    if (ex.languages) {
      const select = languageSelect('de', (tag) => grid.updateOptions({ locale: tag }))
      bar.append(select)
    }
    for (const a of ex.actions ?? []) {
      const b = el('button', { type: 'button', textContent: pick(a.label) })
      b.onclick = () => a.run(grid, tools)
      bar.append(b)
    }
  })
  if (ex.actions || ex.languages) box.append(bar)
  box.append(out, codeBox(() => exampleCode(ex), true))
  return box
}
function languageSelect(value, change) {
  const s = el('select')
  s.setAttribute('aria-label', t('Grid language', '表の言語'))
  for (const [tag, name] of Object.entries(GRID_LANGS)) s.append(new Option(name, tag, false, tag === value))
  s.onchange = () => change(s.value)
  return s
}

// ---------------------------------------------------------------- Text of the docs

const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\[([^\]]+)\]\((#[\w-]+)\)/g, '<a href="$2">$1</a>')

function apiList(name) {
  const list = (items) => {
    const dl = el('dl', { className: 'api' })
    for (const i of items) {
      const about = [i.type && `<code>${esc(i.type)}</code>`, i.def && `${t('default', '既定')} <code>${esc(i.def)}</code>`].filter(Boolean).join(' · ')
      dl.append(el('div', {}, el('dt', { innerHTML: `<code>${esc(i.name)}</code>` }), el('dd', { innerHTML: `${i.en ? `${esc(t(i.en, i.ja))}<br>` : ''}${about}` })))
    }
    return dl
  }
  if (name !== 'types') return [list(reference[name])]
  return reference.types.flatMap((x) => [el('h2', { textContent: x.name }), ...(x.en ? [el('p', { textContent: t(x.en, x.ja) })] : []), x.items.length ? list(x.items) : codeBox(x.code)])
}

function markdown(text) {
  const nodes = []
  const blocks = text.trim().replace(/<<|>>/g, '').split(/^(```[\s\S]*?^```)$/m).flatMap((b) => (b.startsWith('```') ? [b] : b.split(/\n{2,}/)))
  for (const raw of blocks) {
    const b = raw.trim()
    if (!b) continue
    const use = /^\{\{(ex|api):(\w+)\}\}$/.exec(b)
    if (use) nodes.push(...(use[1] === 'ex' ? [example(use[2])] : apiList(use[2])))
    else if (b.startsWith('```')) nodes.push(codeBox(b.replace(/^```\w*\n|\n?```$/g, '')))
    else if (b.startsWith('## ')) nodes.push(el('h2', { innerHTML: inline(b.slice(3)) }))
    else if (b.startsWith('- ')) nodes.push(el('ul', { innerHTML: b.split('\n').map((l) => `<li>${inline(l.slice(2))}</li>`).join('') }))
    else if (b.startsWith('|')) {
      const rows = b.split('\n').map((l) => l.replace(/^\|\s?|\s?\|$/g, '').split(' | '))
      const cells = (r, tag) => `<tr>${r.map((c) => `<${tag}>${inline(c.trim())}</${tag}>`).join('')}</tr>`
      nodes.push(el('div', { className: 'scroll', innerHTML: `<table><thead>${cells(rows[0], 'th')}</thead><tbody>${rows.slice(2).map((r) => cells(r, 'td')).join('')}</tbody></table>` }))
    } else nodes.push(el('p', { innerHTML: inline(b.replace(/\n/g, ' ')) }))
  }
  return nodes
}

const order = groups.flatMap((g) => g.pages)
function menu(id) {
  const links = el('nav')
  links.setAttribute('aria-label', t('Documentation', '説明'))
  const search = el('input', { type: 'search', id: 'find-page', placeholder: t('Search the docs', '説明を検索') })
  search.setAttribute('aria-label', search.placeholder)
  const draw = () => {
    const words = search.value.trim().toLowerCase()
    const hit = (p) => {
      if (!words) return true
      const used = [...pick(pages[p].body).matchAll(/\{\{api:(\w+)\}\}/g)].map((m) => JSON.stringify(reference[m[1]])).join()
      return `${pick(pages[p].title)} ${pick(pages[p].body)} ${used}`.toLowerCase().includes(words)
    }
    links.replaceChildren(...groups.flatMap((g) => {
      const found = g.pages.filter(hit)
      return found.length ? [el('b', { textContent: pick(g.title) }), ...found.map((p) => {
        const a = el('a', { href: `#${p}`, textContent: pick(pages[p].title) })
        if (p === id) a.setAttribute('aria-current', 'page')
        return a
      })] : []
    }))
    if (!links.children.length) links.append(el('p', { textContent: t('No page found', '見つかりませんでした') }))
  }
  search.oninput = draw
  draw()
  const box = el('details', { className: 'menu', open: innerWidth > 820 }, el('summary', { textContent: t('All pages', 'ページ一覧') }), search, links)
  return box
}
function docs(id) {
  const article = el('article', {}, el('h1', { textContent: pick(pages[id].title) }), ...markdown(pick(pages[id].body)))
  const at = order.indexOf(id)
  const turn = el('div', { className: 'turn' })
  if (order[at - 1]) turn.append(el('a', { href: `#${order[at - 1]}`, textContent: `‹ ${pick(pages[order[at - 1]].title)}` }))
  if (order[at + 1]) turn.append(el('a', { href: `#${order[at + 1]}`, textContent: `${pick(pages[order[at + 1]].title)} ›` }))
  article.append(turn)
  return [el('div', { className: 'docs' }, menu(id), el('main', {}, article))]
}

// ---------------------------------------------------------------- Home and demo

const FEATURES = [
  ['selection', 'Copy and paste ranges', '範囲のコピーと貼り付け', 'Select like in Excel and move data to and from Excel and Google Sheets.', 'Excel と同じように選び、Excel や Google スプレッドシートとの間で移せます。'],
  ['merge-cells', 'Merge cells', 'セル結合', 'Merge from the toolbar, the menu or with Ctrl+M. Merges are kept when copying.', 'ツールバー、メニュー、Ctrl+M で結合。コピーしても保たれます。'],
  ['panels-and-menus', 'Toolbar and formula bar', 'ツールバーと数式バー', 'Format cells and edit formulas above the grid. Every part can be turned off.', '表の上で書式を付け、数式を直せます。どの部品も設定で消せます。'],
  ['heatmap', 'Heatmaps, bars and icons', 'ヒートマップ、棒、アイコン', 'See large and small values at a glance, with sparklines too. Excel files keep them.', '値の大小がひと目で分かります。折れ線も描けて、Excel にもそのまま残ります。'],
  ['formulas', 'Formulas', '数式', 'Over 110 functions, with references that follow inserted and moved rows.', '110以上の関数。行を足しても動かしても、参照が付いてきます。'],
  ['excel-and-csv', 'Excel files', 'Excel ファイル', 'Read and write .xlsx with formats, merges and formulas.', '書式、結合、数式ごと .xlsx を読み書きできます。'],
  ['server-data', 'Large data', '大量データ', 'Scroll 1,000,000 rows, or load only the visible ones from a server.', '100万行をスクロールでき、見える分だけサーバーから読むこともできます。'],
  ['grouping', 'Groups and subtotals', 'グループと小計', 'Several levels, by month or any text, with a panel to change them.', '何段でも、月ごとなどの単位でも。画面のパネルで変えられます。'],
  ['cell-types', 'Cell types and validation', 'セルの種類と確認', 'Numbers, dates, choices, checkboxes and your own editors.', '数値、日付、選択肢、チェック、独自の入力部品。'],
  ['language', 'Nine languages', '9つの言語', 'Menus, numbers and calendar follow the language of your page.', 'メニュー、数の書き方、カレンダーが、ページの言語に合います。'],
]
function home() {
  const stage = el('div', { className: 'stage' })
  const install = el('button', { type: 'button', className: 'copy' }, 'npm install rangegrid', el('span', { textContent: t('Copy', 'コピー') }))
  install.onclick = async () => {
    try { await navigator.clipboard.writeText('npm install rangegrid'); install.lastChild.textContent = t('Copied', 'コピーしました') } catch { /* the text is visible on the button */ }
  }
  queueMicrotask(() => {
    const { options, select } = samples[0]
    mount(stage, { ...options(t), data: orders(1000, t) }).select(innerWidth > 700 ? select : { top: 1, left: 0, bottom: 4, right: 1 })
  })
  return [
    el('section', { className: 'hero' },
      el('h1', { textContent: t('A data grid that works like Excel', 'Excel のように使えるデータグリッド') }),
      el('p', { textContent: t('Range selection, copy and paste, merged cells and formulas for your web app. Free under the MIT license, with no dependencies, for JavaScript, React, Vue and Angular.', '範囲選択、コピーと貼り付け、セル結合、数式を Web アプリに。MIT ライセンスで無料、外部ライブラリなし。JavaScript、React、Vue、Angular で使えます。') }),
      el('div', { className: 'bar' }, el('a', { className: 'button main', href: '#quick-start', textContent: t('Get started', '使い始める') }), el('a', { className: 'button', href: '#demo', textContent: t('More demos', 'ほかのデモ') }), install),
      stage,
      el('p', { className: 'hint', textContent: t('This is a real grid with sample data. Edit it, or copy a range into Excel.', '架空のデータが入った本物の表です。編集したり、範囲を Excel に貼り付けたりしてみてください。') })),
    el('section', { className: 'pad' }, el('div', { className: 'wide feats' }, ...FEATURES.map(([id, en, ja, den, dja]) => el('div', {}, el('h3', {}, el('a', { href: `#${id}`, textContent: t(en, ja) })), el('p', { textContent: t(den, dja) }))))),
    el('footer', { className: 'foot', textContent: t('MIT license. Written from scratch, without source code from other grid libraries.', 'MIT ライセンス。ほかのグリッドライブラリのソースコードは使わず、ゼロから書いています。') }),
  ]
}

/** Options to switch in the demo: [option, English, Japanese, value when on, value when off] */
const SETTINGS = [
  ['toolbar', 'Toolbar', 'ツールバー', true, false],
  ['formulaBar', 'Formula bar', '数式バー', true, false],
  ['statusBar', 'Status bar', 'ステータスバー', true, false],
  ['sidePanel', 'Side panel', 'サイドパネル', true, false],
  ['rowHeaders', 'Row numbers', '行番号', true, false],
  ['readOnly', 'Read-only', '読み取り専用', true, false],
  ['theme', 'Dark', 'ダーク', 'dark', 'light'],
]
const ON_AT_FIRST = ['toolbar', 'formulaBar', 'rowHeaders']

let sample = 'orders'
function demo() {
  const stage = el('div', { className: 'stage', id: 'demo-grid' })
  const out = el('output', { id: 'demo-log' })
  const log = logger(out)
  const about = el('p', { className: 'hint' })
  const tabs = el('div', { className: 'bar tabs' })
  const tools = el('div', { className: 'bar' })
  const settings = el('div', { className: 'settings' })
  settings.setAttribute('role', 'group')
  settings.setAttribute('aria-label', t('Settings', '設定'))
  const code = el('code')
  /** Options changed by the buttons. Kept when switching samples */
  const changed = {}
  let last = ['toolbar', true]
  let given = {}
  let grid = null, stop = null, tag = lang
  const close = () => { stop?.(); grid?.destroy(); stop = grid = null }
  cleanup.push(close)
  const button = (text, run) => {
    const b = el('button', { type: 'button', textContent: text })
    b.onclick = run
    tools.append(b)
    return b
  }
  button(t('Search', '検索'), () => grid.openSearch())
  const save = button(t('Save as Excel', 'Excel に保存'), async () => {
    grid.setLoading(true)
    await new Promise((done) => setTimeout(done, 30))
    try { await download(await writeXlsx(grid, { sheetName: 'Data' }), 'rangegrid.xlsx') } catch (e) { log(t('Could not save:', '保存できませんでした:'), String(e.message ?? e)) } finally { grid?.setLoading(false) }
  })
  const input = el('input', { type: 'file', accept: '.xlsx', id: 'demo-open' })
  input.onchange = async () => {
    const [file] = input.files
    input.value = ''
    if (!file) return
    try {
      const [sheet] = await readXlsx(file, { formulas: true })
      show({ id: '', file: true, about: [`"${file.name}", ${sheet.name}`, `「${file.name}」の ${sheet.name}`], options: () => sheetToOptions(sheet, { header: true }) })
    } catch (e) { log(t('Could not open:', '開けませんでした:'), String(e.message ?? e)) }
  }
  tools.append(el('label', { className: 'file' }, t('Open Excel', 'Excel を開く'), input))
  tools.append(el('label', {}, t('Grid language', '表の言語'), languageSelect(tag, (next) => { tag = next; grid.updateOptions({ locale: next }) })))

  const isOn = ([name, , , on]) => {
    if (name in changed) return changed[name] === on
    if (name === 'theme') return theme() === 'dark' || (theme() === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
    return name in given ? !!given[name] : ON_AT_FIRST.includes(name)
  }
  const showSettings = () => {
    SETTINGS.forEach((x, i) => settings.children[i].setAttribute('aria-pressed', String(isOn(x))))
    const [name, value] = last
    code.innerHTML = highlight(`grid.updateOptions({ ${name}: ${typeof value === 'string' ? `'${value}'` : value} })`)
  }
  for (const x of SETTINGS) {
    const [name, en, ja, on, off] = x
    const b = el('button', { type: 'button', textContent: t(en, ja) })
    b.onclick = () => {
      changed[name] = isOn(x) ? off : on
      last = [name, changed[name]]
      grid.updateOptions({ [name]: changed[name] })
      showSettings()
    }
    settings.append(b)
  }

  function show(s) {
    close()
    out.textContent = ''
    about.textContent = pick(s.about)
    save.disabled = !s.file
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.id === s.id))
    given = s.options(t, { log })
    grid = new Grid(stage, { theme: theme(), locale: tag, ...given, ...changed })
    showSettings()
    grid.on('change', (c, source) => log('change', source, c.length > 1 ? `${c.length} cells` : { row: c[0].sourceRow, key: c[0].key, oldValue: c[0].oldValue, newValue: c[0].newValue }))
    grid.on('sort', (x) => log('sort', x))
    grid.on('filter', (x) => log('filter', x.map(([k]) => k)))
    grid.select((innerWidth > 700 && s.select) || { top: 0, left: 0 })
    stop = s.start?.(grid)
  }
  for (const s of samples) {
    const b = el('button', { type: 'button', textContent: pick(s.title) })
    b.dataset.id = s.id
    b.onclick = () => { sample = s.id; show(s) }
    tabs.append(b)
  }
  queueMicrotask(() => show(samples.find((s) => s.id === sample)))
  return [el('main', { className: 'demo' }, el('h1', { textContent: t('Demo', 'デモ') }), tabs, about, tools, el('p', { className: 'hint', textContent: t('Every part can be turned on or off with an option. Try it:', '画面の部品は、どれも設定で出し入れできます。押して試せます。') }), settings, el('p', { className: 'now' }, code), stage, el('p', { className: 'hint', textContent: t('Events appear here as you work. All data is made up.', '操作すると、届いたイベントがここに出ます。データはすべて架空です。') }), out)]
}

// ---------------------------------------------------------------- Switching pages

function render() {
  for (const fn of cleanup.splice(0)) fn()
  const id = location.hash.slice(1)
  const view = id === 'demo' ? 'demo' : pages[id] ? 'docs' : 'home'
  document.documentElement.lang = lang
  document.title = view === 'docs' ? `${pick(pages[id].title)} - rangegrid` : view === 'demo' ? t('Demo - rangegrid', 'デモ - rangegrid') : 'rangegrid'
  const api = groups.at(-1).pages.includes(id)
  $('nav').replaceChildren(...[['quick-start', t('Docs', '使い方'), view === 'docs' && !api], ['options', 'API', api], ['demo', t('Demo', 'デモ'), view === 'demo']].map(([to, text, on]) => {
    const a = el('a', { href: `#${to}`, textContent: text })
    if (on) a.setAttribute('aria-current', 'true')
    return a
  }))
  $('page').replaceChildren(...(view === 'docs' ? docs(id) : view === 'demo' ? demo() : home()))
}
$('lang').value = lang
$('lang').onchange = () => { lang = $('lang').value; store.set('lang', lang); render() }
addEventListener('hashchange', () => { render(); scrollTo(0, 0) })
const themeWatch = new MutationObserver(render)
themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
render()
