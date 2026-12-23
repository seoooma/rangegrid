/**
 * 行または列の「番号 ⇔ 画面上の位置」を変換する。
 * 既定サイズと異なるものだけを持つので、100万行でもメモリを使わない。
 */
export class Axis {
  private idx: number[] = []
  /** extra[i] = 先頭から i 個の例外による、既定サイズとの差の合計 */
  private extra: number[] = [0]
  private sizes = new Map<number, number>()

  constructor(public count: number, readonly base: number) {}

  reset(count: number, sizes: Map<number, number>): void {
    this.count = count
    this.sizes = sizes
    this.idx = [...sizes.keys()].filter((i) => i < count).sort((a, b) => a - b)
    this.extra = [0]
    for (const i of this.idx) this.extra.push(this.extra[this.extra.length - 1] + sizes.get(i)! - this.base)
  }

  /** 一部の大きさだけを変える */
  resize(changed: Map<number, number>): void {
    for (const [i, size] of changed) this.sizes.set(i, size)
    this.reset(this.count, this.sizes)
  }

  size(i: number): number {
    return this.sizes.get(i) ?? this.base
  }

  /** i 番目の開始位置。i = count なら全体の長さ */
  offset(i: number): number {
    let lo = 0
    let hi = this.idx.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (this.idx[mid] < i) lo = mid + 1
      else hi = mid
    }
    return i * this.base + this.extra[lo]
  }

  get total(): number {
    return this.offset(this.count)
  }

  /** 位置 px を含む番号。範囲外は端に丸める */
  indexAt(px: number): number {
    let lo = 0
    let hi = Math.max(0, this.count - 1)
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (this.offset(mid) <= px) lo = mid
      else hi = mid - 1
    }
    return lo
  }
}
