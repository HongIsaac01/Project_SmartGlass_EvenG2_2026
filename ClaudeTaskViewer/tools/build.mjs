// Shared by beta.mjs and register.mjs: settings -> app.local.json -> build -> .ehpk.
// Every evenhub call must pass --package-id: without it the CLI reads the template app.json (com.example...).
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { needsSetup, setup } from './setup.mjs'

export const run = cmd => { console.log(`\n$ ${cmd}`); execSync(cmd, { stdio: 'inherit' }) }
const placeholder = /YOUR-|yourname|example\.com|com\.example\./
export const FILE = 'claude-task-viewer.ehpk'
const ENV = new URL('../.env', import.meta.url)

// Sets KEY=value in ClaudeTaskViewer/.env, keeping the other lines.
export function setEnv(key, value) {
  const lines = existsSync(ENV) ? readFileSync(ENV, 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith(`${key}=`)) : []
  writeFileSync(ENV, [...lines, `${key}=${value}`].join('\n') + '\n')
  process.env[key] = value
}

export async function buildPackage() {
  if (needsSetup()) await setup()
  run('node tools/manifest.mjs')
  const m = JSON.parse(readFileSync('app.local.json', 'utf8'))
  const wl = m.permissions.find(p => p.name === 'network').whitelist
  if (placeholder.test(m.package_id) || wl.some(o => placeholder.test(o))) {
    console.error('\nSet your app ID and Relay URL first: npm run setup')
    process.exit(1)
  }
  run('npm run build')
  run(`npx evenhub pack app.local.json dist -o ${FILE}`)
  return { ...m, id: `--package-id ${m.package_id}` }
}
