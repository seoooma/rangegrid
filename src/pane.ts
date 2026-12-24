import type { Axis } from './axis'
import { covers, intersects } from './merges'
import type { Range } from './types'

/** A band that divides the grid vertically or horizontally. at is its position in the viewport, and origin is the origin of the coordinates inside */
export interface Band {
  at: number
  size: number
  span: Span
  axis: Axis
  shift: number
  origin: number
  clip: [number, number]
}

export interface Span {
  from: number
  to: number
}

const COLS = 1 << 14

/**
 * An area that keeps only the visible cells in the DOM. One is used for each of the frozen rows, frozen columns and headers.
 * Elements that scroll out of view are reused for newly visible cells.
 */
export class Pane {
  readonly el = document.createElement('div')
  readonly layer = document.createElement('div')
  private cells = new Map<number, HTMLElement>()

  constructor(name: string, private paint: (el: HTMLElement, row: number, col: number) => void) {
    this.el.className = `rg-pane rg-pane-${name}`
    this.layer.className = 'rg-layer'
    this.el.append(this.layer)
  }

  private placed = ''
  private shifted = ''

  place(r: Band, c: Band): void {
    // Most panes stay where they are while scrolling, and setting a style costs time even when it is the same
    const shift = `translate(${c.shift}px, ${r.shift}px)`
    if (shift !== this.shifted) this.layer.style.transform = this.shifted = shift
    const box = `${c.at},${r.at},${c.size},${r.size}`
    if (box === this.placed) return
    this.placed = box
    const s = this.el.style
    s.display = c.size > 0 && r.size > 0 ? '' : 'none'
    s.left = `${c.at}px`
    s.top = `${r.at}px`
    s.width = `${c.size}px`
    s.height = `${r.size}px`
  }

  draw({ span: rows, axis: rowAxis, origin: originY, size: height }: Band, { span: cols, axis: colAxis, origin: originX, size: width }: Band, repaint: boolean, merges: Range[]): void {
    const seen = { top: rows.from, bottom: rows.to, left: cols.from, right: cols.to }
    const empty = !height || !width || rows.to < rows.from || cols.to < cols.from
    const joined = empty ? [] : merges.filter((m) => intersects(m, seen))
    const joinAt = (r: number, c: number) => (joined.length ? joined.find((m) => covers(m, r, c)) : undefined)
    const stale: HTMLElement[] = []
    for (const [k, el] of this.cells) {
      const r = Math.floor(k / COLS)
      const c = k % COLS
      const m = joinAt(r, c)
      // Keep the top left cell of a merge while any part of the merge is visible, even if the cell itself has scrolled away
      const needed = m ? r === m.top && c === m.left : r >= rows.from && r <= rows.to && c >= cols.from && c <= cols.to && !empty && colAxis.size(c) > 0 && rowAxis.size(r) > 0
      if (!needed) {
        stale.push(el)
        this.cells.delete(k)
      }
    }
    const put = (r: number, c: number, bottom: number, right: number) => {
      const k = r * COLS + c
      let el = this.cells.get(k)
      if (el && !repaint) return
      // Hidden rows and columns have a size of 0
      if (colAxis.offset(right + 1) === colAxis.offset(c) || rowAxis.offset(bottom + 1) === rowAxis.offset(r)) {
        if (el) stale.push(el)
        this.cells.delete(k)
        return
      }
      if (!el) {
        el = stale.pop()
        if (!el) this.layer.append((el = document.createElement('div')))
        this.cells.set(k, el)
      }
      const x = colAxis.offset(c)
      const y = rowAxis.offset(r)
      const w = colAxis.offset(right + 1) - x
      el.removeAttribute('title')
      el.style.cssText = `left:${x - originX}px;top:${y - originY}px;width:${w}px;height:${rowAxis.offset(bottom + 1) - y}px`
      this.paint(el, r, c)
    }
    for (let r = rows.from; r <= rows.to && !empty; r++) {
      if (!rowAxis.size(r) && !joined.length) continue
      for (let c = cols.from; c <= cols.to; c++) if (!joinAt(r, c)) put(r, c, r, c)
    }
    for (const m of joined) put(m.top, m.left, m.bottom, m.right)
    for (const el of stale) el.remove()
  }
}
