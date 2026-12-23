// 型定義の相対 import に拡張子を付ける。moduleResolution が node16 / nodenext の利用者でも型が読めるようにする
import { readdir, readFile, writeFile } from 'node:fs/promises'

for (const f of await readdir('dist')) {
  if (!f.endsWith('.d.ts')) continue
  const text = await readFile(`dist/${f}`, 'utf8')
  await writeFile(`dist/${f}`, text.replace(/((?:from|import)\s*\(?\s*['"])(\.\/[\w-]+)(['"])/g, '$1$2.js$3'))
}
