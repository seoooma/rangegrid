import type { Key, Row } from './types'

/** データにはなく、画面にだけ出す行。見え方の並びでは、-1 から始まる負の番号で指す */
export interface Extra {
  kind: 'group' | 'footer' | 'detail'
  /** 読み書きで行として扱うための、空の入れ物 */
  row: Row
  /** 開閉の鍵。上の段からの見出しをつないだもの */
  id: string
  level: number
  /** 見出しの文字 */
  text: string
  key?: Key
  open: boolean
  /** 含まれる行（元データの行番号）。明細では、開いた元の行だけ */
  members: number[]
  /** 計算済みの集計 */
  values: Map<Key, unknown>
}

export interface GroupJob {
  keys: Key[]
  /** 見出しの文字。同じ文字の行がまとまる */
  text: (source: number, key: Key) => string
  /** 並べ替えに使う、見出しか集計の比べ方。0 なら元の順のまま */
  compare: (a: Extra, b: Extra) => number
  closed: ReadonlySet<unknown>
  footer: boolean
}

export const groupId = (path: string[]): string => JSON.stringify(path)

/** 行を見出しごとにまとめて並べる。view の負の番号は extras の位置（-1 が先頭）を指す */
export function arrangeGroups(order: number[], { keys, text, compare, closed, footer }: GroupJob): { view: number[]; extras: Extra[]; flat: number[] } {
  const extras: Extra[] = []
  const view: number[] = []
  const flat: number[] = []
  const walk = (members: number[], level: number, path: string[], shown: boolean) => {
    if (level === keys.length) {
      for (const s of members) {
        flat.push(s)
        if (shown) view.push(s)
      }
      return
    }
    const key = keys[level]
    const parts = new Map<string, number[]>()
    for (const s of members) {
      const t = text(s, key)
      const list = parts.get(t)
      if (list) list.push(s)
      else parts.set(t, [s])
    }
    const groups = [...parts].map(([t, list]): Extra => {
      const id = groupId([...path, t])
      return { kind: 'group', row: {}, id, level, text: t, key, open: !closed.has(id), members: list, values: new Map() }
    }).sort(compare)
    for (const g of groups) {
      if (shown) {
        extras.push(g)
        view.push(-extras.length)
      }
      walk(g.members, level + 1, [...path, g.text], shown && g.open)
      if (shown && g.open && footer) {
        extras.push({ ...g, kind: 'footer', row: {}, values: g.values })
        view.push(-extras.length)
      }
    }
  }
  walk(order, 0, [], true)
  return { view, extras, flat }
}
