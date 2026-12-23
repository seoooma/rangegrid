import { Component, ElementRef, EventEmitter, Input, NgZone, Output, type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges } from '@angular/core'
import { Grid, type Change, type ChangeSource, type Column, type Filter, type GridOptions, type Key, type Range, type Row, type Sort } from './index.js'

/**
 * data, columns and options are applied only when their reference changes.
 * For events not listed here, use onXxx in options, or on() of the Grid received from (ready).
 */
@Component({ selector: 'range-grid', standalone: true, template: '', styles: ':host { display: block }' })
export class RangeGrid implements AfterViewInit, OnChanges, OnDestroy {
  @Input() data?: Row[]
  @Input() columns?: Column[]
  @Input() options: GridOptions = {}

  /** The grid was created. Use it to call Grid methods */
  @Output() readonly ready = new EventEmitter<Grid>()
  // change and select have the same names as browser events that come from the input inside
  @Output() readonly gridChange = new EventEmitter<{ changes: Change[]; source: ChangeSource }>()
  @Output() readonly gridSelect = new EventEmitter<Range[]>()
  @Output() readonly gridSort = new EventEmitter<Sort[]>()
  @Output() readonly gridFilter = new EventEmitter<[Key, Filter][]>()

  /** null until the grid is created */
  grid: Grid | null = null

  constructor(private readonly host: ElementRef<HTMLElement>, private readonly zone: NgZone) {}

  private given(): GridOptions {
    return { ...this.options, ...(this.data && { data: this.data }), ...(this.columns && { columns: this.columns }) }
  }

  ngAfterViewInit(): void {
    // Keep scrolling and mouse moves from running change detection for the whole app
    this.zone.runOutsideAngular(() => (this.grid = new Grid(this.host.nativeElement, this.given())))
    const grid = this.grid!
    const inZone = (fn: () => void) => this.zone.run(fn)
    grid.on('change', (changes, source) => inZone(() => this.gridChange.emit({ changes, source })))
    grid.on('select', (ranges) => this.gridSelect.observed && inZone(() => this.gridSelect.emit(ranges)))
    grid.on('sort', (sort) => inZone(() => this.gridSort.emit(sort)))
    grid.on('filter', (filters) => inZone(() => this.gridFilter.emit(filters)))
    // Changing a value of the parent while rendering would be seen as an error by change detection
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
