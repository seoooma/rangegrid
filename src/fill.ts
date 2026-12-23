import { formatIsoDate, isIsoDate } from './cellTypes'

const DAY = 86_400_000
const CYCLES = [
  ['日', '月', '火', '水', '木', '金', '土'],
  ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'],
  Array.from({ length: 12 }, (_, i) => `${i + 1}月`),
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
]

/**
 * Makes the values that continue an autofill.
 * step starts at 1, positive going down or right and negative going up or left.
 */
export function createFiller(source: unknown[], series = true): (step: number) => unknown {
  const n = source.length
  const mod = (i: number, m: number) => ((i % m) + m) % m
  const repeat = (step: number) => source[mod(step > 0 ? step - 1 : step, n)]
  if (!series || n === 0) return repeat

  const extend = (nums: number[], defaultStep: number | null, make: (v: number) => unknown) => {
    const d = n === 1 ? defaultStep : nums[1] - nums[0]
    if (d === null) return repeat
    const even = nums.every((v, i) => i === 0 || Math.abs(v - nums[i - 1] - d) <= Math.abs(d) * 1e-9)
    if (!even) return repeat
    return (step: number) => make(step > 0 ? nums[n - 1] + d * step : nums[0] + d * step)
  }

  if (source.every((v) => typeof v === 'number')) {
    return extend(source as number[], null, (v) => Number(v.toPrecision(12)))
  }
  const text = source.filter((v) => typeof v === 'string')
  if (text.length < n) return repeat

  for (const cycle of CYCLES) {
    if (text.every((s) => cycle.includes(s))) {
      return extend(text.map((s) => cycle.indexOf(s)), 1, (v) => cycle[mod(v, cycle.length)])
    }
  }
  if (text.every((s) => isIsoDate(s))) {
    return extend(text.map((s) => Date.parse(s) / DAY), 1, (v) => formatIsoDate(new Date(v * DAY)))
  }
  const parts = text.map((s) => /^(\D*)(\d{1,15})(\D*)$/.exec(s))
  const head = parts[0]
  if (head && (head[1] || head[3]) && parts.every((p) => p && p[1] === head[1] && p[3] === head[3])) {
    const width = head[2].startsWith('0') ? head[2].length : 0
    return extend(parts.map((p) => Number(p![2])), 1, (v) => head[1] + String(Math.abs(v)).padStart(width, '0') + head[3])
  }
  return repeat
}
