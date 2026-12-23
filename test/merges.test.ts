import { expect, it } from 'vitest'
import { cleanMerges, expand, shiftMergeColumns, shiftMerges, toHtmlTable } from '../src/merges'

const m = (top: number, left: number, bottom: number, right: number) => ({ top, left, bottom, right })
const items = (...rows: number[]) => rows.map((source) => ({ source, visual: source, row: [] }))

it('expands to merges that are touched one after another', () => {
  expect(expand(m(0, 0, 0, 1), [m(2, 3, 5, 3), m(0, 1, 2, 3)])).toEqual(m(0, 0, 5, 3))
})
it('shifts when rows are added or removed', () => {
  const a = [m(3, 0, 5, 1)]
  expect(shiftMerges(a, 'insert', items(3, 4))).toEqual([m(5, 0, 7, 1)])
  expect(shiftMerges(a, 'insert', items(4))).toEqual([m(3, 0, 6, 1)])
  expect(shiftMerges(a, 'insert', items(6))).toEqual(a)
  expect(shiftMerges(a, 'remove', items(0, 3, 9))).toEqual([m(2, 0, 3, 1)])
  expect(shiftMerges([m(3, 0, 4, 0)], 'remove', items(4))).toEqual([])
})
it('shifts when columns are added or removed', () => {
  const a = [m(0, 1, 3, 3)]
  expect(shiftMergeColumns(a, 'insert', [2])).toEqual([m(0, 1, 3, 4)])
  expect(shiftMergeColumns(a, 'remove', [0, 1])).toEqual([m(0, 0, 3, 1)])
})
it('drops invalid merges', () => {
  expect(cleanMerges([m(0, 0, 1, 1), m(1, 1, 2, 2), m(3, 0, 3, 0), m(0, 2, 0, 9)], 5, 4)).toEqual([m(0, 0, 1, 1)])
})
it('escapes values in HTML', () => {
  expect(toHtmlTable([['<b>', ''], ['x', 'y']], [m(0, 0, 0, 1)])).toBe('<table><tr><td rowspan="1" colspan="2">&lt;b&gt;</td></tr><tr><td>x</td><td>y</td></tr></table>')
})
