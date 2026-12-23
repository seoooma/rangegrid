/** Reads tab-separated text in the format used by Excel and Google Sheets */

export function parseTsv(text: string): string[][] {
  const src = text.replace(/\r\n?/g, '\n')
  const rows: string[][] = []
  let row: string[] = []
  let i = 0
  while (i <= src.length) {
    let cell = ''
    const close = src[i] === '"' ? closingQuote(src, i) : -1
    if (close > 0) {
      cell = src.slice(i + 1, close).replace(/""/g, '"')
      i = close + 1
    } else {
      let end = i
      while (end < src.length && src[end] !== '\t' && src[end] !== '\n') end++
      cell = src.slice(i, end)
      i = end
    }
    row.push(cell)
    if (src[i] !== '\t') {
      rows.push(row)
      row = []
      if (i >= src.length) break
    }
    i++
  }
  // Excel は末尾に改行を1つ付けるので、その分の空行を捨てる
  const last = rows[rows.length - 1]
  if (rows.length > 1 && last.length === 1 && last[0] === '') rows.pop()
  return rows
}

/** 引用として正しく閉じている位置。閉じていなければ -1（ただの " で始まる文字列） */
function closingQuote(src: string, open: number): number {
  for (let i = open + 1; i < src.length; i++) {
    if (src[i] !== '"') continue
    if (src[i + 1] === '"') i++
    else return i + 1 >= src.length || src[i + 1] === '\t' || src[i + 1] === '\n' ? i : -1
  }
  return -1
}

export function toDelimited(rows: string[][], separator = '\t', eol = '\r\n'): string {
  const needsQuote = (s: string) => s.includes(separator) || /["\n\r]/.test(s)
  return rows.map((r) => r.map((s) => (needsQuote(s) ? `"${s.replace(/"/g, '""')}"` : s)).join(separator)).join(eol)
}
