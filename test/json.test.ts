import { describe, expect, it } from 'vitest'
import { cellTypes, valueToText } from '../src/cellTypes'
import { columnsFrom, listOf, openJson } from '../src/json'
import { readCell, writeCell } from '../src/rowModel'

describe('columns made from data', () => {
  it('spreads objects, and gives the first list of objects to the detail', () => {
    const rows = [{ id: 1, to: { name: 'a', at: { zip: '1' } }, lines: [{ x: 1 }], more: [{ y: 1 }], tags: ['t'] }, { id: 2, extra: true, to: null, lines: [] }]
    expect(columnsFrom(rows, { lists: true })).toEqual({
      columns: [{ key: 'id', type: 'numeric' }, { key: 'to.name', title: 'name', group: ['to'] }, { key: 'to.at.zip', title: 'zip', group: ['to', 'at'] }, { key: 'more', type: 'json' }, { key: 'tags', type: 'json' }, { key: 'extra', type: 'checkbox' }],
      rows: 'lines',
    })
    expect(columnsFrom(rows).columns.map((c) => c.key)).toContain('lines')
    expect(columnsFrom(rows, { skip: 'more' }).columns.map((c) => c.key)).not.toContain('more')
  })
  it('reads text that holds JSON', () => {
    expect(columnsFrom([{ p: '{"a":1,"l":[{"b":2}]}' }], { lists: true })).toEqual({ columns: [{ key: 'p.a', title: 'a', group: ['p'], type: 'numeric' }], rows: 'p.l' })
  })
  it('keeps what a key cannot reach, and lists by id, in one cell', () => {
    const byId = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`k${i}`, i]))
    expect(columnsFrom([{ a: { 'x.y': 1 }, b: byId, c: {}, d: { __proto__: null, constructor: 1 } }]).columns).toEqual(['a', 'b', 'c', 'd'].map((key) => ({ key, type: 'json' })))
    const loop: Record<string, unknown> = {}
    loop.me = loop
    expect(columnsFrom([loop]).columns).toHaveLength(1)
  })
  it('leaves mixed values without a type, and arrays as they were', () => {
    expect(columnsFrom([{ a: 1 }, { a: 'x' }]).columns).toEqual([{ key: 'a' }])
    expect(columnsFrom([{ a: 1 }, { a: { b: 1 } }]).columns).toEqual([{ key: 'a', type: 'json' }])
    expect(columnsFrom([[1, 'x']]).columns).toEqual([{ key: 0 }, { key: 1 }])
    expect(columnsFrom([]).columns).toEqual([])
  })
})

it('reads and writes through text without changing its kind', () => {
  const given = { p: '{"a":{"b":1},"l":[{"c":2}]}' }
  const row = { ...given }
  expect([readCell(row, 'p.a.b'), readCell(row, 'p.l.0.c'), readCell(row, 'p.x.y')]).toEqual([1, 2, undefined])
  writeCell(row, 'p.l.0.c', 3)
  expect(row.p).toBe('{"a":{"b":1},"l":[{"c":3}]}')
  expect(readCell(given, 'p.l.0.c')).toBe(2)
})

it('turns lists into rows and back', () => {
  const back = (v: unknown) => { const l = listOf(v)!; return [l.rows, l.back(l.rows)] }
  expect(back([{ a: 1 }])).toEqual([[{ a: 1 }], [{ a: 1 }]])
  expect(back(['x', 2])).toEqual([[['x'], [2]], ['x', 2]])
  expect(back('[{"a":1}]')).toEqual([[{ a: 1 }], '[{"a":1}]'])
  expect(back({ a: 1 })).toEqual([[{ a: 1 }], { a: 1 }])
  expect([listOf(null), listOf('x'), listOf(3)]).toEqual([null, null, null])
})

it('type json', () => {
  const { parse, format, validate } = cellTypes.json
  expect([parse('{"a":1}', {}), parse('', {}), parse('{"a"', {}), parse('x', {})]).toEqual([{ a: 1 }, null, '{"a"', 'x'])
  expect([format(['a', 1], {}), format('{"a": 1}', {}), format(null, {})]).toEqual(['["a",1]', '{"a": 1}', ''])
  expect([validate('{"a"', {}), validate('{}', {}), validate({ a: 1 }, {}), validate('x', {})]).toEqual([false, true, true, true])
  expect([valueToText({ a: 1 }), valueToText([{ a: 1 }]), valueToText(['a', 'b'])]).toEqual(['{"a":1}', '[{"a":1}]', 'a, b'])
  expect(openJson('[1')).toBe('[1')
})
