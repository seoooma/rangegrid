import type { Key, Row } from './types'

/** A row that is only on screen, not in the data. In the view order it is referred to by a negative number, starting at -1 */
export interface Extra {
  kind: 'group' | 'footer' | 'detail'
  /** Empty object, so that it can be read and written as a row */
  row: Row
  /** Key for expanding and collapsing: the headings joined from the top level down */
  id: string
  level: number
  /** Text of the heading */
  text: string
  key?: Key
  open: boolean
  /** Rows inside (row numbers in the source data). For a detail, only the row it was opened from */
  members: number[]
  /** Calculated totals */
  values: Map<Key, unknown>
}

export interface GroupJob {
  keys: Key[]
  /** Text of the heading. Rows with the same text are grouped together */
  text: (source: number, key: Key) => string
  /** Compares headings or totals for sorting. 0 keeps the original order */
  compare: (a: Extra, b: Extra) => number
  closed: ReadonlySet<unknown>
  footer: boolean
}

export const groupId = (path: string[]): string => JSON.stringify(path)

/** Arranges rows under their headings. Negative numbers in view refer to positions in extras (-1 is the first) */
export function arrangeGroups(order: number[], { keys, text, compare, closed, footer }: GroupJob): { view: number[]; extras: Extra[]; flat: number[] } {
  const extras: Extra[] = []
  const view: number[] = []
  const flat: number[] = []
  const walk = (members: number[], level: number, path: string[], shown: boolean) => {
    if (level === keys.length) {
      for (const s of members) {
        flat.push(s)
        if (shown) view.push(s)
      }
      return
    }
    const key = keys[level]
    const parts = new Map<string, number[]>()
    for (const s of members) {
      const t = text(s, key)
      const list = parts.get(t)
      if (list) list.push(s)
      else parts.set(t, [s])
    }
    const groups = [...parts].map(([t, list]): Extra => {
      const id = groupId([...path, t])
      return { kind: 'group', row: {}, id, level, text: t, key, open: !closed.has(id), members: list, values: new Map() }
    }).sort(compare)
    for (const g of groups) {
      if (shown) {
        extras.push(g)
        view.push(-extras.length)
      }
      walk(g.members, level + 1, [...path, g.text], shown && g.open)
      if (shown && g.open && footer) {
        extras.push({ ...g, kind: 'footer', row: {}, values: g.values })
        view.push(-extras.length)
      }
    }
  }
  walk(order, 0, [], true)
  return { view, extras, flat }
}
