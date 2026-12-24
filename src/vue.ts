import { defineComponent, h, onBeforeUnmount, onMounted, onUpdated, ref, toRaw, type DefineComponent } from 'vue'
import { Grid } from './grid'
import { diffOptions } from './same'
import type { GridOptions } from './types'

/** Turns fixed-cols into fixedCols, and read-only without a value into true. class and style go on the outer element */
function toOptions(attrs: Record<string, unknown>): GridOptions {
  const out: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'class' || name === 'style' || name === 'id') continue
    const key = name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
    // Arrays inside a ref are wrapped in a proxy, which is slow, so take out the raw value
    out[key] = value === '' && !TEXTS.has(key) ? true : toRaw(value)
  }
  return out as GridOptions
}
const TEXTS = new Set(['emptyText', 'ariaLabel'])

/**
 * data is loaded again only when its reference changes, and columns when their content does. Editing the array in place has no effect.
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
      const { changed, swapped } = diffOptions(applied, next)
      applied = next
      if (Object.keys(changed).length) grid?.updateOptions(changed as GridOptions)
      if (Object.keys(swapped).length) grid?.swapFunctions(swapped as GridOptions)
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
