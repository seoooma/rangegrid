import type { Row } from './types'

/** Reads a response with one JSON row per line (NDJSON) as it arrives */
export async function* readNdjson(source: Response | ReadableStream<Uint8Array>): AsyncGenerator<Row[]> {
  const body = source instanceof ReadableStream ? source : source.body
  if (!body) return
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  const parse = (lines: string[]) => lines.filter((l) => l.trim()).map((l) => JSON.parse(l) as Row)
  try {
    while (true) {
      const { done, value } = await reader.read()
      rest += done ? decoder.decode() : decoder.decode(value, { stream: true })
      const lines = rest.split('\n')
      rest = done ? '' : lines.pop()!
      const rows = parse(lines)
      if (rows.length) yield rows
      if (done) return
    }
  } finally {
    // Also stop receiving when the reader quits early
    await reader.cancel().catch(() => {})
  }
}
