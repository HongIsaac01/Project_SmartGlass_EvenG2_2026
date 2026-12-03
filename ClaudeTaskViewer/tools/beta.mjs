// One command to ship your personal build to your own Beta channel (no review):
// settings -> build -> pack -> upload -> promote to beta.
// Prereqs: npm run register (once). The version is bumped automatically when it already exists.
import { execSync } from 'node:child_process'
import { buildPackage, run, setEnv, FILE } from './build.mjs'

const note = process.argv.slice(2).join(' ')
let m = await buildPackage()
for (let tries = 0; ; tries++) {
  const cmd = `npx evenhub upload ${FILE} ${m.id} -m ${JSON.stringify(note || `v${m.version}`)}`
  console.log(`\n$ ${cmd}`)
  let out = ''
  try { out = execSync(cmd, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'] }); process.stdout.write(out); break }
  catch (e) {
    out = `${e.stdout ?? ''}${e.stderr ?? ''}`
    process.stdout.write(out)
    if (!/already exists/i.test(out) || tries >= 20) process.exit(1)
  }
  // register already uploaded this version as a draft (or an older beta used it): take the next patch.
  const [a, b, c] = m.version.split('.').map(Number)
  setEnv('CTV_APP_VERSION', `${a}.${b}.${c + 1}`)
  console.log(`-> version ${m.version} is taken, retrying as ${a}.${b}.${c + 1}`)
  m = await buildPackage()
}
run(`npx evenhub promote ${m.version} ${m.id} --to beta`)
console.log(`\nDone (v${m.version}). Phone: Even app -> Me -> Beta tester -> Install / Update.`)
