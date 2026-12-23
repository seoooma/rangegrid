import { formatIsoDate, isIsoDate } from './cellTypes'

const DAY = 86_400_000

/** ローカル時刻での今日 */
function today(): string {
  const d = new Date()
  return formatIsoDate(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())))
}

export const addDays = (iso: string, days: number): string =>
  formatIsoDate(new Date(Date.parse(isIsoDate(iso) ? iso : today()) + (isIsoDate(iso) ? days * DAY : 0)))

/** 月めくりのカレンダーを host の中に描く */
export function drawCalendar(host: HTMLElement, value: string, locale: string, pick: (iso: string) => void): void {
  const selected = isIsoDate(value) ? value : ''
  const start = new Date(Date.parse(selected || today()))
  const show = (year: number, month: number) => {
    const first = new Date(Date.UTC(year, month, 1))
    const text = (o: Intl.DateTimeFormatOptions, d: Date) => new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' }).format(d)
    const button = (label: string, className: string, run: () => void, name = label) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.tabIndex = -1
      b.className = className
      b.textContent = label
      b.setAttribute('aria-label', name)
      b.addEventListener('click', run)
      return b
    }
    const head = document.createElement('div')
    head.className = 'msm-month'
    const title = document.createElement('strong')
    title.textContent = text({ year: 'numeric', month: 'long' }, first)
    const step = (n: number) => {
      const d = new Date(Date.UTC(year, month + n, 1))
      return button(n < 0 ? '‹' : '›', 'msm-step', () => show(d.getUTCFullYear(), d.getUTCMonth()), text({ year: 'numeric', month: 'long' }, d))
    }
    head.append(step(-1), title, step(1))
    const days = document.createElement('div')
    days.className = 'msm-days'
    const from = Date.UTC(year, month, 1 - first.getUTCDay())
    for (let i = 0; i < 7; i++) {
      const s = document.createElement('span')
      s.textContent = text({ weekday: 'narrow' }, new Date(from + i * DAY))
      days.append(s)
    }
    for (let i = 0; i < 42; i++) {
      const d = new Date(from + i * DAY)
      const iso = formatIsoDate(d)
      const cls = `msm-day${d.getUTCMonth() !== month ? ' msm-other' : ''}${iso === selected ? ' msm-current' : ''}${iso === today() ? ' msm-today' : ''}`
      days.append(button(String(d.getUTCDate()), cls, () => pick(iso), iso))
    }
    host.replaceChildren(head, days)
  }
  show(start.getUTCFullYear(), start.getUTCMonth())
}
