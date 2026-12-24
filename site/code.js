// Finds the grid settings inside the code of the playground, and makes small edits to them.
// The code stays the only place where settings live: the lists of settings are read from it, and write to it
import { javascriptLanguage } from '@codemirror/lang-javascript'

export const parse = (text) => javascriptLanguage.parser.parse(text)
const kids = (node) => { const all = []; for (let n = node.firstChild; n; n = n.nextSibling) all.push(n); return all }
const isComment = (n) => n.name === 'LineComment' || n.name === 'BlockComment'
const unquote = (s) => s.replace(/^(['"])(.*)\1$/, '$2')

/** Reads an object literal: { from, to, props: [{ name, from, to, value: { from, to, node } }] }. Spread parts have no name */
function readObject(node, text) {
  const props = kids(node).filter((n) => n.name === 'Property').map((n) => {
    const parts = kids(n)
    const name = parts.find((p) => p.name === 'PropertyDefinition' || p.name === 'String' || p.name === 'Number')
    if (!name || parts[0].name === 'Spread') return { name: null, from: n.from, to: n.to, value: { from: n.from, to: n.to, node: n } }
    const colon = parts.findIndex((p) => p.name === ':')
    const value = colon < 0 ? n : parts.slice(colon + 1).find((p) => !isComment(p)) ?? n
    return { name: unquote(text.slice(name.from, name.to)), from: n.from, to: n.to, value: { from: value.from, to: value.to, node: value } }
  })
  return { from: node.from, to: node.to, node, props }
}

/** The value a variable was declared with */
function declared(name, tree, text) {
  let found = null
  tree.iterate({ enter: (n) => {
    if (found || n.name !== 'VariableDefinition' || text.slice(n.from, n.to) !== name) return
    const equals = n.node.nextSibling
    if (equals?.name === 'Equals') found = equals.nextSibling
  } })
  return found
}
const resolve = (node, tree, text) => (node?.name === 'VariableName' ? declared(text.slice(node.from, node.to), tree, text) : node)

/** The options of the first new Grid(element, { … }), or null when they are not written as an object */
export function findOptions(text, tree = parse(text)) {
  let options = null
  tree.iterate({ enter: (n) => {
    if (options || n.name !== 'NewExpression') return
    const callee = n.node.getChild('VariableName'), list = n.node.getChild('ArgList')
    if (!list || text.slice(callee?.from, callee?.to) !== 'Grid') return
    const second = kids(list).filter((x) => !isComment(x) && !'(),'.includes(x.name))[1]
    const object = resolve(second, tree, text)
    if (object?.name === 'ObjectExpression') options = readObject(object, text)
  } })
  return options
}

/** The columns in the options, in order. Columns made by code are null. Returns null when there is no list */
export function findColumns(text, options, tree = parse(text)) {
  const prop = options?.props.find((p) => p.name === 'columns')
  // { columns } means the variable of that name
  const list = prop && (prop.value.from === prop.from ? declared('columns', tree, text) : resolve(prop.value.node, tree, text))
  if (list?.name !== 'ArrayExpression') return null
  return kids(list).filter((n) => !isComment(n) && !'[],'.includes(n.name) && n.name !== '⚠' && n.name !== 'Spread').map((n) => (n.name === 'ObjectExpression' ? readObject(n, text) : null))
}
/** The settings inside a value such as bar: { … }, or null when it is not written as an object */
export function innerObject(text, object, name, tree = parse(text)) {
  const p = object?.props.findLast((x) => x.name === name)
  const node = p && p.value.from !== p.from ? resolve(p.value.node, tree, text) : null
  return node?.name === 'ObjectExpression' ? readObject(node, text) : null
}

/** Properties of the row that a compute function reads, as in (row) => row.a + row.b. Empty when they cannot be told */
export function usedFields(source) {
  const list = /^\s*(?:async\s*)?\(?\s*\{([^}]*)\}/.exec(source)
  if (list) return list[1].split(',').map((s) => s.trim().split(/[:=\s]/)[0]).filter(Boolean)
  const row = /^\s*(?:async\s*)?\(?\s*([\w$]+)/.exec(source)?.[1]
  return row ? [...new Set([...source.matchAll(new RegExp(`(?<![\\w$.])${row.replace(/\$/g, '\\$')}\\??\\.([\\w$]+)`, 'g'))].map((m) => m[1]))] : []
}

export const valueText = (text, object, name) => {
  const p = object?.props.findLast((x) => x.name === name)
  return p ? text.slice(p.value.from, p.value.to) : undefined
}

const lineStart = (text, at) => text.lastIndexOf('\n', at - 1) + 1
const indentAt = (text, at) => /^[ \t]*/.exec(text.slice(lineStart(text, at)))[0]
const reindent = (value, pad) => value.replace(/\n/g, `\n${pad}`)
const WIDE = 84

/** Edit that adds a setting or replaces its value: { from, to, insert } */
export function setProp(text, object, name, value) {
  const now = object.props.findLast((p) => p.name === name)
  const key = /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)
  if (now) {
    // { data } and m() {} have no separate value
    if (now.value.from === now.from) return { from: now.from, to: now.to, insert: `${key}: ${reindent(value, indentAt(text, now.from))}` }
    return { from: now.value.from, to: now.value.to, insert: reindent(value, indentAt(text, now.from)) }
  }
  const last = object.props.at(-1)
  const close = object.to - 1
  const inside = text.slice(object.from + 1, close)
  if (last && inside.includes('\n') && /^[ \t]*$/.test(text.slice(lineStart(text, last.from), last.from))) {
    // One setting per line. The new one goes after the last line, behind its comma and comment
    const pad = indentAt(text, last.from)
    const rest = text.slice(last.to, close)
    const comma = /^\s*,/.exec(rest)
    const eol = rest.indexOf('\n', comma?.[0].length ?? 0)
    if (eol >= 0) {
      const line = `\n${pad}${key}: ${reindent(value, pad)},`
      return comma ? { from: last.to + eol, to: last.to + eol, insert: line } : { from: last.to, to: last.to + eol, insert: `,${rest.slice(0, eol)}${line}` }
    }
  }
  const pad = indentAt(text, object.from)
  const comments = /\/\/|\/\*/.test(inside)
  const parts = [...object.props.map((p) => text.slice(p.from, p.to)), `${key}: ${value}`]
  const short = `{ ${parts.join(', ')} }`
  if (comments || inside.includes('\n')) {
    const comma = last && !/^\s*,/.test(text.slice(last.to, close)) ? ',' : ''
    const at = last ? last.to + (comma ? 0 : text.slice(last.to).indexOf(',') + 1) : object.from + 1
    return { from: at, to: at, insert: `${comma} ${key}: ${reindent(value, pad)}${last ? '' : ' '}` }
  }
  // A line that would get too long is split into one setting per line
  const start = object.from - lineStart(text, object.from)
  if (start + short.length <= WIDE && !value.includes('\n')) return { from: object.from, to: object.to, insert: short }
  return { from: object.from, to: object.to, insert: `{\n${parts.map((p, i) => `${pad}  ${i === parts.length - 1 ? reindent(p, `${pad}  `) : p},\n`).join('')}${pad}}` }
}

/** Edit that takes a setting out, with its comma and the comment on the same line */
export function removeProp(text, object, name) {
  const p = object.props.findLast((x) => x.name === name)
  if (!p) return null
  let to = p.to
  const comma = /^\s*,/.exec(text.slice(to, object.to - 1))
  if (comma) to += comma[0].length
  const before = text.slice(lineStart(text, p.from), p.from)
  const after = /^[ \t]*(\/\/[^\n]*|\/\*[^\n]*?\*\/[ \t]*)?(?=\n)/.exec(text.slice(to))
  if (/^[ \t]*$/.test(before) && after) return { from: lineStart(text, p.from), to: to + after[0].length + 1, insert: '' }
  if (comma) return { from: p.from, to: to + /^ */.exec(text.slice(to))[0].length, insert: '' }
  // The last one on a line also takes the comma before it
  const lead = /,\s*$/.exec(text.slice(object.from, p.from))
  return { from: p.from - (lead?.[0].length ?? 0), to, insert: '' }
}

export const applyEdit = (text, edit) => (edit ? text.slice(0, edit.from) + edit.insert + text.slice(edit.to) : text)

/**
 * Names of the settings that differ between two versions of the code, for updateOptions.
 * null when something outside the settings changed too, so the grid has to be made again
 */
export function changedOptions(before, after) {
  const a = findOptions(before), b = findOptions(after)
  if (!a || !b || [...a.props, ...b.props].some((p) => p.name === null)) return null
  if (before.slice(0, a.from) !== after.slice(0, b.from) || before.slice(a.to) !== after.slice(b.to)) return null
  const names = new Set([...a.props, ...b.props].map((p) => p.name))
  return [...names].filter((n) => valueText(before, a, n) !== valueText(after, b, n))
}

/** Position of the first place that cannot be read as JavaScript, or -1 */
export function findSyntaxError(text) {
  let at = -1
  parse(text).iterate({ enter: (n) => { if (at < 0 && n.type.isError) at = n.from } })
  return at
}

/** Names from the options down to a position, for example ['columns', 'format']. null outside of the options */
export function pathAt(text, at, tree = parse(text)) {
  const options = findOptions(text, tree)
  if (!options || at <= options.from || at >= options.to) return null
  const path = []
  let inValue = false, first = true
  for (let n = tree.resolveInner(at, -1); n && n.from >= options.from; n = n.parent) {
    if (/^(ArrowFunction|FunctionExpression|Block|TemplateString|LineComment|BlockComment)$/.test(n.name)) return null
    if (n.name === 'ObjectExpression') first = false
    if (n.name !== 'Property') continue
    const colon = n.getChild(':')
    if (!colon || at < colon.to) { if (first) continue; return null }
    if (first) inValue = true
    path.unshift(unquote(text.slice(n.firstChild.from, n.firstChild.to)))
  }
  return { path, inValue }
}

/**
 * pathAt for a word that is still being typed. Unfinished code cannot be read, so the word is replaced with
 * something that fits, first as a new setting and then as a value or the name of a setting
 */
export function pathWhileTyping(text, from, at) {
  const end = at + /^[\w$-]*['"]?/.exec(text.slice(at))[0].length
  for (const word of ['_: 0,', '_: 0', '0', '0,', '_']) {
    const whole = text.slice(0, from) + word + text.slice(end)
    if (findSyntaxError(whole) < 0) return pathAt(whole, from + 1)
  }
  return null
}

/** Writes a value as code. Rows go on one line each */
export function toCode(value, pad = '', wide = false) {
  if (value === undefined || typeof value === 'function') return 'undefined'
  if (value === null || typeof value !== 'object') return typeof value === 'string' ? `'${JSON.stringify(value).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'` : String(value)
  if (value instanceof Date) return `new Date('${value.toISOString()}')`
  if (Array.isArray(value)) {
    if (!wide || !value.length) return `[${value.map((v) => toCode(v)).join(', ')}]`
    return `[\n${value.map((v) => `${pad}  ${toCode(v)},\n`).join('')}${pad}]`
  }
  const all = Object.entries(value).filter(([, v]) => v !== undefined && typeof v !== 'function')
  return all.length ? `{ ${all.map(([k, v]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : toCode(k)}: ${toCode(v)}`).join(', ')} }` : '{}'
}
