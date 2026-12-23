import { afterEach, describe, expect, it, vi } from 'vitest'
import { cellTypes, parseNumber } from '../src/cellTypes'
import { en, languageOf, registerLocales } from '../src/labels'
import { locales } from '../src/locales'

describe('interface language', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('has the same entries in every language, with no empty text', () => {
    const shape = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? shape(v).map((x) => `${k}.${x}`) : [`${k}:${typeof v}`])).sort()
    for (const [tag, text] of Object.entries(locales)) {
      expect(shape(text), tag).toEqual(shape(en))
      expect(JSON.stringify(text), tag).not.toContain('""')
      expect([text.rowsOf('5', '3'), text.areaOf('2', '4'), text.more('7')].join(), tag).toMatch(/3.*5|5.*3/)
    }
  })
  it('picks the closest language, or English if there is none', () => {
    expect(languageOf('de', undefined).t.copy).toBe('Copy')
    registerLocales(locales)
    const copy = (tag: string) => languageOf(tag, undefined).t.copy
    expect(['ja-JP', 'de-AT', 'pt', 'zh', 'zh-HK', 'zh-Hant', 'ZH-cn', 'xx', 'not a tag'].map(copy)).toEqual(['コピー', 'Kopieren', 'Copiar', '复制', '複製', '複製', '复制', 'Copy', 'Copy'])
    expect(languageOf('de', { copy: 'X' }).t.copy).toBe('X')
  })
  it('auto uses the language of the page, or else that of the browser', () => {
    vi.stubGlobal('document', { documentElement: { lang: 'ja' } })
    vi.stubGlobal('navigator', { language: 'de-DE' })
    expect(languageOf('auto', undefined).tag).toBe('ja')
    vi.stubGlobal('document', { documentElement: { lang: '' } })
    expect(languageOf('auto', undefined).tag).toBe('de-DE')
  })
})
describe('number formats', () => {
  it.each([['1.234,5', 1234.5], ['1.234', 1234], ['1.234.567', 1234567], ['0.5', 0.5], ['1234.56', 1234.56], ['12,5 %', 0.125], ['1 234,5 €', 1234.5], ['-0,5', -0.5], ['1,2,3', '1,2,3'], ['', null]])('languages with , as the decimal separator: %s', (text, value) => expect(parseNumber(text, ',')).toBe(value))
  it.each([['$1,234.5', 1234.5], ['R$ 1,000', 1000], ['1’234.5', 1234.5], ['₩5,000', 5000], ['5,000원', 5000], ['¥1,200', 1200]])('languages with . as the decimal separator: %s', (text, value) => expect(parseNumber(text)).toBe(value))
  it('displays numbers in the style of the language', () => {
    const c = { type: 'numeric' as const, format: { style: 'currency', currency: 'EUR' } as const }
    expect(cellTypes.numeric.format(1234.5, c, 'de')).toMatch(/^1\.234,50\s€$/)
    expect(cellTypes.numeric.format(1234.5, c, 'en')).toBe('€1,234.50')
  })
})
