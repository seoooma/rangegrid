import { expect, test } from 'vitest'
import { applyEdit, changedOptions, findColumns, findOptions, findSyntaxError, innerObject, pathAt, pathWhileTyping, removeProp, setProp, toCode, usedFields, valueText } from '../site/code.js'

const code = `const grid = new Grid(element, {
  data,
  fixedCols: 1, // keeps the number in view
  columns: [
    { key: 'id', width: 90 },
    {
      key: 'qty',
      type: 'numeric', // numbers only
      validator: (v) => v > 0 || 'Enter 1 or more',
    },
  ],
})
grid.select({ top: 0, left: 1 })`
const set = (text, name, value) => applyEdit(text, setProp(text, findOptions(text), name, value))
const remove = (text, name) => applyEdit(text, removeProp(text, findOptions(text), name))
const column = (text, i) => findColumns(text, findOptions(text))[i]

test('finds the options and columns in the code', () => {
  expect(findOptions(code).props.map((p) => p.name)).toEqual(['data', 'fixedCols', 'columns'])
  expect(valueText(code, column(code, 1), 'validator')).toBe(`(v) => v > 0 || 'Enter 1 or more'`)
  const apart = `const columns = [{ key: 'a' }, ...more]\nconst options = { columns, "data": [] }\nnew Grid(element, options)`
  expect(findOptions(apart).props.map((p) => p.name)).toEqual(['columns', 'data'])
  expect(findColumns(apart, findOptions(apart)).map((c) => c?.props.length ?? null)).toEqual([1, null])
  expect(findOptions('new Grid(element)')).toBe(null)
  expect(findOptions('')).toBe(null)
})
test('adds, replaces and removes a setting without touching the rest', () => {
  const added = set(code, 'statusBar', 'true')
  expect(added).toBe(code.replace('\n  ],\n})', '\n  ],\n  statusBar: true,\n})'))
  expect(remove(added, 'statusBar')).toBe(code)
  expect(set(code, 'fixedCols', '2')).toBe(code.replace('fixedCols: 1', 'fixedCols: 2'))
  expect(remove(code, 'fixedCols')).toBe(code.replace('  fixedCols: 1, // keeps the number in view\n', ''))
  expect(set(code, 'data', '[]')).toBe(code.replace('data,', 'data: [],'))
  expect(remove(code, 'none')).toBe(code)
})
test('adds a missing comma, and keeps comments', () => {
  expect(set('new Grid(a, {\n  data // rows\n})', 'search', 'false')).toBe('new Grid(a, {\n  data, // rows\n  search: false,\n})')
  expect(set('new Grid(a, {})', 'search', 'false')).toBe('new Grid(a, { search: false })')
  expect(set('new Grid(a, {\n})', 'search', 'false')).toContain('search: false')
  expect(findSyntaxError(set('new Grid(a, {\n  // nothing yet\n})', 'search', 'false'))).toBe(-1)
})
test('edits settings of a column on one line, and splits lines that get long', () => {
  const edit = (text, name, value) => applyEdit(text, setProp(text, column(text, 0), name, value))
  const one = edit(code, 'readOnly', 'true')
  expect(one).toContain(`    { key: 'id', width: 90, readOnly: true },\n`)
  expect(applyEdit(one, removeProp(one, column(one, 0), 'readOnly'))).toBe(code)
  expect(applyEdit(one, removeProp(one, column(one, 0), 'width'))).toContain(`{ key: 'id', readOnly: true },`)
  const long = edit(one, 'validator', `(v) => v === null || v.startsWith('A') || 'Start with A'`)
  expect(long).toContain(`    {\n      key: 'id',\n      width: 90,\n      readOnly: true,\n      validator: (v) => v === null || v.startsWith('A') || 'Start with A',\n    },\n`)
  expect(applyEdit(long, removeProp(long, column(long, 0), 'validator'))).not.toContain('Start with A')
})
test('every edit leaves code that can be read', () => {
  const shapes = ['new Grid(a, { data })', 'new Grid(a, { data, })', 'new Grid(a, {\n  data,\n  search: true })', 'new Grid(a, { data, // x\n})', 'new Grid(a, {\n  data, search: true,\n})', 'new Grid(a, { /* x */ })', 'new Grid(a, {\n  data,\n\n})']
  for (const text of shapes) {
    const next = set(text, 'cells', '() => ({\n  readOnly: true,\n})')
    expect([text, findSyntaxError(next), valueText(next, findOptions(next), 'cells')?.replace(/\s/g, '')]).toEqual([text, -1, '()=>({readOnly:true,})'])
    for (const name of ['data', 'search', 'cells']) {
      const less = remove(next, name)
      expect([text, name, findSyntaxError(less), findOptions(less).props.some((p) => p.name === name)]).toEqual([text, name, -1, false])
    }
  }
})
test('tells which settings changed', () => {
  expect(changedOptions(code, set(set(code, 'fixedCols', '2'), 'search', 'false')).sort()).toEqual(['fixedCols', 'search'])
  expect(changedOptions(code, code.replace('fixedCols: 1,', 'fixedCols:  1,'))).toEqual([])
  expect(changedOptions(code, code.replace('top: 0', 'top: 1'))).toBe(null)
  expect(changedOptions(code, set(code, 'data', '[]').replace('data: []', '...more'))).toBe(null)
})
test('finds syntax errors and the setting at a position', () => {
  expect(findSyntaxError(code)).toBe(-1)
  expect(findSyntaxError(code.replace('],\n})', '\n})'))).toBeGreaterThan(0)
  const at = (mark, text = code) => pathAt(text, text.indexOf(mark) + mark.length)
  expect(at('fixedCols')).toEqual({ path: [], inValue: false })
  expect(at('fixedCols: 1')).toEqual({ path: ['fixedCols'], inValue: true })
  expect(at(`type: 'num`)).toEqual({ path: ['columns', 'type'], inValue: true })
  expect(at('width')).toEqual({ path: ['columns'], inValue: false })
  expect(at('v > 0')).toBe(null)
  expect(at('top')).toBe(null)
})
test('writes values as code', () => {
  const value = { a: "it's", 'b-c': [1, null, true], d: { e: 'x\ny "z"' }, f: undefined }
  expect(toCode(value)).toBe(`{ a: 'it\\'s', 'b-c': [1, null, true], d: { e: 'x\\ny "z"' } }`)
  expect(new Function(`return ${toCode([value, value], '', true)}`)()).toEqual([value, value].map(({ f, ...x }) => x))
})
test('finds the place of a word that is being typed', () => {
  const at = (body, word) => { const text = `const grid = new Grid(element, {\n${body}\n})\ngrid.focus()`; const from = text.indexOf(word); return pathWhileTyping(text, from, from + word.length) }
  expect(at('  stri\n  data,', 'stri')).toEqual({ path: [], inValue: false })
  expect(at('  data,\n  stri', 'stri')).toEqual({ path: [], inValue: false })
  expect(at('  strix: 1,', 'stri')).toEqual({ path: [], inValue: false })
  expect(at(`  columns: [{ key: 'a', hea }, { key: 'b' }],`, 'hea')).toEqual({ path: ['columns'], inValue: false })
  expect(at(`  columns: [{ key: 'a', heatmap: { mi } }],`, 'mi')).toEqual({ path: ['columns', 'heatmap'], inValue: false })
  expect(at(`  theme: 'da'\n`, `'da`)).toEqual({ path: ['theme'], inValue: true })
  expect(at(`  theme: tr\n`, 'tr')).toEqual({ path: ['theme'], inValue: true })
  expect(at('  cells: (c) => { ret }', 'ret')).toBe(null)
})
test('reads parts of a setting, and the fields of a calculation', () => {
  const text = `const heat = { min: 0 }\nnew Grid(a, { heatmap: heat, bar: { max: 3 }, icons: 'arrows' })`
  expect(['heatmap', 'bar', 'icons', 'none'].map((n) => innerObject(text, findOptions(text), n)?.props.map((p) => p.name) ?? null)).toEqual([['min'], ['max'], null, null])
  expect(usedFields('(row) => row.a + (row.b ?? 1) * row.a')).toEqual(['a', 'b'])
  expect(usedFields('({ qty, price: p }) => qty * p')).toEqual(['qty', 'price'])
  expect(usedFields('(r) => [other.r.x, r?.y]')).toEqual(['y'])
  expect(usedFields('total')).toEqual([])
})
