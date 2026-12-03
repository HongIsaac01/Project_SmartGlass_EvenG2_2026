// Deploys the cloud relay (Cloudflare Worker + Durable Object) to YOUR Cloudflare account
// and saves its URL + agent secret in server/.env. Safe to re-run (updates the Worker).
// Usage (from the server folder): node worker/deploy.mjs
import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { loadEnv, setEnv } from '../relay/env.mjs'

const WORKER_DIR = fileURLToPath(new URL('.', import.meta.url))
const WRANGLER = 'npx --yes wrangler@4'
const sh = (cmd, opts = {}) => execSync(`${WRANGLER} ${cmd}`, { cwd: WORKER_DIR, encoding: 'utf8', ...opts })

loadEnv()

// Worker name = first part of the URL: https://<name>.<account subdomain>.workers.dev
const validName = n => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(n)
// Always asked (the saved name is the default), so re-running install can rename it.
const saved = validName(process.env.CTV_WORKER_NAME || '') ? process.env.CTV_WORKER_NAME : 'claude-task-viewer'
let name = ''
while (!validName(name)) {
  if (!process.stdin.isTTY) { name = saved; break }
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  name = (await rl.question(`Worker name = first part of your relay URL: https://<name>.<account>.workers.dev\n  [Enter = ${saved}] > `)).trim().toLowerCase() || saved
  rl.close()
  if (!validName(name)) console.log('  x lowercase letters, digits and - only (e.g. my-claude)')
}
if (process.env.CTV_WORKER_NAME && name !== process.env.CTV_WORKER_NAME)
  console.log(`  note: the old Worker "${process.env.CTV_WORKER_NAME}" stays on Cloudflare; delete it in the dashboard if unused.`)

let loggedIn = false
try { loggedIn = !/not authenticated|You are not logged in/i.test(sh('whoami', { stdio: 'pipe' })) } catch {}
if (!loggedIn) {
  console.log('== Cloudflare login (a browser window opens)')
  sh('login', { stdio: 'inherit' })
}

console.log('== Deploying the relay Worker (first time: you may be asked to pick a workers.dev subdomain)')
let out = ''
try {
  out = sh(`deploy --name ${name}`, { stdio: ['inherit', 'pipe', 'inherit'] })
  process.stdout.write(out)
} catch (e) {
  process.stdout.write(e.stdout ?? '')
  console.error('\nDeploy failed. If it asks for a workers.dev subdomain, create one Hello World Worker in https://dash.cloudflare.com → Workers & Pages first (README 4-1), then re-run.')
  process.exit(1)
}
const url = out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i)?.[0]
if (!url) { console.error('Could not find the workers.dev URL in the deploy output.'); process.exit(1) }

const secret = process.env.CTV_AGENT_SECRET || randomBytes(24).toString('base64url')
console.log('== Setting the PC connection secret')
sh(`secret put AGENT_SECRET --name ${name}`, { input: secret, stdio: ['pipe', 'inherit', 'inherit'] })

setEnv('CTV_WORKER_NAME', name)
setEnv('CTV_WORKER_URL', url)
setEnv('CTV_AGENT_SECRET', secret)
console.log(`\nRelay URL: ${url}`)
console.log('Copy this URL: paste it when  npm run setup  asks for the Relay URL.')
console.log('Then restart the server (scripts/stop + scripts/start).')
