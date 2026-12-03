// One command to ship your personal build to your own Beta channel (no review):
// settings -> build -> pack -> upload -> promote to beta.
// Prereqs: npm run register (once).
import { buildPackage, run, FILE } from './build.mjs'

const m = await buildPackage()
const note = process.argv.slice(2).join(' ') || `v${m.version}`
run(`npx evenhub upload ${FILE} ${m.id} -m ${JSON.stringify(note)}`)
run(`npx evenhub promote ${m.version} ${m.id} --to beta`)
console.log(`\nDone. Phone: Even app -> Me -> Beta tester -> Install (bump "version" in app.json for the next release).`)
