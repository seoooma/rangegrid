'use client'

import { createElement, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { Grid } from './grid'
import type { GridOptions } from './types'

export interface DataGridProps extends GridOptions {
  className?: string
  style?: CSSProperties
}

/**
 * data is loaded again only when its reference changes. Passing a new array on every edit would clear
 * the selection and undo history, so receive the changes with onChange instead.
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
    // Create the grid only once. The effects below apply later changes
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
