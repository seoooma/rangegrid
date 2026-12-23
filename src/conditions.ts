import { cellTypes, isEmpty } from './cellTypes'
import type { Column, Condition } from './types'

export const operators = [
  'empty', 'notEmpty', 'eq', 'neq', 'contains', 'notContains', 'startsWith', 'endsWith', 'gt', 'gte', 'lt', 'lte', 'between',
] as const

export const needsValue = (op: Condition['op']): boolean => op !== 'empty' && op !== 'notEmpty'

/** Only conditions that suit the column type are shown */
export function operatorsFor(column: Column): Condition['op'][] {
  const ordered = ['numeric', 'date', 'time', 'datetime'].includes(column.type ?? 'text')
  return operators.filter((op) => {
    if (['gt', 'gte', 'lt', 'lte', 'between'].includes(op)) return ordered
    if (['contains', 'notContains', 'startsWith', 'endsWith'].includes(op)) return !ordered
    return true
  })
}

/** Turns a condition into a function of the value and the displayed text. Dates and times are normalized text, so they can be compared directly */
export function compileCondition(c: Condition, column: Column, decimal?: string): (value: unknown, text: string) => boolean {
  const parse = (v: unknown) => (typeof v === 'string' ? cellTypes[column.type ?? 'text'].parse(v, column, decimal) : v)
  const a = parse(c.value)
  const b = parse(c.value2)
  const q = String(c.value ?? '').toLowerCase()
  const order = (test: (v: string | number) => boolean) => (value: unknown) =>
    (typeof value === 'number' || typeof value === 'string') && value !== '' && typeof value === typeof a && test(value)
  const lo = a as string | number
  const hi = b as string | number
  switch (c.op) {
    case 'empty': return isEmpty
    case 'notEmpty': return (v) => !isEmpty(v)
    case 'eq': return (v, text) => v === a || text.toLowerCase() === q
    case 'neq': return (v, text) => v !== a && text.toLowerCase() !== q
    case 'contains': return (_, text) => text.toLowerCase().includes(q)
    case 'notContains': return (_, text) => !text.toLowerCase().includes(q)
    case 'startsWith': return (_, text) => text.toLowerCase().startsWith(q)
    case 'endsWith': return (_, text) => text.toLowerCase().endsWith(q)
    case 'gt': return order((v) => v > lo)
    case 'gte': return order((v) => v >= lo)
    case 'lt': return order((v) => v < lo)
    case 'lte': return order((v) => v <= lo)
    case 'between': return order((v) => (lo <= hi ? v >= lo && v <= hi : v >= hi && v <= lo))
  }
}
