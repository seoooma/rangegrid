import type { Range } from './types'

export const intersects = (a: Range, b: Range): boolean =>
  a.top <= b.bottom && b.top <= a.bottom && a.left <= b.right && b.left <= a.right

export const covers = (r: Range, row: number, col: number): boolean =>
  row >= r.top && row <= r.bottom && col >= r.left && col <= r.right

export const sameRange = (a: Range, b: Range): boolean =>
  a.top === b.top && a.left === b.left && a.bottom === b.bottom && a.right === b.right

export const isOneCell = (r: Range): boolean => r.top === r.bottom && r.left === r.right

/** 結合セルを途中で切らないところまで範囲を広げる */
export function expand(range: Range, merges: Range[]): Range {
  let r = range
  for (let grew = true; grew; ) {
    grew = false
    for (const m of merges) {
      if (!intersects(r, m) || (m.top >= r.top && m.bottom <= r.bottom && m.left >= r.left && m.right <= r.right)) continue
      r = { top: Math.min(r.top, m.top), left: Math.min(r.left, m.left), bottom: Math.max(r.bottom, m.bottom), right: Math.max(r.right, m.right) }
      grew = true
    }
  }
  return r
}

/** 表からはみ出すもの、1セルだけのもの、先に出たものと重なるものを捨てる */
export function cleanMerges(merges: Range[], rows: number, cols: number): Range[] {
  const out: Range[] = []
  for (const { top, left, bottom, right } of merges) {
    const m = { top, left, bottom, right }
    const valid = top >= 0 && left >= 0 && bottom >= top && right >= left && bottom < rows && right < cols
    if (valid && !isOneCell(m) && !out.some((o) => intersects(o, m))) out.push(m)
  }
  return out
}

/** 行の挿入・削除に合わせて結合をずらす。途中への挿入では広がり、途中の削除では縮む */
export function shiftMerges(merges: Range[], type: 'insert' | 'remove', items: { source: number }[]): Range[] {
  const at = items.map((i) => i.source).sort((a, b) => a - b)
  if (type === 'insert') {
    const moved = (row: number) => {
      let r = row
      for (const p of at) if (p <= r) r++
      return r
    }
    return merges.map((m) => ({ ...m, top: moved(m.top), bottom: moved(m.bottom) }))
  }
  return merges.flatMap((m) => {
    const before = at.filter((p) => p < m.top).length
    const inside = at.filter((p) => p >= m.top && p <= m.bottom).length
    const next = { ...m, top: m.top - before, bottom: m.bottom - before - inside }
    return next.bottom < next.top || isOneCell(next) ? [] : [next]
  })
}

const flip = (m: Range): Range => ({ top: m.left, left: m.top, bottom: m.right, right: m.bottom })

/** 列の増減に合わせてずらす */
export const shiftMergeColumns = (merges: Range[], type: 'insert' | 'remove', cols: number[]): Range[] =>
  shiftMerges(merges.map(flip), type, cols.map((source) => ({ source }))).map(flip)

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\n/g, '<br style="mso-data-placement:same-cell">')

/** Excel が結合ごと貼り付けられる HTML の表。merges は rows の左上を基準にした位置 */
export function toHtmlTable(rows: string[][], merges: Range[]): string {
  const body = rows.map((line, r) => {
    const cells = line.map((text, c) => {
      const m = merges.find((x) => covers(x, r, c))
      if (!m) return `<td>${escape(text)}</td>`
      if (m.top !== r || m.left !== c) return ''
      return `<td rowspan="${m.bottom - m.top + 1}" colspan="${m.right - m.left + 1}">${escape(text)}</td>`
    })
    return `<tr>${cells.join('')}</tr>`
  })
  return `<table>${body.join('')}</table>`
}

/** 貼り付ける HTML の表から結合だけを読む。値はテキスト形式のほうから取る */
export function readHtmlMerges(html: string, rows: number, cols: number): Range[] {
  if (!/(row|col)span/i.test(html)) return []
  const tables = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('table')
  if (tables.length !== 1) return []
  const merges: Range[] = []
  const taken: boolean[][] = Array.from({ length: rows }, () => [])
  ;[...tables[0].rows].slice(0, rows).forEach((tr, r) => {
    let c = 0
    for (const td of tr.cells) {
      while (taken[r][c]) c++
      if (c >= cols) break
      const m = { top: r, left: c, bottom: Math.min(rows, r + Math.max(1, td.rowSpan)) - 1, right: Math.min(cols, c + td.colSpan) - 1 }
      for (let y = m.top; y <= m.bottom; y++) for (let x = m.left; x <= m.right; x++) taken[y][x] = true
      merges.push(m)
      c = m.right + 1
    }
  })
  return cleanMerges(merges, rows, cols)
}
