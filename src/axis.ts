/**
 * Converts between the index of a row or column and its position on screen.
 * Only sizes that differ from the default are stored, so even 1,000,000 rows take no memory.
 */
export class Axis {
  private idx: number[] = []
  /** extra[i] = total difference from the default size made by the first i exceptions */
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

  /** Changes only some of the sizes */
  resize(changed: Map<number, number>): void {
    for (const [i, size] of changed) this.sizes.set(i, size)
    this.reset(this.count, this.sizes)
  }

  size(i: number): number {
    return this.sizes.get(i) ?? this.base
  }

  /** Start of item i. With i = count, the total length */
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

  /** Index of the item at px. Positions outside are clamped to the ends */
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
