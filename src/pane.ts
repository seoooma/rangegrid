import type { Axis } from './axis'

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

  draw(rows: Span, cols: Span, rowAxis: Axis, colAxis: Axis, originX: number, originY: number, repaint: boolean): void {
    const stale: HTMLElement[] = []
    for (const [k, el] of this.cells) {
      const r = Math.floor(k / COLS)
      const c = k % COLS
      if (r < rows.from || r > rows.to || c < cols.from || c > cols.to) {
        stale.push(el)
        this.cells.delete(k)
      }
    }
    for (let r = rows.from; r <= rows.to; r++) {
      const top = rowAxis.offset(r) - originY
      const height = rowAxis.size(r)
      for (let c = cols.from; c <= cols.to; c++) {
        const k = r * COLS + c
        let el = this.cells.get(k)
        if (el && !repaint) continue
        if (!el) {
          el = stale.pop()
          if (!el) this.layer.append((el = document.createElement('div')))
          this.cells.set(k, el)
        }
        el.removeAttribute('title')
        el.style.cssText = `left:${colAxis.offset(c) - originX}px;top:${top}px;width:${colAxis.size(c)}px;height:${height}px`
        this.paint(el, r, c)
      }
    }
    for (const el of stale) el.remove()
  }
}
