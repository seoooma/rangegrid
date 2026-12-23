// パッケージ名を決めたら 1 度だけ使う: node scripts/rename.mjs <新しい名前>
// package.json と説明書の名前をまとめて置き換え、公開を止めている private を外す
import { readFile, writeFile } from 'node:fs/promises'

const name = process.argv[2]
if (!/^(@[a-z0-9-][a-z0-9-._]*\/)?[a-z0-9-][a-z0-9-._]*$/.test(name ?? '')) {
  console.error('使い方: node scripts/rename.mjs <npm のパッケージ名>')
  process.exit(1)
}
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const old = pkg.name
delete pkg.private
await writeFile('package.json', `${JSON.stringify({ ...pkg, name }, null, 2)}\n`)
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'))
lock.name = lock.packages[''].name = name
await writeFile('package-lock.json', `${JSON.stringify(lock, null, 2)}\n`)
for (const f of ['README.md', 'README.ja.md', 'API.md', 'CHANGELOG.md']) {
  await writeFile(f, (await readFile(f, 'utf8')).replaceAll(old, name))
}
console.log(`${old} を ${name} に変えました`)
