import { describe, expect, it } from 'vitest'
import { parseNumbers } from '../src/cellTypes'
import { barScale, barSpan, heatColor, heatRate, heatScale, iconLevel, inkOn, linePath } from '../src/visuals'

describe('アイコン', () => {
  it('名前だけなら 0 を境に分ける', () => {
    expect([3, 0, -0, -1].map((v) => iconLevel(v, { set: 'arrows' }))).toEqual([2, 1, 1, 0])
  })
  it('limits は、その値を含めて上の段に入れる', () => {
    const o = { set: 'lights' as const, limits: [0.5, 0.8] as [number, number] }
    expect([0.8, 0.79, 0.5, 0.49].map((v) => iconLevel(v, o))).toEqual([2, 1, 1, 0])
    expect([0.8, 0.5, 0.49].map((v) => iconLevel(v, { ...o, reverse: true }))).toEqual([0, 1, 2])
  })
})

describe('棒', () => {
  it('両端は 0 を含み、数でない値を除いて決める', () => {
    expect(barScale({}, () => [3, 8, 'x', null, NaN])).toEqual([0, 8])
    expect(barScale({}, () => [-3, -8])).toEqual([-8, 0])
    expect(barScale({ max: 100 }, () => [-5, 8])).toEqual([-5, 100])
  })
  it('0 から値まで伸び、範囲を越えた分は切る', () => {
    expect(barSpan(5, [-10, 10])).toEqual({ from: 0.5, size: 0.25, zero: 0.5 })
    expect(barSpan(-20, [-10, 10])).toEqual({ from: 0, size: 0.5, zero: 0.5 })
    expect(barSpan(75, [50, 100])).toEqual({ from: 0, size: 0.5, zero: 0 })
    expect(barSpan(0, [0, 0]).size).toBe(0)
  })
})

describe('折れ線', () => {
  it('null で線を切り、同じ値だけなら中央に引く', () => {
    expect(linePath([0, 10, null, 5])).toBe('M0 100h0L33.33 0M100 50h0')
    expect(linePath([4, 4])).toBe('M0 50h0L100 50')
    expect(linePath([7])).toBe('M50 50h0')
    expect(linePath([-5, 50], { min: 0, max: 10 })).toBe('M0 100h0L100 0')
    expect(linePath([null])).toBe('')
  })
  it.each([['3, 5,4', [3, 5, 4]], ['1.5、,２', [1.5, null, 2]], ['7', [7]], ['', null], ['3, x', '3, x']])('%s を読む', (a, b) => {
    expect(parseNumbers(a)).toEqual(b)
  })
})

describe('ヒートマップ', () => {
  it('両端は列の最小と最大、中はその真ん中。0 は含めない', () => {
    expect(heatScale({}, () => [30, 50, 'x', null, NaN])).toEqual([30, 40, 50])
    expect(heatScale({ min: 0 }, () => [30, 50])).toEqual([0, 25, 50])
    expect(heatScale({ mid: 0, max: 9 }, () => [-3, 50])).toEqual([-3, 0, 9])
  })
  it('中の値を境に、両側を別々に割り振り、範囲を越えた分は端の色にする', () => {
    expect([-10, -5, 0, 50, 100, 999, -99].map((v) => heatRate(v, [-10, 0, 100]))).toEqual([0, 0.25, 0.5, 0.75, 1, 1, 0])
    // 全部同じ値、中の値が範囲の外
    expect(heatRate(7, [7, 7, 7])).toBe(0.5)
    expect([5, 10].map((v) => heatRate(v, [5, 0, 10]))).toEqual([0.75, 1])
  })
  it('色を混ぜ、読みやすい文字色を選ぶ', () => {
    expect(heatColor([[255, 255, 255], [255, 0, 0]], 0.5)).toEqual([255, 128, 128])
    expect(heatColor([[0, 0, 0], [100, 100, 100], [200, 0, 0]], 0.75)).toEqual([150, 50, 50])
    expect([inkOn([255, 235, 132]), inkOn([20, 40, 120])]).toEqual(['#1b1e24', '#fff'])
  })
})
