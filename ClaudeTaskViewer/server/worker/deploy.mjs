// Deploys the cloud relay (Cloudflare Worker + Durable Object) to YOUR Cloudflare account
// and saves its URL + agent secret in server/.env. Safe to re-run (updates the Worker).
// Usage (from the server folder): node worker/deploy.mjs
import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { loadEnv, setEnv } from '../relay/env.mjs'

const WORKER_DIR = fileURLToPath(new URL('.', import.meta.url))
const WRANGLER = 'npx --yes wrangler@4'
const sh = (cmd, opts = {}) => execSync(`${WRANGLER} ${cmd}`, { cwd: WORKER_DIR, encoding: 'utf8', ...opts })

loadEnv()

let loggedIn = false
try { loggedIn = !/not authenticated|You are not logged in/i.test(sh('whoami', { stdio: 'pipe' })) } catch {}
if (!loggedIn) {
  console.log('== Cloudflare login (a browser window opens)')
  sh('login', { stdio: 'inherit' })
}

console.log('== Deploying the relay Worker (first time: you may be asked to pick a workers.dev subdomain)')
let out = ''
try {
  out = sh('deploy', { stdio: ['inherit', 'pipe', 'inherit'] })
  process.stdout.write(out)
} catch (e) {
  process.stdout.write(e.stdout ?? '')
  console.error('\nDeploy failed. If it asks for a workers.dev subdomain, open https://dash.cloudflare.com → Workers & Pages once, then re-run.')
  process.exit(1)
}
const url = out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i)?.[0]
if (!url) { console.error('Could not find the workers.dev URL in the deploy output.'); process.exit(1) }

const secret = process.env.CTV_AGENT_SECRET || randomBytes(24).toString('base64url')
console.log('== Setting the PC connection secret')
sh('secret put AGENT_SECRET', { input: secret, stdio: ['pipe', 'inherit', 'inherit'] })

setEnv('CTV_WORKER_URL', url)
setEnv('CTV_AGENT_SECRET', secret)
console.log(`\nRelay URL: ${url}`)
console.log(`Put it in ClaudeTaskViewer/.env:  CTV_RELAY_ORIGINS=${url}`)
console.log('Then restart the server (scripts/stop + scripts/start).')
