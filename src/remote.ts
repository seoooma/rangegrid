import type { DataSource, RowsRequest, RowsResult } from './types'

const SETTLE = 60
const RETRIES = 3

/** Loads blocks of rows from the server, in order, as they are needed */
export class BlockLoader {
  private state = new Map<number, { abort: AbortController | null; ready: boolean; tries: number; again: number }>()
  private used: number[] = []
  private timer = 0
  private wanted: [number, number] = [0, -1]
  /** Generation. Results for old conditions that arrive after sorting and the like are not used */
  private age = 0
  readonly size: number

  constructor(
    private source: DataSource,
    private hooks: {
      query: () => Omit<RowsRequest, 'start' | 'end' | 'signal'>
      loaded: (start: number, result: RowsResult, first: boolean) => void
      /** Return false if the block cannot be released yet */
      drop: (start: number, end: number) => boolean
      failed: (start: number, end: number, error: unknown) => void
    },
  ) {
    this.size = source.blockSize ?? 100
  }

  get starting(): boolean {
    return ![...this.state.values()].some((s) => s.ready)
  }

  /** Rows from first to last are needed. Waits for scrolling to settle before loading */
  want(first: number, last: number, now = false): void {
    this.wanted = [Math.max(0, first), last]
    clearTimeout(this.timer)
    if (now) this.pull()
    else this.timer = setTimeout(() => this.pull(), SETTLE) as unknown as number
  }

  /** Waits until the whole range has arrived. Throws if it cannot be loaded */
  async ensure(first: number, last: number): Promise<void> {
    const jobs: Promise<void>[] = []
    for (let b = Math.floor(first / this.size); b <= Math.floor(last / this.size); b++) {
      if (!this.state.get(b)?.ready) jobs.push(this.fetch(b))
      // Do not send too many requests at once
      if (jobs.length >= 4) await Promise.all(jobs.splice(0))
    }
    await Promise.all(jobs)
  }

  private pull(): void {
    const [first, last] = this.wanted
    if (last < first) return
    // Also load one block before and after, where the user is likely to scroll next
    const from = Math.floor(first / this.size)
    const to = Math.floor(last / this.size)
    for (const [b, s] of this.state) {
      if (s.abort && (b < from - 1 || b > to + 1)) {
        s.abort.abort()
        this.state.delete(b)
      }
    }
    const near = [...Array.from({ length: to - from + 1 }, (_, i) => from + i), ...(this.starting ? [] : [to + 1, from - 1])]
    for (const b of near) if (b >= 0) this.fetch(b, true).catch(() => {})
  }

  private async fetch(b: number, background = false): Promise<void> {
    const old = this.state.get(b)
    if (old?.ready || (background && (old?.abort || (old && (old.tries > RETRIES || performance.now() < old.again))))) return
    const start = b * this.size
    const end = start + this.size
    old?.abort?.abort()
    const abort = new AbortController()
    const mine = { abort: abort as AbortController | null, ready: false, tries: (old?.tries ?? 0) + 1, again: 0 }
    const { age } = this
    this.state.set(b, mine)
    try {
      const result = await this.source.getRows({ start, end, ...this.hooks.query(), signal: abort.signal })
      if (age !== this.age || this.state.get(b) !== mine) return
      const first = this.starting
      mine.abort = null
      mine.ready = true
      this.used = [...this.used.filter((x) => x !== b), b]
      this.hooks.loaded(start, result, first)
      this.trim()
    } catch (e) {
      if (age !== this.age || this.state.get(b) !== mine) return
      mine.abort = null
      const wait = 1000 * 2 ** mine.tries
      mine.again = performance.now() + wait
      this.hooks.failed(start, end, e)
      if (background && mine.tries <= RETRIES) setTimeout(() => age === this.age && this.pull(), wait + 10)
      else if (!background) throw e
    }
  }

  /** When there are more blocks than the limit, releases those farthest from the current position */
  private trim(): void {
    const max = this.source.maxBlocks ?? 100
    if (this.used.length <= max) return
    const middle = (this.wanted[0] + this.wanted[1]) / 2 / this.size
    for (const b of [...this.used].sort((x, y) => Math.abs(y - middle) - Math.abs(x - middle))) {
      if (this.used.length <= max || Math.abs(b - middle) < 3) return
      if (!this.hooks.drop(b * this.size, (b + 1) * this.size)) continue
      this.used = this.used.filter((x) => x !== b)
      this.state.delete(b)
    }
  }

  isReady(row: number): boolean {
    return !!this.state.get(Math.floor(row / this.size))?.ready
  }

  /** Loads everything again, because the conditions changed */
  reset(first: number, last: number): void {
    this.stop()
    this.want(first, last, true)
  }

  stop(): void {
    this.age++
    clearTimeout(this.timer)
    for (const s of this.state.values()) s.abort?.abort()
    this.state.clear()
    this.used = []
  }
}
