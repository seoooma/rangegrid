import { describe, expect, it } from 'vitest'
import { cellTypes, valueToText } from '../src/cellTypes'
import { columnsFrom, listColumns, listOf, openJson } from '../src/json'
import { canWrite, readCell, writeCell } from '../src/rowModel'

describe('columns made from data', () => {
  it('spreads objects, and keeps lists in cells', () => {
    const rows = [{ id: 1, to: { name: 'a', at: { zip: '1' } }, lines: [{ x: 1 }], tags: ['t'] }, { id: 2, extra: true, to: null, lines: [] }]
    expect(columnsFrom(rows)).toEqual([
      { key: 'id', type: 'numeric' }, { key: 'to.name', title: 'name', group: 'to' }, { key: 'to.at.zip', title: 'zip', group: 'to.at' }, { key: 'lines', type: 'json' }, { key: 'tags', type: 'json' }, { key: 'extra', type: 'checkbox' },
    ])
    expect(columnsFrom(rows, ['lines']).map((c) => c.key)).not.toContain('lines')
  })
  it('reads text that holds JSON', () => {
    expect(columnsFrom([{ p: '{"a":1,"l":[{"b":2}]}' }], ['p.l'])).toEqual([{ key: 'p.a', title: 'a', group: 'p', type: 'numeric' }])
  })
  it('keeps a column for a list that the detail cannot show', () => {
    expect(columnsFrom([{ l: '[{"id":12345678901234567890}]' }, { l: [{ id: 1 }] }], ['l'])).toEqual([{ key: 'l', type: 'json' }])
    expect(columnsFrom([{ l: '[{"id":1' }], ['l'])).toEqual([{ key: 'l' }])
    expect(columnsFrom([{ l: [] }, { l: null }], ['l'])).toEqual([])
  })
  it('keeps what a key cannot reach, and lists by id, in one cell', () => {
    const byId = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`k${i}`, i]))
    expect(columnsFrom([{ a: { 'x.y': 1 }, b: byId, c: {}, d: { __proto__: null, constructor: 1 } }])).toEqual(['a', 'b', 'c', 'd'].map((key) => ({ key, type: 'json' })))
    const loop: Record<string, unknown> = {}
    loop.me = loop
    expect(columnsFrom([loop])).toHaveLength(1)
  })
  it('leaves mixed values without a type, and arrays as they were', () => {
    expect(columnsFrom([{ a: 1 }, { a: 'x' }])).toEqual([{ key: 'a' }])
    expect(columnsFrom([{ a: 1 }, { a: { b: 1 } }])).toEqual([{ key: 'a', type: 'json' }])
    expect(columnsFrom([[1, 'x']])).toEqual([{ key: 0 }, { key: 1 }])
    expect(columnsFrom([])).toEqual([])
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

it('leaves text alone if a number in it would lose digits', () => {
  const p = '{"id":12345678901234567890,"n":1}'
  const row = { p }
  expect([openJson(p), readCell(row, 'p.n'), cellTypes.json.parse(p, {}), cellTypes.json.validate(p, {})]).toEqual([p, undefined, p, true])
  expect([canWrite(row, 'p.n'), canWrite(row, 'p'), canWrite({ p: '{"n":1}' }, 'p.n'), canWrite({ p: null }, 'p.n'), canWrite({}, 'p.q.n')]).toEqual([false, true, true, true, true])
  writeCell(row, 'p.n', 2)
  expect(row.p).toBe(p)
  expect(columnsFrom([row])).toEqual([{ key: 'p' }])
  expect(openJson('{"id":1234567890123456,"x":0.30000000000000004,"s":"12345678901234567890"}')).toEqual({ id: 1234567890123456, x: 0.30000000000000004, s: '12345678901234567890' })
})

it('turns lists into rows and back', () => {
  const back = (v: unknown) => { const l = listOf(v)!; return [l.rows, l.back(l.rows)] }
  expect(back([{ a: 1 }])).toEqual([[{ a: 1 }], [{ a: 1 }]])
  expect(back(['x', 2])).toEqual([[['x'], [2]], ['x', 2]])
  expect(back('[{"a":1}]')).toEqual([[{ a: 1 }], '[{"a":1}]'])
  expect(back({ a: 1 })).toEqual([[{ a: 1 }], { a: 1 }])
  expect([listOf(null), listOf('x'), listOf(3)]).toEqual([null, null, null])
})

it('gives lists of arrays and plain values columns that keep their types', () => {
  const columns = (v: unknown) => listColumns(listOf(v), 'l')
  expect(columns([['a', 1], ['b', 2, true]])).toEqual([{ key: 0 }, { key: 1, type: 'numeric' }, { key: 2, type: 'checkbox' }])
  expect(columns([1, null, 2])).toEqual([{ key: 0, title: 'l', type: 'numeric' }])
  expect([columns([{ a: 1 }]), columns([]), columns(null)]).toEqual([undefined, undefined, undefined])
})

it('type json', () => {
  const { parse, format, validate } = cellTypes.json
  expect([parse('{"a":1}', {}), parse('', {}), parse('{"a"', {}), parse('x', {})]).toEqual([{ a: 1 }, null, '{"a"', 'x'])
  expect([format(['a', 1], {}), format('{"a": 1}', {}), format(null, {})]).toEqual(['a, 1', '{"a": 1}', ''])
  expect([validate('{"a"', {}), validate('{}', {}), validate({ a: 1 }, {}), validate('x', {})]).toEqual([false, true, true, true])
  expect([valueToText({ a: 1 }), valueToText([{ a: 1 }]), valueToText(['a', 'b'])]).toEqual(['{"a":1}', '[{"a":1}]', 'a, b'])
  expect(openJson('[1')).toBe('[1')
})
