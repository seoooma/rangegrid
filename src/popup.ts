import type { Labels } from './labels'

export interface MenuItem {
  label: string
  hint?: string
  disabled?: boolean
  checked?: boolean
  run: () => void
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (text) el.textContent = text
  return el
}

/** メニューや選択肢を出す小窓。画面からはみ出さない位置に置く */
export class Popup {
  readonly el = h('div', 'msm-popup')
  private outside = (e: Event) => {
    if (!this.el.contains(e.target as Node)) this.close()
  }

  constructor(host: HTMLElement, private onClose: (byKeyboard: boolean) => void) {
    host.append(this.el)
    this.el.addEventListener('mousedown', (e) => {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
    })
    this.el.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') this.close(true)
    })
    document.addEventListener('pointerdown', this.outside, true)
  }

  /** (x, y) の下に置く。下に入らなければ y - flip の上に置く */
  show(x: number, y: number, flip = 0): void {
    const { offsetWidth: w, offsetHeight: ht } = this.el
    const left = Math.max(4, Math.min(x, innerWidth - w - 4))
    const top = y + ht + 4 <= innerHeight ? y : Math.max(4, y - flip - ht)
    this.el.style.left = `${left}px`
    this.el.style.top = `${top}px`
  }

  close(byKeyboard = false): void {
    if (!this.el.isConnected) return
    document.removeEventListener('pointerdown', this.outside, true)
    this.el.remove()
    this.onClose(byKeyboard)
  }
}

export function fillMenu(popup: Popup, items: (MenuItem | null)[]): void {
  for (const item of items) {
    if (!item) {
      popup.el.append(h('hr'))
      continue
    }
    const b = h('button', 'msm-item', item.label)
    b.type = 'button'
    b.disabled = !!item.disabled
    if (item.checked) b.classList.add('msm-checked')
    if (item.hint) b.append(h('kbd', '', item.hint))
    b.addEventListener('click', () => {
      popup.close(true)
      item.run()
    })
    popup.el.append(b)
  }
  popup.el.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const all = [...popup.el.querySelectorAll<HTMLButtonElement>('.msm-item:enabled')]
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    all[(at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + all.length) % all.length]?.focus()
  })
}

/** 1行だけの入力。空のままでは確定しない */
export function fillPrompt(popup: Popup, label: string, value: string, done: (text: string) => void): void {
  const input = h('input', 'msm-search')
  input.type = 'text'
  input.value = value
  input.setAttribute('aria-label', label)
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
    // 閉じた後にフォーカスが戻ったセルへ、改行が入るのを防ぐ
    e.preventDefault()
    const text = input.value.trim()
    if (!text) return
    popup.close(true)
    if (text !== value) done(text)
  })
  popup.el.append(input)
  // 開いたきっかけのクリックが終わってから移さないと、フォーカスを取り返される
  setTimeout(() => {
    input.focus()
    input.select()
  })
}

const SHOWN = 300

/** 値の一覧にチェックを付けて絞り込む部品 */
export function fillFilter(
  popup: Popup,
  t: Labels,
  values: string[],
  checked: Set<string>,
  apply: (values: string[] | null) => void,
): void {
  const search = h('input', 'msm-search')
  search.type = 'search'
  search.placeholder = t.search
  search.setAttribute('aria-label', t.search)
  const list = h('div', 'msm-list')
  const foot = h('div', 'msm-foot')
  const clear = h('button', 'msm-button', t.clearFilter)
  const ok = h('button', 'msm-button msm-primary', t.apply)
  clear.type = ok.type = 'button'
  foot.append(clear, ok)
  popup.el.append(search, list, foot)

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
    if (m.length > SHOWN) list.append(h('p', '', t.more(m.length - SHOWN)))
  }
  const submit = () => {
    const picked = matches().filter((v) => checked.has(v))
    popup.close(true)
    apply(picked.length === values.length ? null : picked)
  }
  search.addEventListener('input', () => {
    // 検索したら、当たったものだけを選んだ状態から始める（Excel と同じ）
    for (const v of matches()) checked.add(v)
    draw()
  })
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
    // 閉じた後にフォーカスが戻ったセルへ、改行が入るのを防ぐ
    e.preventDefault()
    submit()
  })
  ok.addEventListener('click', submit)
  clear.addEventListener('click', () => {
    popup.close(true)
    apply(null)
  })
  draw()
}
