import { isEmpty } from './cellTypes'
import type { Column } from './types'

/** Totals for one column. A number is shown in the format of the column */
export function summarize(kind: NonNullable<Column['summary']>, values: unknown[]): number | string {
  if (typeof kind === 'function') return kind(values)
  if (kind === 'count') return values.reduce<number>((n, v) => n + (isEmpty(v) ? 0 : 1), 0)
  let n = 0
  let sum = 0
  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue
    n++
    sum += v
    if (v < min) min = v
    if (v > max) max = v
  }
  // Do not show errors like that of 0.1 + 0.2
  const tidy = (v: number) => Number(v.toPrecision(14))
  if (kind === 'sum') return tidy(sum)
  if (!n) return ''
  return kind === 'avg' ? tidy(sum / n) : kind === 'min' ? min : max
}
