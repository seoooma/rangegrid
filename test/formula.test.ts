import { describe, expect, test } from 'vitest'
import { FormulaEngine, mapSpan, rewriteRefs, shiftFormula } from '../src/formula'

const sheet = (rows: unknown[][]) => {
  const e = new FormulaEngine({ get rowCount() { return rows.length }, colCount: Math.max(...rows.map((r) => r.length)), raw: (r, c) => rows[r][c] })
  return e
}
const T = [['りんご', 3, 100, '2026-01-30'], ['みかん', 4, 50, '2026-02-15'], ['りんご', 5, 120, null], [null, null, null, null]]
const calc = (f: string) => sheet([...T.map((r) => [...r, null]), [f, null, null, null, null]]).value(4, 0)

describe('formulas', () => {
  test.each([
    ['=1+2*3', 7], ['=(1+2)*3', 9], ['=-2^2', 4], ['=2^3^2', 64], ['=10%', 0.1], ['=0.1+0.2', 0.3], ['="a"&1&TRUE', 'a1TRUE'], ['="a""b"', 'a"b'], ['=1<2', true], ['="A"="a"', true], ['=1/0', '#DIV/0!'], ['=1+', '#ERROR!'], ['=foo(1)', '#NAME?'], ['="x"*2', '#VALUE!'],
    ['=B1*C1', 300], ['=b2', 4], ['=SUM(B1:B4)', 12], ['=SUM(B:B)', 12], ['=SUM(B1:C2,10)', 167], ['=AVERAGE(B1:B4)', 4], ['=COUNT(A1:C4)', 6], ['=COUNTA(A1:A4)', 3], ['=COUNTBLANK(A1:A4)', 1], ['=MAX(D1:D4)', '2026-02-15'], ['=MIN(B1:B3)', 3], ['=MEDIAN(B1:B3)', 4],
    ['=COUNTIF(A1:A4,"りんご")', 2], ['=COUNTIF(B1:B4,">=4")', 2], ['=COUNTIF(A1:A4,"*ん*")', 3], ['=COUNTIF(D1:D4,">2026-02-01")', 1], ['=SUMIF(A1:A4,"りんご",C1:C4)', 220], ['=SUMIFS(C1:C4,A1:A4,"りんご",B1:B4,"<4")', 100], ['=SUMPRODUCT(B1:B4,C1:C4)', 1100], ['=AVERAGEIF(B1:B4,">100")', '#DIV/0!'],
    ['=IF(B1>2,"多","少")', '多'], ['=IF(FALSE,1/0,5)', 5], ['=IFERROR(1/0,"-")', '-'], ['=IFS(B1>5,1,B1>2,2)', 2], ['=AND(1,TRUE)', true], ['=SWITCH(2,1,"a",2,"b","c")', 'b'], ['=ISBLANK(A4)', true], ['=A4', 0],
    ['=ROUND(1.005,2)', 1.01], ['=ROUND(-2.5,0)', -3], ['=ROUND(1234,-2)', 1200], ['=ROUNDDOWN(1.99,1)', 1.9], ['=ROUNDUP(1.01,1)', 1.1], ['=INT(-1.5)', -2], ['=MOD(-3,5)', 2], ['=CEILING(12,5)', 15], ['=SQRT(-1)', '#NUM!'],
    ['=LEFT("東京都",2)', '東京'], ['=MID("abcdef",2,3)', 'bcd'], ['=RIGHT("abc",2)', 'bc'], ['=LEN("あい")', 2], ['=SUBSTITUTE("a-b-c","-","/")', 'a/b/c'], ['=TEXTJOIN(",",TRUE,A1:A4)', 'りんご,みかん,りんご'], ['=FIND("b","abc")', 2], ['=TEXT(1234.5,"#,##0.00")', '1,234.50'], ['=TEXT(0.256,"0.0%")', '25.6%'], ['=TEXT(D1,"yyyy/mm/dd(aaa)")', '2026/01/30(金)'], ['=TEXT("2026-01-05 09:07","m/d h:mm")', '1/5 9:07'],
    ['=D1+7', '2026-02-06'], ['=D2-D1', 16], ['=YEAR(D1)', 2026], ['=EDATE("2026-01-31",1)', '2026-02-28'], ['=EOMONTH(D1,0)', '2026-01-31'], ['=DATE(2026,13,1)', '2027-01-01'], ['=WEEKDAY("2026-12-23")', 4], ['=DATEDIF("2024-02-29","2026-02-28","Y")', 1], ['=NETWORKDAYS("2026-12-21","2026-12-27")', 5],
    ['=VLOOKUP("みかん",A1:C4,3,FALSE)', 50], ['=VLOOKUP("なし",A1:C4,3,FALSE)', '#N/A'], ['=XLOOKUP("みかん",A1:A4,B1:B4)', 4], ['=XLOOKUP("x",A1:A4,B1:B4,"なし")', 'なし'], ['=INDEX(A1:C4,2,3)', 50], ['=MATCH(4,B1:B4,0)', 2], ['=MATCH(4.5,B1:B3)', 2], ['=ROW()', 5], ['=COLUMN(C1)', 3], ['=ROWS(A1:A4)', 4],
    ['=Z1', '#REF!'], ['=A99', '#REF!'], ['=A5', '#CYCLE!'], ['=IFERROR(A5,1)', 1], ['=SUM(A:A)', '#CYCLE!'], ['=constructor(1)', '#NAME?'], ['=LOG10(100)', 2],
  ])('%s', (f, want) => expect(calc(f)).toEqual(want))

  test('calculates long chains and finds cycles', () => {
    const rows: unknown[][] = Array.from({ length: 20000 }, (_, i) => [i ? `=A${i}+1` : 1])
    const e = sheet(rows)
    expect(e.value(19999, 0)).toBe(20000)
    rows[0][0] = '=A20000'
    e.clear()
    expect(e.value(19999, 0)).toBe('#CYCLE!')
  })
  test('shifts references', () => {
    expect(shiftFormula('=A1+$B$2+SUM(C3:$D4)&"A1"', 1, 2)).toBe('=C2+$B$2+SUM(E4:$D5)&"A1"'.replace('E4:$D5', '$D4:E5'))
    expect(shiftFormula('=A1', -1, 0)).toBe('=#REF!')
    expect(shiftFormula('=LOG10(A1)', 1, 0)).toBe('=LOG10(A2)')
    expect(shiftFormula('=SUM(B:B)', 1, 1)).toBe('=SUM(C:C)')
  })
  test('shrinks when rows are removed, and becomes #REF! when nothing is left', () => {
    const gone = (i: number) => (i === 1 ? -1 : i > 1 ? i - 1 : i)
    const move = (f: string) => rewriteRefs(f, (r) => { const y = mapSpan(r.top, r.bottom, gone); return y && { ...r, top: y[0], bottom: y[1] } })
    expect(move('=SUM(A1:A5)+A2+A3')).toBe('=SUM(A1:A4)+#REF!+A2')
    expect(move('=SUM(A2:A3)')).toBe('=SUM(A2:A2)')
  })
})
