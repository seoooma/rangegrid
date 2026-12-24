'use client'

import { createElement, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { Grid } from './grid'
import { diffOptions } from './same'
import type { GridOptions } from './types'

export interface DataGridProps extends GridOptions {
  className?: string
  style?: CSSProperties
}

/**
 * data is loaded again only when its reference changes. Passing a new array on every edit would clear
 * the selection and undo history, so receive the changes with onChange instead.
 * Other props are compared by content, so columns can be written inside the component.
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
    const { changed, swapped } = diffOptions(applied.current, options)
    applied.current = options
    if (Object.keys(changed).length) grid.current?.updateOptions(changed as GridOptions)
    if (Object.keys(swapped).length) grid.current?.swapFunctions(swapped as GridOptions)
  })

  useImperativeHandle(ref, () => grid.current!, [])
  return createElement('div', { ref: host, className, style })
})
