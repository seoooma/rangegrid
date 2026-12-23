// Angular のコンパイラは TypeScript の版が決まっているので、別の node_modules で動かす
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('../wrappers/angular/', import.meta.url))
// npm publish --dry-run の中から呼ばれても、部品の取得は実際に行う
const env = { ...process.env, npm_config_dry_run: 'false' }
const run = (command) => execSync(command, { cwd, env, stdio: 'inherit' })
if (!existsSync(`${cwd}node_modules/@angular/compiler-cli`)) run('npm ci --no-audit --no-fund')
run('npx ngc -p tsconfig.json')
