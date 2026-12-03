// Builds app.local.json (git-ignored) = app.json template + personal settings from .env:
//   CTV_PACKAGE_ID    -> package_id (must be globally unique per Even account)
//   CTV_RELAY_ORIGINS -> network whitelist
// Runs automatically before `npm run dev`, `npm run build` and `npm run pack`.
// The Even app only lets the plugin reach origins listed there (exact origins, no wildcards).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('..', import.meta.url)
const envPath = fileURLToPath(new URL('.env', root))
const manifestPath = fileURLToPath(new URL('app.json', root))     // committed template, never modified
const outPath = fileURLToPath(new URL('app.local.json', root))    // what gets packed

if (existsSync(envPath)) process.loadEnvFile(envPath)
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))

const pkg = (process.env.CTV_PACKAGE_ID || '').trim()
if (pkg) {
  if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(pkg)) throw new Error(`[manifest] CTV_PACKAGE_ID must be reverse-DNS lowercase, e.g. com.yourname.claudetaskviewer: ${pkg}`)
  manifest.package_id = pkg
} else console.warn('[manifest] CTV_PACKAGE_ID not set in .env — package_id left unchanged.')

// Your build version (bumped by npm run beta); the template's version is only the starting point.
const ver = (process.env.CTV_APP_VERSION || '').trim()
if (/^\d+\.\d+\.\d+$/.test(ver)) manifest.version = ver

const raw = process.env.CTV_RELAY_ORIGINS || ''
if (!raw.trim()) console.warn('[manifest] CTV_RELAY_ORIGINS not set in .env — whitelist left unchanged.')

const origins = !raw.trim() ? null : raw.split(',').map(s => s.trim()).filter(Boolean).map(s => {
  let u
  try { u = new URL(s) } catch { throw new Error(`[manifest] not a URL: ${s}`) }
  if (!/^https?:$/.test(u.protocol) || u.hostname.includes('*')) throw new Error(`[manifest] use full http(s) origins, no wildcards: ${s}`)
  return u.origin // strips paths and trailing slashes
})

const net = manifest.permissions?.find(p => p.name === 'network')
if (!net) throw new Error('[manifest] app.json has no "network" permission')
if (origins) net.whitelist = origins
writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n')
console.log(`[manifest] app.local.json: ${manifest.package_id} → ${net.whitelist.join(', ')}`)
