// First time only: register the app on your Even account and add yourself as a tester.
// Usage: npm run register
import { createInterface } from 'node:readline/promises'
import { buildPackage, run, FILE } from './build.mjs'

const m = await buildPackage()
const rl = createInterface({ input: process.stdin, output: process.stdout })
const email = (await rl.question('\nYour Even account email (to add yourself as a Beta tester): ')).trim()
rl.close()
run(`npx evenhub create ${FILE} ${m.id} --name ${JSON.stringify(m.name.slice(0, 20))} --tagline "Watch and steer Claude Code"`)
if (email) run(`npx evenhub testers add ${JSON.stringify(email)} ${m.id}`)
console.log('\nRegistered. Next: accept the tester invite in your email, then run  npm run beta')
