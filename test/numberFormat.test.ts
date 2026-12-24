import { describe, expect, it } from 'vitest'
import { dateCode, formatCode, isDateCode, isGroupedCode, isPercentCode, markLanguage, numberCode, stepDecimals, toggleGrouping, toSerial } from '../src/numberFormat'

const show = (v: number | string, code: string, locale?: string) => formatCode(v, code, locale)?.text ?? null

describe('numbers', () => {
  it.each([
    [1234.5, '#,##0.00', '1,234.50'], [1234.5, '#,##0', '1,235'], [1234, '0', '1234'], [0.256, '0.0%', '25.6%'], [0.07, '0%', '7%'], [7, '000', '007'],
    [1.5, '0.##', '1.5'], [2, '0.##', '2'], [-1234, '"¥"#,##0', '-¥1,234'], [-5, '#,##0;(#,##0)', '(5)'], [0, '0;-0;"-"', '-'], [0, '0;-0', '0'],
    [1234567, '#,##0,', '1,235'], [1234567, '0.0,,"M"', '1.2M'], [1000001, '000-0000', '100-0001'], [12345, '000-0000', '001-2345'], [312345678, '(000) 000-0000', '(031) 234-5678'],
    [12345, '0.00E+00', '1.23E+04'], [0.00012, '0.0E+0', '1.2E-4'], [-0.2, '0', '0'], [-0.004, '0.00', '0.00'], [5, '0 "pcs"', '5 pcs'], [5, '0\\x', '5x'], [5, '_(0_)', ' 5 '],
    [5, '[>=10]"big";"small"', 'small'], [50, '[>=10]"big";"small"', 'big'], [1234.5, '[$€-407]#,##0.00', '€1,234.50'], [5, ';;;', ''], [1.005, '0.00', '1.01'],
  ])('%s as %s is %s', (v, code, text) => expect(show(v, code)).toBe(text))
  it('writes digits the way of the language', () => {
    expect(show(1234.5, '#,##0.00 "€"', 'de')).toBe('1.234,50 €')
    expect(show(1234.5, '#,##0.00', 'es')).toBe('1.234,50')
  })
  it('has no format of its own for General and fractions', () => {
    expect([show(5, 'General'), show(0.5, '# ?/?'), show(NaN, '0')]).toEqual([null, null, null])
  })
  it('gives colors', () => {
    expect(formatCode(-5, '#,##0;[Red]-#,##0')).toEqual({ text: '-5', color: 'var(--rg-poor)' })
    expect(formatCode(5, '#,##0;[Red]-#,##0')).toEqual({ text: '5' })
  })
  it('keeps text, or puts it in place of @', () => {
    expect([show('abc', '0.00'), show('abc', '@" 様"'), show('$&', '0;0;0;"["@"]"'), show('x', ';;;')]).toEqual(['abc', 'abc 様', '[$&]', ''])
  })
})

describe('dates', () => {
  const at = (s: string, code: string, locale?: string) => show(toSerial(s), code, locale)
  it.each([
    ['2026-01-05', 'yyyy/mm/dd', '2026/01/05'], ['2026-01-05', 'yy.m.d', '26.1.5'], ['2026-01-05', 'mmm d, yyyy', 'Jan 5, 2026'], ['2026-01-05', 'dddd, mmmm d', 'Monday, January 5'],
    ['2026-01-05', 'm/d(aaa)', '1/5(月)'], ['2026-01-05', 'yyyy"年"m"月"d"日"', '2026年1月5日'], ['2026-01-05', 'ggge"年"m"月"', '令和8年1月'], ['2019-05-01', 'ge', 'R1'],
    ['2026-01-05 15:04', 'h:mm AM/PM', '3:04 PM'], ['2026-01-05 00:30', 'h:mm AM/PM', '12:30 AM'], ['2026-01-05 09:07', 'yyyy/mm/dd hh:mm', '2026/01/05 09:07'],
    ['09:07:05', 'mm:ss', '07:05'], ['09:07', 'h"時"mm"分"', '9時07分'], ['2026-01-05', 'mm', '01'], ['23:59', 'hh:mm', '23:59'],
  ])('%s as %s is %s', (v, code, text) => expect(at(v, code)).toBe(text))
  it('counts hours past a day', () => expect(show(1.5, '[h]:mm')).toBe('36:00'))
  it('writes names in the language, or in the language given in the format', () => {
    expect([at('2026-01-05', 'd. mmmm yyyy', 'de'), at('2026-01-05', '[$-411]dddd', 'en'), at('2026-01-05 15:04', 'AM/PM h:mm', 'ko')]).toEqual(['5. Januar 2026', '月曜日', '오후 3:04'])
  })
  it('does not take text for dates', () => expect([toSerial('abc'), toSerial(''), toSerial('2026-01-05x')].every(Number.isNaN)).toBe(true))
  it('tells dates from numbers', () => {
    expect(['yyyy', '[h]:mm', 'aaa', '0.00', '#,##0 "days"', 'General', '[Red]0', 'mm:ss.0'].map(isDateCode)).toEqual([true, true, true, false, false, false, false, true])
    expect(['0%', '0"%"', '#,##0'].map(isPercentCode)).toEqual([true, false, false])
  })
})

describe('changing formats', () => {
  it('adds and removes decimals', () => {
    expect(['#,##0', '"¥"#,##0.00', '0%', '0.0;[Red]-0.0'].map((c) => stepDecimals(c, 1))).toEqual(['#,##0.0', '"¥"#,##0.000', '0.0%', '0.00;[Red]-0.00'])
    expect(['#,##0', '0.0%', '#,##0.##', '"v1.0 "0.0'].map((c) => stepDecimals(c, -1))).toEqual(['#,##0', '0%', '#,##0.0', '"v1.0 "0'])
  })
  it('adds and removes separators', () => {
    expect(['0', '0.00', '#,##0.0', '0%'].map(toggleGrouping)).toEqual(['#,##0', '#,##0.00', '0.0', '#,##0%'])
    expect(['0,', '#,##0'].map(isGroupedCode)).toEqual([false, true])
  })
})

describe('from Intl options', () => {
  it('turns number options into a format that shows the same', () => {
    for (const locale of ['en', 'ja', 'de', 'fr', 'pt-BR', 'zh-TW']) {
      for (const o of [{ style: 'currency', currency: 'EUR' }, { style: 'currency', currency: 'JPY' }, { style: 'percent', maximumFractionDigits: 1 }, { minimumFractionDigits: 2 }, { useGrouping: false }, { style: 'unit', unit: 'kilogram' }] as Intl.NumberFormatOptions[]) {
        const same = new Intl.NumberFormat(locale, { ...o, ...(o.useGrouping === undefined && { useGrouping: 'always' }) }).format(-12345.678).replace('￥', '¥')
        expect(show(-12345.678, numberCode(o, locale), locale)).toBe(same)
      }
    }
    expect([numberCode({ style: 'currency', currency: 'JPY' }, 'ja'), numberCode({}, 'en'), numberCode({}, 'en', true), numberCode({ style: 'percent', signDisplay: 'exceptZero' }, 'en')]).toEqual(['"¥"#,##0', '#,##0.###', '#,##0', '+#,##0%;-#,##0%;#,##0%'])
  })
  it('turns date options into a format that shows the same', () => {
    for (const locale of ['en', 'ja', 'de', 'fr', 'es', 'pt-BR', 'zh-CN', 'zh-TW', 'ko']) {
      for (const o of [{ dateStyle: 'short' }, { dateStyle: 'medium' }, { dateStyle: 'long' }, { dateStyle: 'full' }, { timeStyle: 'short' }, { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' }] as Intl.DateTimeFormatOptions[]) {
        const same = new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' }).format(new Date('2026-11-23T15:04:00Z')).replace(/\s/g, ' ')
        expect(`${locale} ${show(toSerial('2026-11-23 15:04'), dateCode(o, locale), locale)}`).toBe(`${locale} ${same}`)
      }
    }
  })
  it('marks the language of names for Excel', () => {
    expect([markLanguage('mmm d', 'ja-JP'), markLanguage('yyyy/m/d', 'ja'), markLanguage('[$-409]mmm', 'ja'), markLanguage('0.00', 'ja')]).toEqual(['[$-411]mmm d', 'yyyy/m/d', '[$-409]mmm', '0.00'])
  })
})
