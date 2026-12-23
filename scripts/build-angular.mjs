// The Angular compiler needs a specific TypeScript version, so it runs from its own node_modules
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('../wrappers/angular/', import.meta.url))
// Install the parts for real, even when called from npm publish --dry-run
const env = { ...process.env, npm_config_dry_run: 'false' }
const run = (command) => execSync(command, { cwd, env, stdio: 'inherit' })
if (!existsSync(`${cwd}node_modules/@angular/compiler-cli`)) run('npm ci --no-audit --no-fund')
run('npx ngc -p tsconfig.json')
