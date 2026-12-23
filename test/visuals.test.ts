import { describe, expect, it } from 'vitest'
import { parseNumbers } from '../src/cellTypes'
import { barScale, barSpan, heatColor, heatRate, heatScale, iconLevel, inkOn, linePath } from '../src/visuals'

describe('icons', () => {
  it('splits at 0 with just a name', () => {
    expect([3, 0, -0, -1].map((v) => iconLevel(v, { set: 'arrows' }))).toEqual([2, 1, 1, 0])
  })
  it('puts a value equal to a limit in the higher level', () => {
    const o = { set: 'lights' as const, limits: [0.5, 0.8] as [number, number] }
    expect([0.8, 0.79, 0.5, 0.49].map((v) => iconLevel(v, o))).toEqual([2, 1, 1, 0])
    expect([0.8, 0.5, 0.49].map((v) => iconLevel(v, { ...o, reverse: true }))).toEqual([0, 1, 2])
  })
})

describe('bars', () => {
  it('finds the ends including 0, leaving out values that are not numbers', () => {
    expect(barScale({}, () => [3, 8, 'x', null, NaN])).toEqual([0, 8])
    expect(barScale({}, () => [-3, -8])).toEqual([-8, 0])
    expect(barScale({ max: 100 }, () => [-5, 8])).toEqual([-5, 100])
  })
  it('extends from 0 to the value, cut off outside the range', () => {
    expect(barSpan(5, [-10, 10])).toEqual({ from: 0.5, size: 0.25, zero: 0.5 })
    expect(barSpan(-20, [-10, 10])).toEqual({ from: 0, size: 0.5, zero: 0.5 })
    expect(barSpan(75, [50, 100])).toEqual({ from: 0, size: 0.5, zero: 0 })
    expect(barSpan(0, [0, 0]).size).toBe(0)
  })
})

describe('sparklines', () => {
  it('breaks the line at null, and draws equal values in the middle', () => {
    expect(linePath([0, 10, null, 5])).toBe('M0 100h0L33.33 0M100 50h0')
    expect(linePath([4, 4])).toBe('M0 50h0L100 50')
    expect(linePath([7])).toBe('M50 50h0')
    expect(linePath([-5, 50], { min: 0, max: 10 })).toBe('M0 100h0L100 0')
    expect(linePath([null])).toBe('')
  })
  it.each([['3, 5,4', [3, 5, 4]], ['1.5、,２', [1.5, null, 2]], ['7', [7]], ['', null], ['3, x', '3, x']])('reads %s', (a, b) => {
    expect(parseNumbers(a)).toEqual(b)
  })
})

describe('heatmaps', () => {
  it('uses the smallest and largest values as ends and halfway as the middle, without adding 0', () => {
    expect(heatScale({}, () => [30, 50, 'x', null, NaN])).toEqual([30, 40, 50])
    expect(heatScale({ min: 0 }, () => [30, 50])).toEqual([0, 25, 50])
    expect(heatScale({ mid: 0, max: 9 }, () => [-3, 50])).toEqual([-3, 0, 9])
  })
  it('scales each side of the middle separately, with the end colors outside the range', () => {
    expect([-10, -5, 0, 50, 100, 999, -99].map((v) => heatRate(v, [-10, 0, 100]))).toEqual([0, 0.25, 0.5, 0.75, 1, 1, 0])
    // All values equal, and a middle outside the range
    expect(heatRate(7, [7, 7, 7])).toBe(0.5)
    expect([5, 10].map((v) => heatRate(v, [5, 0, 10]))).toEqual([0.75, 1])
  })
  it('mixes colors and picks a readable text color', () => {
    expect(heatColor([[255, 255, 255], [255, 0, 0]], 0.5)).toEqual([255, 128, 128])
    expect(heatColor([[0, 0, 0], [100, 100, 100], [200, 0, 0]], 0.75)).toEqual([150, 50, 50])
    expect([inkOn([255, 235, 132]), inkOn([20, 40, 120])]).toEqual(['#1b1e24', '#fff'])
  })
})
