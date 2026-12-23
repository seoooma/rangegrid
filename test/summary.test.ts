import { expect, it } from 'vitest'
import { addDays } from '../src/calendar'
import { summarize } from '../src/summary'

it('totals use only numbers, and show no rounding errors', () => {
  const v = [0.1, 0.2, null, 'abc', '']
  expect(summarize('sum', v)).toBe(0.3)
  expect(summarize('avg', v)).toBe(0.15)
  expect(summarize('count', v)).toBe(3)
  expect(summarize('max', [])).toBe('')
  expect(summarize((x) => `${x.length}件`, v)).toBe('5件')
})
it('adding days crosses months', () => expect(addDays('2027-02-28', 1)).toBe('2027-03-01'))
