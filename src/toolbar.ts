import type { Labels } from './labels'
import type { ToolbarItem } from './types'

export const TOOLBAR_ITEMS: (ToolbarItem | null)[] = ['undo', 'redo', null, 'columnType', 'numberFormat', 'percent', 'comma', 'decimalLess', 'decimalMore', 'visuals', null, 'fontSize', 'bold', 'italic', 'underline', 'color', 'background', 'border', null, 'align', 'merge', null, 'clearFormat']

/** Buttons that open a list of choices */
const MENUS: ToolbarItem[] = ['columnType', 'numberFormat', 'visuals', 'fontSize', 'color', 'background', 'border', 'align']
const LETTERS: Partial<Record<ToolbarItem, string>> = { columnType: '', numberFormat: '123', percent: '%', comma: ',', decimalLess: '.0', decimalMore: '.00', fontSize: '11', bold: 'B', italic: 'I', underline: 'U', color: 'A' }
const PATHS: Partial<Record<ToolbarItem, string>> = {
  undo: 'M6 3 3 6l3 3M3 6h6.5a3.5 3.5 0 0 1 0 7H6',
  redo: 'M10 3l3 3-3 3M13 6H6.5a3.5 3.5 0 0 0 0 7H10',
  visuals: 'M3 13V9M6.5 13V5M10 13V7.5M13.5 13V3',
  background: 'M7 2l5.5 5.5L8 12 3 7zM3.5 7.5h8.5M14 10v2',
  border: 'M2.5 2.5h11v11h-11zM8 2.5v11M2.5 8h11',
  merge: 'M2.5 3.5h11v9h-11zM4.5 8h2.5M5.5 6.5 7 8 5.5 9.5M11.5 8H9M10.5 6.5 9 8l1.5 1.5',
  clearFormat: 'M6 13h7M3 9.5 9 3.5l4 4L7.5 13H5.5L3 10.5zM6 6.5l4 4',
}
const ALIGN = { left: 'M2 3.5h12M2 8h7M2 12.5h10', center: 'M2 3.5h12M4.5 8h7M3 12.5h10', right: 'M2 3.5h12M7 8h7M4 12.5h10' }

export interface ToolState {
  disabled?: boolean
  pressed?: boolean
  /** Current color, shown on the text color and fill color buttons */
  color?: string
  align?: 'left' | 'center' | 'right'
  /** Text on the button */
  text?: string
}

const drawing = (d: string): SVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('class', 'rg-icon')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', d)
  svg.append(path)
  return svg
}

/** Row of buttons above the grid. Scrolls sideways when it does not fit */
export class Toolbar {
  readonly el = document.createElement('div')
  private buttons = new Map<ToolbarItem, HTMLButtonElement>()

  constructor(before: HTMLElement, t: Labels, items: (ToolbarItem | null)[], run: (item: ToolbarItem, button: HTMLButtonElement, byKeyboard: boolean) => void) {
    this.el.className = 'rg-toolbar'
    this.el.setAttribute('role', 'toolbar')
    this.el.setAttribute('aria-label', t.toolbar)
    for (const item of items) {
      if (!item) {
        this.el.append(document.createElement('hr'))
        continue
      }
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.item = item
      b.title = t[item]
      b.setAttribute('aria-label', t[item])
      b.tabIndex = this.buttons.size ? -1 : 0
      if (LETTERS[item] !== undefined) b.append(Object.assign(document.createElement('span'), { textContent: LETTERS[item] }))
      else b.append(drawing(PATHS[item] ?? ALIGN.left))
      let reopened = false
      if (MENUS.includes(item)) {
        b.setAttribute('aria-haspopup', 'menu')
        b.setAttribute('aria-expanded', 'false')
        // A press while the list is open only closes it
        b.addEventListener('pointerdown', () => (reopened = b.getAttribute('aria-expanded') === 'true'))
      }
      b.addEventListener('click', (e) => {
        const skip = reopened
        reopened = false
        // Pressing a button with the disabled attribute would take the focus off the grid
        if (!skip && b.getAttribute('aria-disabled') !== 'true') run(item, b, e.detail === 0)
      })
      this.buttons.set(item, b)
      this.el.append(b)
    }
    // Keep the focus in the grid
    this.el.addEventListener('mousedown', (e) => e.preventDefault())
    this.el.addEventListener('keydown', (e) => {
      e.stopPropagation()
      const all = [...this.buttons.values()]
      const at = all.indexOf(e.target as HTMLButtonElement)
      const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key]
      if (to === undefined) return
      e.preventDefault()
      const next = all[(to + all.length) % all.length]
      for (const b of all) b.tabIndex = b === next ? 0 : -1
      next.focus()
    })
    this.el.addEventListener('scroll', () => this.fade())
    this.el.addEventListener('wheel', (e) => {
      if (e.deltaX || this.el.scrollWidth <= this.el.clientWidth) return
      e.preventDefault()
      this.el.scrollLeft += e.deltaY
    }, { passive: false })
    before.before(this.el)
  }

  /** Fades the right edge while there are more buttons beyond it */
  fade(): void {
    this.el.classList.toggle('rg-more', this.el.scrollWidth - this.el.clientWidth - this.el.scrollLeft > 2)
  }

  update(state: (item: ToolbarItem) => ToolState): void {
    for (const [item, b] of this.buttons) {
      const s = state(item)
      const set = (name: string, value: string) => b.getAttribute(name) !== value && b.setAttribute(name, value)
      set('aria-disabled', String(!!s.disabled))
      if (s.pressed !== undefined) set('aria-pressed', String(s.pressed))
      if (item === 'color' || item === 'background') b.style.setProperty('--rg-now', s.color ?? 'transparent')
      if (s.text && b.textContent !== s.text) b.firstElementChild!.textContent = s.text
      if (item === 'align') {
        const path = b.querySelector('path')!
        const d = ALIGN[s.align ?? 'left']
        if (path.getAttribute('d') !== d) path.setAttribute('d', d)
      }
    }
  }
}
