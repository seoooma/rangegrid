import { canFormat, isEmpty, isNumbers, numberFor, parseNumbers, safeUrl, toOption, valueToText } from './cellTypes'
import { columnName, isFormula, rewriteRefs, shiftFormula } from './formula'
import type { Grid } from './grid'
import { dateCode, isDateCode, markLanguage, numberCode } from './numberFormat'
import type { CellFormat, Column, FormattedCell, GridOptions, LineStyle, Range } from './types'
import { barOptions, FONT_SIZE, heatColor, heatOptions, iconOptions, inkOn, rgbOf } from './visuals'
import { unzip, zip } from './zip'

export interface XlsxWriteOptions {
  sheetName?: string
  /** false leaves out the header rows */
  headers?: boolean
  /** Also writes hidden rows and columns, which are left out by default */
  includeHidden?: boolean
}

/** A sheet that was read. Rows and columns are counted from 0 */
export interface XlsxSheet {
  name: string
  rows: unknown[][]
  merges: Range[]
  formats: { row: number; col: number; format: CellFormat }[]
  /** Column widths in pixels. undefined where not set */
  widths: (number | undefined)[]
  fixedRows: number
  fixedCols: number
  /** false if the sheet hides its lines */
  gridLines: boolean
}

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const DAY = 86_400_000
const EPOCH = Date.UTC(1899, 11, 30)
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const X14 = 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/main'
const XM = 'http://schemas.microsoft.com/office/excel/2006/main'
/** Name of the hidden sheet that holds the numbers of sparklines. Skipped when reading */
const LINES = 'rangegrid lines'
const PKG = 'http://schemas.openxmlformats.org/package/2006'

const two = (n: number) => String(n).padStart(2, '0')

const refOf = (row: number, col: number) => `${columnName(col)}${row + 1}`

const absOf = (row: number, col: number) => `$${columnName(col)}$${row + 1}`

function readRef(ref: string): { row: number; col: number } {
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref)
  if (!m) return { row: 0, col: 0 }
  return { row: Number(m[2]) - 1, col: [...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 }
}

// Drop control characters that XML does not allow
const esc = (s: string) => s
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// ---------------------------------------------------------------- Writing

/** Turns a CSS color into AARRGGBB, or null if it is written in a way that cannot be read */
function argb(css: string | undefined): string | null {
  if (!css) return null
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(css)
  if (short) return `FF${short.slice(1).map((c) => c + c).join('')}`.toUpperCase()
  const long = /^#([0-9a-f]{6})/i.exec(css)
  if (long) return `FF${long[1]}`.toUpperCase()
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(css)
  if (rgb) return `FF${rgb.slice(1).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
  // Names and other ways of writing colors. Excel has nothing like currentColor and variables
  if (/current|var\(/i.test(css) || !CSS.supports('color', css)) return null
  return argb(`rgb(${rgbOf(css)})`)
}

/** Formats that show dates as the grid does without a setting. Left out when reading */
const PLAIN_DATES = { date: 'yyyy-mm-dd', time: 'hh:mm', datetime: 'yyyy-mm-dd hh:mm' }

/** Turns the display format of a column into an Excel number format */
function numberFormat(c: Column, locale: string, whole = false): string {
  const { type, format: f } = c
  if (typeof f === 'string') return canFormat(c) ? codeFor(f, locale) : ''
  if (type === 'date' || type === 'time' || type === 'datetime') {
    // An empty object uses the default of the language
    const o = f && !Object.keys(f).length ? (type === 'time' ? { timeStyle: 'short' } : type === 'datetime' ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }) : f
    return o ? markLanguage(dateCode(o as Intl.DateTimeFormatOptions, locale), locale) : PLAIN_DATES[type]
  }
  return type === 'numeric' && f ? numberCode(f as Intl.NumberFormatOptions, locale, whole) : ''
}

const codeFor = (code: string, locale: string) => (code === 'General' ? '' : markLanguage(code, locale))

function serial(value: string, type: Column['type']): number | null {
  if (type === 'time') {
    const [h, m, s = 0] = value.split(':').map(Number)
    const n = (h * 3600 + m * 60 + s) / 86400
    return Number.isFinite(n) ? n : null
  }
  const t = Date.parse(type === 'datetime' ? `${value.replace(' ', 'T')}Z` : `${value}T00:00:00Z`)
  const n = (t - EPOCH) / DAY
  // Excel cannot handle dates before 1900
  return Number.isFinite(n) && n >= 61 ? n : null
}

class Styles {
  private fonts = [`<font><sz val="${FONT_SIZE}"/><name val="Yu Gothic"/></font>`]
  private fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
  private borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>']
  private formats: string[] = []
  private xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']
  private seen = new Map<string, number>()

  private put(list: string[], xml: string): number {
    const i = list.indexOf(xml)
    return i >= 0 ? i : list.push(xml) - 1
  }

  /** Cells that look the same share one number */
  id(f: CellFormat, code: string, align: string | undefined, wrap: boolean): number {
    // Excel can open sizes from 1 to 409
    const size = f.fontSize && Number.isFinite(f.fontSize) ? Math.min(409, Math.max(1, f.fontSize)) : FONT_SIZE
    const key = JSON.stringify([f.bold, f.italic, f.underline, size, f.color, f.background, f.border, f.valign, code, align, wrap])
    let id = this.seen.get(key)
    if (id !== undefined) return id
    const color = argb(f.color)
    const font = this.put(this.fonts, `<font>${f.bold ? '<b/>' : ''}${f.italic ? '<i/>' : ''}${f.underline ? '<u/>' : ''}<sz val="${size}"/>${color ? `<color rgb="${color}"/>` : ''}<name val="Yu Gothic"/></font>`)
    const back = argb(f.background)
    const fill = back ? this.put(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="${back}"/><bgColor indexed="64"/></patternFill></fill>`) : 0
    const side = (name: 'left' | 'right' | 'top' | 'bottom') => {
      const css = f.border?.[name]
      if (!css) return `<${name}/>`
      const px = Number(/(\d+(?:\.\d+)?)px/.exec(css)?.[1] ?? 1)
      const style = /double/.test(css) ? 'double' : /dashed/.test(css) ? 'dashed' : /dotted/.test(css) ? 'dotted' : px >= 3 ? 'thick' : px >= 2 ? 'medium' : 'thin'
      const line = argb(css.replace(/^\s*\S+\s+\S+\s*/, ''))
      return `<${name} style="${style}"><color ${line ? `rgb="${line}"` : 'indexed="64"'}/></${name}>`
    }
    const border = f.border ? this.put(this.borders, `<border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border>`) : 0
    const num = code ? 164 + this.put(this.formats, code) : 0
    const vertical = { top: 'top', middle: 'center', bottom: 'bottom' }[f.valign ?? 'middle']
    this.xfs.push(`<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${align ? ` horizontal="${align}"` : ''} vertical="${vertical}"${wrap ? ' wrapText="1"' : ''}/></xf>`)
    id = this.xfs.length - 1
    this.seen.set(key, id)
    return id
  }

  xml(): string {
    const list = (tag: string, all: string[]) => `<${tag} count="${all.length}">${all.join('')}</${tag}>`
    return `${HEAD}<styleSheet xmlns="${NS}">${this.formats.length ? list('numFmts', this.formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`)) : ''}${list('fonts', this.fonts)}${list('fills', this.fills)}${list('borders', this.borders)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${list('cellXfs', this.xfs)}<cellStyles count="1"><cellStyle name="標準" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  }
}

const textCell = (ref: string, style: number, text: string) => `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(text.slice(0, 32767))}</t></is></c>`

/** Numbers of the sparklines. Excel sparklines can only refer to a range of cells, so those of all sheets go in one sheet */
class Lines {
  readonly rows: string[] = []

  constructor(readonly name: string) {}

  add(values: (number | null)[]): string {
    const row = this.rows.length
    // Up to the column limit of Excel
    const cells = values.slice(0, 16384)
    this.rows.push(`<row r="${row + 1}">${cells.map((v, i) => (v === null ? '' : `<c r="${refOf(row, i)}"><v>${v}</v></c>`)).join('')}</row>`)
    return `'${this.name}'!${refOf(row, 0)}:${refOf(row, cells.length - 1)}`
  }

  xml(): string {
    return `${HEAD}<worksheet xmlns="${NS}"><sheetData>${this.rows.join('')}</sheetData></worksheet>`
  }
}

const ICON_SETS = { arrows: '3Arrows', triangles: '3Triangles', lights: '3TrafficLights1', marks: '3Symbols2' } as const

/** Turns icons, bars and heatmaps into conditional formatting of Excel. ext is the syntax since Excel 2010, needed for triangle icons and for solid and negative colors of bars */
function conditionalXml(columns: Column[], top: number, bottom: number, sheet: number): { main: string; ext: string } {
  const main: string[] = []
  const ext: string[] = []
  let priority = 0
  const guid = () => `{52414E47-4547-4944-${sheet.toString(16).toUpperCase().padStart(4, '0')}-${priority.toString(16).toUpperCase().padStart(12, '0')}}`
  columns.forEach((c, x) => {
    if (c.type !== 'numeric' || c.renderer) return
    const range = `${refOf(top, x)}:${refOf(bottom, x)}`
    const put = (rule: string) => main.push(`<conditionalFormatting sqref="${range}">${rule}</conditionalFormatting>`)
    const putExt = (rule: string) => ext.push(`<x14:conditionalFormatting xmlns:xm="${XM}">${rule}<xm:sqref>${range}</xm:sqref></x14:conditionalFormatting>`)
    if (c.icons) {
      priority++
      const { set, limits, reverse, showValue } = iconOptions(c.icons)
      const attrs = `iconSet="${ICON_SETS[set]}"${showValue === false ? ' showValue="0"' : ''}${reverse ? ' reverse="1"' : ''}`
      const steps = limits === 'auto' ? [['percent', 0, ''], ['percent', 33, ''], ['percent', 67, '']] : [['percent', 0, ''], ['num', limits?.[0] ?? 0, ''], ['num', limits?.[1] ?? 0, limits ? '' : ' gte="0"']]
      if (set === 'triangles') {
        putExt(`<x14:cfRule type="iconSet" priority="${priority}" id="${guid()}"><x14:iconSet ${attrs}>${steps.map(([type, v, gte]) => `<x14:cfvo type="${type}"${gte}><xm:f>${v}</xm:f></x14:cfvo>`).join('')}</x14:iconSet></x14:cfRule>`)
      } else put(`<cfRule type="iconSet" priority="${priority}"><iconSet ${attrs}>${steps.map(([type, v, gte]) => `<cfvo type="${type}" val="${v}"${gte}/>`).join('')}</iconSet></cfRule>`)
    }
    const bar = barOptions(c.bar)
    if (bar) {
      priority++
      const { min, max } = bar
      const end = (v: number | undefined, auto: string) => (v === undefined ? `<cfvo type="${auto}"/>` : `<cfvo type="num" val="${v}"/>`)
      const endExt = (v: number | undefined, auto: string) => (v === undefined ? `<x14:cfvo type="${auto}"/>` : `<x14:cfvo type="num"><xm:f>${v}</xm:f></x14:cfvo>`)
      const show = bar.showValue === false ? ' showValue="0"' : ''
      put(`<cfRule type="dataBar" priority="${priority}"><dataBar${show}>${end(min, 'min')}${end(max, 'max')}<color rgb="${argb(bar.color) ?? 'FFBACFF1'}"/></dataBar><extLst><ext xmlns:x14="${X14}" uri="{B025F937-C7B1-47D3-B67F-A62EFF666E3E}"><x14:id>${guid()}</x14:id></ext></extLst></cfRule>`)
      putExt(`<x14:cfRule type="dataBar" id="${guid()}"><x14:dataBar minLength="0" maxLength="100"${show} gradient="0">${endExt(min, 'autoMin')}${endExt(max, 'autoMax')}<x14:negativeFillColor rgb="${argb(bar.negativeColor) ?? 'FFF2C4C0'}"/><x14:axisColor rgb="FF808080"/></x14:dataBar></x14:cfRule>`)
    }
    const heat = heatOptions(c.heatmap)
    if (heat) {
      priority++
      const { min, mid, max } = heat
      const colors = (heat.colors ?? ['#ffffff', '#f8696b']).map(rgbOf)
      const three = colors.length > 2 || mid !== undefined
      const end = (v: number | undefined, auto: string) => (v === undefined ? `<cfvo type="${auto}"/>` : `<cfvo type="num" val="${v}"/>`)
      // Percentages in Excel count from the values of the column, not from fixed ends, so with fixed ends the middle is a formula
      const cells = `${absOf(top, x)}:${absOf(bottom, x)}`
      const half = min === undefined && max === undefined ? '<cfvo type="percent" val="50"/>' : `<cfvo type="formula" val="(${min ?? `MIN(${cells})`}+${max ?? `MAX(${cells})`})/2"/>`
      const middle = !three ? '' : mid === undefined ? half : `<cfvo type="num" val="${mid}"/>`
      const steps = three ? [0, 0.5, 1] : [0, 1]
      put(`<cfRule type="colorScale" priority="${priority}"><colorScale>${end(min, 'min')}${middle}${end(max, 'max')}${steps.map((rate) => `<color rgb="${argb(`rgb(${heatColor(colors, rate)})`)}"/>`).join('')}</colorScale></cfRule>`)
    }
  })
  return { main: main.join(''), ext: ext.length ? `<ext xmlns:x14="${X14}" uri="{78C0D931-6437-407d-A8EE-F0AAD7539E65}"><x14:conditionalFormattings>${ext.join('')}</x14:conditionalFormattings></ext>` : '' }
}

/** Colors of lines and stripes in the light theme */
const LINE = '#d8dbe0'
const STRIPE = '#f7f8fa'

/** Turns sparklines into one sparkline group per column */
function sparklineXml(columns: Column[], cells: string[][]): string {
  const groups = columns.flatMap((c, x) => {
    if (!cells[x].length) return []
    const { color, min, max } = c.sparkline ?? {}
    const attrs = `${max === undefined ? '' : ` manualMax="${max}"`}${min === undefined ? '' : ` manualMin="${min}"`} lineWeight="1.5" displayEmptyCellsAs="gap" displayHidden="1"${min === undefined ? '' : ' minAxisType="custom"'}${max === undefined ? '' : ' maxAxisType="custom"'}`
    return [`<x14:sparklineGroup${attrs}><x14:colorSeries rgb="${argb(color) ?? 'FF1A5FD0'}"/><x14:sparklines>${cells[x].join('')}</x14:sparklines></x14:sparklineGroup>`]
  })
  return groups.length ? `<ext xmlns:x14="${X14}" uri="{05C60535-1F16-4fd2-B633-F4F36F0B64E0}"><x14:sparklineGroups xmlns:xm="${XM}">${groups.join('')}</x14:sparklineGroups></ext>` : ''
}

function sheetXml(grid: Grid, o: XlsxWriteOptions, styles: Styles, lines: Lines, index: number): string {
  grid.assertLoaded()
  const { hidden, fixedCols } = grid.getColumnState()
  const all = grid.getColumns()
  const shown = all.flatMap((c, i) => (o.includeHidden || !hidden.includes(c.key!) ? [{ c, i }] : []))
  const hiddenRows = new Set(o.includeHidden ? [] : grid.getHiddenRows())
  const rows = grid.getRowOrder().filter((r) => !hiddenRows.has(r))
  const out: string[] = []
  const merges: string[] = []
  const merge = (top: number, left: number, bottom: number, right: number) => {
    if (top !== bottom || left !== right) merges.push(`<mergeCell ref="${refOf(top, left)}:${refOf(bottom, right)}"/>`)
  }

  const groups = shown.map(({ c }) => [c.group ?? []].flat())
  const depth = o.headers === false ? 0 : Math.max(0, ...groups.map((g) => g.length)) + 1
  const look = grid.getLook()
  const headStyle = ({ background, color, bold, italic, align, fontSize } = look.headerStyle) =>
    styles.id({ bold: bold !== false, italic, fontSize, color: color ?? (background && inkOn(rgbOf(background))), background: background ?? '#F2F3F5', border: { bottom: '1px solid #999999' } }, '', align ?? 'center', false)
  const groupHead = headStyle()
  const heads = shown.map(({ c }) => headStyle({ ...look.headerStyle, ...c.headerStyle }))
  for (let level = 0; level < depth; level++) {
    const cells = shown.map(({ i }, x) => {
      const g = groups[x]
      const text = level < g.length ? g[level] : level === g.length ? grid.getColumnTitle(all[i].key!) : ''
      return textCell(refOf(level, x), level < g.length ? groupHead : heads[x], text)
    })
    out.push(`<row r="${level + 1}">${cells.join('')}</row>`)
    for (let x = 0; x < shown.length; x++) {
      const g = groups[x]
      if (level === g.length) merge(level, x, depth - 1, x)
      if (level >= g.length) continue
      const name = g.slice(0, level + 1).join('\n')
      let end = x
      while (end + 1 < shown.length && groups[end + 1].length > level && groups[end + 1].slice(0, level + 1).join('\n') === name) end++
      merge(level, x, level, end)
      x = end
    }
  }

  const codes = shown.map(({ c }) => [numberFormat(c, look.locale), numberFormat(c, look.locale, true)])
  // Excel can only show or hide its own lines, and fills cover them, so other looks are written as borders of the cells
  const drawn = !!look.rowLine || !!look.colLine || !!look.stripes
  const lineOf = (l: LineStyle | null) => (l?.width === 0 ? undefined : `${l?.width ?? (l?.style === 'double' ? 3 : 1)}px ${l?.style ?? 'solid'} ${l?.color ?? LINE}`)
  const edges = drawn ? { ...(lineOf(look.colLine) && { right: lineOf(look.colLine) }), ...(lineOf(look.rowLine) && { bottom: lineOf(look.rowLine) }) } : {}
  const stripe = look.stripes === true ? STRIPE : look.stripes || undefined
  const heights = new Map(grid.getState().rowHeights)
  // Leaving out rows or columns shifts references, so formulas are kept only when everything is written in the original order
  const exact = shown.length === all.length && rows.length === grid.getSourceRowCount() && rows.every((r, i) => r === i)
  const sparklines: string[][] = shown.map(() => [])
  rows.forEach((r, y) => {
    const row = y + depth
    const cells = shown.map(({ c, i }, x) => {
      const key = all[i].key!
      const cell = grid.getSourceCell(r, key)!
      const own = cell.format
      const f: CellFormat = !drawn ? own : { ...own, background: own.background ?? (y % 2 ? stripe : undefined), border: { ...edges, ...own.border } }
      const value = c.type === 'password' ? null : cell.value
      const line = c.type === 'sparkline' && !c.renderer && isNumbers(value) && value.length > 0
      if (line) sparklines[x].push(`<x14:sparkline><xm:f>${esc(lines.add(value))}</xm:f><xm:sqref>${refOf(row, x)}</xm:sqref></x14:sparkline>`)
      const chosen = canFormat(c) ? (own.numberFormat ?? (typeof c.format === 'string' ? c.format : undefined)) : undefined
      const code = own.numberFormat && canFormat(c) ? codeFor(own.numberFormat, look.locale) : codes[x][Number(Number.isInteger(value))]
      const dated = (c.type === 'date' || c.type === 'time' || c.type === 'datetime') && (!chosen || isDateCode(chosen))
      // Under a sparkline, put the numbers as text so that they can be read back, and hide it with the format ;;;
      const id = styles.id(f, line ? ';;;' : code, f.align ?? c.align, !!c.wrap || (typeof value === 'string' && value.includes('\n')))
      const ref = refOf(row, x)
      if (cell.formula && exact) {
        const f = esc(rewriteRefs(cell.formula, (q) => ({ ...q, top: q.bottom === Infinity ? q.top : q.top + depth, bottom: q.bottom + depth })).slice(1))
        const n = typeof value === 'string' && dated ? serial(value, c.type) : null
        if (typeof value === 'number' || n !== null) return `<c r="${ref}" s="${id}"><f>${f}</f><v>${n ?? value}</v></c>`
        if (typeof value === 'boolean') return `<c r="${ref}" s="${id}" t="b"><f>${f}</f><v>${Number(value)}</v></c>`
        return `<c r="${ref}" s="${id}" t="str"><f>${f}</f><v>${esc(String(value ?? ''))}</v></c>`
      }
      if (isEmpty(value)) return id ? `<c r="${ref}" s="${id}"/>` : ''
      if (typeof value === 'number' && Number.isFinite(value) && c.type !== 'select') return `<c r="${ref}" s="${id}"><v>${value}</v></c>`
      if (typeof value === 'boolean') return `<c r="${ref}" s="${id}" t="b"><v>${Number(value)}</v></c>`
      if (typeof value === 'string' && dated) {
        const n = serial(value, c.type)
        if (n !== null) return `<c r="${ref}" s="${id}"><v>${n}</v></c>`
      } else if (typeof value === 'string' && chosen && chosen !== 'General') {
        // Text that the format shows as a number or date
        const n = numberFor(value, chosen, c, look.decimal)
        if (n !== null && (!isDateCode(chosen) || n < 1 || n >= 61)) return `<c r="${ref}" s="${id}"><v>${n}</v></c>`
        return textCell(ref, id, valueToText(value))
      }
      return textCell(ref, id, cell.text)
    })
    const height = heights.get(r)
    out.push(`<row r="${row + 1}"${height ? ` ht="${height * 0.75}" customHeight="1"` : ''}>${cells.join('')}</row>`)
  })

  if (!grid.getSort().length && !grid.getFilters().length) {
    const newRow = new Map(rows.map((r, y) => [r, y + depth]))
    const newCol = new Map(shown.map(({ i }, x) => [i, x]))
    const inside = (from: number, to: number, at: Map<number, number>) => Array.from({ length: to - from + 1 }, (_, i) => at.get(from + i)).filter((n) => n !== undefined)
    for (const m of grid.getMerges()) {
      const [rs, cs] = [inside(m.top, m.bottom, newRow), inside(m.left, m.right, newCol)]
      if (rs.length && cs.length) merge(rs[0], cs[0], rs[rs.length - 1], cs[cs.length - 1])
    }
  }

  const pinned = shown.filter(({ i }) => i < fixedCols).length
  const top = depth + Math.min(grid.fixedRows, rows.length)
  const pane = top || pinned
    ? `<pane${pinned ? ` xSplit="${pinned}"` : ''}${top ? ` ySplit="${top}"` : ''} topLeftCell="${refOf(top, pinned)}" activePane="${top && pinned ? 'bottomRight' : top ? 'bottomLeft' : 'topRight'}" state="frozen"/>`
    : ''
  const columns = shown.map(({ c }) => c)
  const conditional = rows.length ? conditionalXml(columns, depth, depth + rows.length - 1, index) : { main: '', ext: '' }
  const ext = conditional.ext + sparklineXml(columns, sparklines)
  const cols = shown.map(({ c }, x) => `<col min="${x + 1}" max="${x + 1}" width="${((grid.getColumnWidth(c.key!) - 5) / 7).toFixed(2)}" customWidth="1"/>`)
  return `${HEAD}<worksheet xmlns="${NS}"><sheetViews><sheetView${drawn ? ' showGridLines="0"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews>${cols.length ? `<cols>${cols.join('')}</cols>` : ''}<sheetData>${out.join('')}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : ''}${conditional.main}${ext ? `<extLst>${ext}</extLst>` : ''}</worksheet>`
}

/**
 * Writes what is on screen to .xlsx, with types, formats, merges, widths and frozen panes.
 * An array makes one sheet for each grid.
 */
export async function writeXlsx(grids: Grid | { grid: Grid; options?: XlsxWriteOptions }[], options: XlsxWriteOptions = {}): Promise<Blob> {
  const list = Array.isArray(grids) ? grids : [{ grid: grids, options }]
  const styles = new Styles()
  const used = new Set<string>()
  const unique = (base: string) => {
    let name = base
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 27)} (${n})`
    used.add(name.toLowerCase())
    return name
  }
  const names = list.map((s, i) => {
    // Fix characters and lengths that Excel does not allow in sheet names, and avoid duplicates
    const base = (s.options?.sheetName ?? `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || `Sheet${i + 1}`
    return unique(base)
  })
  const lines = new Lines(unique(LINES))
  const sheets = list.map((s, i) => sheetXml(s.grid, s.options ?? {}, styles, lines, i))
  if (lines.rows.length) {
    names.push(lines.name)
    sheets.push(lines.xml())
  }
  const files: Record<string, string> = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${MIME}.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}"${i >= list.length ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles.xml(),
  }
  sheets.forEach((xml, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = xml))
  return zip(files, MIME)
}

// ---------------------------------------------------------------- Reading

const children = (el: Element | undefined | null, name: string): Element[] => (el ? [...el.children].filter((c) => c.localName === name) : [])
const child = (el: Element | undefined | null, name: string): Element | undefined => children(el, name)[0]

/** Text without furigana (rPh) */
function richText(el: Element | undefined): string {
  if (!el) return ''
  return [...el.children].map((c) => (c.localName === 't' ? c.textContent : c.localName === 'r' ? (child(c, 't')?.textContent ?? '') : '')).join('')
}

const BUILT_IN: Record<number, string> = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 37: '#,##0;-#,##0', 38: '#,##0;[Red]-#,##0', 39: '#,##0.00;-#,##0.00', 40: '#,##0.00;[Red]-#,##0.00', 14: 'yyyy/m/d', 18: 'h:mm', 19: 'h:mm', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy/m/d h:mm', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss' }

/** Decides from a number format whether to read the value as a date or time */
function dateKind(id: number, code: string): 'date' | 'time' | 'datetime' | null {
  if ((id >= 27 && id <= 31) || id === 36 || (id >= 50 && id <= 58)) return 'date'
  if (id >= 32 && id <= 35) return 'time'
  const plain = code.split(';')[0].replace(/"[^"]*"|\\.|_./g, '').replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, '')
  const date = /[yd]|[ge]{1,2}(?=.*[md年])|m+月/i.test(plain)
  const time = /[hs]/i.test(plain)
  return date && time ? 'datetime' : date ? 'date' : time ? 'time' : null
}

function fromSerial(n: number, kind: 'date' | 'time' | 'datetime', base: number): string {
  // Round to seconds, so that decimal errors do not give 59 seconds and the like
  const d = new Date(base + Math.round(n * 86400) * 1000)
  const date = `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`
  const time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}${d.getUTCSeconds() ? `:${two(d.getUTCSeconds())}` : ''}`
  return kind === 'date' ? date : kind === 'time' ? time : `${date} ${time}`
}

interface ReadStyle {
  format: CellFormat | null
  kind: 'date' | 'time' | 'datetime' | null
}

function readStyles(doc: Document | null): ReadStyle[] {
  if (!doc) return []
  const root = doc.documentElement
  const codes = new Map(children(child(root, 'numFmts'), 'numFmt').map((e) => [Number(e.getAttribute('numFmtId')), e.getAttribute('formatCode') ?? '']))
  const color = (el: Element | undefined) => {
    const rgb = el?.getAttribute('rgb')
    return rgb && /^[0-9a-f]{8}$/i.test(rgb) ? `#${rgb.slice(2).toLowerCase()}` : undefined
  }
  const on = (el: Element, name: string) => {
    const e = child(el, name)
    return !!e && !['0', 'false', 'none'].includes(e.getAttribute('val') ?? '')
  }
  const fontList = children(child(root, 'fonts'), 'font')
  const sizeOf = (f: Element | undefined) => Number(child(f, 'sz')?.getAttribute('val')) || undefined
  // The default font size differs between files, so do not set it on cells of the same size
  const normal = sizeOf(fontList[Number(child(child(root, 'cellStyleXfs'), 'xf')?.getAttribute('fontId') ?? 0)]) ?? FONT_SIZE
  const fonts = fontList.map((f): CellFormat => {
    const size = sizeOf(f)
    return { bold: on(f, 'b'), italic: on(f, 'i'), underline: on(f, 'u'), fontSize: size === normal ? undefined : size, color: color(child(f, 'color')) }
  })
  const fills = children(child(root, 'fills'), 'fill').map((f) => {
    const p = child(f, 'patternFill')
    return p?.getAttribute('patternType') === 'solid' ? color(child(p, 'fgColor')) : undefined
  })
  const borders = children(child(root, 'borders'), 'border').map((b) => {
    const out: NonNullable<CellFormat['border']> = {}
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      const el = child(b, side)
      const style = el?.getAttribute('style')
      if (!style || style === 'none') continue
      const px = style === 'thick' || style === 'double' ? 3 : /medium/i.test(style) ? 2 : 1
      out[side] = `${px}px ${style === 'double' ? 'double' : /dash/i.test(style) ? 'dashed' : style === 'dotted' ? 'dotted' : 'solid'} ${color(child(el, 'color')) ?? 'currentColor'}`
    }
    return Object.keys(out).length ? out : undefined
  })
  return children(child(root, 'cellXfs'), 'xf').map((xf) => {
    const at = (name: string) => Number(xf.getAttribute(name) ?? 0)
    const a = child(xf, 'alignment')
    const align = a?.getAttribute('horizontal')
    const valign = a?.getAttribute('vertical')
    const id = at('numFmtId')
    const code = codes.get(id) ?? BUILT_IN[id] ?? ''
    const kind = dateKind(id, code)
    const all: CellFormat = {
      ...fonts[at('fontId')],
      background: fills[at('fillId')],
      border: borders[at('borderId')],
      align: align === 'left' || align === 'center' || align === 'right' ? align : undefined,
      valign: valign === 'top' ? 'top' : undefined,
      numberFormat: code && code !== '@' && code !== ';;;' && !/^general$/i.test(code) && !(kind && PLAIN_DATES[kind] === code) ? code : undefined,
    }
    const format = Object.fromEntries(Object.entries(all).filter(([, v]) => v)) as CellFormat
    return { format: Object.keys(format).length ? format : null, kind }
  })
}

/** Reads .xlsx. Dates become YYYY-MM-DD and times HH:MM. Formulas give their saved result, or the formula itself with the formulas option */
export async function readXlsx(file: Blob | ArrayBuffer, { formulas = false }: { formulas?: boolean } = {}): Promise<XlsxSheet[]> {
  const files = unzip(new Uint8Array(file instanceof Blob ? await file.arrayBuffer() : file))
  const load = async (path: string) => {
    const text = await files.text(path)
    if (text === null) return null
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    if (doc.querySelector('parsererror')) throw new Error(`Cannot read ${path}`)
    return doc
  }
  const targets = async (path: string) => {
    const doc = await load(path)
    return new Map(children(doc?.documentElement, 'Relationship').map((r) => [r.getAttribute('Id'), r]))
  }
  const root = [...(await targets('_rels/.rels')).values()].find((r) => r.getAttribute('Type')?.endsWith('/officeDocument'))
  const main = (root?.getAttribute('Target') ?? 'xl/workbook.xml').replace(/^\//, '')
  const book = (await load(main))?.documentElement
  if (!book) throw new Error('Cannot read this as an Excel file (.xlsx)')
  const dir = main.slice(0, main.lastIndexOf('/') + 1)
  const rels = await targets(`${dir}_rels/${main.slice(dir.length)}.rels`)
  const pathOf = (target: string) => (target.startsWith('/') ? target.slice(1) : dir + target)
  const part = (type: string) => {
    const r = [...rels.values()].find((x) => x.getAttribute('Type')?.endsWith(`/${type}`))
    return r ? load(pathOf(r.getAttribute('Target')!)) : null
  }
  const strings = children((await part('sharedStrings'))?.documentElement, 'si').map(richText)
  const styles = readStyles(await part('styles'))
  const is1904 = ['1', 'true'].includes(child(book, 'workbookPr')?.getAttribute('date1904') ?? '')
  const base = is1904 ? Date.UTC(1904, 0, 1) : EPOCH

  const out: XlsxSheet[] = []
  for (const s of children(child(book, 'sheets'), 'sheet')) {
    const rel = rels.get(s.getAttributeNS(REL, 'id') ?? s.getAttribute('r:id'))
    if (!rel?.getAttribute('Type')?.endsWith('/worksheet')) continue
    if (s.getAttribute('state') === 'hidden' && s.getAttribute('name')?.startsWith(LINES)) continue
    const sheet = (await load(pathOf(rel.getAttribute('Target')!)))?.documentElement
    if (!sheet) continue
    const rows: unknown[][] = []
    const formats: XlsxSheet['formats'] = []
    /** For formulas that were only filled down, just the first cell holds the formula */
    const shared = new Map<string | null, { row: number; col: number; text: string }>()
    let nextRow = 0
    for (const r of children(child(sheet, 'sheetData'), 'row')) {
      const row = r.hasAttribute('r') ? Number(r.getAttribute('r')) - 1 : nextRow
      nextRow = row + 1
      const line: unknown[] = []
      let nextCol = 0
      for (const c of children(r, 'c')) {
        const col = c.hasAttribute('r') ? readRef(c.getAttribute('r')!).col : nextCol
        nextCol = col + 1
        const style = styles[Number(c.getAttribute('s') ?? 0)]
        const type = c.getAttribute('t') ?? 'n'
        const v = child(c, 'v')?.textContent ?? ''
        let value: unknown = null
        if (type === 's') value = strings[Number(v)] ?? null
        else if (type === 'inlineStr') value = richText(child(c, 'is'))
        else if (type === 'b') value = v === '1'
        else if (type === 'str' || type === 'e') value = v
        else if (type === 'd') value = v.replace('T', ' ')
        else if (v !== '') value = style?.kind ? fromSerial(Number(v), style.kind, base) : Number(v)
        const f = formulas ? child(c, 'f') : undefined
        if (f) {
          const text = f.textContent ?? ''
          const group = f.getAttribute('t') === 'shared' ? f.getAttribute('si') : null
          if (group !== null && text) shared.set(group, { row, col, text })
          const first = group === null ? undefined : shared.get(group)
          if (text) value = `=${text}`
          else if (first) value = shiftFormula(`=${first.text}`, row - first.row, col - first.col)
        }
        if (value !== null && value !== '') line[col] = value
        if (style?.format) formats.push({ row, col, format: style.format })
      }
      rows[row] = line
    }
    const width = rows.reduce((n, l) => Math.max(n, l?.length ?? 0), 0)
    const widths: XlsxSheet['widths'] = new Array(width).fill(undefined)
    for (const c of children(child(sheet, 'cols'), 'col')) {
      const w = c.getAttribute('width')
      if (w) for (let i = Number(c.getAttribute('min')) - 1; i < Math.min(width, Number(c.getAttribute('max'))); i++) widths[i] = Math.round(Number(w) * 7 + 5)
    }
    const pane = child(child(child(sheet, 'sheetViews'), 'sheetView'), 'pane')
    const frozen = pane?.getAttribute('state')?.startsWith('frozen') ? pane : undefined
    out.push({
      name: s.getAttribute('name') ?? '',
      rows: Array.from(rows, (l) => Array.from({ length: width }, (_, i) => l?.[i] ?? null)),
      merges: children(child(sheet, 'mergeCells'), 'mergeCell').map((m) => {
        const [a, b = a] = (m.getAttribute('ref') ?? '').split(':').map(readRef)
        return { top: a.row, left: a.col, bottom: b.row, right: b.col }
      }),
      formats: formats.filter((f) => f.row < rows.length && f.col < width),
      widths,
      fixedRows: Number(frozen?.getAttribute('ySplit') ?? 0),
      fixedCols: Number(frozen?.getAttribute('xSplit') ?? 0),
      gridLines: !['0', 'false'].includes(child(child(sheet, 'sheetViews'), 'sheetView')?.getAttribute('showGridLines') ?? ''),
    })
  }
  return out
}

/** If all values of a column are of one kind, uses that type */
function guessType(values: unknown[]): Column['type'] {
  const some = values.filter((v) => !isEmpty(v) && !isFormula(v))
  if (!some.length) return values.some(isFormula) ? 'numeric' : undefined
  if (some.every((v) => typeof v === 'number')) return 'numeric'
  if (some.every((v) => typeof v === 'boolean')) return 'checkbox'
  if (some.every((v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v))) return 'date'
  if (some.every((v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(v))) return 'datetime'
  if (some.every((v) => typeof v === 'string' && /^\d\d:\d\d(:\d\d)?$/.test(v))) return 'time'
  return some.every((v) => typeof v === 'string' && !!safeUrl(v)) ? 'link' : undefined
}

/**
 * Turns a sheet into options for Grid.
 * header is the number of header rows (true is one). With two or more, the upper ones become header groups.
 * With columns, values go to the column with the same title, or the same position.
 */
export function sheetToOptions(sheet: XlsxSheet, { header = false, columns }: { header?: boolean | number; columns?: Column[] } = {}): GridOptions {
  const skip = Number(header)
  const body = sheet.rows.slice(skip).map((l) => l.slice())
  const heads = sheet.rows.slice(0, skip).map((l) => l.map((v) => String(v ?? '').trim()))
  for (const m of sheet.merges) {
    for (let r = m.top; r <= Math.min(m.bottom, skip - 1); r++) for (let c = m.left; c <= m.right; c++) heads[r][c] = heads[m.top][m.left]
  }
  // A vertically merged heading repeats the same name, so reduce it to one
  const names = sheet.widths.map((_, c) => heads.map((l) => l[c]).filter((v, i, all) => v && v !== all[i - 1]))
  const titles = names.map((n) => n[n.length - 1] ?? '')
  const width = sheet.widths.length
  // Shift references in formulas up by the number of heading rows taken out
  if (skip) for (const line of body) line.forEach((v, i) => isFormula(v) && (line[i] = rewriteRefs(v, (r) => (r.bottom === Infinity ? r : r.bottom < skip ? null : { ...r, top: Math.max(0, r.top - skip), bottom: r.bottom - skip }))))
  if (columns) {
    const from = columns.map((c, i) => (header ? titles.indexOf(c.title ?? String(c.key)) : i))
    return {
      columns,
      data: body.map((line) => Object.fromEntries(columns.map((c, i) => {
        const value = line[from[i]] ?? null
        const label = Array.isArray(c.options) ? c.options.map(toOption).find((o) => o.label === value) : undefined
        return [c.key ?? i, label ? label.value : c.type === 'sparkline' && typeof value === 'string' ? parseNumbers(value) : value]
      }))),
    }
  }
  // A format shared by every value of a column goes to the column, so that new rows and totals get it too
  const shared = Array.from({ length: width }, (_, key) => {
    const found = new Map(sheet.formats.filter((f) => f.col === key && f.row >= skip).map((f) => [f.row - skip, f.format.numberFormat]))
    const used = new Set(body.flatMap((l, i) => (isEmpty(l[key]) ? [] : [found.get(i)])))
    return used.size === 1 ? [...used][0] : undefined
  })
  return {
    columns: Array.from({ length: width }, (_, key): Column => {
      const type = guessType(body.map((l) => l[key]))
      return { key, ...(titles[key] && { title: titles[key] }), ...(names[key].length > 1 && { group: names[key].slice(0, -1) }), ...(type && { type }), ...(shared[key] && { format: shared[key] }), ...(sheet.widths[key] && { width: sheet.widths[key] }) }
    }),
    data: body,
    merges: sheet.merges.filter((m) => m.top >= skip).map((m) => ({ ...m, top: m.top - skip, bottom: m.bottom - skip })),
    formats: sheet.formats.filter((f) => f.row >= skip).flatMap((f): FormattedCell[] => {
      const { numberFormat, ...rest } = f.format
      const format = numberFormat && numberFormat !== shared[f.col] ? f.format : rest
      return Object.keys(format).length ? [{ sourceRow: f.row - skip, key: f.col, format }] : []
    }),
    ...(!sheet.gridLines && { gridLines: false }),
    fixedRows: Math.max(0, sheet.fixedRows - skip),
    fixedCols: sheet.fixedCols,
    ...(body.some((l) => l.some(isFormula)) && { formulas: true }),
  }
}

/** Saves the file from the browser */
export function download(content: Blob | string, name: string): void {
  const blob = typeof content === 'string' ? new Blob([content], { type: 'text/plain' }) : content
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
