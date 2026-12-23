import { describe, expect, it } from 'vitest'
import { cellTypes, parseDateTime, parseTime, safeUrl } from '../src/cellTypes'
import { compileCondition } from '../src/conditions'
import type { Condition } from '../src/types'

describe('times and datetimes', () => {
  it.each([['9:05', '09:05'], ['9時5分', '09:05'], ['9時', '09:00'], ['0905', '09:05'], ['午後3:00', '15:00'], ['3:00 PM', '15:00'], ['12:30am', '00:30'], ['１０：２０：３０', '10:20:30'], ['25:00', '25:00'], ['5', '5'], ['3pm', '15:00'], ['', null]])('%s', (a, b) => expect(parseTime(a)).toBe(b))
  it.each([['2026/1/5 9:05', '2026-01-05 09:05'], ['2026-01-05T10:00', '2026-01-05 10:00'], ['2026年1月5日 9時30分', '2026-01-05 09:30'], ['2026/1/5', '2026-01-05 00:00'], ['abc def', 'abc def']])('%s', (a, b) => expect(parseDateTime(a)).toBe(b))
})
it('does not make links of unsafe addresses', () => {
  expect(safeUrl('javascript:alert(1)')).toBe(null)
  expect(safeUrl(' java\nscript:x')).toBe(null)
  expect(safeUrl('www.example.com')).toBe('https://www.example.com')
})
it('choices with separate label and value, and checkbox values', () => {
  const c = { options: [{ value: 1, label: '東京' }, { value: 2, label: '大阪' }] }
  expect(cellTypes.select.parse('大阪', c)).toBe(2)
  expect(cellTypes.select.format(1, c)).toBe('東京')
  expect(cellTypes.multiselect.parse('大阪、東京, 大阪', c)).toEqual([2, 1])
  expect(cellTypes.multiselect.format([2, 1], c)).toBe('大阪, 東京')
  expect(cellTypes.multiselect.validate([3], c)).toBe(false)
  const y = { checkedValue: 'Y', uncheckedValue: 'N' }
  expect([cellTypes.checkbox.parse('Y', y), cellTypes.checkbox.parse('true', y), cellTypes.checkbox.parse('', y), cellTypes.checkbox.validate(true, y)]).toEqual(['Y', 'Y', 'N', false])
})
it('filter conditions', () => {
  const run = (c: Condition, type: 'numeric' | 'text' | 'date', v: unknown) => compileCondition(c, { type })(v, String(v ?? ''))
  expect(run({ op: 'gt', value: '1,000' }, 'numeric', 1500)).toBe(true)
  expect(run({ op: 'gt', value: '1,000' }, 'numeric', null)).toBe(false)
  expect(run({ op: 'between', value: 10, value2: 5 }, 'numeric', 7)).toBe(true)
  expect(run({ op: 'lte', value: '2026/1/5' }, 'date', '2026-01-05')).toBe(true)
  expect(run({ op: 'startsWith', value: 'AB' }, 'text', 'abc')).toBe(true)
  expect(run({ op: 'neq', value: 'x' }, 'text', null)).toBe(true)
  expect(run({ op: 'empty' }, 'text', '')).toBe(true)
})
