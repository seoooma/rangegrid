import { readCell } from './rowModel'
import type { Key, Row, TreeOptions } from './types'

export interface TreeInfo {
  /** Depth of each row, by row number in the source data */
  level: number[]
  /** Rows that have children */
  branch: boolean[]
}

/**
 * Returns the row numbers in tree order. order is the order after sorting and filtering, and siblings follow it.
 * If filtering removes only a parent, it is still shown with its remaining children.
 */
export function arrangeTree(rows: Row[], order: number[], { id, parent }: TreeOptions, closed: ReadonlySet<unknown>): { view: number[]; info: TreeInfo } {
  const at = new Map<unknown, number>()
  rows.forEach((r, s) => {
    const v = readCell(r, id)
    if (v !== null && v !== undefined && !at.has(v)) at.set(v, s)
  })
  const parentOf = (s: number): number => {
    const p = at.get(readCell(rows[s], parent))
    return p === undefined || p === s ? -1 : p
  }
  const kept = new Set(order)
  if (order.length < rows.length) {
    for (const s of order) for (let p = parentOf(s); p >= 0 && !kept.has(p); p = parentOf(p)) kept.add(p)
  }
  const kids = new Map<number, number[]>()
  for (const s of kept) {
    const p = parentOf(s)
    const list = kids.get(p)
    if (list) list.push(s)
    else kids.set(p, [s])
  }
  const info: TreeInfo = { level: [], branch: [] }
  const view: number[] = []
  const seen = new Set<number>()
  const walk = (start: number[], level: number) => {
    // Use a stack, so that deep trees do not reach the recursion limit
    const stack = start.map((s) => ({ s, level, shown: true })).reverse()
    while (stack.length) {
      const { s, level, shown } = stack.pop()!
      if (seen.has(s)) continue
      seen.add(s)
      const next = kids.get(s) ?? []
      info.level[s] = level
      info.branch[s] = next.length > 0
      if (shown) view.push(s)
      const open = shown && !closed.has(readCell(rows[s], id))
      for (let i = next.length - 1; i >= 0; i--) stack.push({ s: next[i], level: level + 1, shown: open })
    }
  }
  walk(kids.get(-1) ?? [], 0)
  // Show rows that are each other's parent at the top level, so that they are not lost
  for (const s of kept) if (!seen.has(s)) walk([s], 0)
  return { view, info }
}

/** Turns nested data into a flat list of rows with id and parent */
export function flattenTree(data: Record<string, unknown>[], children: string, { id = 'id', parent = 'parent' }: Partial<Record<keyof TreeOptions, Key>> = {}): Row[] {
  const out: Row[] = []
  let n = 0
  const add = (list: Record<string, unknown>[], up: unknown) => {
    for (const { [children]: kids, ...rest } of list) {
      const row: Record<Key, unknown> = { ...rest, [id]: rest[id as string] ?? `n${++n}`, [parent]: up }
      out.push(row)
      if (Array.isArray(kids)) add(kids, row[id])
    }
  }
  add(data, null)
  return out
}
