// Adds file extensions to relative imports in the type definitions, so that projects with moduleResolution node16 / nodenext can read them
import { readdir, readFile, writeFile } from 'node:fs/promises'

for (const f of await readdir('dist')) {
  if (!f.endsWith('.d.ts')) continue
  const text = await readFile(`dist/${f}`, 'utf8')
  await writeFile(`dist/${f}`, text.replace(/((?:from|import)\s*\(?\s*['"])(\.\/[\w-]+)(['"])/g, '$1$2.js$3'))
}
