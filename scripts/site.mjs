// Builds the documentation site (site-dist) and API.md.
// The lists of options and methods come from the comments in the types (English) and site/reference.ja.json (Japanese), so a missing description stops the build here.
// With --data, only site/reference.js is written, for development
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import { examples } from '../site/examples.js'
import { groups, pages } from '../site/pages.js'

const types = await readFile('src/types.ts', 'utf8')
const gridSource = await readFile('src/grid.ts', 'utf8')
const ja = JSON.parse(await readFile('site/reference.ja.json', 'utf8'))
const doc = (s) => s?.replace(/^\s*\/\*\*\s*|\s*\*\/\s*$/g, '')
const missing = []
const about = (key, en, must) => {
  if ((en && !ja[key]) || (must && !en)) missing.push(key)
  return { en, ja: ja[key] }
}

const blocks = new Map()
for (const m of types.matchAll(/((?:^\/\*\*.*\*\/\n)?)^export (interface|type) (\w+)(?:[^\n]*\{\n([\s\S]*?)^\}|[^\n]*)/gm)) {
  const [text, note, kind, name, body] = m
  const items = []
  for (const x of (body ?? '').matchAll(/((?:^ {2}\/\*\*.*\*\/\n)?)^ {2}(\w+)(\??): (.*)$/gm)) {
    items.push({ key: `${name}.${x[2]}`, name: x[2], type: x[4].trim(), note: doc(x[1]) || undefined })
  }
  blocks.set(name, { name, kind, note: doc(note) || undefined, items, code: text.replace(/^\/\*\*.*\n/, '').replace(/^export /, '') })
}
const defaults = Object.fromEntries([.../^const defaults = \{\n([\s\S]*?)^\}/m.exec(gridSource)[1].matchAll(/^ {2}(\w+): (.*?)(?: as .*)?,$/gm)].map((m) => [m[1], m[2]]))
defaults.maxCols = '16383'
delete defaults.maxRows

const take = (name, filter = () => true) => blocks.get(name).items.filter(filter).map((i) => ({ name: i.name, type: i.type, ...about(i.key, i.note, true) }))
const members = []
const dts = (await readFile('dist/grid.d.ts', 'utf8')).replace(/\{\s*\n([^{}]*?)\n\s*\}/g, (s) => s.replace(/\s*\n\s*/g, ' '))
for (const m of dts.matchAll(/((?:^ {4}\/\*\*[^\n]*\*\/\n)?)^ {4}(?!constructor|private|readonly)(get )?(\w+)((?:<[^\n]*?>)?\(.*);$/gm)) {
  const [, note, get, name, sign] = m
  const text = sign.replace(/ \| undefined/g, '').replace(/^<.*?>(?=\()/, '')
  members.push({ name: get ? name : `${name}()`, type: get ? text.replace(/^\(\): /, '') : text.replace(/^\(\): void$/, ''), ...about(`Grid.${name}`, doc(note) || undefined, true) })
}
const reference = {
  options: take('GridOptions', (i) => !i.name.startsWith('before')).map((o) => ({ ...o, def: defaults[o.name] })),
  hooks: take('GridOptions', (i) => i.name.startsWith('before')),
  columns: take('Column'),
  events: take('GridEvents').map((e) => ({ ...e, type: e.type.replace(/^\[(.*)\]$/, '$1') })),
  methods: members,
  types: [...blocks.values()].filter((b) => !['Column', 'GridOptions', 'GridEvents'].includes(b.name) && b.code.length).map((b) => ({
    name: b.name, ...about(b.name, b.note),
    items: b.items.map((i) => ({ name: i.name, type: i.type, ...about(i.key, i.note) })),
    ...(!b.items.length && { code: b.code.trim() }),
  })),
}
if (missing.length) throw new Error(`Missing descriptions: ${missing.join(', ')}`)
await writeFile('site/reference.js', `export const reference = ${JSON.stringify(reference)}\n`)
if (process.argv.includes('--data')) process.exit()

// ---------------------------------------------------------------- API.md

const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-')
const cell = (s) => s.replaceAll('|', '\\|')
const dedent = (s) => {
  const lines = s.replace(/^\n+|\s+$/g, '').split('\n')
  const n = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)[0].length))
  return lines.map((l) => l.slice(n)).join('\n')
}
const readable = (s) => s
  .replace(/\bt\('((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'\)/g, (_, ...p) => `'${p[0]}'`)
  .replace(/\bt\(([\d.]+), ([\d.]+)\)/g, (_, en) => en)
  .replace(/(?<![.\w])log\(/g, 'console.log(')
const table = (items) => `| Name | Type | Description |\n|---|---|---|\n${items.map((i) => `| \`${i.name}\` | ${i.type ? `\`${cell(i.type)}\`` : ''} | ${cell(i.en ?? '')}${i.def ? ` (default: \`${i.def}\`)` : ''} |`).join('\n')}`
const parts = {
  ex: (name) => {
    const ex = examples[name]
    const s = ex.options.toString()
    const code = [`${name === 'start' ? "import { Grid } from 'rangegrid'\nimport 'rangegrid/style.css'\n\n" : ''}const grid = new Grid(element, {\n${readable(dedent(s.slice(s.indexOf('=> ({') + 5, s.lastIndexOf('})')))).replace(/^(?=.)/gm, '  ')}\n})`]
    for (const a of ex.actions ?? []) {
      const r = a.run.toString()
      code.push(`// ${a.label[0]}\n${readable(dedent(r.slice(r.indexOf('=> {') + 4, r.lastIndexOf('}'))))}`)
    }
    return `\`\`\`ts\n${code.join('\n\n')}\n\`\`\``
  },
  api: (name) => (name !== 'types' ? table(reference[name]) : reference.types.map((x) => [`### ${x.name}`, x.en, x.items.length ? table(x.items) : `\`\`\`ts\n${x.code}\n\`\`\``].filter(Boolean).join('\n\n')).join('\n\n')),
}
const title = (id) => pages[id].title[0]
const body = (id) => pages[id].body[0].trim()
  .replace(/^## /gm, '### ')
  .replace(/<<[^>]*>>/g, '')
  .replace(/\n{3,}/g, '\n\n')
  .replace(/\{\{(ex|api):(\w+)\}\}/g, (_, kind, name) => parts[kind](name))
  .replace(/\]\(#([\w-]+)\)/g, (_, id) => `](#${slug(title(id))})`)
const out = [
  '# rangegrid guide and API',
  '[README](README.md) / [Changelog](CHANGELOG.md)',
  groups.map((g) => `- ${g.title[0]}: ${g.pages.map((p) => `[${title(p)}](#${slug(title(p))})`).join(', ')}`).join('\n'),
  ...groups.flatMap((g) => g.pages.map((p) => `## ${title(p)}\n\n${body(p)}`)),
]
await writeFile('API.md', `<!-- scripts/site.mjs -->\n${out.join('\n\n')}\n`)

// ---------------------------------------------------------------- Site

await rm('site-dist', { recursive: true, force: true })
await mkdir('site-dist/lib', { recursive: true })
for (const f of ['index.html', 'icon.svg', 'icon.png', 'apple-touch-icon.png', 'site.css', 'site.js', 'pages.js', 'examples.js', 'samples.js', 'settings.js', 'playground.js', 'reference.js']) await cp(`site/${f}`, `site-dist/${f}`)
for (const f of ['index.js', 'grid.js', 'labels.js', 'visuals.js', 'locales.js', 'xlsx.js', 'style.css']) await cp(`dist/${f}`, `site-dist/lib/${f}`)
// The code editor of the demo page. Only the site uses these packages, not the library
const license = await readFile('node_modules/@codemirror/view/LICENSE', 'utf8')
const banner = `/*! Includes CodeMirror and Lezer, https://codemirror.net\n\n${license}*/`
await build({
  configFile: false, logLevel: 'warn',
  build: { outDir: 'site-dist/lib', emptyOutDir: false, copyPublicDir: false, lib: { entry: 'site/editor.js', formats: ['es'], fileName: () => 'editor.js' }, rollupOptions: { output: { banner, minify: true } } },
})
