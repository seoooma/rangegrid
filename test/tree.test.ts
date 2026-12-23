import { expect, test } from 'vitest'
import { arrangeTree, flattenTree } from '../src/tree'

const opts = { id: 'id', parent: 'up' }
const rows = [{ id: 'a', up: null }, { id: 'c', up: 'b' }, { id: 'b', up: 'a' }, { id: 'd', up: 'none' }]

test('親子の順に並べ、閉じた行の子を隠す', () => {
  expect(arrangeTree(rows, [0, 1, 2, 3], opts, new Set())).toEqual({ view: [0, 2, 1, 3], info: { level: [0, 2, 1, 0], branch: [true, false, true, false] } })
  expect(arrangeTree(rows, [0, 1, 2, 3], opts, new Set(['a'])).view).toEqual([0, 3])
})
test('絞り込みで残った子の親は一緒に出す', () => expect(arrangeTree(rows, [1], opts, new Set()).view).toEqual([0, 2, 1]))
test('循環しても失わず、止まらない', () => expect(arrangeTree([{ id: 1, up: 2 }, { id: 2, up: 1 }, { id: 3, up: 3 }], [0, 1, 2], opts, new Set()).view.sort()).toEqual([0, 1, 2]))
test('とても深い親子', () => expect(arrangeTree(Array.from({ length: 50000 }, (_, i) => ({ id: i, up: i ? i - 1 : null })), Array.from({ length: 50000 }, (_, i) => i), opts, new Set()).view.length).toBe(50000))
test('入れ子のデータを平らにする', () => {
  expect(flattenTree([{ name: 'x', kids: [{ name: 'y' }] }], 'kids')).toEqual([{ name: 'x', id: 'n1', parent: null }, { name: 'y', id: 'n2', parent: 'n1' }])
})
