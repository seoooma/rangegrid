const encoder = new TextEncoder()
const decoder = new TextDecoder()

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})

function crc32(data: Uint8Array): number {
  let c = ~0
  for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8)
  return ~c >>> 0
}

type Bytes = Uint8Array<ArrayBuffer>

/** A file that uncompresses to more than this in total is treated as broken or malicious, and is not opened */
const MAX_UNZIPPED = 1_000_000_000

async function pump(data: Bytes, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Bytes> {
  const reader = new Blob([data]).stream().pipeThrough(stream).getReader()
  const parts: Bytes[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      await reader.cancel()
      throw new Error('The uncompressed file is too large')
    }
    parts.push(value as Bytes)
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

export async function zip(files: Record<string, string>, type: string): Promise<Blob> {
  const body: Bytes[] = []
  const index: Bytes[] = []
  let at = 0
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path)
    const raw = encoder.encode(text)
    const packed = await pump(raw, new CompressionStream('deflate-raw'))
    const common = new DataView(new ArrayBuffer(26))
    common.setUint16(0, 20, true)
    common.setUint16(2, 0x800, true) // The name is UTF-8
    common.setUint16(4, 8, true)
    common.setUint32(6, 0x210000, true) // 1980-01-01, so that the same content always gives the same file
    common.setUint32(10, crc32(raw), true)
    common.setUint32(14, packed.length, true)
    common.setUint32(18, raw.length, true)
    common.setUint16(22, name.length, true)
    const shared = new Uint8Array(common.buffer)
    body.push(Uint8Array.of(0x50, 0x4b, 3, 4), shared, name, packed)
    const tail = new DataView(new ArrayBuffer(14))
    tail.setUint32(10, at, true)
    index.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), shared, new Uint8Array(tail.buffer), name)
    at += 30 + name.length + packed.length
  }
  const size = index.reduce((n, b) => n + b.length, 0)
  const count = Object.keys(files).length
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, count, true)
  end.setUint16(10, count, true)
  end.setUint32(12, size, true)
  end.setUint32(16, at, true)
  return new Blob([...body, ...index, new Uint8Array(end.buffer)], { type })
}

/** Uncompresses only the files that are needed, when they are read */
export function unzip(data: Bytes): { names: string[]; text: (path: string) => Promise<string | null> } {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  let end = data.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('Cannot read this as an Excel file (.xlsx)')
  const files = new Map<string, { method: number; packed: number; offset: number }>()
  let p = view.getUint32(end + 16, true)
  for (let i = view.getUint16(end + 10, true); i > 0 && view.getUint32(p, true) === 0x02014b50; i--) {
    const [name, extra, comment] = [28, 30, 32].map((o) => view.getUint16(p + o, true))
    files.set(decoder.decode(data.subarray(p + 46, p + 46 + name)), { method: view.getUint16(p + 10, true), packed: view.getUint32(p + 20, true), offset: view.getUint32(p + 42, true) })
    p += 46 + name + extra + comment
  }
  let left = MAX_UNZIPPED
  return {
    names: [...files.keys()],
    text: async (path) => {
      const f = files.get(path)
      if (!f) return null
      const start = f.offset + 30 + view.getUint16(f.offset + 26, true) + view.getUint16(f.offset + 28, true)
      const packed = data.slice(start, start + f.packed)
      const raw = f.method === 0 ? packed : await pump(packed, new DecompressionStream('deflate-raw'), left)
      left -= raw.length
      return decoder.decode(raw)
    },
  }
}
