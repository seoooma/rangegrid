// The demo page: a grid next to its code. The code is the only place where the settings live.
// The lists of settings read it and write small edits to it, and every change runs it again
import { Grid } from './lib/index.js'
import { readXlsx, sheetToOptions, writeXlsx } from './lib/xlsx.js'
import { orders } from './examples.js'
import { kinds as sampleKinds, samples } from './samples.js'
import { reference } from './reference.js'
import { control, events, grouped, hooks, partsOf, settingAt, suggest, typeNotes, unknownNames } from './settings.js'

let current = samples[0]
/** What the right side shows: options and columns are the two lists of settings, code is the text that they write */
let tab = 'options'
let codeShown = true
/** Code changed on this visit, by sample and language */
const kept = new Map()
/** Shows an example of the docs: { id, title, about, code, data } with the code as text */
export const setSample = (sample) => { current = sample; tab = 'code'; codeShown = true }

const TIMERS = ['setInterval', 'setTimeout']
/** Settings that only count when the grid is made */
const NEEDS_NEW = ['data', 'dataSource', 'initialState', 'initialRows', 'minRows', 'minSpareRows']
const BIG = 2000

/** kit holds what site.js shares: t, lang, el, logger, download, theme, source, store, copy, cleanup */
export function playground(kit) {
  const { t, lang, el, theme, cleanup } = kit
  const pick = (pair) => t(pair[0], pair[1] ?? pair[0])
  const button = (text, run, props = {}) => { const b = el('button', { type: 'button', textContent: text, ...props }); b.onclick = run; return b }

  // ---------------------------------------------------------------- Parts of the page

  const stage = el('div', { className: 'stage', id: 'demo-grid' })
  const out = el('output', { id: 'demo-log' })
  const write = kit.logger(out)
  let logged = 0
  const log = (...args) => { write(...args); countLog(logged + 1) }
  /** Above the grid: what this grid is for, and buttons that do a step of that work. After one, the text says what to look at */
  const about = el('p')
  about.setAttribute('role', 'status')
  const tries = el('div', { className: 'tries' })
  const title = el('h1', { textContent: pick(current.title) })
  const tabs = el('nav', { className: 'tabs' })
  tabs.setAttribute('aria-label', t('Samples', '見本'))
  const tools = el('div', { className: 'tools' })
  // A list on the left. On narrow screens it folds into one line above the grid
  const wide = matchMedia('(min-width:1101px)')
  const chosen = el('b')
  const picker = el('details', { className: 'samples', open: wide.matches }, el('summary', {}, el('span', { textContent: t('Sample', '見本') }), chosen), tabs)
  const codeTools = el('div', { className: 'tools code-tools' })
  const unfold = () => {
    picker.open = wide.matches
    // Next to the tabs where there is room, and otherwise above the code
    if (wide.matches) heads.after(codeTools)
    else views.code.prepend(codeTools)
    // Always right next to what it shows and hides
    ;(wide.matches ? tools : footHeads).append(codeSwitch)
    sayWidth()
  }
  wide.addEventListener('change', unfold)
  cleanup(() => wide.removeEventListener('change', unfold))
  const inspector = el('div', { className: 'inspector' })

  // The code can be hidden, and on wide screens the line between the grid and the code can be dragged
  const main = el('main', { className: 'demo' })
  const panel = el('section', { className: 'panel', id: 'demo-code' })
  const codeSwitch = button('', () => showCode(!codeShown), { className: 'code-switch' })
  codeSwitch.setAttribute('aria-controls', panel.id)
  function showCode(on) {
    codeShown = on
    main.classList.toggle('no-code', !on)
    codeSwitch.textContent = on ? t('Hide panel', '編集欄を隠す') : t('Show panel', '編集欄を表示')
    codeSwitch.setAttribute('aria-expanded', String(on))
    sayWidth()
  }
  const splitter = el('div', { className: 'splitter', tabIndex: 0, title: t('Drag to change the width. Double-click to reset', 'ドラッグで幅を変更。ダブルクリックで元の幅に戻る') })
  splitter.setAttribute('role', 'separator')
  splitter.setAttribute('aria-orientation', 'vertical')
  splitter.setAttribute('aria-controls', panel.id)
  splitter.setAttribute('aria-label', t('Width of the settings and code', '設定とコードの欄の幅'))
  /** The style sheet keeps the width within the window. null goes back to the first width */
  function setWidth(px, save = true) {
    if (px === null) main.style.removeProperty('--side')
    else main.style.setProperty('--side', `${Math.round(px)}px`)
    if (save) kit.store.set('code-width', px === null ? '' : String(Math.round(px)))
    sayWidth()
  }
  /** Tells screen readers how much of the page the code takes, in percent */
  function sayWidth() { if (main.offsetWidth) splitter.setAttribute('aria-valuenow', String(Math.round(panel.offsetWidth / main.offsetWidth * 100))) }
  splitter.onpointerdown = (e) => {
    if (e.button) return
    e.preventDefault()
    splitter.focus({ preventScroll: true })
    splitter.setPointerCapture(e.pointerId)
    const from = panel.offsetWidth + e.clientX
    splitter.onpointermove = (e) => setWidth(from - e.clientX, false)
    splitter.onlostpointercapture = () => { splitter.onpointermove = splitter.onlostpointercapture = null; if (main.style.getPropertyValue('--side')) setWidth(panel.offsetWidth) }
  }
  splitter.ondblclick = () => setWidth(null)
  splitter.onkeydown = (e) => {
    const step = { ArrowLeft: 32, ArrowRight: -32 }[e.key]
    if (!step) return
    e.preventDefault()
    setWidth(panel.offsetWidth + step)
    setWidth(panel.offsetWidth)
  }
  if (Number(kit.store.get('code-width'))) setWidth(Number(kit.store.get('code-width')), false)
  const problem = el('p', { className: 'problem', hidden: true })
  problem.setAttribute('role', 'alert')
  const views = { options: el('div', { className: 'view' }), columns: el('div', { className: 'view' }), code: el('div', { className: 'view' }) }
  const TITLES = { options: t('Grid', '表'), columns: t('Columns', '列'), code: t('Code', 'コード'), data: t('Data', 'データ') }
  /** Below the grid: the selected column, or the log. The height stays the same, so that the grid does not jump */
  const foot = el('div', { className: 'foot-view' }, inspector, out)
  const footHeads = el('div', { className: 'foot-heads' })
  footHeads.setAttribute('role', 'tablist')
  const footTabs = [[inspector, t('Selected column', '選択中の列')], [out, t('Log', 'ログ')]].map(([node, text]) => {
    const b = button(text, () => openFoot(node))
    b.setAttribute('role', 'tab')
    node.setAttribute('role', 'tabpanel')
    node.setAttribute('aria-label', text)
    footHeads.append(b)
    return [node, b]
  })
  const count = el('span')
  footTabs[1][1].append(count)
  function countLog(n) { logged = n; count.textContent = n ? ` ${n > 99 ? '99+' : n}` : '' }
  function openFoot(node) { for (const [x, b] of footTabs) { x.hidden = x !== node; b.setAttribute('aria-selected', String(x === node)) } }
  openFoot(inspector)
  /** Tabs that open one of ids each. The arrow keys move between them */
  function tabList(className, label, list) {
    const box = el('div', { className })
    box.setAttribute('role', 'tablist')
    box.setAttribute('aria-label', label)
    for (const [name, text, run, panel] of list) {
      const b = button(text, run, { id: `tab-${name}` })
      b.setAttribute('role', 'tab')
      b.setAttribute('aria-controls', panel.id = `view-${name}`)
      panel.setAttribute('role', 'tabpanel')
      panel.setAttribute('aria-labelledby', b.id)
      box.append(b)
    }
    box.onkeydown = (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], all = [...box.children]
      if (!step) return
      const next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length]
      next.click()
      next.focus()
    }
    return box
  }
  const mark = (box, id) => { for (const b of box.children) { b.setAttribute('aria-selected', String(b.id === `tab-${id}`)); b.tabIndex = b.id === `tab-${id}` ? 0 : -1 } }
  // The code holds the settings of the grid, of its columns and the data. So the lists are one tab, and all of the code is the other
  let kind = 'options'
  const kinds = tabList('kinds', t('Settings', '設定'), ['options', 'columns'].map((id) => [id, TITLES[id], () => open(id), views[id]]))
  const settings = el('div', { className: 'settings' }, kinds, views.options, views.columns)
  const heads = tabList('heads', t('Settings and code', '設定とコード'), [['settings', t('Settings', '設定'), () => open(kind), settings], ['code', TITLES.code, () => open('code'), views.code]])

  // ---------------------------------------------------------------- State

  let lib = null, codeEditor = null, dataEditor = null
  let grid = null, alive = true, timers = [], runTimer = 0
  /** Rows made by the data text, and what ran last */
  let rows = [], ran = null, file = null
  /** What the current code holds, read once per change */
  let read = { text: '', options: null, columns: null }
  let base = { code: '', data: '' }
  let columnKey = null, rowsOfSettings = []

  const stopTimers = () => { for (const id of timers.splice(0)) clearTimeout(id) }
  const close = () => { stopTimers(); grid?.destroy(); grid = null }
  cleanup(() => { alive = false; clearTimeout(runTimer); keep(); close(); codeEditor?.destroy(); dataEditor?.destroy() })
  const onError = (e) => log(t('Error:', 'エラー:'), String(e.reason?.message ?? e.message ?? e.reason))
  for (const name of ['error', 'unhandledrejection']) { addEventListener(name, onError); cleanup(() => removeEventListener(name, onError)) }

  const slot = () => `${current.id} ${lang}`
  function keep() {
    if (!codeEditor || current.file === 'opened') return
    const now = { code: codeEditor.text, data: dataEditor.text }
    if (now.code === base.code && now.data === base.data) kept.delete(slot())
    else kept.set(slot(), now)
  }

  // ---------------------------------------------------------------- Running the code

  const say = (editor, text, error, id) => {
    const at = error instanceof SyntaxError ? lib.findSyntaxError(text) : -1
    const line = at < 0 ? 0 : text.slice(0, at).split('\n').length
    editor.mark(at < 0 ? [] : [{ from: at, to: at + 1, severity: 'error', message: error.message }])
    if (id === 'data') dataBox.open = true
    problem.hidden = false
    problem.replaceChildren(`${TITLES[id]}${line ? t(`, line ${line}`, ` ${line}行目`) : ''}: ${error.message}. `, t('The grid shows the last version that worked.', '表は、最後に動いた内容のままです。'))
  }
  const console2 = { ...console, log, info: log, warn: log, error: log }

  function run() {
    clearTimeout(runTimer)
    if (!alive || !lib) return
    const code = codeEditor.text, data = dataEditor.text
    if (ran && ran.code === code && ran.data === data) return void (problem.hidden = true)
    let next = rows
    if (!ran || ran.data !== data) {
      try {
        const found = new Function('console', 'file', `${data}\n;return typeof data === 'undefined' ? undefined : data`)(console2, file)
        if (found !== undefined && !Array.isArray(found)) throw new TypeError(t('data must be an array', 'data は配列にしてください'))
        next = found ?? []
      } catch (e) { return say(dataEditor, data, e, 'data') }
      dataEditor.mark([])
    }
    // When only settings changed, the grid stays and keeps its edits and scroll position
    const names = grid && ran && ran.data === data && !/\.on\(/.test(code) ? lib.changedOptions(ran.code, code) : null
    const same = names && !names.some((n) => NEEDS_NEW.includes(n))
    const selection = grid?.getSelection().at(-1)
    let made = null
    const pending = []
    // A class, so that new Grid(…) in the code works. Returning an object replaces the instance
    const Maker = function (host, given = {}) {
      if (made) throw new Error(t('Only one grid can be shown here', 'ここに出せる表は1つです'))
      const options = { ...given, ...(given.theme === 'auto' && { theme: theme() }) }
      if (same) {
        if (names.length) grid.updateOptions(Object.fromEntries(names.map((n) => [n, options[n]])))
        if (names.includes('sidePanel') && typeof options.sidePanel === 'string') grid.openPanel(options.sidePanel)
        return (made = grid)
      }
      close()
      made = grid = new Grid(stage, options)
      const heard = (name) => !(`on${name[0].toUpperCase()}${name.slice(1)}` in given)
      if (heard('change')) grid.on('change', (c, source) => log('change', source, c.length > 1 ? `${c.length} cells` : { row: c[0].sourceRow, key: c[0].key, oldValue: c[0].oldValue, newValue: c[0].newValue }))
      if (heard('sort')) grid.on('sort', (x) => log('sort', x))
      if (heard('filter')) grid.on('filter', (x) => log('filter', x.map(([k]) => k)))
      grid.on('select', inspect)
      grid.on('change', inspect)
      grid.on('columnsChange', writeLooks)
      return grid
    }
    try {
      const body = new Function('Grid', 'element', 'data', 'file', 'console', ...TIMERS, code)
      stopTimers()
      body(Maker, stage, next, file, console2, ...TIMERS.map((name) => (...args) => { const id = window[name](...args); pending.push(id); return id }))
      if (!made) throw new Error(t('Write new Grid(element, { … }) to show a grid', 'new Grid(element, { … }) を書くと表が出ます'))
    } catch (e) {
      for (const id of pending) clearTimeout(id)
      if (made && !same) ran = null
      return say(codeEditor, code, e, 'code')
    }
    if (!same || names.includes('columns')) replaced.clear()
    timers = pending
    rows = next
    const fresh = !ran
    ran = { code, data }
    problem.hidden = true
    warn()
    sayData()
    if (selection && !fresh && (same || names)) grid.select(selection)
    else if (!grid.getSelection().length) grid.select((innerWidth > 700 && current.select) || { top: 0, left: 0 })
    inspect()
  }
  /** Points out names that the grid does not know */
  function warn() {
    const list = [...(read.options ? unknownNames(read.options, 'options') : []), ...(read.columns ?? []).flatMap((c) => (c ? unknownNames(c, 'columns') : []))]
    codeEditor.mark(list.map((p) => ({ from: p.from, to: p.from + p.name.length, severity: 'warning', message: t(`${p.name} is not a setting of the grid`, `${p.name} という設定はありません`) })))
    if (list.length) {
      problem.hidden = false
      problem.textContent = t(`Not a setting of the grid: ${list.map((p) => p.name).join(', ')}`, `この名前の設定はありません: ${list.map((p) => p.name).join(', ')}`)
    }
  }

  function changed(now) {
    if (!lib || !codeEditor || !dataEditor) return
    readCode()
    reset.disabled = codeEditor.text === base.code && dataEditor.text === base.data
    clearTimeout(runTimer)
    if (now) run()
    else runTimer = setTimeout(run, 450)
    sayData()
    for (const row of rowsOfSettings) row.sync()
  }
  function readCode() {
    const text = codeEditor.text
    if (text === read.text) return
    const tree = lib.parse(text)
    const options = lib.findOptions(text, tree)
    read = { text, options, columns: lib.findColumns(text, options, tree) }
  }

  /** What the code said before the toolbar changed it, by column and setting */
  const replaced = new Map()
  /** Types, number formats, heatmaps, bars and icons picked in the grid also go into the code. The grid already shows them, so nothing runs again */
  function writeLooks({ looks = [], types = [] }) {
    if (!ran || ran.code !== codeEditor.text || !read.columns) return
    const picked = new Map()
    for (const [key, look] of looks) {
      for (const [name, value] of Object.entries(look)) picked.set(`${key} ${name}`, { key, name, value })
      // A formatter would come before the format
      if (look.format) picked.set(`${key} formatter`, { key, name: 'formatter', value: false })
    }
    for (const [key, { type, options }] of types) {
      picked.set(`${key} type`, { key, name: 'type', value: type })
      if (options) picked.set(`${key} options`, { key, name: 'options', value: options })
      // The grid puts these aside when they do not suit the new type
      const now = grid.getColumns().find((c) => c.key === key)
      for (const name of ['format', 'formatter', 'parser']) if (!now?.[name] && !picked.has(`${key} ${name}`)) picked.set(`${key} ${name}`, { key, name, value: false })
    }
    const put = (key, name, value) => {
      const object = read.columns.find((c, i) => c && keyOf(c, i) === String(key))
      if (!object || lib.valueText(read.text, object, name) === value) return
      codeEditor.edit(value === undefined ? lib.removeProp(read.text, object, name) : lib.setProp(read.text, object, name, value))
      readCode()
    }
    // Undone in the grid, so the code goes back too
    for (const [id, { key, name, before }] of replaced) if (!picked.has(id)) { put(key, name, before); replaced.delete(id) }
    for (const [id, { key, name, value }] of picked) {
      if (!replaced.has(id)) replaced.set(id, { key, name, before: lib.valueText(read.text, read.columns.find((c, i) => c && keyOf(c, i) === String(key)) ?? undefined, name) })
      put(key, name, value ? lib.toCode(value) : undefined)
    }
    ran.code = codeEditor.text
    changed(true)
    inspect()
  }

  // ---------------------------------------------------------------- Lists of settings

  const keyOf = (object, i) => { const text = lib.valueText(read.text, object, 'key'); return text === undefined ? String(i) : text.replace(/^(['"])(.*)\1$/, '$2') }
  const columnObject = () => read.columns?.find((c, i) => c && keyOf(c, i) === String(columnKey)) ?? null
  const scopes = { options: () => read.options, columns: columnObject }
  /** Writes one setting into the code, or takes it out when value is null */
  function writeOne(kind, name, value) {
    const object = scopes[kind]()
    if (!object) return
    codeEditor.edit(value === null ? lib.removeProp(read.text, object, name) : lib.setProp(read.text, object, name, value))
    changed(true)
  }
  function jump(kind, name) {
    const p = scopes[kind]()?.props.findLast((x) => x.name === name)
    if (!p) return
    showCode(true)
    open('code')
    codeEditor.show(p)
    // On narrow screens the page scrolls, and the grid covers its top
    requestAnimationFrame(() => { if (views.code.scrollHeight <= views.code.clientHeight + 1 && !wide.matches) scrollBy(0, codeEditor.top(p.from) - stage.offsetHeight - heads.offsetHeight - 60) })
  }
  const short = (text) => { const line = text.replace(/\s+/g, ' '); return line.length > 60 ? `${line.slice(0, 59)}…` : line }
  const context = () => {
    const keys = (read.columns ?? []).map((c, i) => (c ? lib.valueText(read.text, c, 'key') ?? String(i) : null)).filter(Boolean)
    return { t, keys: keys.length ? keys : ['0'], column: columnKey }
  }

  /** Writes a part of a setting, such as max of heatmap. heatmap: true turns into heatmap: { max: … } */
  function writePart(kind, whole, name, value) {
    const object = scopes[kind]()
    if (!object) return
    const inner = lib.innerObject(read.text, object, whole)
    if (!inner) {
      if (value === null) return
      const old = lib.valueText(read.text, object, whole)
      return writeOne(kind, whole, whole === 'icons' && name !== 'set' ? `{ set: ${/^'/.test(old ?? '') ? old : `'arrows'`}, ${name}: ${value} }` : `{ ${name}: ${value} }`)
    }
    if (value === null && inner.props.length === 1) return writeOne(kind, whole, whole === 'headerStyle' ? null : whole === 'icons' ? `'arrows'` : 'true')
    codeEditor.edit(value === null ? lib.removeProp(read.text, inner, name) : lib.setProp(read.text, inner, name, value))
    changed(true)
  }

  /** One setting: name, control, description, and the code when it is set. whole is the setting that this one is a part of */
  function settingRow(kind, item, { fixed = false, whole = null } = {}) {
    const how = fixed ? { kind: 'switch', def: 'false', on: item.code } : control(whole ? 'nested' : kind, item, context())
    const id = `set-${kind}-${whole ? `${whole}-` : ''}${item.name}`
    const now = () => lib.valueText(read.text, (whole ? lib.innerObject(read.text, scopes[kind](), whole) : scopes[kind]()) ?? undefined, item.name)
    const write = whole ? (k, name, value) => writePart(k, whole, name, value) : writeOne
    /** The last value that was taken out, so that switching off and on again brings it back */
    let last = null
    const put = (value) => { const old = now(); if (old !== undefined && value === null) last = old; write(kind, item.name, value) }
    let input, sync
    const extra = []
    if (how.kind === 'switch') {
      input = el('input', { type: 'checkbox', className: 'switch' })
      const on = () => { const v = now() ?? how.def; return v !== undefined && v !== 'false' }
      input.onchange = () => {
        if (how.on) return put(input.checked ? last ?? how.on : null)
        const value = String(input.checked)
        put(value === (how.def ?? 'false') ? null : value)
      }
      sync = () => { input.checked = on() }
    } else if (how.kind === 'number') {
      input = el('input', { type: 'number', placeholder: how.def ?? '' })
      input.oninput = () => { if (input.value === '') put(null); else if (input.validity.valid) put(String(Number(input.value))) }
      input.step = 'any'
      sync = () => { const v = now(); if (document.activeElement !== input || v === undefined) input.value = v !== undefined && !Number.isNaN(Number(v)) ? v : '' }
    } else if (how.kind === 'text') {
      input = el('input', { type: 'text' })
      input.oninput = () => put(input.value === '' ? null : lib.toCode(input.value))
      sync = () => { if (document.activeElement !== input) input.value = /^(['"]).*\1$/.test(now() ?? '') ? now().slice(1, -1) : '' }
    } else if (how.kind === 'color') {
      input = el('input', { type: 'color' })
      input.onchange = () => put(`'${input.value}'`)
      sync = () => { input.value = hex((now() ?? '').replace(/^['"]|['"]$/g, '')) }
    } else if (how.kind === 'choice') {
      input = el('select')
      const name = how.choices.find(([, code]) => code === how.def)
      input.append(new Option(how.def === undefined ? t('Not set', '指定なし') : t(`Default (${name ? pick(name[0]) : how.def})`, `既定（${name ? pick(name[0]) : how.def}）`), ''))
      for (const [title, code] of how.choices) if (code !== how.def) input.append(new Option(pick(title), code))
      // Settings such as width also take a number, typed in a box that appears next to the list
      const amount = how.number ? el('input', { type: 'number', step: 'any', hidden: true }) : null
      if (amount) {
        input.append(new Option(t('Number…', '数値を入れる…'), 'number'))
        amount.setAttribute('aria-label', t(`${item.name} as a number`, `${item.name} の数値`))
        amount.oninput = () => { if (amount.value !== '' && amount.validity.valid) put(String(Number(amount.value))) }
        extra.push(amount)
      }
      const own = new Option(t('In the code', 'コードに書いた値'), 'own')
      const flat = (s) => s?.replace(/\s+/g, ' ')
      input.onchange = () => {
        if (input.value === 'number') { amount.hidden = false; amount.focus() } else if (input.value !== 'own') put(input.value || null)
      }
      sync = () => {
        const v = now()
        const count = amount && v !== undefined && !Number.isNaN(Number(v))
        if (amount) {
          amount.hidden = !count
          if (document.activeElement !== amount) amount.value = count ? v : ''
          if (count) { own.remove(); input.value = 'number'; return }
        }
        const found = v === undefined ? input.options[0] : [...input.options].find((o) => o !== own && o.value && o.value !== 'number' && flat(o.value) === flat(v))
        if (found) own.remove()
        else input.append(own)
        input.value = found ? found.value : 'own'
      }
    } else {
      input = button('', () => { if (now() === undefined) put(last ?? how.stub); jump(kind, item.name) })
      sync = () => { input.textContent = now() === undefined ? t('Add to code', 'コードに足す') : t('Edit code', 'コードで直す') }
    }
    input.id = id
    const label = el('label', { htmlFor: id }, el('code', { textContent: item.name }))
    const note = item.name === 'type' && kind === 'columns' ? el('p', { className: 'note' }) : null
    // Colors in a list can also be picked one by one
    const swatches = item.name === 'colors' ? el('div', { className: 'swatches' }) : null
    const parts = whole || fixed ? [] : partsOf(item).map((x) => settingRow(kind, x, { whole: item.name }))
    const more = parts.length ? el('details', { className: 'parts', open: kind === 'columns' && now() !== undefined }, el('summary', {}, t(`Details of ${item.name}`, `${item.name} の詳しい設定`)), ...parts.map((p) => p.node)) : null
    const chip = button('', () => jump(kind, whole ?? item.name), { className: 'chip', title: t('Show in the code', 'コードで見る') })
    const remove = button(t('Remove', '外す'), () => put(null), { className: 'small' })
    remove.setAttribute('aria-label', t(`Remove ${item.name}`, `${item.name} を外す`))
    const used = el('div', { className: 'used' }, chip, remove)
    const node = el('div', { className: 'setting' }, label, input, ...extra, ...(item.en && !note ? [el('p', { textContent: t(item.en, item.ja) })] : []), ...(note ? [note] : []), ...(swatches ? [swatches] : []), used, ...(more ? [more] : []))
    node.dataset.name = item.name
    const words = `${item.name} ${item.en ?? ''} ${item.ja ?? ''} ${parts.map((p) => p.words).join(' ')}`.toLowerCase()
    return {
      node, name: item.name, words, isSet: () => now() !== undefined,
      sync: () => {
        const v = now()
        sync()
        input.disabled = !scopes[kind]()
        used.hidden = v === undefined
        node.classList.toggle('set', v !== undefined)
        if (v !== undefined) chip.textContent = `${item.name}: ${short(v)}`
        for (const p of parts) p.sync()
        if (swatches && !swatches.contains(document.activeElement)) drawSwatches(swatches, v, put)
        if (note) { const about = typeNotes[(v ?? `'text'`).slice(1, -1)]; note.textContent = about ? pick(about) : ''
          // Without choices every value would be an error
          if (/^'(multi)?select'$/.test(v ?? '') && lib.valueText(read.text, scopes[kind]() ?? undefined, 'options') === undefined) note.append(' ', button(t('Add choices', '選択肢を足す'), () => { writeOne(kind, 'options', lib.toCode(choicesOf(columnKey))); drawSettings(kind) }, { className: 'small' }))
        }
      },
    }
  }

  /** The values of a column, to start a list of choices from */
  const choicesOf = (key) => {
    const found = new Set()
    for (let i = 0; i < grid.getSourceRowCount() && found.size < 20; i++) for (const v of [grid.getSourceCell(i, key)?.value].flat()) if (v !== null && v !== undefined && v !== '') found.add(typeof v === 'number' ? v : String(v))
    return [...found].map((v) => (typeof v === 'number' ? { value: v, label: String(v) } : v))
  }
  const canvas = document.createElement('canvas').getContext('2d')
  /** Any CSS color as #rrggbb, which color inputs need */
  const hex = (color) => { canvas.fillStyle = '#888888'; canvas.fillStyle = color; return /^#/.test(canvas.fillStyle) ? canvas.fillStyle : '#888888' }
  const heatDefaults = () => { const s = getComputedStyle(stage); return [s.getPropertyValue('--rg-bg').trim(), s.getPropertyValue('--rg-heat').trim()] }
  function drawSwatches(box, value, put) {
    const colors = [...(value ?? '').matchAll(/(['"])(.*?)\1/g)].map((m) => m[2])
    const list = colors.length ? colors : heatDefaults()
    const inputs = list.map((c, i) => {
      const input = el('input', { type: 'color', value: hex(c) })
      input.setAttribute('aria-label', t(`Color ${i + 1}`, `${i + 1}つ目の色`))
      input.onchange = () => put(`[${inputs.map((x) => `'${x.value}'`).join(', ')}]`)
      return input
    })
    box.replaceChildren(t('Low', '小さい値'), ...inputs, t('High', '大きい値'))
  }

  const filters = { options: { words: '', only: false }, columns: { words: '', only: false } }
  function drawSettings(kind) {
    rowsOfSettings = []
    const view = views[kind], filter = filters[kind]
    const lists = grouped(kind).map((g) => ({ ...g, rows: g.items.map((x) => settingRow(kind, x)) }))
    if (kind === 'options') {
      lists.push({ title: ['Events: log when they happen', 'イベント: 起きたらログに出す'], rows: events.map((x) => settingRow(kind, x, { fixed: true })) })
      lists.push({ title: ['Hooks: run before an action, and can cancel it', '直前に呼ばれる関数: false を返すと取り消せる'], rows: hooks.map((x) => settingRow(kind, x, { fixed: true })) })
    }
    // What the column already uses comes first. This order stays until the list is drawn again
    if (kind === 'columns') for (const g of lists) g.rows.sort((a, b) => Number(b.isSet()) - Number(a.isSet()))
    const boxes = lists.map((g, i) => {
      const count = el('span')
      const box = el('details', { open: kind === 'columns' ? i < 2 : i === 0 }, el('summary', {}, pick(g.title), count), ...g.rows.map((r) => r.node))
      return { box, rows: g.rows, was: box.open, sync: () => { const n = g.rows.filter((r) => r.isSet()).length; count.textContent = n ? t(`${n} set`, `${n}個を設定中`) : '' } }
    })
    const none = el('p', { className: 'hint', textContent: t('No setting found', '見つかりませんでした') })
    const show = () => {
      const all = !filter.words && !filter.only
      let hits = 0
      for (const b of boxes) {
        let n = 0
        for (const r of b.rows) {
          const hit = r.words.includes(filter.words) && (!filter.only || r.isSet())
          r.node.hidden = !hit
          if (hit) n++
        }
        b.box.hidden = !n
        b.box.open = all ? b.was : true
        hits += n
      }
      none.hidden = hits > 0
    }
    for (const b of boxes) b.box.querySelector('summary').onclick = () => { if (!filter.words && !filter.only) b.was = !b.box.open }
    const search = el('input', { type: 'search', placeholder: t('Search settings', '設定を検索'), value: filter.words })
    search.setAttribute('aria-label', search.placeholder)
    search.oninput = () => { filter.words = search.value.trim().toLowerCase(); show() }
    const only = el('input', { type: 'checkbox', checked: filter.only })
    only.onchange = () => { filter.only = only.checked; show() }
    const lead = []
    if (kind === 'columns') lead.push(...columnPicker())
    else if (!read.options) lead.push(el('p', { className: 'hint', textContent: t('The settings are not written as new Grid(element, { … }), so they can only be changed in the code.', '設定が new Grid(element, { … }) の形で書かれていないので、コードからだけ変えられます。') }))
    view.replaceChildren(...lead, el('div', { className: 'find' }, search, el('label', {}, only, t('Only what is set', '設定中だけ'))), ...boxes.map((b) => b.box), none)
    rowsOfSettings = [...lists.flatMap((g) => g.rows), ...boxes]
    for (const r of rowsOfSettings) r.sync()
    show()
  }
  function columnPicker() {
    if (!read.columns) {
      const add = button(t('Write the columns as code', '列をコードに書き出す'), () => {
        const list = grid.getColumns().map(({ key, title, type, width }) => ({ key, title, type, width }))
        writeOne('options', 'columns', lib.toCode(list, '', true))
        drawSettings('columns')
      })
      add.disabled = !read.options || !grid
      return [el('p', { className: 'hint', textContent: t('The columns are made from the data. Write them as code to change them.', '列はデータから自動で作られています。コードに書き出すと変えられます。') }), add]
    }
    const chips = el('div', { className: 'chips' })
    const titles = new Map((grid?.getColumns() ?? []).map((c) => [String(c.key), c.title]))
    read.columns.forEach((c, i) => {
      if (!c) return
      const key = keyOf(c, i)
      const b = button('', () => { columnKey = key; selectColumn(key); drawSettings('columns'); inspect() })
      b.append(titles.get(key) ?? key, el('code', { textContent: key }))
      b.setAttribute('aria-pressed', String(key === String(columnKey)))
      chips.append(b)
    })
    const lead = [chips]
    if (!columnObject()) lead.push(el('p', { className: 'hint', textContent: t('Choose a column, or select a cell in the grid.', '列を選ぶか、表のセルを選んでください。') }))
    return lead
  }
  function selectColumn(key) {
    const hidden = new Set(grid.getColumnState().hidden.map(String))
    const at = grid.getColumns().filter((c) => !hidden.has(String(c.key))).findIndex((c) => String(c.key) === key)
    if (at >= 0) grid.select({ top: grid.getActiveCell()?.row ?? 0, left: at })
  }

  const reveal = (id, name) => { showCode(true); open(id, name) }
  function open(id, name) {
    tab = id
    if (id !== 'code') kind = id
    for (const [key, view] of Object.entries(views)) view.hidden = key !== id
    settings.hidden = id === 'code'
    mark(heads, id === 'code' ? 'code' : 'settings')
    mark(kinds, kind)
    if (!codeEditor) return
    if (id !== 'code') {
      if (name) filters[id] = { words: '', only: false }
      drawSettings(id)
    } else {
      rowsOfSettings = []
      codeEditor.refresh()
      dataEditor.refresh()
    }
    const node = name && views[id].querySelector(`[data-name="${CSS.escape(name)}"]`)
    if (!node) return
    node.closest('details').open = true
    if (node.querySelector('.parts')) node.querySelector('.parts').open = true
    // Beside the grid the list scrolls by itself. Below it, on narrow screens, the page does
    const view = views[id]
    if (view.scrollHeight > view.clientHeight + 1) view.scrollTop += node.getBoundingClientRect().top - view.getBoundingClientRect().top - 60
    else scrollBy(0, node.getBoundingClientRect().top - heads.offsetHeight - kinds.offsetHeight - (stage.getBoundingClientRect().height + 24))
    node.classList.add('flash')
    setTimeout(() => node.classList.remove('flash'), 1600)
  }

  // ---------------------------------------------------------------- The selected cell

  /** Shows how the column of the selected cell is set up, below the grid */
  function inspect() {
    if (!alive || !grid || !lib) return
    const cell = grid.getActiveCell()
    if (!cell) return inspector.replaceChildren(el('span', { textContent: t('Select a cell to see the settings of its column.', 'セルを選ぶと、その列の設定が出ます。') }))
    const key = String(cell.column.key)
    const moved = key !== String(columnKey)
    columnKey = key
    const object = columnObject()
    const chips = (object?.props ?? []).filter((p) => p.name && !['key', 'title', 'width', 'group'].includes(p.name)).map((p) => button(`${p.name}: ${short(read.text.slice(p.value.from, p.value.to))}`, () => reveal('columns', p.name), { className: 'chip', title: settingAt(['columns', p.name]) ? t(settingAt(['columns', p.name]).en, settingAt(['columns', p.name]).ja) : '' }))
    const raw = cell.value === undefined ? 'null' : typeof cell.value === 'string' ? `'${cell.value}'` : JSON.stringify(cell.value)
    const error = grid.getError(cell.row, cell.column.key)
    inspector.replaceChildren(
      el('div', {}, el('b', { textContent: t('Column ', '列 ') }), el('code', { textContent: key }), el('span', { textContent: t('Value', 'データの値') }), el('code', { textContent: short(raw ?? 'null') }), ...(error ? [el('span', { className: 'bad', textContent: error })] : [])),
      el('div', { className: 'chipline' }, ...(chips.length ? chips : [el('span', { textContent: !object && read.columns?.includes(null) ? t('The code makes this column, so its settings can only be changed there.', 'この列はコードの中で作っているので、設定はコードから変えます。') : t('No rules or formats. Any text can be typed.', '制限や表示形式はなく、どんな文字も入力できます。') })]), button(t('Change', '変える'), () => (!object && read.columns?.includes(null) ? reveal('code') : reveal('columns')), { className: 'small' })),
    )
    const drawn = object ? explain(cell.column, object) : []
    if (drawn.length) inspector.append(...drawn)
    if (moved && tab === 'columns' && !views.columns.contains(document.activeElement)) drawSettings('columns')
  }

  const CHARTS = [['heatmap', t('Heatmap', 'ヒートマップ'), 'true'], ['bar', t('Bar', '棒'), 'true'], ['icons', t('Icons', 'アイコン'), `'arrows'`]]
  const number = (v) => v.toLocaleString(lang, { maximumFractionDigits: 2 })
  /** Says where the values of a chart come from, which range it covers, and lets the reader switch it */
  function explain(column, object) {
    const { key, type, compute } = column
    if (type !== 'numeric' && type !== 'sparkline') return []
    const lines = []
    const on = CHARTS.filter(([name]) => column[name])
    const select = el('select')
    if (type === 'sparkline') {
      select.append(new Option(t(`Line (type: 'sparkline')`, `折れ線（type: 'sparkline'）`)))
      select.disabled = true
    } else {
      select.append(new Option(t('Number only', '数字だけ'), ''), ...CHARTS.map(([name, text]) => new Option(text, name)))
      if (on.length > 1) select.append(new Option(on.map((x) => x[1]).join(' + '), 'many'))
      select.value = on.length > 1 ? 'many' : on[0]?.[0] ?? ''
      select.onchange = () => {
        if (select.value === 'many') return
        for (const [name, , code] of CHARTS) {
          const has = lib.valueText(read.text, columnObject(), name) !== undefined
          if (name === select.value ? has : !has) continue
          const text = read.text, now = columnObject()
          codeEditor.edit(name === select.value ? lib.setProp(text, now, name, code) : lib.removeProp(text, now, name))
          readCode()
        }
        changed(true)
      }
    }
    const first = el('div', {}, el('label', {}, el('b', { textContent: t('Shown as', '見せ方') }), select))
    if (compute || on.length || type === 'sparkline') {
      const titles = new Map(grid.getColumns().map((c) => [String(c.key), c.title]))
      const from = compute ? lib.usedFields(lib.valueText(read.text, object, 'compute') ?? '').map((k) => titles.get(k) ?? k) : []
      first.append(el('span', { textContent: !compute ? t(`Values: ${key} in the data`, `値の元: データの ${key}`) : from.length ? t(`Values: calculated from ${from.join(', ')} in the same row`, `値の元: 同じ行の ${from.join('、')} から計算`) : t('Values: calculated from the same row', '値の元: 同じ行のほかの値から計算') }))
    }
    lines.push(first)
    const isNumber = (v) => typeof v === 'number' && Number.isFinite(v)
    let ends = null
    const range = () => {
      if (ends) return ends
      let low = Infinity, high = -Infinity
      // Like the grid itself, this also counts rows hidden by a filter
      for (let i = 0; i < grid.getSourceRowCount(); i++) {
        const v = grid.getSourceCell(i, key)?.value
        if (isNumber(v)) { if (v < low) low = v; if (v > high) high = v }
      }
      return (ends = low > high ? [0, 0] : [low, high])
    }
    const line = (name, ...parts) => {
      const row = el('div', { className: 'range' }, ...parts, button(t('Colors and range', '色と範囲を変える'), () => reveal('columns', name), { className: 'small' }))
      lines.push(row)
    }
    const end = (given, auto, name) => `${number(given ?? auto)}${given === undefined ? '' : t(` (${name})`, `（${name}）`)}`
    if (column.heatmap) {
      const { min, mid, max, colors = heatDefaults() } = column.heatmap === true ? {} : column.heatmap
      const [low, high] = min === undefined || max === undefined ? range() : [min, max]
      const scale = el('i', { className: 'scale' })
      const a = min ?? low, z = max ?? high
      const middle = mid !== undefined && z > a ? ` ${Math.max(0, Math.min(100, ((mid - a) / (z - a)) * 100))}%` : ''
      scale.style.background = `linear-gradient(90deg, ${colors.length === 3 ? `${colors[0]}, ${colors[1]}${middle}, ${colors[2]}` : colors.join(', ')})`
      line('heatmap', el('code', { textContent: end(min, low, 'min') }), scale, el('code', { textContent: end(max, high, 'max') }), el('span', { textContent: min === undefined && max === undefined ? t('smallest to largest value of this column', 'この列の最小から最大まで') : min !== undefined && max !== undefined ? t('fixed by min and max', 'min と max で指定した範囲') : t('one end is fixed, the other follows the column', '片方は指定、もう片方はこの列の値に合わせる') }))
    }
    if (column.bar) {
      const { min, max } = column.bar === true ? {} : column.bar
      const [low, high] = range()
      line('bar', el('span', { textContent: t(`Bar from ${end(min, Math.min(0, low), 'min')} to ${end(max, Math.max(0, high), 'max')}`, `棒の範囲: ${end(min, Math.min(0, low), 'min')} から ${end(max, Math.max(0, high), 'max')} まで`) }))
    }
    if (column.icons) {
      const { limits, reverse } = typeof column.icons === 'string' ? {} : column.icons
      const words = limits ? t(`Icons change at ${limits.map(number).join(' and ')}`, `アイコンの境目: ${limits.map(number).join(' と ')}`) : t('Icons: above 0, exactly 0, below 0', 'アイコンの境目: 0 より上、ちょうど 0、0 より下')
      line('icons', el('span', { textContent: words + (reverse ? t(' (reversed)', '（逆順）') : '') }))
    }
    if (type === 'sparkline') {
      const { min, max } = column.sparkline ?? {}
      line('sparkline', el('span', { textContent: t(`Height: from ${min === undefined ? 'the smallest value of each cell' : number(min)} to ${max === undefined ? 'the largest' : number(max)}`, `線の高さ: ${min === undefined ? 'セルごとの最小' : number(min)} から ${max === undefined ? 'セルごとの最大' : number(max)} まで`) }))
    }
    return lines
  }

  // ---------------------------------------------------------------- Buttons

  const reset = button(t('Reset', '元に戻す'), () => { codeEditor.replace(base.code); dataEditor.replace(base.data); changed(true); if (tab !== 'code') drawSettings(tab) }, { disabled: true })
  function wholeCode() {
    const locales = /\blocale:/.test(codeEditor.text) || lang !== 'en'
    return `import { Grid${locales ? ', registerLocales' : ''} } from 'rangegrid'\n${locales ? `import { locales } from 'rangegrid/locales'\n` : ''}import 'rangegrid/style.css'\n\n${locales ? 'registerLocales(locales)\n' : ''}const element = document.getElementById('grid') // ${t('Give it a height', '高さを決めておく')}\n\n${dataEditor.text.trim()}\n\n${codeEditor.text.trim()}\n`.replace(/\n{3,}/g, '\n\n')
  }
  /** Brings what was edited in the grid back into the code */
  function writeRows() {
    const all = grid.getData()
    const count = Math.min(all.length, 200)
    const at = all.length > count ? `// ${t(`The first ${count} of ${all.length.toLocaleString('en')} rows`, `${all.length.toLocaleString('en')}行のうち、先頭の${count}行`)}\n` : ''
    const parts = [['merges', grid.getMerges().filter((m) => m.bottom < count)], ['formats', grid.getFormats().filter((f) => f.sourceRow < count)]]
    if (read.options) {
      for (const [name, list] of parts) {
        if (!list.length) continue
        codeEditor.edit(lib.setProp(read.text, read.options, name, lib.toCode(list, '', true)))
        readCode()
      }
      if (lib.valueText(read.text, read.options, 'data') !== 'data') { codeEditor.edit(lib.setProp(read.text, read.options, 'data', 'data')); readCode() }
    }
    dataEditor.replace(`${at}const data = ${lib.toCode(all.slice(0, count), '', true)}\n`)
    changed(true)
  }

  tools.append(button(t('Search', '検索'), () => grid?.openSearch()))
  const save = button(t('Save as Excel', 'Excel に保存'), async () => {
    const target = grid
    target.setLoading(true)
    await new Promise((done) => setTimeout(done, 30))
    try { await kit.download(await writeXlsx(target, { sheetName: 'Data' }), 'rangegrid.xlsx') } catch (e) { log(t('Could not save:', '保存できませんでした:'), String(e.message ?? e)) } finally { if (grid === target) target.setLoading(false) }
  })
  tools.append(save)
  const input = el('input', { type: 'file', accept: '.xlsx', id: 'demo-open' })
  input.onchange = async () => {
    const [chosen] = input.files
    input.value = ''
    if (!chosen) return
    try {
      const [sheet] = await readXlsx(chosen, { formulas: true })
      if (!alive) return
      const { data, ...options } = sheetToOptions(sheet, { header: true })
      const given = { data }
      const text = Object.entries(options).filter(([, v]) => !(Array.isArray(v) && !v.length) && v !== 0).map(([k, v]) => {
        if (Array.isArray(v) && v.length > BIG) { given[k] = v; return `  ${k}: file.${k}, // ${t(`${v.length} from the file`, `ファイルにある ${v.length} 件`)}\n` }
        return `  ${k}: ${lib.toCode(v, '  ', Array.isArray(v))},\n`
      }).join('')
      show({
        id: '', file: 'opened', given, title: [chosen.name], about: [`"${chosen.name}", ${sheet.name}`, `「${chosen.name}」の ${sheet.name}`],
        code: `const grid = new Grid(element, {\n  data,\n  theme: 'auto',\n${text}})`,
        data: data.length > BIG ? `// ${t(`${data.length} rows from the file`, `ファイルにある ${data.length} 行`)}\nconst data = file.data` : `const data = ${lib.toCode(data, '', true)}`,
      })
    } catch (e) { log(t('Could not open:', '開けませんでした:'), String(e.message ?? e)) }
  }
  const opener = (el('label', { className: 'file' }, t('Open Excel', 'Excel を開く'), input))

  // ---------------------------------------------------------------- Samples

  const ordersText = (count) => `// ${t(`${count.toLocaleString('en')} made-up orders. Change the number, or write your own rows:`, `架空の受注 ${count.toLocaleString('en')} 件。件数を変えたり、自分の行に書き換えたりできます:`)}\n// const data = [{ id: 'A1', customer: '${t('Aoba Stores', '青葉商店')}', qty: 3 }]\nconst data = orders(${count})\n\n${kit.source(orders, true).replace('(count, t)', '(count)')}`
  const textOf = (part) => (typeof part === 'function' ? kit.source(part) : part)
  /** The code of a sample as it was written, before any change */
  function baseOf(s) {
    let code = textOf(s.code)
    let data = s.rows ? ordersText(s.rows) : textOf(s.data ?? '')
    if (s.split) {
      // Examples of the docs hold their data inside the options. Move it to its own tab
      const options = lib.findOptions(code)
      const found = lib.valueText(code, options, 'data')
      if (found === 'rows') code = lib.applyEdit(code, lib.setProp(code, options, 'data', 'data'))
      else if (found) {
        const p = options.props.find((x) => x.name === 'data')
        data = `const data = ${found.replace(/\n {2}/g, '\n')}`
        code = code.slice(0, p.from) + 'data' + code.slice(p.to)
      }
      const at = lib.findOptions(code)
      if (!lib.valueText(code, at, 'theme')) code = lib.applyEdit(code, lib.setProp(code, at, 'theme', `'auto'`))
    }
    return { code, data: data || `// ${t('This sample has no data of its own: the rows come from dataSource in the code', 'この見本の行は、コードの dataSource から読み込みます')}\n` }
  }
  function show(s) {
    keep()
    current = s
    close()
    ran = null
    columnKey = null
    file = s.given ?? null
    out.textContent = ''
    countLog(0)
    title.textContent = chosen.textContent = pick(s.title)
    save.disabled = !s.file
    drawTries(s)
    drawTabs()
    base = baseOf(s)
    const now = kept.get(slot()) ?? base
    codeEditor?.destroy()
    dataEditor?.destroy()
    codeEditor = dataEditor = null
    rows = []
    dataBox.open = now.data.trim().split('\n').length <= 12
    codeEditor = lib.createEditor({ parent: codeHost, doc: now.code, label: TITLES.code, onChange: () => changed(), suggest: (at) => suggest(at, t), describe: (path) => { const x = settingAt(path); return x?.en && t(x.en, x.ja) } })
    dataEditor = lib.createEditor({ parent: dataHost, doc: now.data, label: TITLES.data, onChange: () => changed() })
    changed(true)
    if (!grid) inspector.replaceChildren()
    open(tab)
  }
  function drawTabs() {
    const list = samples.includes(current) ? samples : [...samples, current]
    tabs.replaceChildren(...list.flatMap((s, i) => {
      const b = button(pick(s.title), () => { show(s); unfold() })
      b.dataset.id = s.id
      b.setAttribute('aria-pressed', String(s === current))
      if (s.uses) b.append(el('small', { textContent: pick(s.uses) }))
      return s.kind && s.kind !== list[i - 1]?.kind ? [el('h2', { textContent: pick(sampleKinds[s.kind]) }), b] : [b]
    }))
  }
  function drawTries(s) {
    about.textContent = pick(s.about)
    const again = button(t('Start over', '最初に戻す'), () => {
      ran = null
      run()
      about.textContent = pick(s.about)
      again.hidden = true
    }, { className: 'small', hidden: true })
    tries.replaceChildren(...(s.tries ?? []).map((x) => button(pick(x.label), () => {
      if (!grid) return
      again.hidden = false
      openFoot(x.log ? out : inspector)
      // The log shows how an app would do the same
      out.textContent = ''
      countLog(0)
      log(kit.source(x.run))
      try {
        x.run(grid, { t, log })
        about.textContent = pick(x.done)
        if (tab !== 'code') drawSettings(tab)
        inspect()
        if (x.log) foot.scrollTop = foot.scrollHeight
      } catch (e) { log(t('Error:', 'エラー:'), String(e.message ?? e)) }
    })), ...(s.tries ? [again] : []))
  }
  const codeHost = el('div', { className: 'editor' }), dataHost = el('div', { className: 'editor' })
  codeTools.append(kit.copy(() => wholeCode()), reset)
  // The data can be long, so it folds into one line above the settings that use it
  const dataLine = el('code'), dataCount = el('span')
  const dataBox = el('details', { className: 'data-box' }, el('summary', {}, el('b', { textContent: TITLES.data }), dataLine, dataCount),
    el('div', { className: 'bar' }, button(t('Write the current rows as code', '表の今の行をコードにする'), writeRows, { className: 'small' }), el('span', { className: 'hint', textContent: t('Brings cells, merges and formats edited in the grid into the code, up to 200 rows.', '表で直した値、結合、書式をコードに取り込みます。200行までです。') })), dataHost)
  dataBox.ontoggle = () => { if (dataBox.open) dataEditor?.refresh() }
  /** The folded line still says where the rows come from, and how many there are */
  function sayData() {
    const text = dataEditor.text
    dataLine.textContent = short(/^const data\b.*/m.exec(text)?.[0] ?? text.trim().split('\n')[0])
    dataCount.textContent = rows.length ? t(`${rows.length.toLocaleString('en')} rows`, `${rows.length.toLocaleString('en')} 行`) : ''
  }
  views.code.append(dataBox, codeHost)
  open(tab)
  drawTabs()

  import('./lib/editor.js').then((module) => {
    if (!alive) return
    lib = module
    show(current)
  }).catch((e) => { problem.hidden = false; problem.textContent = `${t('The code editor could not be loaded.', 'コード欄を読み込めませんでした。')} ${e.message ?? e}` })

  tools.append(opener)
  main.append(picker,
    el('section', { className: 'show' }, el('div', { className: 'row' }, title, tools), el('div', { className: 'scene' }, about, tries), stage, footHeads, foot), panel)
  panel.append(splitter, el('div', { className: 'row' }, heads), problem, settings, views.code)
  showCode(codeShown)
  requestAnimationFrame(sayWidth)
  unfold()
  return [main]
}
