import type { Labels } from './labels'
import type { SelectionStats, StatusItem } from './types'

const ITEMS: StatusItem[] = ['rows', 'checked', 'avg', 'count', 'sum', 'min', 'max']

/** 表の下に出す、行数と選択範囲の集計 */
export class StatusBar {
  readonly el = document.createElement('div')
  private left = document.createElement('span')
  private right = document.createElement('span')

  constructor(host: HTMLElement, private t: Labels, private items: StatusItem[] = ITEMS) {
    this.el.className = 'rg-status'
    this.right.className = 'rg-stats'
    this.el.append(this.left, this.right)
    host.append(this.el)
  }

  showRows(shown: number, total: number, checked: number): void {
    const n = (v: number) => v.toLocaleString()
    const parts: string[] = []
    if (this.items.includes('rows')) parts.push(shown === total ? this.t.rowsOf(n(total)) : this.t.rowsOf(n(total), n(shown)))
    if (this.items.includes('checked') && checked) parts.push(`${this.t.checked}: ${n(checked)}`)
    this.left.textContent = parts.join('　')
  }

  /** 1 セルだけの選択では、集計を出さない */
  showStats(s: SelectionStats | null): void {
    const show = (v: number) => Number(v.toPrecision(12)).toLocaleString(undefined, { maximumFractionDigits: 6 })
    const cells = !s || s.cells < 2 ? [] : this.items.flatMap((k) => {
      if (k === 'rows' || k === 'checked') return []
      if (k === 'count') return s.count ? [[this.t.sums.count, show(s.count)]] : []
      return s.numbers ? [[this.t.sums[k], show(s[k]!)]] : []
    })
    this.right.replaceChildren(...cells.map(([name, value]) => {
      const el = document.createElement('span')
      const b = document.createElement('b')
      b.textContent = value
      el.append(`${name}: `, b)
      return el
    }))
  }
}
