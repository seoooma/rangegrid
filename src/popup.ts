import { needsValue } from './conditions'
import type { Language } from './labels'
import type { Condition, MenuItem } from './types'

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (text) el.textContent = text
  return el
}

/** Small window for menus and choices. Placed so that it stays on screen */
export class Popup {
  readonly el = h('div', 'rg-popup')
  private outside = (e: Event) => {
    if (!this.el.contains(e.target as Node)) this.close()
  }
  /** Where show placed it, measured from the corner of the grid */
  private place: { x: number; y: number; flip: number } | null = null

  /** Moves along with the grid when the page scrolls or changes size */
  follow = (): void => {
    if (!this.place) return
    const { left, top } = this.host.getBoundingClientRect()
    this.show(left + this.place.x, top + this.place.y, this.place.flip)
  }

  constructor(private host: HTMLElement, private onClose: (byKeyboard: boolean) => void) {
    host.append(this.el)
    this.el.addEventListener('mousedown', (e) => {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
    })
    this.el.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') this.close(true)
    })
    document.addEventListener('pointerdown', this.outside, true)
    document.addEventListener('scroll', this.onScroll, true)
    addEventListener('resize', this.follow)
  }

  private onScroll = (e: Event) => {
    // Scrolling inside the popup or the grid does not move the grid
    if (!this.host.contains(e.target as Node)) this.follow()
  }

  /** Places it below (x, y), or above y - flip if it does not fit below */
  show(x: number, y: number, flip = 0): void {
    const host = this.host.getBoundingClientRect()
    this.place = { x: x - host.left, y: y - host.top, flip }
    const { offsetWidth: w, offsetHeight: ht } = this.el
    const left = Math.max(4, Math.min(x, innerWidth - w - 4))
    const top = y + ht + 4 <= innerHeight ? y : Math.max(4, y - flip - ht)
    this.el.style.left = `${left}px`
    this.el.style.top = `${top}px`
  }

  /** If the content grew past the bottom, moves up to where it fits */
  fit(): void {
    const r = this.el.getBoundingClientRect()
    if (r.bottom > innerHeight - 4) this.el.style.top = `${Math.max(4, innerHeight - 4 - r.height)}px`
  }

  close(byKeyboard = false): void {
    if (!this.el.isConnected) return
    document.removeEventListener('pointerdown', this.outside, true)
    document.removeEventListener('scroll', this.onScroll, true)
    removeEventListener('resize', this.follow)
    this.el.remove()
    this.onClose(byKeyboard)
  }
}

function menuEntries(popup: Popup, items: (MenuItem | null)[]): HTMLElement[] {
  return items.map((item) => {
    if (!item) return h('hr')
    if (item.colors) {
      const box = h('div', 'rg-colors')
      for (const c of item.colors) {
        const b = h('button', c.value ? 'rg-color' : 'rg-color rg-nocolor')
        b.type = 'button'
        b.title = c.label
        b.setAttribute('aria-label', `${item.label} ${c.label}`)
        if (c.value) b.style.background = c.value
        b.addEventListener('click', () => {
          popup.close(true)
          item.run?.(c.value)
        })
        box.append(b)
      }
      return box
    }
    const b = h('button', 'rg-item', item.label)
    b.type = 'button'
    b.disabled = !!item.disabled
    b.setAttribute('role', item.checked === undefined ? 'menuitem' : 'menuitemradio')
    if (item.checked !== undefined) b.setAttribute('aria-checked', String(item.checked))
    if (item.checked) b.classList.add('rg-checked')
    if (item.hint) b.append(h('kbd', '', item.hint))
    if (!item.items) {
      b.addEventListener('click', () => {
        popup.close(true)
        item.run?.()
      })
      return b
    }
    // Open below instead of to the side, so that it also works by touch
    const sub = h('div', 'rg-sub')
    sub.hidden = true
    sub.append(...menuEntries(popup, item.items))
    b.append(h('kbd', '', '▸'))
    b.setAttribute('aria-expanded', 'false')
    b.addEventListener('click', () => {
      sub.hidden = !sub.hidden
      b.setAttribute('aria-expanded', String(!sub.hidden))
      popup.fit()
    })
    const wrap = h('div')
    wrap.append(b, sub)
    return wrap
  })
}

export function fillMenu(popup: Popup, items: (MenuItem | null)[]): void {
  popup.el.setAttribute('role', 'menu')
  popup.el.append(...menuEntries(popup, items))
  popup.el.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const all = [...popup.el.querySelectorAll<HTMLButtonElement>('.rg-item:enabled, .rg-color')].filter((b) => !b.closest('[hidden]'))
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    all[(at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + all.length) % all.length]?.focus()
  })
}

/** Input of one line. Cannot be confirmed while empty */
export function fillPrompt(popup: Popup, label: string, value: string, done: (text: string) => void): void {
  const input = h('input', 'rg-search')
  input.type = 'text'
  input.value = value
  input.setAttribute('aria-label', label)
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
    // Keep a line break from being typed into the cell that gets the focus back after closing
    e.preventDefault()
    const text = input.value.trim()
    if (!text) return
    popup.close(true)
    if (text !== value) done(text)
  })
  popup.el.append(input)
  // Move the focus after the click that opened it has finished, or the focus is taken back
  setTimeout(() => {
    input.focus()
    input.select()
  })
}

/** Input of several lines. Ctrl+Enter also saves. With a hint, it is a form that is saved even if nothing was changed */
export function fillNote(popup: Popup, label: string, save: string, value: string, done: (text: string) => void, hint?: string): void {
  const area = h('textarea', 'rg-search')
  area.rows = hint ? 8 : 4
  area.value = value
  area.setAttribute('aria-label', label)
  const ok = h('button', 'rg-button rg-primary', save)
  ok.type = 'button'
  const foot = h('div', 'rg-foot')
  foot.append(ok)
  const submit = () => {
    popup.close(true)
    if (hint !== undefined || area.value.trim() !== value) done(area.value.trim())
  }
  ok.addEventListener('click', submit)
  area.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.isComposing) return
    e.preventDefault()
    submit()
  })
  if (hint) popup.el.append(h('p', 'rg-hint', hint))
  popup.el.append(area, foot)
  setTimeout(() => area.focus())
}

/** List for choosing several items with checkboxes */
export function fillChecks(host: HTMLElement, options: { value: unknown; label: string }[], value: unknown[], change: (value: unknown[]) => void): void {
  const picked = new Set(value)
  const list = h('div', 'rg-list rg-checks')
  for (const o of options) {
    const l = h('label')
    const box = h('input')
    box.type = 'checkbox'
    box.checked = picked.has(o.value)
    box.addEventListener('change', () => {
      if (box.checked) picked.add(o.value)
      else picked.delete(o.value)
      // Use the order of the choices, not the order of selection
      const known = options.map((x) => x.value)
      change([...known.filter((v) => picked.has(v)), ...value.filter((v) => !known.includes(v) && picked.has(v))])
    })
    l.append(box, h('span', '', o.label))
    list.append(l)
  }
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const all = [...list.querySelectorAll('input')]
    const at = all.indexOf(document.activeElement as HTMLInputElement)
    all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
  })
  host.append(list)
  setTimeout(() => list.querySelector('input')?.focus())
}

const SHOWN = 300

/** Filter with checkboxes in a list of values */
export function fillFilter(
  popup: Pick<Popup, 'el' | 'fit' | 'close'>,
  t: Language['t'],
  /** null shows only the conditions, without the list of values */
  all: string[] | null,
  checked: Set<string>,
  ops: Condition['op'][],
  current: Condition | undefined,
  apply: (values: string[] | null, condition: Condition | null) => void,
): void {
  const values = all ?? []
  const op = h('select', 'rg-search')
  op.setAttribute('aria-label', t.condition)
  op.append(new Option(`${t.condition}: ${t.none}`, ''), ...ops.map((o) => new Option(t.ops[o], o)))
  op.value = current && ops.includes(current.op) ? current.op : ''
  const field = (v: unknown) => {
    const i = h('input', 'rg-search')
    i.type = 'text'
    i.value = v === undefined || v === null ? '' : String(v)
    i.setAttribute('aria-label', t.condition)
    i.addEventListener('keydown', enter)
    return i
  }
  const enter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
    // Keep a line break from being typed into the cell that gets the focus back after closing
    e.preventDefault()
    submit()
  }
  const first = field(current?.value)
  const second = field(current?.value2)
  const sync = () => {
    first.hidden = !op.value || !needsValue(op.value as Condition['op'])
    second.hidden = op.value !== 'between'
  }
  op.addEventListener('change', () => {
    sync()
    popup.fit()
    if (!first.hidden) first.focus()
  })
  sync()
  popup.el.append(op, first, second)

  const search = h('input', 'rg-search')
  search.type = 'search'
  search.placeholder = t.search
  search.setAttribute('aria-label', t.search)
  const list = h('div', 'rg-list')
  const foot = h('div', 'rg-foot')
  const clear = h('button', 'rg-button', t.clearFilter)
  const ok = h('button', 'rg-button rg-primary', t.apply)
  clear.type = ok.type = 'button'
  foot.append(clear, ok)
  popup.el.append(...(all ? [search, list] : []), foot)

  const matches = () => {
    const q = search.value.trim().toLowerCase()
    return q ? values.filter((v) => v.toLowerCase().includes(q)) : values
  }
  const row = (label: string, on: boolean, toggle: (on: boolean) => void) => {
    const l = h('label')
    const box = h('input')
    box.type = 'checkbox'
    box.checked = on
    box.addEventListener('change', () => toggle(box.checked))
    l.append(box, h('span', '', label))
    return l
  }
  const draw = () => {
    const m = matches()
    list.replaceChildren(
      row(t.all, m.length > 0 && m.every((v) => checked.has(v)), (on) => {
        for (const v of m) on ? checked.add(v) : checked.delete(v)
        draw()
      }),
      ...m.slice(0, SHOWN).map((v) =>
        row(v || t.blank, checked.has(v), (on) => {
          on ? checked.add(v) : checked.delete(v)
          ;(list.querySelector('input') as HTMLInputElement).checked = m.every((x) => checked.has(x))
        }),
      ),
    )
    if (m.length > SHOWN) list.append(h('p', '', t.more(t.number(m.length - SHOWN))))
  }
  const submit = () => {
    const picked = matches().filter((v) => checked.has(v))
    const name = op.value as Condition['op'] | ''
    const ready = name && (!needsValue(name) || first.value.trim()) && (name !== 'between' || second.value.trim())
    popup.close(true)
    apply(picked.length === values.length ? null : picked, ready ? { op: name, ...(needsValue(name) && { value: first.value }), ...(name === 'between' && { value2: second.value }) } : null)
  }
  search.addEventListener('input', () => {
    // After a search, start with only the matches selected, as in Excel
    for (const v of matches()) checked.add(v)
    draw()
  })
  search.addEventListener('keydown', enter)
  ok.addEventListener('click', submit)
  clear.addEventListener('click', () => {
    popup.close(true)
    apply(null, null)
  })
  draw()
}
