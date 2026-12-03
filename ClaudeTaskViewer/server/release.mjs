// Builds release/claude-task-viewer-server-<version>.zip from server/ (no secrets, no caches).
// Usage: node server/release.mjs   (or: npm run release:server)
// Uses tar (Windows), zip, or python3 -m zipfile — whichever exists.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SERVER = dirname(fileURLToPath(import.meta.url))
const OUT_DIR = join(SERVER, '..', 'release')
const { version } = JSON.parse(readFileSync(join(SERVER, 'package.json'), 'utf8'))
const NAME = `claude-task-viewer-server-${version}`

// Never ship local state: tokens, logs, pids, venvs, installed deps.
const EXCLUDE = /(^|[\\/])(\.env(?!\.example)|\.relay\.pid|\.whisper\.pid|relay\.log|whisper\.log|\.venv|node_modules|__pycache__|\.wrangler|\.dev\.vars|qr\.html|release\.mjs)$/

const stage = join(OUT_DIR, NAME)
rmSync(stage, { recursive: true, force: true })
mkdirSync(stage, { recursive: true })
cpSync(SERVER, stage, { recursive: true, filter: src => !EXCLUDE.test(src) })

const zip = `${NAME}.zip`
rmSync(join(OUT_DIR, zip), { force: true })
// Windows 10+ ships bsdtar (writes zip); elsewhere try `zip`, then Python's zipfile.
const tools = process.platform === 'win32'
  ? [['tar', ['-a', '-c', '-f', zip, NAME]]]
  : [['zip', ['-qr', '-X', zip, NAME]], ['python3', ['-m', 'zipfile', '-c', zip, NAME]]]
const ok = tools.some(([cmd, args]) => {
  try { execFileSync(cmd, args, { cwd: OUT_DIR, stdio: 'inherit' }); return true } catch { return false }
})
if (!ok) throw new Error('No zip tool found: install `zip` or Python 3')
rmSync(stage, { recursive: true, force: true })
console.log(`release/${zip}`)
