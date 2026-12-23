'use client'

import { createElement, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { Grid } from './grid'
import type { GridOptions } from './types'

export interface DataGridProps extends GridOptions {
  className?: string
  style?: CSSProperties
}

/**
 * data は参照が変わったときだけ読み込み直す。
 * 編集のたびに新しい配列を渡すと選択と「元に戻す」の履歴が消えるので、onChange で差分を受け取る。
 */
export const DataGrid = forwardRef<Grid, DataGridProps>(function DataGrid({ className, style, ...options }, ref) {
  const host = useRef<HTMLDivElement>(null)
  const grid = useRef<Grid | null>(null)
  const applied = useRef<GridOptions>({})

  useLayoutEffect(() => {
    grid.current = new Grid(host.current!, options)
    applied.current = options
    return () => {
      grid.current?.destroy()
      grid.current = null
    }
    // 生成は最初の1回だけ。以降の変更は下の effect で反映する
  }, [])

  useEffect(() => {
    const prev = applied.current as Record<string, unknown>
    const next = options as Record<string, unknown>
    const changed: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(prev), ...Object.keys(next)])) if (prev[k] !== next[k]) changed[k] = next[k]
    applied.current = options
    if (Object.keys(changed).length) grid.current?.updateOptions(changed as GridOptions)
  })

  useImperativeHandle(ref, () => grid.current!, [])
  return createElement('div', { ref: host, className, style })
})
