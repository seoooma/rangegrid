import { Component, ElementRef, EventEmitter, Input, NgZone, Output, type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges } from '@angular/core'
import { Grid, type Change, type ChangeSource, type Column, type Filter, type GridOptions, type Key, type Range, type Row, type Sort } from './index.js'

/**
 * data、columns、options は参照が変わったときだけ反映する。
 * ここにないイベントは、options の onXxx か、(ready) で受け取った Grid の on で受け取る。
 */
@Component({ selector: 'range-grid', standalone: true, template: '', styles: ':host { display: block }' })
export class RangeGrid implements AfterViewInit, OnChanges, OnDestroy {
  @Input() data?: Row[]
  @Input() columns?: Column[]
  @Input() options: GridOptions = {}

  /** 表ができた。Grid のメソッドを呼ぶときに使う */
  @Output() readonly ready = new EventEmitter<Grid>()
  // change や select は、中の入力欄から届くブラウザのイベントと名前が重なる
  @Output() readonly gridChange = new EventEmitter<{ changes: Change[]; source: ChangeSource }>()
  @Output() readonly gridSelect = new EventEmitter<Range[]>()
  @Output() readonly gridSort = new EventEmitter<Sort[]>()
  @Output() readonly gridFilter = new EventEmitter<[Key, Filter][]>()

  /** 表ができるまでは null */
  grid: Grid | null = null

  constructor(private readonly host: ElementRef<HTMLElement>, private readonly zone: NgZone) {}

  private given(): GridOptions {
    return { ...this.options, ...(this.data && { data: this.data }), ...(this.columns && { columns: this.columns }) }
  }

  ngAfterViewInit(): void {
    // スクロールやマウスの動きのたびに、アプリ全体の変更検知が走らないようにする
    this.zone.runOutsideAngular(() => (this.grid = new Grid(this.host.nativeElement, this.given())))
    const grid = this.grid!
    const inZone = (fn: () => void) => this.zone.run(fn)
    grid.on('change', (changes, source) => inZone(() => this.gridChange.emit({ changes, source })))
    grid.on('select', (ranges) => this.gridSelect.observed && inZone(() => this.gridSelect.emit(ranges)))
    grid.on('sort', (sort) => inZone(() => this.gridSort.emit(sort)))
    grid.on('filter', (filters) => inZone(() => this.gridFilter.emit(filters)))
    // 描いている途中に親の値を変えると、変更検知が誤りとみなす
    queueMicrotask(() => this.grid && inZone(() => this.ready.emit(grid)))
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.grid) return
    const next: Record<string, unknown> = {}
    const now = this.given() as Record<string, unknown>
    if (changes['options']) {
      const before = (changes['options'].previousValue ?? {}) as Record<string, unknown>
      for (const k of new Set([...Object.keys(before), ...Object.keys(this.options)])) if (before[k] !== now[k]) next[k] = now[k]
    }
    if (changes['data']) next['data'] = this.data ?? this.options.data ?? []
    if (changes['columns']) next['columns'] = this.columns ?? this.options.columns
    if (Object.keys(next).length) this.zone.runOutsideAngular(() => this.grid!.updateOptions(next as GridOptions))
  }

  ngOnDestroy(): void {
    this.grid?.destroy()
    this.grid = null
  }
}
