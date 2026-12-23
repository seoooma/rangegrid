import type { Labels } from './labels'

interface Hooks {
  /** The text changed, or an IME composition started */
  input: () => void
  key: (e: KeyboardEvent) => void
  focus: (e: FocusEvent) => void
  blur: (e: FocusEvent) => void
  done: (commit: boolean) => void
}

export interface BarContent {
  /** Address of the cell that receives typing */
  name: string
  text: string
  readOnly: boolean
  editing: boolean
  maxLength?: number
}

const MAX_HEIGHT = 120

/** Box above the grid that shows and edits the content or formula of the selected cell */
export class FormulaBar {
  readonly el = document.createElement('div')
  readonly field = document.createElement('textarea')
  focused = false
  /** Typing is about to start an edit. The grid is not editing yet, so the typed text must not be replaced */
  starting = false
  private name = document.createElement('span')
  private buttons: HTMLButtonElement[]

  constructor(before: HTMLElement, t: Labels, on: Hooks, signal: AbortSignal) {
    this.el.className = 'rg-formula'
    this.name.className = 'rg-name'
    const { field } = this
    field.rows = 1
    field.spellcheck = false
    field.autocomplete = 'off'
    field.setAttribute('autocapitalize', 'off')
    field.setAttribute('aria-label', t.formulaBar)
    const box = document.createElement('div')
    box.append(field)
    const button = (label: string, name: string, commit: boolean) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.title = name
      b.hidden = true
      b.setAttribute('aria-label', name)
      b.addEventListener('mousedown', (e) => e.preventDefault())
      b.addEventListener('click', () => on.done(commit))
      return b
    }
    this.buttons = [button('✕', t.cancel, false), button('✓', t.confirm, true)]
    this.el.append(this.name, box, ...this.buttons)
    const o = { signal }
    field.addEventListener('compositionstart', () => on.input(), o)
    field.addEventListener('input', () => {
      on.input()
      this.fit()
    }, o)
    field.addEventListener('keydown', (e) => {
      on.key(e)
      this.fit()
    }, o)
    field.addEventListener('focus', (e) => {
      this.focused = true
      on.focus(e)
      this.fit()
    }, o)
    field.addEventListener('blur', (e) => {
      this.focused = false
      this.fit()
      field.scrollTop = 0
      on.blur(e)
    }, o)
    before.before(this.el)
  }

  /** Grows over the grid to show long content, only while focused */
  private fit(): void {
    const s = this.field.style
    s.height = ''
    const need = this.field.scrollHeight
    if (this.focused && need > this.field.clientHeight + 2) s.height = `${Math.min(need + 2, MAX_HEIGHT)}px`
  }

  /** Leaves the text alone while it is being typed. force puts the original content back */
  show({ name, text, readOnly, editing, maxLength }: BarContent, force = false): void {
    const { field } = this
    if (this.name.textContent !== name) this.name.textContent = this.name.title = name
    if ((force || (!this.starting && !(this.focused && editing))) && field.value !== text) {
      field.value = text
      this.fit()
    }
    if (field.readOnly !== readOnly) field.readOnly = readOnly
    if (maxLength === undefined) field.removeAttribute('maxlength')
    else if (field.maxLength !== maxLength) field.maxLength = maxLength
    for (const b of this.buttons) b.hidden = !editing
  }
}
