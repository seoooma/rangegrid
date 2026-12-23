import { defineComponent, h, onBeforeUnmount, onMounted, onUpdated, ref, toRaw, type DefineComponent } from 'vue'
import { Grid } from './grid'
import type { GridOptions } from './types'

/** fixed-cols は fixedCols に、値のない read-only は true にする。class と style は外枠に付ける */
function toOptions(attrs: Record<string, unknown>): GridOptions {
  const out: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'class' || name === 'style' || name === 'id') continue
    const key = name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
    // ref の中の配列は見張り役に包まれていて遅いので、中身を取り出す
    out[key] = value === '' && !TEXTS.has(key) ? true : toRaw(value)
  }
  return out as GridOptions
}
const TEXTS = new Set(['emptyText', 'ariaLabel'])

/**
 * data and columns are loaded again only when their reference changes. Editing the array in place has no effect.
 * Listen to events as @change. Call Grid methods on the grid property of the component ref.
 */
const component = defineComponent({
  name: 'DataGrid',
  inheritAttrs: false,
  setup(_, { attrs, expose }) {
    const host = ref<HTMLElement>()
    let grid: Grid | null = null
    let applied: Record<string, unknown> = {}
    onMounted(() => {
      applied = toOptions(attrs) as Record<string, unknown>
      grid = new Grid(host.value!, applied as GridOptions)
    })
    onUpdated(() => {
      const next = toOptions(attrs) as Record<string, unknown>
      const changed: Record<string, unknown> = {}
      for (const k of new Set([...Object.keys(applied), ...Object.keys(next)])) if (applied[k] !== next[k]) changed[k] = next[k]
      applied = next
      if (Object.keys(changed).length) grid?.updateOptions(changed as GridOptions)
    })
    onBeforeUnmount(() => {
      grid?.destroy()
      grid = null
    })
    expose({
      get grid() {
        return grid
      },
    })
    return () => h('div', { ref: host, id: attrs.id, class: attrs.class, style: attrs.style as string }, [])
  },
})

export const DataGrid = component as unknown as DefineComponent<GridOptions, { readonly grid: Grid | null }>
