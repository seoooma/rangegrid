export const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== 'object' || v === null) return false
  const proto: unknown = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/** Whether two settings have the same content. With loose, functions always count as equal */
export function same(a: unknown, b: unknown, loose = false): boolean {
  if (Object.is(a, b)) return true
  if (typeof a === 'function' && typeof b === 'function') return loose
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime()
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i], loose))
  if (!isPlain(a) || !isPlain(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && same(a[k], b[k], loose))
}

/**
 * Compares the props of two renders. Objects written inside a component are new on every render, and
 * applying them again would clear the selection, sorting and widths, so only real differences count.
 * swapped holds the ones where nothing but functions differ.
 */
export function diffOptions(prev: object, next: object): { changed: Record<string, unknown>; swapped: Record<string, unknown> } {
  const a = prev as Record<string, unknown>
  const b = next as Record<string, unknown>
  const changed: Record<string, unknown> = {}
  const swapped: Record<string, unknown> = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    // Rows can be many, and are documented to load again whenever the array is another one
    if (a[k] === b[k] || (k !== 'data' && same(a[k], b[k]))) continue
    if ((k === 'columns' || k === 'rowHeaders') && same(a[k], b[k], true)) swapped[k] = b[k]
    else changed[k] = b[k]
  }
  return { changed, swapped }
}
