import { expect, it } from 'vitest'
import { addDays } from '../src/calendar'
import { summarize } from '../src/summary'

it('集計は数値だけを対象にし、誤差を出さない', () => {
  const v = [0.1, 0.2, null, 'abc', '']
  expect(summarize('sum', v)).toBe(0.3)
  expect(summarize('avg', v)).toBe(0.15)
  expect(summarize('count', v)).toBe(3)
  expect(summarize('max', [])).toBe('')
  expect(summarize((x) => `${x.length}件`, v)).toBe('5件')
})
it('日付の加算は月をまたぐ', () => expect(addDays('2027-02-28', 1)).toBe('2027-03-01'))
