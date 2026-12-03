// Prints a QR the plugin can scan to fill in its token(s).
// The relay URL is not included: the plugin build already has it (CTV_RELAY_ORIGINS).
import qrcode from 'qrcode-terminal'
import { loadEnv } from './env.mjs'

loadEnv()
const token = process.env.CTV_TOKEN
if (!token) {
  console.error('CTV_TOKEN missing. Run: npm run token')
  process.exit(1)
}


// Format must match parsePairing() in app/core/pairing.ts.
// The control token is only included when remote control is switched on.
const control = process.env.CTV_REMOTE_CONTROL === '1' ? process.env.CTV_CONTROL_TOKEN : ''
const payload = `ctv://pair?token=${encodeURIComponent(token)}`
  + (control ? `&control=${encodeURIComponent(control)}` : '')
if (control) console.log('Remote control is ON: this QR also carries the control token. Do not share it.')
console.log('\nScan in Claude Task Viewer → "QR로 연결"\n')
qrcode.generate(payload, { small: true })
