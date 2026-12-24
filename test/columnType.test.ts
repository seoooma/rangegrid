import { describe, expect, it } from 'vitest'
import { choicesFrom, convertValue, formatFits, readChoices, withType } from '../src/columnType'
import type { Column, ColumnType } from '../src/types'

const convert = (value: unknown, from: Column | ColumnType, to: Column | ColumnType, decimal?: string) =>
  convertValue(value, typeof from === 'string' ? { type: from } : from, typeof to === 'string' ? { type: to } : to, decimal)

describe('changing the type of a column', () => {
  it.each<[unknown, ColumnType, ColumnType, unknown]>([
    ['1,200', 'text', 'numeric', 1200], ['12%', 'text', 'numeric', 0.12], [1200.5, 'numeric', 'text', '1200.5'],
    ['2026/1/5', 'text', 'date', '2026-01-05'], ['2026-01-05', 'date', 'datetime', '2026-01-05 00:00'], ['9:05', 'text', 'time', '09:05'], [20260105, 'numeric', 'date', '2026-01-05'],
    ['yes', 'text', 'checkbox', true], [0, 'numeric', 'checkbox', false], [true, 'checkbox', 'numeric', 1], [false, 'checkbox', 'text', 'FALSE'],
    ['3, 5, 4', 'text', 'sparkline', [3, 5, 4]], [['a', 'b'], 'multiselect', 'text', 'a, b'], [['7'], 'multiselect', 'numeric', 7],
  ])('converts %j from %s to %s', (value, from, to, want) => expect(convert(value, from, to)).toEqual(want))
  it.each<[unknown, ColumnType, ColumnType]>([
    ['abc', 'text', 'numeric'], ['007', 'text', 'numeric'], ['+819012345678', 'text', 'numeric'], ['12345678901234567890', 'text', 'numeric'], ['2026-01-05 10:30', 'datetime', 'date'], ['maybe', 'text', 'checkbox'],
    [2, 'numeric', 'checkbox'], [['a', 'b'], 'multiselect', 'numeric'], ['somewhere', 'text', 'link'], [null, 'text', 'checkbox'], ['', 'text', 'numeric'],
  ])('leaves %j as it is from %s to %s', (value, from, to) => expect(convert(value, from, to)).toBe(value))
  it('keeps objects, and reads the decimal separator of the language', () => {
    const date = new Date()
    expect(convert(date, 'text', 'text')).toBe(date)
    expect([convert('1.234,5', 'text', 'numeric', ','), convert(1.5, 'numeric', 'text', ',')]).toEqual([1234.5, '1,5'])
  })
  it('uses the labels of choices as text, and finds the values again', () => {
    const select: Column = { type: 'select', options: [{ value: 's', label: 'Small' }, { value: 2, label: 'Two' }] }
    expect([convert('s', select, 'text'), convert('Small', 'text', select), convert(2, select, 'numeric'), convert('s', select, { ...select, type: 'multiselect' }), convert('x', 'text', select)]).toEqual(['Small', 's', 2, ['s'], 'x'])
    expect(convert(['s', 2], { ...select, type: 'multiselect' }, { ...select, strict: false })).toEqual(['s', 2])
  })
  it('makes choices from values, and reads them back from lines', () => {
    expect(choicesFrom(['b', 'a', null, 'b', ''], {}, 'select')).toEqual(['b', 'a'])
    expect(choicesFrom(['a, b', 'b、c'], {}, 'multiselect')).toEqual(['a', 'b', 'c'])
    const numbers = choicesFrom([3, 1.5, 3], { type: 'numeric' }, 'select')
    expect(numbers).toEqual([{ value: 3, label: '3' }, { value: 1.5, label: '1.5' }])
    expect(readChoices(' 1.5 \n\nnew\nnew\n', numbers)).toEqual([{ value: 1.5, label: '1.5' }, 'new'])
  })
  it('keeps formats that still make sense', () => {
    expect([formatFits('#,##0', 'numeric', 'text'), formatFits('#,##0', 'numeric', 'date'), formatFits('yyyy/m/d', 'date', 'datetime'), formatFits('yyyy/m/d', 'text', 'time'), formatFits('h:mm', 'text', 'time'), formatFits({ style: 'percent' }, 'numeric', 'text')]).toEqual([true, false, true, false, true, false])
  })
  it('puts aside the settings of the old type, and brings them back', () => {
    const formatter = (v: unknown) => `<${v}>`
    const column: Column = { key: 'a', type: 'numeric', format: { style: 'percent' }, formatter, bar: true }
    const text = withType(column, 'text')
    expect(text).toMatchObject({ key: 'a', type: 'text', bar: true })
    expect([text.format, text.formatter]).toEqual([undefined, undefined])
    expect(withType(withType(text, 'date'), 'numeric')).toEqual(column)
    expect(withType(text, null)).toEqual(column)
    expect(withType({ key: 'a' }, 'text')).toEqual({ key: 'a' })
    const select: Column = { type: 'select', options: ['a'] }
    expect(withType(withType(select, 'select', ['b']), null)).toEqual(select)
    expect(withType(withType(select, 'select', ['b']), 'text').options).toEqual(['b'])
  })
})
