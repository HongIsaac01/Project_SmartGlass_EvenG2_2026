// Ships your personal build to your own Beta channel (no review): settings -> build -> pack -> upload -> promote.
// Prereqs: npm run register (once).
//   npm run beta              promote the current version; uploads it first if it is not on Even yet
//   npm run beta -- --bump    next patch version, upload, promote (use after updating the app files)
import { execSync } from 'node:child_process'
import { buildPackage, run, setEnv, FILE } from './build.mjs'

const args = process.argv.slice(2)
const bump = args.includes('--bump')
const note = args.filter(a => a !== '--bump').join(' ')

let m = await buildPackage()
if (bump) {
  const [a, b, c] = m.version.split('.').map(Number)
  setEnv('CTV_APP_VERSION', `${a}.${b}.${c + 1}`)
  m = await buildPackage()
}

const cmd = `npx evenhub upload ${FILE} ${m.id} -m ${JSON.stringify(note || `v${m.version}`)}`
console.log(`\n$ ${cmd}`)
try {
  process.stdout.write(execSync(cmd, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'] }))
} catch (e) {
  const out = `${e.stdout ?? ''}${e.stderr ?? ''}`
  if (!/already exists/i.test(out)) { process.stdout.write(out); process.exit(1) }
  // Same version already uploaded (e.g. by register): promote that build instead.
  console.log(`v${m.version} is already on Even: promoting it. (New app files? Run: npm run beta -- --bump)`)
}
run(`npx evenhub promote ${m.version} ${m.id} --to beta`)
console.log(`\nDone (v${m.version}). Phone: Even app -> Me -> Beta tester -> Install / Update.`)
