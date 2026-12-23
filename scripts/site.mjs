// 説明サイト（site-dist）と、API.md、API.ja.md を作る。
// 設定やメソッドの一覧は、型定義の説明（英語）と site/reference.ja.json（日本語）から作るので、書き漏れはここで止まる。
// --data を付けると、開発用に site/reference.js だけを作る
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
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
if (missing.length) throw new Error(`説明がありません: ${missing.join(', ')}`)
await writeFile('site/reference.js', `export const reference = ${JSON.stringify(reference)}\n`)
if (process.argv.includes('--data')) process.exit()

// ---------------------------------------------------------------- API.md

const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-')
const cell = (s) => s.replaceAll('|', '\\|')
const heads = [['Name', 'Type', 'Description', 'default'], ['名前', '型', '説明', '既定']]
const dedent = (s) => {
  const lines = s.replace(/^\n+|\s+$/g, '').split('\n')
  const n = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)[0].length))
  return lines.map((l) => l.slice(n)).join('\n')
}
for (const [at, file] of ['API.md', 'API.ja.md'].entries()) {
  const pick = (p) => p[at]
  const readable = (s) => s
    .replace(/\bt\('((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'\)/g, (_, ...p) => `'${p[at]}'`)
    .replace(/\bt\(([\d.]+), ([\d.]+)\)/g, (_, ...p) => p[at])
    .replace(/(?<![.\w])log\(/g, 'console.log(')
  const table = (items) => `| ${heads[at].slice(0, 3).join(' | ')} |\n|---|---|---|\n${items.map((i) => `| \`${i.name}\` | ${i.type ? `\`${cell(i.type)}\`` : ''} | ${cell((at ? i.ja : i.en) ?? '')}${i.def ? ` (${heads[at][3]}: \`${i.def}\`)` : ''} |`).join('\n')}`
  const parts = {
    ex: (name) => {
      const ex = examples[name]
      const s = ex.options.toString()
      const code = [`${name === 'start' ? "import { Grid } from 'rangegrid'\nimport 'rangegrid/style.css'\n\n" : ''}const grid = new Grid(element, {\n${readable(dedent(s.slice(s.indexOf('=> ({') + 5, s.lastIndexOf('})')))).replace(/^(?=.)/gm, '  ')}\n})`]
      for (const a of ex.actions ?? []) {
        const r = a.run.toString()
        code.push(`// ${pick(a.label)}\n${readable(dedent(r.slice(r.indexOf('=> {') + 4, r.lastIndexOf('}'))))}`)
      }
      return `\`\`\`ts\n${code.join('\n\n')}\n\`\`\``
    },
    api: (name) => (name !== 'types' ? table(reference[name]) : reference.types.map((x) => [`### ${x.name}`, at ? x.ja : x.en, x.items.length ? table(x.items) : `\`\`\`ts\n${x.code}\n\`\`\``].filter(Boolean).join('\n\n')).join('\n\n')),
  }
  const title = (id) => pick(pages[id].title)
  const body = (id) => pick(pages[id].body).trim()
    .replace(/^## /gm, '### ')
    .replace(/<<[^>]*>>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\{\{(ex|api):(\w+)\}\}/g, (_, kind, name) => parts[kind](name))
    .replace(/\]\(#([\w-]+)\)/g, (_, id) => `](#${slug(title(id))})`)
  const out = [
    pick(['# rangegrid guide and API', '# rangegrid の使い方と API']),
    pick(['[日本語](API.ja.md) / [README](README.md)', '[English](API.md) / [README](README.ja.md)']),
    groups.map((g) => `- ${pick(g.title)}: ${g.pages.map((p) => `[${title(p)}](#${slug(title(p))})`).join(pick([', ', '、']))}`).join('\n'),
    ...groups.flatMap((g) => g.pages.map((p) => `## ${title(p)}\n\n${body(p)}`)),
  ]
  await writeFile(file, `<!-- scripts/site.mjs -->\n${out.join('\n\n')}\n`)
}

// ---------------------------------------------------------------- サイト

await rm('site-dist', { recursive: true, force: true })
await mkdir('site-dist/lib', { recursive: true })
for (const f of ['index.html', 'site.css', 'site.js', 'pages.js', 'examples.js', 'samples.js', 'reference.js']) await cp(`site/${f}`, `site-dist/${f}`)
for (const f of ['index.js', 'grid.js', 'labels.js', 'formula.js', 'locales.js', 'xlsx.js', 'style.css']) await cp(`dist/${f}`, `site-dist/lib/${f}`)
