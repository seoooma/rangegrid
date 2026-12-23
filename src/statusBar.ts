import type { Language } from './labels'
import type { SelectionStats, StatusItem } from './types'

const ITEMS: StatusItem[] = ['rows', 'checked', 'avg', 'count', 'sum', 'min', 'max']

/** Number of rows and totals of the selection, shown below the grid */
export class StatusBar {
  readonly el = document.createElement('div')
  private left = document.createElement('span')
  private right = document.createElement('span')

  constructor(host: HTMLElement, private t: Language['t'], private items: StatusItem[] = ITEMS) {
    this.el.className = 'rg-status'
    this.right.className = 'rg-stats'
    this.el.append(this.left, this.right)
    host.append(this.el)
  }

  showRows(shown: number, total: number, checked: number): void {
    const n = this.t.number
    const parts: string[] = []
    if (this.items.includes('rows')) parts.push(shown === total ? this.t.rowsOf(n(total)) : this.t.rowsOf(n(total), n(shown)))
    if (this.items.includes('checked') && checked) parts.push(`${this.t.checked}: ${n(checked)}`)
    this.left.textContent = parts.join('　')
  }

  /** Shows no totals when only one cell is selected */
  showStats(s: SelectionStats | null): void {
    const show = (v: number) => this.t.number(Number(v.toPrecision(12)), { maximumFractionDigits: 6 })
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
