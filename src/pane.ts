import type { Axis } from './axis'
import { covers, intersects } from './merges'
import type { Range } from './types'

export interface Span {
  from: number
  to: number
}

const COLS = 1 << 14

/**
 * 画面に見えているセルだけを DOM に持つ領域。固定行・固定列・見出しごとに1枚ずつ使う。
 * スクロールで外れた要素は、新しく見えたセルに使い回す。
 */
export class Pane {
  readonly el = document.createElement('div')
  readonly layer = document.createElement('div')
  private cells = new Map<number, HTMLElement>()

  constructor(name: string, private paint: (el: HTMLElement, row: number, col: number) => void) {
    this.el.className = `msm-pane msm-pane-${name}`
    this.layer.className = 'msm-layer'
    this.el.append(this.layer)
  }

  place(x: number, y: number, w: number, h: number, dx: number, dy: number): void {
    const s = this.el.style
    s.display = w > 0 && h > 0 ? '' : 'none'
    s.left = `${x}px`
    s.top = `${y}px`
    s.width = `${Math.max(0, w)}px`
    s.height = `${Math.max(0, h)}px`
    this.layer.style.transform = `translate(${dx}px, ${dy}px)`
  }

  draw(rows: Span, cols: Span, rowAxis: Axis, colAxis: Axis, originX: number, originY: number, repaint: boolean, merges: Range[] = []): void {
    const seen = { top: rows.from, bottom: rows.to, left: cols.from, right: cols.to }
    const empty = rows.to < rows.from || cols.to < cols.from
    const joined = empty ? [] : merges.filter((m) => intersects(m, seen))
    const joinAt = (r: number, c: number) => (joined.length ? joined.find((m) => covers(m, r, c)) : undefined)
    const stale: HTMLElement[] = []
    for (const [k, el] of this.cells) {
      const r = Math.floor(k / COLS)
      const c = k % COLS
      const m = joinAt(r, c)
      // 結合の左上は、スクロールで見えなくなっても一部が見えている限り残す
      const needed = m ? r === m.top && c === m.left : r >= rows.from && r <= rows.to && c >= cols.from && c <= cols.to && colAxis.size(c) > 0
      if (!needed) {
        stale.push(el)
        this.cells.delete(k)
      }
    }
    const put = (r: number, c: number, bottom: number, right: number) => {
      const k = r * COLS + c
      let el = this.cells.get(k)
      if (el && !repaint) return
      // 隠した列は幅 0
      if (colAxis.offset(right + 1) === colAxis.offset(c)) {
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
    for (let r = rows.from; r <= rows.to; r++) {
      for (let c = cols.from; c <= cols.to; c++) if (!joinAt(r, c)) put(r, c, r, c)
    }
    for (const m of joined) put(m.top, m.left, m.bottom, m.right)
    for (const el of stale) el.remove()
  }
}
