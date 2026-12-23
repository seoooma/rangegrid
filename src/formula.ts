import { formatIsoDate, isIsoDate, parseNumber } from './cellTypes'

/** A failed calculation such as '#DIV/0!'. It passes through formulas like a value */
export class FormulaError {
  constructor(readonly code: string) {}
}

const DIV0 = new FormulaError('#DIV/0!')
const VALUE = new FormulaError('#VALUE!')
const REF = new FormulaError('#REF!')
const NAME = new FormulaError('#NAME?')
const NA = new FormulaError('#N/A')
const NUM = new FormulaError('#NUM!')
const CYCLE = new FormulaError('#CYCLE!')
const SYNTAX = new FormulaError('#ERROR!')

export const isFormula = (v: unknown): v is string => typeof v === 'string' && v.length > 1 && v[0] === '='

/** Referenced range. row and col start at 0. For a whole column such as A:A, bottom is Infinity */
export interface Ref {
  top: number
  left: number
  bottom: number
  right: number
}

// ---------------------------------------------------------------- Tokens and rewriting references

type Token = { at: number; end: number } & (
  | { type: 'num'; value: number }
  | { type: 'text'; value: string }
  | { type: 'name' | 'op'; value: string }
  | { type: 'ref'; value: Ref; abs: [boolean, boolean, boolean, boolean]; single: boolean }
  | { type: 'error'; value: string }
)

const REFERENCE = /(\$?)([A-Z]{1,3})(\$?)([1-9]\d{0,6})(?::(\$?)([A-Z]{1,3})(\$?)([1-9]\d{0,6}))?(?![\w(.])/iy
const COLUMN_RANGE = /(\$?)([A-Z]{1,3}):(\$?)([A-Z]{1,3})(?![\w(.])/iy
const NUMBER = /(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/iy
const WORD = /[\p{L}_][\p{L}\p{N}_.]*/uy
const FAILURE = /#(?:DIV\/0!|VALUE!|REF!|NAME\?|N\/A|NUM!|CYCLE!|ERROR!)/iy

const colNumber = (s: string) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

export function columnName(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

function tokenize(text: string): Token[] | null {
  const out: Token[] = []
  let at = 1
  const match = (re: RegExp) => {
    re.lastIndex = at
    return re.exec(text)
  }
  while (at < text.length) {
    if (/\s/.test(text[at])) {
      at++
      continue
    }
    const start = at
    const span = (n: number) => ({ at: start, end: (at = start + n) })
    if (text[at] === '"') {
      let end = at + 1
      let value = ''
      for (;;) {
        if (end >= text.length) return null
        if (text[end] !== '"') value += text[end++]
        else if (text[end + 1] === '"') {
          value += '"'
          end += 2
        } else break
      }
      at = end + 1
      out.push({ type: 'text', value, at: start, end: at })
      continue
    }
    const range = match(REFERENCE)
    if (range) {
      const [all, a, c1, b, r1, d, c2 = c1, e, r2 = r1] = range
      const [x1, x2, y1, y2] = [colNumber(c1), colNumber(c2), Number(r1) - 1, Number(r2) - 1]
      const single = range[6] === undefined
      const [flipX, flipY] = [x1 > x2, y1 > y2]
      const abs: [boolean, boolean, boolean, boolean] = single ? [!!b, !!a, !!b, !!a] : [flipY ? !!e : !!b, flipX ? !!d : !!a, flipY ? !!b : !!e, flipX ? !!a : !!d]
      out.push({ type: 'ref', value: { top: Math.min(y1, y2), left: Math.min(x1, x2), bottom: Math.max(y1, y2), right: Math.max(x1, x2) }, abs, single, ...span(all.length) })
      continue
    }
    const cols = match(COLUMN_RANGE)
    if (cols) {
      const [all, a, c1, b, c2] = cols
      const [x1, x2] = [colNumber(c1), colNumber(c2)]
      out.push({ type: 'ref', value: { top: 0, left: Math.min(x1, x2), bottom: Infinity, right: Math.max(x1, x2) }, abs: [true, x1 > x2 ? !!b : !!a, true, x1 > x2 ? !!a : !!b], single: false, ...span(all.length) })
      continue
    }
    const num = match(NUMBER)
    if (num) {
      out.push({ type: 'num', value: Number(num[0]), ...span(num[0].length) })
      continue
    }
    const failure = match(FAILURE)
    if (failure) {
      out.push({ type: 'error', value: failure[0].toUpperCase(), ...span(failure[0].length) })
      continue
    }
    const word = match(WORD)
    if (word) {
      out.push({ type: 'name', value: word[0].toUpperCase(), ...span(word[0].length) })
      continue
    }
    const op = /^(?:<=|>=|<>|[-+*/^&=<>(),%])/.exec(text.slice(at, at + 2))
    if (!op) return null
    out.push({ type: 'op', value: op[0], ...span(op[0].length) })
  }
  return out
}

function refText(r: Ref, abs: [boolean, boolean, boolean, boolean], single: boolean): string {
  const col = (c: number, fixed: boolean) => `${fixed ? '$' : ''}${columnName(c)}`
  // If shifting swapped the two ends, swap them together with their $ marks
  if (r.left > r.right) return refText({ ...r, left: r.right, right: r.left }, [abs[0], abs[3], abs[2], abs[1]], single)
  if (r.top > r.bottom) return refText({ ...r, top: r.bottom, bottom: r.top }, [abs[2], abs[1], abs[0], abs[3]], single)
  if (r.bottom === Infinity) return `${col(r.left, abs[1])}:${col(r.right, abs[3])}`
  const cell = (y: number, x: number, i: 0 | 2) => `${col(x, abs[i + 1])}${abs[i] ? '$' : ''}${y + 1}`
  return single ? cell(r.top, r.left, 0) : `${cell(r.top, r.left, 0)}:${cell(r.bottom, r.right, 2)}`
}

/** Replaces the references in a formula. A reference for which null is returned becomes #REF! */
export function rewriteRefs(text: string, to: (r: Ref, abs: [boolean, boolean, boolean, boolean]) => Ref | null): string {
  const tokens = tokenize(text)
  if (!tokens) return text
  let out = ''
  let from = 0
  for (const t of tokens) {
    if (t.type !== 'ref') continue
    const next = to(t.value, t.abs)
    out += text.slice(from, t.at) + (next ? refText(next, t.abs, t.single) : '#REF!')
    from = t.end
  }
  return out + text.slice(from)
}

/** Shifts relative references when a formula is copied to another cell */
export const shiftFormula = (text: string, rows: number, cols: number): string => rewriteRefs(text, (r, abs) => {
  const next = {
    top: abs[0] ? r.top : r.top + rows, left: abs[1] ? r.left : r.left + cols,
    bottom: abs[2] ? r.bottom : r.bottom + rows, right: abs[3] ? r.right : r.right + cols,
  }
  return next.top < 0 || next.left < 0 || next.bottom < 0 || next.right < 0 ? null : next
})

/**
 * Moves one direction of a range to the numbers after rows or columns were added, removed or moved.
 * to returns -1 for a removed number. If an end of the range was removed, the range shrinks to the nearest remaining row inside
 */
export function mapSpan(from: number, end: number, to: (i: number) => number): [number, number] | null {
  if (end === Infinity) return [0, Infinity]
  let a = from
  let b = end
  while (a <= b && to(a) < 0) a++
  while (b >= a && to(b) < 0) b--
  if (a > b) return null
  return [Math.min(to(a), to(b)), Math.max(to(a), to(b))]
}

// ---------------------------------------------------------------- Syntax

type Node =
  | { type: 'value'; value: unknown }
  | { type: 'ref'; value: Ref; single: boolean }
  | { type: 'call'; name: string; args: Node[] }
  | { type: 'binary'; op: string; a: Node; b: Node }
  | { type: 'negate' | 'percent' | 'plus'; a: Node }

const LEVELS = [['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/'], ['^']]

function parse(text: string): Node | null {
  const tokens = tokenize(text)
  if (!tokens) return null
  let i = 0
  const isOp = (v: string) => tokens[i]?.type === 'op' && tokens[i].value === v
  const fail = (): never => {
    throw SYNTAX
  }
  const binary = (level: number): Node => {
    if (level === LEVELS.length) return unary()
    let a = binary(level + 1)
    while (tokens[i]?.type === 'op' && LEVELS[level].includes(tokens[i].value as string)) {
      const op = tokens[i++].value as string
      a = { type: 'binary', op, a, b: binary(level + 1) }
    }
    return a
  }
  const unary = (): Node => {
    if (isOp('-')) {
      i++
      return { type: 'negate', a: unary() }
    }
    if (isOp('+')) {
      i++
      return { type: 'plus', a: unary() }
    }
    let a = primary()
    while (isOp('%')) {
      i++
      a = { type: 'percent', a }
    }
    return a
  }
  const primary = (): Node => {
    const t = tokens[i++]
    if (!t) return fail()
    if (t.type === 'num' || t.type === 'text') return { type: 'value', value: t.value }
    if (t.type === 'error') return { type: 'value', value: new FormulaError(t.value) }
    if (t.type === 'ref') return { type: 'ref', value: t.value, single: t.single }
    if (t.type === 'name') {
      if (!isOp('(')) return { type: 'value', value: t.value === 'TRUE' ? true : t.value === 'FALSE' ? false : NAME }
      i++
      const args: Node[] = []
      while (!isOp(')')) {
        args.push(isOp(',') ? { type: 'value', value: null } : binary(0))
        if (isOp(',')) i++
        else if (!isOp(')')) fail()
      }
      i++
      return { type: 'call', name: t.value, args }
    }
    if (t.value !== '(') return fail()
    const a = binary(0)
    if (!isOp(')')) fail()
    i++
    return a
  }
  try {
    const node = binary(0)
    return i === tokens.length ? node : null
  } catch (e) {
    if (e === SYNTAX) return null
    throw e
  }
}

// ---------------------------------------------------------------- Values

const DAY = 86_400_000
const EPOCH = Date.UTC(1899, 11, 30)
type DateText = string & { readonly kind?: 'date' }
type TimeText = string & { readonly kind?: 'time' }
const isDateLike = (v: unknown): v is DateText => typeof v === 'string' && isIsoDate(v.slice(0, 10)) && (v.length === 10 || /^ \d\d:\d\d(:\d\d)?$/.test(v.slice(10)))
const isTimeLike = (v: unknown): v is TimeText => typeof v === 'string' && /^\d\d:\d\d(:\d\d)?$/.test(v)

export function toSerial(v: string): number {
  const [h = 0, m = 0, s = 0] = (isTimeLike(v) ? v : v.slice(11)).split(':').map(Number)
  const time = (h * 3600 + m * 60 + s) / 86400
  return isTimeLike(v) ? time : (Date.parse(v.slice(0, 10)) - EPOCH) / DAY + time
}

const two = (n: number) => String(n).padStart(2, '0')

/** Turns a number of days into date or time text */
export function fromSerial(n: number, kind: 'date' | 'time' | 'datetime'): string {
  const d = new Date(EPOCH + Math.round(n * 86400) * 1000)
  if (Number.isNaN(d.getTime())) return NUM.code
  const time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`
  return kind === 'time' ? time : kind === 'date' ? formatIsoDate(d) : `${formatIsoDate(d)} ${time}`
}

const blank = (v: unknown) => v === null || v === undefined || v === ''

function num(v: unknown): number {
  if (v instanceof FormulaError) throw v
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return Number(v)
  if (v === null || v === undefined) return 0
  if (isDateLike(v) || isTimeLike(v)) return toSerial(v)
  const n = typeof v === 'string' ? parseNumber(v) : null
  if (typeof n !== 'number') throw VALUE
  return n
}

function str(v: unknown): string {
  if (v instanceof FormulaError) throw v
  if (blank(v)) return ''
  return typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : Array.isArray(v) ? v.join(', ') : String(v)
}

function bool(v: unknown): boolean {
  if (typeof v === 'string' && /^(true|false)$/i.test(v)) return v.toLowerCase() === 'true'
  return num(v) !== 0
}

const tidy = (n: number) => {
  if (!Number.isFinite(n)) throw NUM
  // Do not show errors like that of 0.1 + 0.2
  return Number(n.toPrecision(15))
}

/** Numbers < text < booleans. Text is compared without regard to case */
function compare(a: unknown, b: unknown): number {
  if (a instanceof FormulaError) throw a
  if (b instanceof FormulaError) throw b
  if (blank(a) && blank(b)) return 0
  if (blank(a)) a = typeof b === 'number' ? 0 : typeof b === 'boolean' ? false : ''
  if (blank(b)) b = typeof a === 'number' ? 0 : typeof a === 'boolean' ? false : ''
  if ((isDateLike(a) || isTimeLike(a)) && typeof b === 'number') a = toSerial(a)
  if ((isDateLike(b) || isTimeLike(b)) && typeof a === 'number') b = toSerial(b)
  const rank = (v: unknown) => (typeof v === 'number' ? 0 : typeof v === 'boolean' ? 2 : 1)
  if (rank(a) !== rank(b)) return rank(a) - rank(b)
  if (typeof a === 'number' || typeof a === 'boolean') return Number(a) - Number(b)
  const [x, y] = [str(a).toLowerCase(), str(b).toLowerCase()]
  return x < y ? -1 : x > y ? 1 : 0
}

/** Conditions of COUNTIF and others. Also accepts forms like ">=10", "<>done" and "*store" */
function criteria(c: unknown): (v: unknown) => boolean {
  if (typeof c !== 'string') return (v) => !(v instanceof FormulaError) && !blank(v) === !blank(c) && compare(v, c) === 0
  const [, op, rest] = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(c)!
  const n = isDateLike(rest) || isTimeLike(rest) ? toSerial(rest) : rest === '' ? null : parseNumber(rest)
  const value = typeof n === 'number' ? n : /^(true|false)$/i.test(rest) ? rest.toLowerCase() === 'true' : rest
  const read = (v: unknown) => (typeof value === 'number' && (isDateLike(v) || isTimeLike(v)) ? toSerial(v) : v)
  if (!op || op === '=' || op === '<>') {
    let same: (v: unknown) => boolean
    if (rest === '') same = blank
    else if (typeof value === 'string') {
      const re = new RegExp(`^${rest.replace(/~([*?~])|([*?])|[.+^${}()|[\]\\]/g, (m, lit, wild) => (lit ? `\\${lit}` : wild ? (wild === '*' ? '[\\s\\S]*' : '[\\s\\S]') : `\\${m}`))}$`, 'i')
      same = (v) => typeof v === 'string' && re.test(v)
    } else same = (v) => read(v) === value || (typeof v === 'string' && parseNumber(v) === value)
    return op === '<>' ? (v) => !same(v) : same
  }
  return (v) => {
    const x = read(v)
    if (blank(x) || x instanceof FormulaError || typeof x !== typeof value) return false
    const d = compare(x, value)
    return op === '<' ? d < 0 : op === '>' ? d > 0 : op === '<=' ? d <= 0 : d >= 0
  }
}

/** Formats of the TEXT function. Only the common symbols for numbers and dates */
function formatText(v: unknown, f: string): string {
  if (/[ymdhs]|a{3,4}/i.test(f.replace(/"[^"]*"/g, ''))) {
    const n = num(v)
    const d = new Date(EPOCH + Math.round(n * 86400) * 1000)
    const [mo, h] = [d.getUTCMonth() + 1, d.getUTCHours()]
    return f.replace(/"([^"]*)"|yyyy|yy|aaaa|aaa|dddd|ddd|dd|d|hh|h|ss|s|mm|m/gi, (m, lit, at: number) => {
      if (lit !== undefined) return lit
      const pad = (x: number) => (m.length === 2 ? two(x) : String(x))
      switch (m[0].toLowerCase()) {
        case 'y': return m.length === 4 ? String(d.getUTCFullYear()) : String(d.getUTCFullYear()).slice(2)
        case 'a': return `${'日月火水木金土'[d.getUTCDay()]}${m.length === 4 ? '曜日' : ''}`
        case 'd': return m.length > 2 ? new Intl.DateTimeFormat('en', { weekday: m.length === 4 ? 'long' : 'short', timeZone: 'UTC' }).format(d) : pad(d.getUTCDate())
        case 'h': return pad(h)
        case 's': return pad(d.getUTCSeconds())
        // m after hours or before seconds means minutes, not months
        default: return pad(/h[^a-z]*$/i.test(f.slice(0, at)) || /^m+[^a-z]*s/i.test(f.slice(at)) ? d.getUTCMinutes() : mo)
      }
    })
  }
  const m = /([#0,]+)(?:\.([0#]+))?(%?)/.exec(f)
  if (!m) return str(v)
  const digits = m[2] ?? ''
  const body = new Intl.NumberFormat('en', {
    useGrouping: m[1].includes(','), minimumIntegerDigits: Math.max(1, (m[1].match(/0/g) ?? []).length),
    minimumFractionDigits: (digits.match(/0/g) ?? []).length, maximumFractionDigits: digits.length,
  }).format(num(v) * (m[3] ? 100 : 1))
  return (f.slice(0, m.index) + body + m[3] + f.slice(m.index + m[0].length)).replace(/"/g, '')
}

// ---------------------------------------------------------------- Calculation

/** The grid to calculate on. row and col start at 0 */
export interface FormulaSheet {
  rowCount: number
  colCount: number
  /** Value before calculation */
  raw: (row: number, col: number) => unknown
}

/** Reports a cell that must be calculated first, so that long chains do not reach the runtime stack limit */
class Pending {
  constructor(readonly cell: number) {}
}

const MAX_DEPTH = 40
const COLS = 1 << 14
const parsed = new Map<string, Node | null>()

function parseCached(text: string): Node | null {
  let node = parsed.get(text)
  if (node === undefined) {
    if (parsed.size > 50_000) parsed.clear()
    parsed.set(text, (node = parse(text)))
  }
  return node
}

export class FormulaEngine {
  private cache = new Map<number, unknown>()
  private busy = new Set<number>()
  private depth = 0

  constructor(private sheet: FormulaSheet) {}

  /** Call this when a value changes. Cells are calculated again the next time they are read */
  clear(): void {
    this.cache.clear()
  }

  /** Calculated value, or text such as '#DIV/0!' if it failed */
  value(row: number, col: number): unknown {
    const raw = this.sheet.raw(row, col)
    if (!isFormula(raw)) return raw
    const cell = row * COLS + col
    if (!this.cache.has(cell)) this.settle(cell)
    const v = this.cache.get(cell)
    return v instanceof FormulaError ? v.code : v
  }

  private settle(cell: number): void {
    const waiting = [cell]
    while (waiting.length) {
      const now = waiting[waiting.length - 1]
      this.busy = new Set(waiting)
      this.busy.delete(now)
      this.depth = 0
      try {
        this.read(Math.floor(now / COLS), now % COLS)
        waiting.pop()
      } catch (e) {
        if (!(e instanceof Pending)) throw e
        waiting.push(e.cell)
      }
    }
    this.busy.clear()
  }

  private read(row: number, col: number): unknown {
    if (row < 0 || col < 0 || row >= this.sheet.rowCount || col >= this.sheet.colCount) return REF
    const raw = this.sheet.raw(row, col)
    if (!isFormula(raw)) return raw
    const cell = row * COLS + col
    if (this.cache.has(cell)) return this.cache.get(cell)
    if (this.busy.has(cell)) return CYCLE
    if (this.depth >= MAX_DEPTH) throw new Pending(cell)
    this.busy.add(cell)
    this.depth++
    let result: unknown
    try {
      const node = parseCached(raw)
      result = node ? this.single(this.run(node, row, col)) : SYNTAX
      if (typeof result === 'number') result = tidy(result)
      // A direct reference to an empty cell gives 0, as in Excel
      if (result === null || result === undefined) result = 0
    } catch (e) {
      if (!(e instanceof FormulaError)) throw e
      result = e
    } finally {
      this.busy.delete(cell)
      this.depth--
    }
    this.cache.set(cell, result)
    return result
  }

  private single(v: unknown): unknown {
    return v instanceof Matrix ? (v.cells.length === 1 && v.cells[0].length === 1 ? v.cells[0][0] : VALUE) : v
  }

  private run(n: Node, row: number, col: number): unknown {
    switch (n.type) {
      case 'value': return n.value
      case 'ref': return n.single ? this.read(n.value.top, n.value.left) : this.range(n.value)
      case 'negate': return -num(this.single(this.run(n.a, row, col)))
      case 'plus': return this.single(this.run(n.a, row, col))
      case 'percent': return num(this.single(this.run(n.a, row, col))) / 100
      case 'binary': return binary(n.op, this.single(this.run(n.a, row, col)), this.single(this.run(n.b, row, col)))
      case 'call': return this.call(n.name, n.args, row, col)
    }
  }

  private range(r: Ref): Matrix {
    if (r.top >= this.sheet.rowCount || r.left >= this.sheet.colCount) throw REF
    const cells: unknown[][] = []
    for (let y = r.top; y <= Math.min(r.bottom, this.sheet.rowCount - 1); y++) {
      const line: unknown[] = []
      for (let x = r.left; x <= Math.min(r.right, this.sheet.colCount - 1); x++) line.push(this.read(y, x))
      cells.push(line)
    }
    return new Matrix(cells)
  }

  private call(name: string, args: Node[], row: number, col: number): unknown {
    const any = (i: number) => this.run(args[i], row, col)
    const one = (i: number): unknown => (i < args.length ? this.single(any(i)) : undefined)
    // Catch only failed values. Let the report of a cell to calculate first pass through
    const attempt = (i: number): unknown => {
      try {
        return one(i)
      } catch (e) {
        if (e instanceof FormulaError) return e
        throw e
      }
    }
    switch (name) {
      case 'IF': {
        const c = one(0)
        return bool(c) ? (args.length > 1 ? any(1) : true) : args.length > 2 ? any(2) : false
      }
      case 'IFS':
        for (let i = 0; i + 1 < args.length; i += 2) if (bool(one(i))) return any(i + 1)
        return NA
      case 'IFERROR': {
        const v = attempt(0)
        return v instanceof FormulaError ? one(1) : v
      }
      case 'IFNA': {
        const v = attempt(0)
        return v instanceof FormulaError && v.code === NA.code ? one(1) : v
      }
      case 'ISERROR': return attempt(0) instanceof FormulaError
      case 'ISNA': {
        const v = attempt(0)
        return v instanceof FormulaError && v.code === NA.code
      }
      case 'SWITCH': {
        const v = one(0)
        let i = 1
        for (; i + 1 < args.length; i += 2) if (compare(v, one(i)) === 0) return one(i + 1)
        return i < args.length ? one(i) : NA
      }
      case 'CHOOSE': {
        const i = Math.trunc(num(one(0)))
        return i >= 1 && i < args.length ? any(i) : VALUE
      }
      case 'ROW':
      case 'COLUMN': {
        const [a] = args
        if (a && a.type !== 'ref') return VALUE
        return name === 'ROW' ? (a ? a.value.top : row) + 1 : (a ? a.value.left : col) + 1
      }
      case 'ROWS': return toMatrix(any(0)).cells.length
      case 'COLUMNS': return toMatrix(any(0)).cells[0]?.length ?? 0
    }
    const fn = Object.hasOwn(functions, name) ? functions[name] : undefined
    if (!fn) return NAME
    return fn(args.map((_, i) => any(i)))
  }
}

class Matrix {
  constructor(readonly cells: unknown[][]) {}
}

const toMatrix = (v: unknown): Matrix => (v instanceof Matrix ? v : new Matrix([[v]]))

function binary(op: string, a: unknown, b: unknown): unknown {
  switch (op) {
    case '&': return str(a) + str(b)
    case '=': return compare(a, b) === 0
    case '<>': return compare(a, b) !== 0
    case '<': return compare(a, b) < 0
    case '>': return compare(a, b) > 0
    case '<=': return compare(a, b) <= 0
    case '>=': return compare(a, b) >= 0
  }
  const x = num(a)
  const y = num(b)
  if (op === '+' || op === '-') {
    const n = op === '+' ? x + y : x - y
    // A date plus or minus days stays a date
    if (isDateLike(a) && !isDateLike(b)) return fromSerial(n, a.length > 10 || !Number.isInteger(y) ? 'datetime' : 'date')
    if (op === '+' && isDateLike(b) && !isDateLike(a)) return fromSerial(n, b.length > 10 || !Number.isInteger(x) ? 'datetime' : 'date')
    return tidy(n)
  }
  if (op === '*') return x * y
  if (op === '^') return x === 0 && y < 0 ? DIV0 : tidy(x ** y)
  if (y === 0) throw DIV0
  return x / y
}

// ---------------------------------------------------------------- Functions

const flat = (args: unknown[]): unknown[] => args.flatMap((a) => (a instanceof Matrix ? a.cells.flat() : [a]))

/** Takes only the numbers from ranges. A value written directly is read as a number even if it is text */
function numbers(args: unknown[]): number[] {
  const out: number[] = []
  for (const a of args) {
    if (!(a instanceof Matrix)) {
      if (!blank(a)) out.push(num(a))
      continue
    }
    for (const line of a.cells) {
      for (const v of line) {
        if (v instanceof FormulaError) throw v
        if (typeof v === 'number') out.push(v)
      }
    }
  }
  return out
}

const scalar = (v: unknown): unknown => {
  const x = v instanceof Matrix ? (v.cells.length === 1 && v.cells[0].length === 1 ? v.cells[0][0] : VALUE) : v
  if (x instanceof FormulaError) throw x
  return x
}
const n = (args: unknown[], i: number, or?: number): number => (args[i] === undefined || (args[i] === null && or !== undefined) ? (or ?? missing()) : num(scalar(args[i])))
const s = (args: unknown[], i: number, or?: string): string => (args[i] === undefined ? (or ?? missing()) : str(scalar(args[i])))
const missing = (): never => {
  throw VALUE
}
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

/** Collects the values to total at the positions that meet the conditions */
function pickIfs(pairs: unknown[], target?: unknown): unknown[] {
  const tests = Array.from({ length: Math.floor(pairs.length / 2) }, (_, i) => ({ cells: flat([pairs[i * 2]]), ok: criteria(scalar(pairs[i * 2 + 1])) }))
  if (!tests.length) throw VALUE
  const values = target === undefined ? tests[0].cells : flat([target])
  return values.filter((_, i) => tests.every((t) => i < t.cells.length && t.ok(t.cells[i])))
}

const onlyNumbers = (list: unknown[]) => list.filter((v): v is number => typeof v === 'number')
const average = (list: number[]) => {
  if (!list.length) throw DIV0
  return sum(list) / list.length
}

function variance(list: number[], sample: boolean): number {
  if (list.length < (sample ? 2 : 1)) throw DIV0
  const m = sum(list) / list.length
  return sum(list.map((v) => (v - m) ** 2)) / (list.length - (sample ? 1 : 0))
}

/** For ranges with only dates, returns the smallest or largest as a date */
function extreme(args: unknown[], sign: 1 | -1): unknown {
  const all = numbers(args)
  if (all.length) return all.reduce((a, b) => (sign * (b - a) > 0 ? b : a))
  const dates = flat(args).filter((v) => isDateLike(v) || isTimeLike(v)) as string[]
  return dates.length ? dates.reduce((a, b) => (sign > 0 ? b > a : b < a) ? b : a) : 0
}

function round(v: number, digits: number, how: (n: number) => number): number {
  const p = 10 ** Math.abs(Math.trunc(digits))
  // Keep the error made by multiplying 1.005 by 100 from changing the direction of rounding
  const scaled = Number((digits >= 0 ? Math.abs(v) * p : Math.abs(v) / p).toPrecision(15))
  const r = how(scaled)
  return Math.sign(v) * (digits >= 0 ? r / p : r * p)
}

const dateOf = (args: unknown[], i: number) => new Date(EPOCH + Math.floor(n(args, i)) * DAY)
const makeDate = (y: number, m: number, d: number) => formatIsoDate(new Date(Date.UTC(y, m - 1, d)))

function addMonths(d: Date, months: number, last = false): string {
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Math.trunc(months) + 1, 0))
  return formatIsoDate(last || d.getUTCDate() > end.getUTCDate() ? end : new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), d.getUTCDate())))
}

const localNow = () => {
  const d = new Date()
  return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time: `${two(d.getHours())}:${two(d.getMinutes())}` }
}

/** Position of an exact match, or of the largest (smallest) value within the limit in a sorted range. -1 if there is none */
function position(value: unknown, list: unknown[], mode: number): number {
  if (mode === 0) {
    const same = typeof value === 'string' ? criteria(`=${value}`) : (v: unknown) => !blank(v) && !(v instanceof FormulaError) && compare(v, value) === 0
    return list.findIndex(same)
  }
  let hit = -1
  for (let i = 0; i < list.length; i++) {
    if (blank(list[i]) || list[i] instanceof FormulaError) continue
    if (mode * compare(list[i], value) > 0) break
    hit = i
  }
  return hit
}

function lookup(args: unknown[], turned: boolean): unknown {
  const table = toMatrix(args[1]).cells
  const lines = turned ? (table[0] ?? []).map((_, x) => table.map((l) => l[x])) : table
  const at = Math.trunc(n(args, 2)) - 1
  if (at < 0) return VALUE
  if (at >= (lines[0]?.length ?? 0)) return REF
  const i = position(scalar(args[0]), lines.map((l) => l[0]), args[3] === undefined || bool(scalar(args[3])) ? 1 : 0)
  return i < 0 ? NA : lines[i][at]
}

const nth = (args: unknown[], sign: 1 | -1) => {
  const all = numbers([args[0]]).sort((a, b) => sign * (a - b))
  return all[Math.trunc(n(args, 1)) - 1] ?? NUM
}

const functions: Record<string, (args: unknown[]) => unknown> = {
  SUM: (a) => sum(numbers(a)),
  PRODUCT: (a) => numbers(a).reduce((x, y) => x * y, 1),
  AVERAGE: (a) => average(numbers(a)),
  MIN: (a) => extreme(a, -1),
  MAX: (a) => extreme(a, 1),
  COUNT: (a) => flat(a).filter((v) => typeof v === 'number').length,
  COUNTA: (a) => flat(a).filter((v) => !blank(v)).length,
  COUNTBLANK: (a) => flat(a).filter(blank).length,
  COUNTIF: (a) => pickIfs(a).length,
  COUNTIFS: (a) => pickIfs(a).length,
  SUMIF: (a) => sum(onlyNumbers(pickIfs(a.slice(0, 2), a[2]))),
  SUMIFS: (a) => sum(onlyNumbers(pickIfs(a.slice(1), a[0]))),
  AVERAGEIF: (a) => average(onlyNumbers(pickIfs(a.slice(0, 2), a[2]))),
  AVERAGEIFS: (a) => average(onlyNumbers(pickIfs(a.slice(1), a[0]))),
  MAXIFS: (a) => Math.max(...onlyNumbers(pickIfs(a.slice(1), a[0])), -Infinity),
  MINIFS: (a) => Math.min(...onlyNumbers(pickIfs(a.slice(1), a[0])), Infinity),
  SUMPRODUCT: (a) => {
    const lists = a.map((x) => flat([x]))
    if (lists.some((l) => l.length !== lists[0].length)) throw VALUE
    return sum((lists[0] ?? []).map((_, i) => lists.reduce((p, l) => p * (typeof l[i] === 'number' ? l[i] : 0), 1)))
  },
  MEDIAN: (a) => {
    const l = numbers(a).sort((x, y) => x - y)
    if (!l.length) throw NUM
    return (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2
  },
  STDEV: (a) => Math.sqrt(variance(numbers(a), true)),
  STDEVP: (a) => Math.sqrt(variance(numbers(a), false)),
  VAR: (a) => variance(numbers(a), true),
  VARP: (a) => variance(numbers(a), false),
  LARGE: (a) => nth(a, -1),
  SMALL: (a) => nth(a, 1),
  RANK: (a) => {
    const v = n(a, 0)
    const all = numbers([a[1]])
    if (!all.includes(v)) throw NA
    return all.filter((x) => (n(a, 2, 0) ? x < v : x > v)).length + 1
  },

  AND: (a) => flat(a).filter((v) => !blank(v)).every(bool),
  OR: (a) => flat(a).filter((v) => !blank(v)).some(bool),
  XOR: (a) => flat(a).filter((v) => !blank(v) && bool(v)).length % 2 === 1,
  NOT: (a) => !bool(scalar(a[0])),
  TRUE: () => true,
  FALSE: () => false,
  NA: () => NA,
  ISBLANK: (a) => blank(scalar(a[0])),
  ISNUMBER: (a) => typeof scalar(a[0]) === 'number',
  ISTEXT: (a) => typeof scalar(a[0]) === 'string' && scalar(a[0]) !== '',

  ABS: (a) => Math.abs(n(a, 0)),
  SIGN: (a) => Math.sign(n(a, 0)),
  INT: (a) => Math.floor(n(a, 0)),
  TRUNC: (a) => round(n(a, 0), n(a, 1, 0), Math.floor),
  ROUND: (a) => round(n(a, 0), n(a, 1, 0), Math.round),
  ROUNDUP: (a) => round(n(a, 0), n(a, 1, 0), Math.ceil),
  ROUNDDOWN: (a) => round(n(a, 0), n(a, 1, 0), Math.floor),
  CEILING: (a) => (n(a, 1, 1) ? Math.ceil(tidy(n(a, 0) / n(a, 1, 1))) * n(a, 1, 1) : 0),
  FLOOR: (a) => {
    if (!n(a, 1, 1)) throw DIV0
    return Math.floor(tidy(n(a, 0) / n(a, 1, 1))) * n(a, 1, 1)
  },
  MOD: (a) => {
    const d = n(a, 1)
    if (!d) throw DIV0
    return tidy(n(a, 0) - d * Math.floor(n(a, 0) / d))
  },
  QUOTIENT: (a) => {
    if (!n(a, 1)) throw DIV0
    return Math.trunc(n(a, 0) / n(a, 1))
  },
  POWER: (a) => n(a, 0) ** n(a, 1),
  SQRT: (a) => Math.sqrt(n(a, 0)),
  EXP: (a) => Math.exp(n(a, 0)),
  LN: (a) => Math.log(n(a, 0)),
  LOG: (a) => Math.log(n(a, 0)) / Math.log(n(a, 1, 10)),
  LOG10: (a) => Math.log10(n(a, 0)),
  PI: () => Math.PI,
  SIN: (a) => Math.sin(n(a, 0)),
  COS: (a) => Math.cos(n(a, 0)),
  TAN: (a) => Math.tan(n(a, 0)),
  RAND: () => Math.random(),
  RANDBETWEEN: (a) => Math.floor(Math.random() * (n(a, 1) - n(a, 0) + 1)) + n(a, 0),

  CONCAT: (a) => flat(a).map(str).join(''),
  CONCATENATE: (a) => flat(a).map(str).join(''),
  TEXTJOIN: (a) => flat(a.slice(2)).map(str).filter((x) => x || !bool(scalar(a[1]))).join(s(a, 0)),
  LEFT: (a) => [...s(a, 0)].slice(0, Math.max(0, n(a, 1, 1))).join(''),
  RIGHT: (a) => (n(a, 1, 1) > 0 ? [...s(a, 0)].slice(-n(a, 1, 1)).join('') : ''),
  MID: (a) => {
    if (n(a, 1) < 1 || n(a, 2) < 0) throw VALUE
    return [...s(a, 0)].slice(n(a, 1) - 1, n(a, 1) - 1 + n(a, 2)).join('')
  },
  LEN: (a) => [...s(a, 0)].length,
  TRIM: (a) => s(a, 0).trim().replace(/ +/g, ' '),
  UPPER: (a) => s(a, 0).toUpperCase(),
  LOWER: (a) => s(a, 0).toLowerCase(),
  SUBSTITUTE: (a) => {
    const [text, from, to] = [s(a, 0), s(a, 1), s(a, 2)]
    if (!from) return text
    if (a[3] === undefined) return text.replaceAll(from, () => to)
    const parts = text.split(from)
    const at = Math.trunc(n(a, 3))
    return at < 1 || at >= parts.length ? text : parts.slice(0, at).join(from) + to + parts.slice(at).join(from)
  },
  REPLACE: (a) => {
    const text = [...s(a, 0)]
    return [...text.slice(0, n(a, 1) - 1), s(a, 3), ...text.slice(n(a, 1) - 1 + n(a, 2))].join('')
  },
  FIND: (a) => {
    const i = s(a, 1).indexOf(s(a, 0), n(a, 2, 1) - 1)
    if (i < 0) throw VALUE
    return i + 1
  },
  SEARCH: (a) => {
    const i = s(a, 1).toLowerCase().indexOf(s(a, 0).toLowerCase(), n(a, 2, 1) - 1)
    if (i < 0) throw VALUE
    return i + 1
  },
  REPT: (a) => {
    if (n(a, 1) < 0 || s(a, 0).length * n(a, 1) > 32767) throw VALUE
    return s(a, 0).repeat(n(a, 1))
  },
  EXACT: (a) => s(a, 0) === s(a, 1),
  TEXT: (a) => formatText(scalar(a[0]), s(a, 1)),
  VALUE: (a) => n(a, 0),

  TODAY: () => localNow().date,
  NOW: () => `${localNow().date} ${localNow().time}`,
  DATE: (a) => makeDate(n(a, 0), n(a, 1), n(a, 2)),
  TIME: (a) => fromSerial((((n(a, 0) * 3600 + n(a, 1) * 60 + n(a, 2)) / 86400) % 1 + 1) % 1, 'time'),
  YEAR: (a) => dateOf(a, 0).getUTCFullYear(),
  MONTH: (a) => dateOf(a, 0).getUTCMonth() + 1,
  DAY: (a) => dateOf(a, 0).getUTCDate(),
  HOUR: (a) => new Date(EPOCH + Math.round(n(a, 0) * 86400) * 1000).getUTCHours(),
  MINUTE: (a) => new Date(EPOCH + Math.round(n(a, 0) * 86400) * 1000).getUTCMinutes(),
  WEEKDAY: (a) => {
    const d = dateOf(a, 0).getUTCDay()
    const type = n(a, 1, 1)
    return type === 2 ? d || 7 : type === 3 ? (d + 6) % 7 : d + 1
  },
  DAYS: (a) => Math.floor(n(a, 0)) - Math.floor(n(a, 1)),
  EDATE: (a) => addMonths(dateOf(a, 0), n(a, 1)),
  EOMONTH: (a) => addMonths(dateOf(a, 0), n(a, 1), true),
  DATEDIF: (a) => {
    const [from, to] = [dateOf(a, 0), dateOf(a, 1)]
    if (from > to) throw NUM
    const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth() - (to.getUTCDate() < from.getUTCDate() ? 1 : 0)
    const unit = s(a, 2).toUpperCase()
    return unit === 'D' ? (to.getTime() - from.getTime()) / DAY : unit === 'M' ? months : unit === 'Y' ? Math.floor(months / 12) : unit === 'YM' ? months % 12 : NUM
  },
  NETWORKDAYS: (a) => {
    const [from, to] = [Math.floor(n(a, 0)), Math.floor(n(a, 1))]
    const off = new Set(a[2] === undefined ? [] : flat([a[2]]).filter((v) => !blank(v)).map(num))
    const work = (d: number) => new Date(EPOCH + d * DAY).getUTCDay() % 6 !== 0 && !off.has(d)
    let count = 0
    for (let d = Math.min(from, to); d <= Math.max(from, to); d++) if (work(d)) count++
    return from <= to ? count : -count
  },

  VLOOKUP: (a) => lookup(a, false),
  HLOOKUP: (a) => lookup(a, true),
  XLOOKUP: (a) => {
    const i = position(scalar(a[0]), flat([a[1]]), 0)
    if (i < 0) return a[3] === undefined ? NA : scalar(a[3])
    return flat([a[2]])[i] ?? REF
  },
  MATCH: (a) => {
    const i = position(scalar(a[0]), flat([a[1]]), Math.sign(n(a, 2, 1)))
    return i < 0 ? NA : i + 1
  },
  INDEX: (a) => {
    const { cells } = toMatrix(a[0])
    let [y, x] = [n(a, 1), n(a, 2, 0)]
    if (a[2] === undefined && cells.length === 1) [y, x] = [1, y]
    if (!y && cells.length > 1) return new Matrix(cells.map((l) => [l[(x || 1) - 1]]))
    return cells[(y || 1) - 1]?.[(x || 1) - 1] === undefined ? (y > cells.length || x > (cells[0]?.length ?? 0) ? REF : null) : cells[(y || 1) - 1][(x || 1) - 1]
  },
}
// Aliases with newer names
for (const [alias, name] of [['STDEV.S', 'STDEV'], ['STDEV.P', 'STDEVP'], ['VAR.S', 'VAR'], ['VAR.P', 'VARP'], ['RANK.EQ', 'RANK']]) functions[alias] = functions[name]

/** Names of the supported functions */
export const formulaFunctions = [...Object.keys(functions), 'IF', 'IFS', 'IFERROR', 'IFNA', 'ISERROR', 'ISNA', 'SWITCH', 'CHOOSE', 'ROW', 'COLUMN', 'ROWS', 'COLUMNS'].sort()
