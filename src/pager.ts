import type { Language } from './labels'
import type { PageState } from './types'

/** Page navigation bar shown below the grid */
export class Pager {
  readonly el = document.createElement('div')
  private range = document.createElement('span')
  private input = document.createElement('input')
  private count = document.createElement('span')
  private sizes = document.createElement('select')
  private buttons: HTMLButtonElement[]
  private state: PageState = { page: 1, pageCount: 1, pageSize: 0, total: 0 }

  constructor(host: HTMLElement, private t: Language['t'], sizes: number[], private go: (page: number) => void, resize: (size: number) => void) {
    this.el.className = 'rg-pager'
    this.el.setAttribute('role', 'navigation')
    this.el.setAttribute('aria-label', t.pager)
    const button = (text: string, label: string, to: () => number) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = text
      b.setAttribute('aria-label', label)
      b.addEventListener('click', () => go(to()))
      return b
    }
    this.buttons = [
      button('«', t.firstPage, () => 1),
      button('‹', t.prevPage, () => this.state.page - 1),
      button('›', t.nextPage, () => this.state.page + 1),
      button('»', t.lastPage, () => this.state.pageCount),
    ]
    this.input.inputMode = 'numeric'
    this.input.setAttribute('aria-label', t.page)
    this.input.addEventListener('change', () => {
      const n = Math.round(Number(this.input.value.normalize('NFKC')))
      if (n) this.go(n)
      this.input.value = String(this.state.page)
    })
    this.sizes.setAttribute('aria-label', t.perPage)
    this.sizes.append(...sizes.map((n) => new Option(`${t.number(n)}${t.rowsPerPage}`, String(n))))
    this.sizes.addEventListener('change', () => resize(Number(this.sizes.value)))
    this.sizes.hidden = sizes.length < 2
    const [first, prev, next, last] = this.buttons
    this.el.append(this.range, this.sizes, first, prev, this.input, this.count, next, last)
    host.append(this.el)
  }

  update(s: PageState): void {
    this.state = s
    const from = (s.page - 1) * s.pageSize + 1
    this.range.textContent = s.total ? `${this.t.number(from)}–${this.t.number(Math.min(s.total, from + s.pageSize - 1))} / ${this.t.number(s.total)}` : '0'
    if (document.activeElement !== this.input) this.input.value = String(s.page)
    this.count.textContent = `/ ${this.t.number(s.pageCount)}`
    this.sizes.value = String(s.pageSize)
    this.buttons.forEach((b, i) => (b.disabled = i < 2 ? s.page <= 1 : s.page >= s.pageCount))
  }
}
