import { expect, test } from 'vitest'
import { diffOptions, same } from '../src/same'

test('same compares settings by content', () => {
  expect(same({ a: [1, { b: 'x' }], d: new Date(5) }, { a: [1, { b: 'x' }], d: new Date(5) })).toBe(true)
  expect(same({ a: 1 }, { a: 1, b: undefined })).toBe(false)
  expect(same([1, 2], [2, 1])).toBe(false)
  expect(same(new Map(), new Map())).toBe(false)
  expect(same(() => 1, () => 1)).toBe(false)
  expect(same([{ key: 'a', format: () => 1 }], [{ key: 'a', format: () => 1 }], true)).toBe(true)
})

test('diffOptions leaves out equal settings, and tells apart those with other functions only', () => {
  const data = [{ a: 1 }]
  const column = (title: string) => ({ key: 'a', title, formatter: () => title })
  expect(diffOptions({ data, columns: [{ key: 'a' }], fixedCols: 1 }, { data, columns: [{ key: 'a' }], fixedCols: 1 })).toEqual({ changed: {}, swapped: {} })
  const next = { data: [{ a: 1 }], columns: [column('x')], theme: 'dark' }
  expect(diffOptions({ data, columns: [column('x')], fixedCols: 1 }, next)).toEqual({ changed: { data: next.data, theme: 'dark', fixedCols: undefined }, swapped: { columns: next.columns } })
  expect(diffOptions({ columns: [column('x')] }, { columns: [column('y')] }).swapped).toEqual({})
})
