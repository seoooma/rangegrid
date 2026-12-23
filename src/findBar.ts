import type { Labels } from './labels'

/** Search box shown at the top right */
export class FindBar {
  private el = document.createElement('div')
  private input = document.createElement('input')
  private count = document.createElement('span')

  constructor(host: HTMLElement, t: Labels, on: { query: (q: string) => void; step: (dir: 1 | -1) => void; close: () => void }) {
    this.el.className = 'rg-find'
    this.input.type = 'text'
    this.input.placeholder = t.find
    this.input.setAttribute('aria-label', t.find)
    this.count.setAttribute('role', 'status')
    const button = (label: string, name: string, run: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.title = name
      b.setAttribute('aria-label', name)
      b.addEventListener('click', run)
      return b
    }
    this.input.addEventListener('input', () => on.query(this.input.value))
    this.el.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.isComposing || e.keyCode === 229) return
      if (e.key === 'Escape') on.close()
      else if (e.key === 'Enter' && e.target === this.input) on.step(e.shiftKey ? -1 : 1)
      else return
      e.preventDefault()
    })
    this.el.append(this.input, this.count, button('↑', t.findPrev, () => on.step(-1)), button('↓', t.findNext, () => on.step(1)), button('×', t.close, on.close))
    host.append(this.el)
  }

  focus(): void {
    this.input.focus()
    this.input.select()
  }

  setCount(text: string): void {
    this.count.textContent = text
  }

  remove(): void {
    this.el.remove()
  }
}
