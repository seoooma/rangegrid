/**
 * Number formats written as in Excel, such as '#,##0.00', '0%' and 'yyyy/m/d'. The same text is used for columns, for
 * cells and in .xlsx files, so that a format looks the same in all of them.
 */

const DAY = 86_400_000
const EPOCH = Date.UTC(1899, 11, 30)

/** Text to show, and the color if the format has one, as in [Red] */
export interface Shown {
  text: string
  color?: string
}

interface Section {
  kind: 'number' | 'date' | 'text' | 'general'
  test: ((v: number) => boolean) | null
  color?: string
  /** Language of the names, from a mark like [$-411] */
  tag?: string
  /** Text before and after the digits. For text, @ stands for the value */
  before: string
  after: string
  digits: Intl.NumberFormatOptions | null
  scale: number
  /** Number of decimals for scientific notation, and the fewest digits of the exponent */
  exponent: [number, number] | null
  /** Pattern with text between the digits, such as 000-0000 */
  mask: string[] | null
  parts: DatePart[]
  formatters: Map<string, Intl.NumberFormat>
}

type DatePart = { text: string } | { unit: 'y' | 'mo' | 'd' | 'w' | 'jw' | 'h' | 'min' | 's' | 'half' | 'era' | 'ey' | 'total'; size: number; of?: string }

/** Language numbers that Excel uses in marks like [$-411] */
const LANGUAGES: Record<string, number> = { en: 0x409, ja: 0x411, 'zh-CN': 0x804, 'zh-TW': 0x404, ko: 0x412, de: 0x407, fr: 0x40c, es: 0xc0a, 'pt-BR': 0x416, it: 0x410, nl: 0x413, ru: 0x419 }
const COLORS: Record<string, string> = { red: 'var(--rg-poor)', blue: 'var(--rg-accent)', green: 'var(--rg-good)', black: 'var(--rg-ink)', white: '#fff', yellow: '#ff0', cyan: '#0ff', magenta: '#f0f' }

const TOKEN = /"([^"]*)"|\\([\s\S])|_[\s\S]|\*[\s\S]|\[([^\]]*)\]|General|AM\/PM|A\/P|[\s\S]/gi

const quote = (s: string) => (s ? `"${s.replaceAll('"', '')}"` : '')
const bare = (code: string) => code.replace(/"[^"]*"|\\[\s\S]|_[\s\S]|\*[\s\S]|\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, '')
const two = (n: number) => String(n).padStart(2, '0')

/** Splits at ; outside quotes and brackets */
function split(code: string): string[] {
  const out = ['']
  for (const [t] of code.matchAll(TOKEN)) {
    if (t === ';') out.push('')
    else out[out.length - 1] += t
  }
  return out
}

function kindOf(section: string): Section['kind'] {
  const plain = bare(section)
  if (/general/i.test(plain)) return 'general'
  if (/[0#?]/.test(plain.replace(/(s\]?)\.0+/gi, '$1'))) return /[0#?]\s*\/\s*[0-9#?]/.test(plain) ? 'general' : 'number'
  if (/[ymdhs]|a{3}|g|\be{1,2}\b/i.test(plain.replace(/am\/pm|a\/p/gi, 'h'))) return 'date'
  return plain.includes('@') ? 'text' : 'number'
}

function readDate(section: string): DatePart[] {
  const parts: DatePart[] = []
  const put = (text: string) => {
    const last = parts[parts.length - 1]
    if (last && 'text' in last) last.text += text
    else parts.push({ text })
  }
  for (const m of section.matchAll(/"([^"]*)"|\\([\s\S])|_[\s\S]|\*[\s\S]|\[([^\]]*)\]|AM\/PM|A\/P|y+|m+|d+|h+|s+(?:\.0+)?|a{3,4}|g+|e+|[\s\S]/gi)) {
    const t = m[0]
    const size = t.length
    if (m[1] !== undefined || m[2] !== undefined) put(m[1] ?? m[2])
    else if (t[0] === '_') put(' ')
    else if (t[0] === '*') continue
    else if (m[3] !== undefined) {
      if (/^(h+|m+|s+)$/i.test(m[3])) parts.push({ unit: 'total', size: m[3].length, of: m[3][0].toLowerCase() })
    } else if (/^a.?\/p/i.test(t)) parts.push({ unit: 'half', size })
    else if (/^y/i.test(t)) parts.push({ unit: 'y', size })
    else if (/^m/i.test(t)) parts.push({ unit: 'mo', size })
    else if (/^d/i.test(t)) parts.push({ unit: size > 2 ? 'w' : 'd', size })
    else if (/^h/i.test(t)) parts.push({ unit: 'h', size })
    else if (/^s/i.test(t)) parts.push({ unit: 's', size: /^s+/i.exec(t)![0].length })
    else if (/^a{3}/i.test(t)) parts.push({ unit: 'jw', size })
    else if (/^g/i.test(t)) parts.push({ unit: 'era', size })
    else if (/^e/i.test(t)) parts.push({ unit: 'ey', size })
    else put(t)
  }
  // m next to hours or seconds means minutes, not months
  const units = parts.filter((p) => 'unit' in p)
  units.forEach((p, i) => {
    if (p.unit !== 'mo' || p.size > 2) return
    const before = units[i - 1]
    const after = units[i + 1]
    if (before?.unit === 'h' || (before?.unit === 'total' && before.of === 'h') || after?.unit === 's') p.unit = 'min'
  })
  return parts
}

function read(section: string): Section {
  const kind = kindOf(section)
  const out: Section = { kind, test: null, before: '', after: '', digits: null, scale: 1, exponent: null, mask: null, parts: kind === 'date' ? readDate(section) : [], formatters: new Map() }
  let pattern = ''
  const mask: string[] = []
  let gap = ''
  for (const m of section.matchAll(TOKEN)) {
    const t = m[0]
    if (m[3] !== undefined) {
      const mark = m[3]
      const test = /^(<=|>=|<>|<|>|=)\s*(-?[\d.]+)$/.exec(mark)
      if (test) {
        const n = Number(test[2])
        out.test = (v) => ({ '<': v < n, '>': v > n, '<=': v <= n, '>=': v >= n, '=': v === n, '<>': v !== n })[test[1]]!
      } else if (mark[0] === '$') {
        const [, symbol, id] = /^\$([^-]*)(?:-(?:[0-9a-f]*?)([0-9a-f]{3,4}))?/i.exec(mark)!
        gap += symbol
        out.tag ??= id && Object.keys(LANGUAGES).find((k) => LANGUAGES[k] === parseInt(id, 16))
      } else out.color ??= COLORS[mark.toLowerCase()]
      continue
    }
    const digit = /^[0#?]$/.test(t)
    if (kind === 'number' && (digit || (t === '.' && !pattern.includes('.')) || (t === ',' && pattern && !gap))) {
      if (!pattern) out.before = gap
      else if (gap) mask.push(...gap)
      gap = ''
      pattern += t
      mask.push(t)
      continue
    }
    if (kind === 'number' && t === '%') out.scale *= 100
    gap += m[1] ?? m[2] ?? (t[0] === '_' ? ' ' : t[0] === '*' ? '' : t)
  }
  if (!pattern) {
    out.before = gap
    return out
  }
  out.after = gap
  // Scientific notation. The digits of the exponent were read as more digits
  const power = /([eE])([+-])$/.exec(mask.join('').replace(/[0#?]+$/, ''))
  if (power) {
    const [, whole, fraction = ''] = /^([0#?,]*)(?:\.([0#?]*))?/.exec(mask.join(''))!
    out.exponent = [fraction.length, pattern.length - whole.length - fraction.length - (mask.includes('.') ? 1 : 0)]
    return out
  }
  if (mask.join('') !== pattern) {
    out.mask = mask
    return out
  }
  // Commas right after the digits divide by 1,000 each
  const [, commas] = /(,*)$/.exec(pattern.replace(/\..*/, (s) => s.replace(/[^,]/g, '')))!
  if (commas) {
    out.scale /= 1000 ** commas.length
    pattern = pattern.replace(/,+$/, '').replace(/,+(?=\.)/, '')
  }
  const [whole, fraction = ''] = pattern.replace(/(\..*)/, (s) => s.replaceAll(',', '')).split('.')
  const count = (s: string) => (s.match(/0/g) ?? []).length
  out.digits = {
    useGrouping: whole.includes(',') ? 'always' : false, minimumIntegerDigits: Math.min(21, Math.max(1, count(whole))),
    minimumFractionDigits: Math.min(20, count(fraction)), maximumFractionDigits: Math.min(20, fraction.length),
  }
  return out
}

const codes = new Map<string, Section[]>()

function sectionsOf(code: string): Section[] {
  let all = codes.get(code)
  if (!all) {
    // Formats can come from files, so do not keep an endless number of them
    if (codes.size > 500) codes.clear()
    codes.set(code, (all = split(code).map(read)))
  }
  return all
}

const names = new Map<string, Intl.DateTimeFormat>()

/** One part of a date as written in the language, such as the name of the month */
function nameOf(date: Date, tag: string, options: Intl.DateTimeFormatOptions, type: Intl.DateTimeFormatPartTypes): string {
  const key = `${tag} ${JSON.stringify(options)}`
  let f = names.get(key)
  if (!f) names.set(key, (f = new Intl.DateTimeFormat(tag, { ...options, timeZone: 'UTC' })))
  return f.formatToParts(date).find((p) => p.type === type)?.value ?? ''
}

function writeDate(serial: number, s: Section, locale: string): string {
  // Round to seconds, so that decimal errors do not give 59 seconds and the like
  const seconds = Math.round(serial * 86400)
  const d = new Date(EPOCH + seconds * 1000)
  if (Number.isNaN(d.getTime())) return String(serial)
  const tag = s.tag ?? locale
  const pad = (n: number, size: number) => (size > 1 ? two(n) : String(n))
  const half = s.parts.some((p) => 'unit' in p && p.unit === 'half')
  return s.parts.map((p) => {
    if ('text' in p) return p.text
    const { unit, size } = p
    if (unit === 'y') return size > 2 ? String(d.getUTCFullYear()).padStart(4, '0') : two(d.getUTCFullYear() % 100)
    if (unit === 'mo') {
      if (size < 3) return pad(d.getUTCMonth() + 1, size)
      // With a day, so that the name has the form used in dates
      const name = nameOf(d, tag, { month: size === 3 ? 'short' : 'long', day: 'numeric' }, 'month')
      return size === 5 ? name.slice(0, 1) : name
    }
    if (unit === 'd') return pad(d.getUTCDate(), size)
    if (unit === 'w') return nameOf(d, tag, { weekday: size === 3 ? 'short' : 'long', month: 'long', day: 'numeric' }, 'weekday')
    if (unit === 'jw') return nameOf(d, 'ja', { weekday: size === 3 ? 'short' : 'long' }, 'weekday')
    if (unit === 'h') return pad(half ? d.getUTCHours() % 12 || 12 : d.getUTCHours(), size)
    if (unit === 'min') return pad(d.getUTCMinutes(), size)
    if (unit === 's') return pad(d.getUTCSeconds(), size)
    if (unit === 'half') return nameOf(d, tag, { hour: 'numeric', hour12: true }, 'dayPeriod').toLocaleUpperCase(tag) || (d.getUTCHours() < 12 ? 'AM' : 'PM')
    if (unit === 'era') return nameOf(d, 'ja-u-ca-japanese', { era: size === 1 ? 'narrow' : 'short', year: 'numeric' }, 'era').slice(0, size === 2 ? 1 : undefined)
    if (unit === 'ey') {
      const year = nameOf(d, 'ja-u-ca-japanese', { era: 'short', year: 'numeric' }, 'year').replace('元', '1')
      return size > 1 ? year.padStart(2, '0') : year
    }
    const total = Math.floor(Math.abs(seconds) / { h: 3600, m: 60, s: 1 }[p.of!]!)
    return (seconds < 0 ? '-' : '') + String(total).padStart(size, '0')
  }).join('')
}

/** Fills the digits into a pattern like 000-0000 from the right */
function writeMask(n: number, mask: string[]): string {
  const digits = [...BigInt(Math.round(n)).toString()]
  const last = mask.findIndex((c) => /[0#?]/.test(c))
  const out: string[] = []
  for (let i = mask.length - 1; i >= 0; i--) {
    if (!/[0#?]/.test(mask[i])) {
      if (digits.length || mask.slice(0, i).includes('0')) out.unshift(mask[i])
    } else if (i === last) out.unshift(digits.join('') || (mask[i] === '0' ? '0' : ''))
    else out.unshift(digits.pop() ?? (mask[i] === '0' ? '0' : ''))
  }
  return out.join('')
}

function writeNumber(v: number, s: Section, locale: string): string {
  const n = v * s.scale
  if (s.mask) return s.before + writeMask(n, s.mask) + s.after
  if (s.exponent) {
    const [, body, sign, power] = /^(.*)e([+-])(\d+)$/.exec(n.toExponential(Math.min(20, s.exponent[0])))!
    return `${s.before}${body}E${sign}${power.padStart(s.exponent[1], '0')}${s.after}`
  }
  if (!s.digits) return s.before
  let f = s.formatters.get(locale)
  if (!f) s.formatters.set(locale, (f = new Intl.NumberFormat(locale, s.digits)))
  // 0.07 * 100 is 7.000000000000001
  return s.before + f.format(s.scale === 1 ? n : Number(n.toPrecision(15))) + s.after
}

const isZero = (v: number, s: Section) => !!s.digits && Number((v * s.scale).toFixed(s.digits.maximumFractionDigits)) === 0

/** Shows a value with a format. Dates are numbers of days as in Excel (see toSerial). null for General, which has no format of its own */
export function formatCode(value: number | string, code: string, locale = 'en'): Shown | null {
  const all = sectionsOf(code)
  if (typeof value === 'string') {
    const s = all.find((x) => x.kind === 'text') ?? all[3]
    if (!s) return { text: value }
    return { text: s.kind === 'text' ? s.before.replaceAll('@', () => value) : s.before, color: s.color }
  }
  if (!Number.isFinite(value)) return null
  const own = all.filter((s) => s.kind !== 'text').slice(0, 3)
  if (!own.length) return null
  let s = own[0]
  let sign = value < 0 ? '-' : ''
  if (own.some((x) => x.test)) {
    s = own.find((x) => x.test?.(value)) ?? own.find((x) => !x.test) ?? own[own.length - 1]
    if (s.test) sign = value < 0 && s === own[0] ? '-' : ''
  } else if (value < 0 && own.length > 1) {
    s = own[1]
    sign = ''
  } else if (value === 0 && own.length > 2) s = own[2]
  if (s.kind === 'general') return null
  const extra = s.color ? { color: s.color } : {}
  if (s.kind === 'date') return { text: writeDate(value, s, locale), ...extra }
  if (sign && isZero(value, s)) sign = ''
  return { text: sign + writeNumber(Math.abs(value), s, locale), ...extra }
}

/** Whether the format shows dates or times */
export const isDateCode = (code: string): boolean => sectionsOf(code)[0].kind === 'date'

export const isPercentCode = (code: string): boolean => !isDateCode(code) && bare(split(code)[0]).includes('%')

/** Turns YYYY-MM-DD, HH:MM or both into a number of days, as Excel stores them. NaN if the text is something else */
export function toSerial(text: string): number {
  const m = /^(?:(\d{4}-\d\d-\d\d)(?: |$))?(?:(\d\d):(\d\d)(?::(\d\d))?)?$/.exec(text)
  if (!m || !text) return NaN
  const time = (Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0)) / 86400
  return m[1] ? (Date.parse(m[1]) - EPOCH) / DAY + time : time
}

// ---------------------------------------------------------------- Changing formats

const DIGITS = /"[^"]*"|\\[\s\S]|\[[^\]]*\]|E[+-][0#?]+|[0#?][0#?,]*(?:\.[0#?]*)?/gi

const editDigits = (code: string, edit: (whole: string, fraction: string) => string) =>
  code.replace(DIGITS, (m) => {
    if (!/^[0#?]/.test(m)) return m
    const [whole, fraction = ''] = m.split('.')
    return edit(whole, fraction)
  })

/** Shows one more or one less decimal */
export const stepDecimals = (code: string, by: 1 | -1): string =>
  editDigits(code, (whole, fraction) => {
    const n = Math.min(15, Math.max(0, fraction.length + by))
    return n ? `${whole}.${'0'.repeat(n)}` : whole
  })

export const isGroupedCode = (code: string): boolean => /[0#?],[0#?]/.test(bare(code))

/** Adds or removes the thousands separators */
export const toggleGrouping = (code: string): string => {
  const on = isGroupedCode(code)
  return editDigits(code, (whole, fraction) => {
    const digits = whole.replaceAll(',', '')
    const next = on ? digits.replace(/^#+(?=.)/, '') : digits.padStart(4, '#').replace(/(...)$/, ',$1')
    return fraction ? `${next}.${fraction}` : next
  })
}

/** Turns the options of Intl.NumberFormat into a format. Without optional digits for whole numbers, because Excel shows an integer with #.### as "12." */
export function numberCode(options: Intl.NumberFormatOptions, locale: string, whole = false): string {
  const f = new Intl.NumberFormat(locale, { ...options, notation: 'standard' })
  const { minimumFractionDigits: min = 0, maximumFractionDigits: max = 0, minimumIntegerDigits: int = 1 } = f.resolvedOptions()
  const digits = '0'.repeat(min) + (whole ? '' : '#'.repeat(Math.max(0, max - min)))
  const zeros = '0'.repeat(int)
  const body = `${options.useGrouping === false ? zeros : zeros.padStart(4, '#').replace(/(...)$/, ',$1')}${digits ? `.${digits}` : ''}`
  let before = ''
  let after = ''
  let seen = false
  // Look at 1, so that nothing is left out as with accounting styles for 0
  for (const p of f.formatToParts(1)) {
    if (p.type === 'integer' || p.type === 'decimal' || p.type === 'fraction' || p.type === 'group') seen = true
    else if (p.type !== 'plusSign' && p.type !== 'minusSign') {
      const text = p.type === 'percentSign' ? '%' : quote(p.value.replace('￥', '¥'))
      if (seen) after += text
      else before += text
    }
  }
  const code = `${before}${body}${after}`
  if (options.signDisplay === 'exceptZero' || options.signDisplay === 'always') return `+${code};-${code}${options.signDisplay === 'always' ? '' : `;${code}`}`
  if (options.currencySign === 'accounting') return `${code};(${code})`
  return code
}

/** Turns the options of Intl.DateTimeFormat into a format */
export function dateCode(options: Intl.DateTimeFormatOptions, locale: string): string {
  // Noon on the 5th of January tells one digit from two digits, and the name of the month from its number
  const parts = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).formatToParts(new Date(Date.UTC(2026, 0, 5, 9, 3, 7)))
  const digits = (v: string, letter: string) => {
    const [, n, rest] = /^(\d*)(.*)$/.exec(v)!
    return letter.repeat(Math.max(1, n.length)) + quote(rest)
  }
  return parts.map(({ type, value }) => {
    switch (type) {
      case 'year': return value.length > 2 ? 'yyyy' : 'yy'
      case 'month': return /^\d/.test(value) ? digits(value, 'm') : options.month === 'short' || options.dateStyle === 'medium' ? 'mmm' : 'mmmm'
      case 'day': return digits(value, 'd')
      case 'weekday': return options.weekday === 'short' ? 'ddd' : 'dddd'
      case 'hour': return digits(value, 'h')
      case 'minute': return 'mm'
      case 'second': return 'ss'
      case 'dayPeriod': return 'AM/PM'
      default: return /^[\s/:.,-]*$/.test(value) ? value.replace(/\s/g, ' ') : quote(value)
    }
  }).join('')
}

/** Adds a mark for the language to formats with names of months or weekdays, so that Excel shows the same names in any language */
export function markLanguage(code: string, locale: string): string {
  if (!isDateCode(code) || /\[\$-/.test(code) || !/m{3}|d{3}|am\/pm/i.test(bare(code))) return code
  const id = LANGUAGES[locale] ?? LANGUAGES[locale.split('-')[0]]
  return id ? `[$-${id.toString(16).toUpperCase()}]${code}` : code
}

const REGIONS: Record<string, string> = { US: 'USD', JP: 'JPY', CN: 'CNY', TW: 'TWD', HK: 'HKD', KR: 'KRW', GB: 'GBP', BR: 'BRL', IN: 'INR', CA: 'CAD', AU: 'AUD', NZ: 'NZD', CH: 'CHF', MX: 'MXN', SG: 'SGD', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', TR: 'TRY', TH: 'THB', VN: 'VND', ID: 'IDR', ZA: 'ZAR' }
const EURO = 'DE FR ES IT NL PT AT BE FI GR IE'.split(' ')

/** The currency used where the language is spoken, or USD */
export function currencyOf(locale: string): string {
  const region = new Intl.Locale(locale).maximize().region ?? ''
  return EURO.includes(region) ? 'EUR' : (REGIONS[region] ?? 'USD')
}

export const currencyCode = (currency: string, locale: string): string => numberCode({ style: 'currency', currency, currencyDisplay: 'narrowSymbol' }, locale)

/** Formats to choose from in the menu. Dates follow the language, and also include YYYY-MM-DD */
export const dateChoices = (locale: string): string[] => [...new Set([
  ...([{ year: 'numeric', month: 'numeric', day: 'numeric' }, { dateStyle: 'medium' }, { dateStyle: 'long' }, { dateStyle: 'full' }, { month: 'numeric', day: 'numeric' }, { month: 'numeric', day: 'numeric', weekday: 'short' }] as const).map((o) => dateCode(o, locale)),
  ...(locale.startsWith('ja') ? ['ggge"年"m"月"d"日"'] : []),
  'yyyy-mm-dd',
])]

export const timeChoices = (locale: string): string[] => [...new Set([dateCode({ timeStyle: 'short' }, locale), dateCode({ timeStyle: 'medium' }, locale), 'hh:mm', 'hh:mm:ss'])]

export const dateTimeChoices = (locale: string): string[] => {
  const [date, medium] = dateChoices(locale)
  const [time] = timeChoices(locale)
  return [...new Set([`${date} ${time}`, `${medium} ${time}`, 'yyyy-mm-dd hh:mm'])]
}

const decimalsOf = (v: number) => {
  const [body, power = '0'] = String(v).split('e')
  return Math.max(0, (body.split('.')[1] ?? '').length - Number(power))
}

/** Replaces optional decimals with as many as the values need, so that they can be counted up and down */
export function fixDecimals(code: string, values: number[]): string {
  const scale = isPercentCode(code) ? 100 : 1
  const needed = values.reduce((n, v) => Math.max(n, decimalsOf(Number((v * scale).toPrecision(15)))), 0)
  return editDigits(code, (whole, fraction) => {
    const least = fraction.replace(/#/g, '').length
    const n = Math.max(least, Math.min(needed, fraction.length))
    return n ? `${whole}.${'0'.repeat(n)}` : whole
  })
}
