import type { Language } from './labels'
import type { Popup } from './popup'
import type { Key } from './types'

export type PanelName = 'columns' | 'filters'

export interface PanelColumn {
  key: Key
  title: string
  hidden: boolean
  filtered: boolean
}

export interface PanelState {
  columns: PanelColumn[]
  groupBy: Key[]
  /** Columns can be reordered, shown and hidden */
  layout: boolean
  grouping: boolean
}

interface Hooks {
  state: () => PanelState
  show: (key: Key, on: boolean) => void
  showAll: (on: boolean) => void
  move: (key: Key, by: number) => void
  group: (keys: Key[]) => void
  fillFilter: (host: Pick<Popup, 'el' | 'fit' | 'close'>, key: Key) => void
  toggled: (open: PanelName | null) => void
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (text) el.textContent = text
  return el
}

/** Panel for columns and filters at the right of the grid */
export class SidePanel {
  readonly el = make('div', 'rg-side')
  private body = make('div', 'rg-sidebody')
  private tabs: Record<PanelName, HTMLButtonElement>
  private drawn = ''
  private query = ''
  private opened: Key | null = null
  open: PanelName | null = null

  constructor(host: HTMLElement, private t: Language['t'], private hooks: Hooks) {
    const bar = make('div', 'rg-sidetabs')
    const tab = (name: PanelName, label: string) => {
      const b = make('button')
      b.append(make('span', '', label))
      b.type = 'button'
      b.addEventListener('click', () => this.show(this.open === name ? null : name))
      bar.append(b)
      return b
    }
    this.tabs = { columns: tab('columns', t.panelColumns), filters: tab('filters', t.panelFilters) }
    this.body.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key !== 'Escape' || e.isComposing) return
      const from = this.open!
      this.show(null)
      this.tabs[from].focus()
    })
    this.el.append(this.body, bar)
    host.append(this.el)
    this.show(null)
  }

  show(name: PanelName | null): void {
    this.open = name
    this.body.hidden = !name
    for (const k of ['columns', 'filters'] as const) this.tabs[k].setAttribute('aria-expanded', String(k === name))
    this.drawn = ''
    this.update()
    this.hooks.toggled(name)
  }

  /** Draws again if columns or filters changed */
  update(): void {
    if (!this.open) return
    const s = this.hooks.state()
    const now = JSON.stringify([this.open, s, this.query, this.opened])
    if (now === this.drawn) return
    this.drawn = now
    const focused = this.body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined
    const scroll = this.body.querySelector('.rg-sidelist')?.scrollTop ?? 0
    this.body.setAttribute('role', 'region')
    this.body.setAttribute('aria-label', this.open === 'columns' ? this.t.panelColumns : this.t.panelFilters)
    this.body.replaceChildren(...(this.open === 'columns' ? this.columns(s) : this.filters(s)))
    const list = this.body.querySelector('.rg-sidelist')
    if (list) list.scrollTop = scroll
    if (focused) [...this.body.querySelectorAll<HTMLElement>('[data-id]')].find((e) => e.dataset.id === focused)?.focus()
  }

  private search(): HTMLInputElement {
    const i = make('input', 'rg-search')
    i.type = 'search'
    i.placeholder = this.t.findColumn
    i.setAttribute('aria-label', this.t.findColumn)
    i.dataset.id = 'search'
    i.value = this.query
    i.addEventListener('input', (e) => {
      // Drawing during IME composition would interrupt the input
      if ((e as InputEvent).isComposing) return
      this.query = i.value
      this.update()
    })
    i.addEventListener('compositionend', () => {
      this.query = i.value
      this.update()
    })
    return i
  }

  private hits(s: PanelState): PanelColumn[] {
    const q = this.query.trim().toLowerCase()
    return s.columns.filter((c) => c.title.toLowerCase().includes(q))
  }

  private button(label: string, name: string, id: string, disabled: boolean, run: () => void): HTMLButtonElement {
    const b = make('button', 'rg-step', label)
    b.type = 'button'
    b.title = name
    b.setAttribute('aria-label', name)
    b.dataset.id = id
    b.disabled = disabled
    b.addEventListener('click', run)
    return b
  }

  private columns(s: PanelState): HTMLElement[] {
    const { t } = this
    const list = make('div', 'rg-sidelist')
    const all = s.columns
    const line = (label: string, on: boolean, id: string, change: (on: boolean) => void, disabled = !s.layout) => {
      const l = make('label')
      const box = make('input')
      box.type = 'checkbox'
      box.checked = on
      box.disabled = disabled
      box.dataset.id = id
      box.addEventListener('change', () => change(box.checked))
      l.append(box, make('span', '', label))
      return l
    }
    if (!this.query) list.append(line(t.allColumns, all.every((c) => !c.hidden), 'all', (on) => this.hooks.showAll(on)))
    const shown = all.filter((c) => !c.hidden).length
    for (const c of this.hits(s)) {
      const row = make('div', 'rg-sideitem')
      const i = all.indexOf(c)
      row.append(line(c.title, !c.hidden, `show ${c.key}`, (on) => this.hooks.show(c.key, on), !s.layout || (!c.hidden && shown === 1)))
      if (s.layout) {
        row.append(
          this.button('↑', `${c.title} ${t.moveUp}`, `up ${c.key}`, i === 0, () => this.hooks.move(c.key, -1)),
          this.button('↓', `${c.title} ${t.moveDown}`, `down ${c.key}`, i === all.length - 1, () => this.hooks.move(c.key, 1)))
      }
      list.append(row)
    }
    const out: HTMLElement[] = [this.search(), list]
    if (s.grouping) {
      const box = make('div', 'rg-sidegroups')
      box.append(make('b', '', t.groups))
      s.groupBy.forEach((k, i) => {
        const c = all.find((x) => x.key === k)
        if (!c) return
        const row = make('div', 'rg-sideitem')
        row.append(make('span', '', c.title),
          this.button('↑', `${c.title} ${t.moveUp}`, `gup ${k}`, i === 0, () => this.hooks.group(s.groupBy.map((x, n) => (n === i - 1 ? k : n === i ? s.groupBy[i - 1] : x)))),
          this.button('×', `${c.title} ${t.ungroup}`, `ungroup ${k}`, false, () => this.hooks.group(s.groupBy.filter((x) => x !== k))))
        box.append(row)
      })
      const pick = make('select', 'rg-search')
      pick.setAttribute('aria-label', t.addGroup)
      pick.dataset.id = 'group'
      const free = all.filter((c) => !s.groupBy.includes(c.key))
      pick.append(new Option(t.addGroup, ''), ...free.map((c, i) => new Option(c.title, String(i))))
      pick.addEventListener('change', () => pick.value && this.hooks.group([...s.groupBy, free[Number(pick.value)].key]))
      box.append(pick)
      out.push(box)
    }
    return out
  }

  private filters(s: PanelState): HTMLElement[] {
    const list = make('div', 'rg-sidelist')
    for (const c of this.hits(s)) {
      const open = this.opened === c.key
      const b = make('button', `rg-item rg-sidefilter${c.filtered ? ' rg-checked' : ''}`, c.title)
      b.type = 'button'
      b.dataset.id = `filter ${c.key}`
      b.setAttribute('aria-expanded', String(open))
      b.append(make('kbd', '', '▸'))
      if (c.filtered) b.setAttribute('aria-label', `${c.title} ${this.t.filtered}`)
      b.addEventListener('click', () => {
        this.opened = open ? null : c.key
        this.update()
      })
      list.append(b)
      if (!open) continue
      const el = make('div', 'rg-sideform')
      this.hooks.fillFilter({ el, fit: () => {}, close: () => {} }, c.key)
      list.append(el)
    }
    return [this.search(), list]
  }
}
