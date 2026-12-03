// One command to ship your personal build to your own Beta channel (no review):
// manifest sync -> build -> pack -> upload -> promote to beta.
// Prereqs: `evenhub login`, and you added + accepted yourself as a tester (see README).
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { needsSetup, setup } from './setup.mjs'

const run = cmd => { console.log(`\n$ ${cmd}`); execSync(cmd, { stdio: 'inherit' }) }
const placeholder = /YOUR-|yourname|example\.com|com\.example\./

if (needsSetup()) await setup()
run('node tools/manifest.mjs')
const m = JSON.parse(readFileSync('app.local.json', 'utf8'))
const wl = m.permissions.find(p => p.name === 'network').whitelist
if (placeholder.test(m.package_id) || wl.some(o => placeholder.test(o))) {
  console.error('\nSet CTV_PACKAGE_ID and CTV_RELAY_ORIGINS in ClaudeTaskViewer/.env first: npm run setup')
  process.exit(1)
}
const file = 'claude-task-viewer.ehpk'
const note = process.argv.slice(2).join(' ') || `v${m.version}`
run('npm run build')
run(`evenhub pack app.local.json dist -o ${file}`)
run(`evenhub upload ${file} -m ${JSON.stringify(note)}`)
run(`evenhub promote ${m.version} --to beta`)
console.log(`\nDone. Phone: Even app -> Me -> Beta tester -> Install (bump "version" in app.json for the next release).`)
