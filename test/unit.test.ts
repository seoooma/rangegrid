import { describe, expect, it } from 'vitest'
import { Axis } from '../src/axis'
import { parseDate, parseNumber } from '../src/cellTypes'
import { parseTsv, toDelimited } from '../src/clipboard'
import { createFiller } from '../src/fill'
import { invert, RowModel, type Op } from '../src/rowModel'

describe('TSV', () => {
  it('reads the format of Excel', () => {
    expect(parseTsv('a\tb\r\nc\td\r\n')).toEqual([['a', 'b'], ['c', 'd']])
    expect(parseTsv('"1行目\n2行目"\tx\r\n')).toEqual([['1行目\n2行目', 'x']])
    expect(parseTsv('"a ""b"""')).toEqual([['a "b"']])
    expect(parseTsv('a\t\n\tb')).toEqual([['a', ''], ['', 'b']])
    expect(parseTsv('a\n\nb\n')).toEqual([['a'], [''], ['b']])
    expect(parseTsv('')).toEqual([['']])
  })
  it('treats an unclosed quote as plain text', () => {
    expect(parseTsv('"24インチ\t5"\tz')).toEqual([['24インチ\t5', 'z']])
    expect(parseTsv('"abc\tx\ny')).toEqual([['"abc', 'x'], ['y']])
    expect(parseTsv('"a"b\tc')).toEqual([['"a"b', 'c']])
  })
  it('reads back what it writes', () => {
    const rows = [['a\tb', 'c\nd', '"q"'], ['', 'x"y', '普通']]
    expect(parseTsv(toDelimited(rows))).toEqual(rows)
  })
})

describe('parsing values', () => {
  it.each([['1,234', 1234], ['１２３', 123], ['¥5,000', 5000], ['12.5%', 0.125], ['−3', -3], ['', null], ['abc', 'abc'], ['1e3', 1000]])('%s', (a, b) => {
    expect(parseNumber(a)).toBe(b)
  })
  it.each([['2026/1/5', '2026-01-05'], ['2026年12月3日', '2026-12-03'], ['20260105', '2026-01-05'], ['1/5', '2026-01-05'], ['2026/2/30', '2026/2/30'], ['', null]])('%s', (a, b) => {
    expect(parseDate(a, new Date(2026, 5, 1))).toBe(b)
  })
})

describe('autofill', () => {
  const down = (src: unknown[], n: number) => Array.from({ length: n }, (_, i) => createFiller(src)(i + 1))
  it('downward', () => {
    expect(down([1, 3], 3)).toEqual([5, 7, 9])
    expect(down([5], 2)).toEqual([5, 5])
    expect(down([0.1, 0.2], 2)).toEqual([0.3, 0.4])
    expect(down([1, 2, 9], 4)).toEqual([1, 2, 9, 1])
    expect(down(['商品08'], 3)).toEqual(['商品09', '商品10', '商品11'])
    expect(down(['2026-02-27'], 2)).toEqual(['2026-02-28', '2026-03-01'])
    expect(down(['11月'], 2)).toEqual(['12月', '1月'])
    expect(down(['金'], 2)).toEqual(['土', '日'])
    expect(down(['Fri'], 2)).toEqual(['Sat', 'Sun'])
    expect(down(['November'], 2)).toEqual(['December', 'January'])
    expect(down(['a', 'b'], 3)).toEqual(['a', 'b', 'a'])
    expect(down([null], 1)).toEqual([null])
  })
  it('upward', () => {
    const f = createFiller([10, 12])
    expect([f(-1), f(-2)]).toEqual([8, 6])
    const g = createFiller(['a', 'b'])
    expect([g(-1), g(-2), g(-3)]).toEqual(['b', 'a', 'b'])
  })
})

describe('Axis', () => {
  it('matches brute force, even with custom sizes', () => {
    const sizes = new Map([[2, 50], [7, 5], [30, 100]])
    const axis = new Axis(0, 20)
    axis.reset(40, sizes)
    let y = 0
    for (let i = 0; i < 40; i++) {
      expect(axis.offset(i)).toBe(y)
      expect(axis.indexAt(y)).toBe(i)
      y += sizes.get(i) ?? 20
      expect(axis.indexAt(y - 1)).toBe(i)
    }
    expect(axis.total).toBe(y)
  })
})

describe('RowModel', () => {
  it('undoing all random operations restores the original, even while sorted', () => {
    let seed = 7
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (const sorted of [false, true]) {
      const m = new RowModel()
      m.load(Array.from({ length: 30 }, (_, i) => ({ id: i })))
      if (sorted) m.view = m.rows.map((_, i) => i).filter((i) => i % 3).reverse()
      m.heights.set(4, 60)
      const before = JSON.stringify([m.rows, m.view, [...m.heights].sort()])
      const done: Op[] = []
      for (let k = 0; k < 200; k++) {
        const n = m.length
        let op: Op
        if (rnd(3) === 0 && n > 5) {
          const vis = [...new Set([rnd(n), rnd(n), rnd(n)])].sort((a, b) => a - b)
          op = { type: 'remove', items: vis.map((v) => ({ source: m.source(v), visual: v, row: m.row(v), height: m.heights.get(m.source(v)) })) }
        } else if (rnd(2)) {
          const v = rnd(n)
          op = { type: 'insert', items: [0, 1].map((i) => ({ source: m.source(v) + i, visual: v + i, row: { id: 1000 + k + i } })) }
        } else {
          const s = m.source(rnd(n))
          op = { type: 'set', source: s, key: 'id', from: (m.rows[s] as { id: number }).id, to: -k }
        }
        m.apply(op)
        done.push(op)
        if (m.view) expect(new Set(m.view).size).toBe(m.view.length)
      }
      for (const op of invert(done)) m.apply(op)
      expect(JSON.stringify([m.rows, m.view, [...m.heights].sort()])).toBe(before)
    }
  })
})
