// Prints a QR the plugin can scan to fill in its token(s).
// The relay URL is not included: the plugin build already has it (CTV_RELAY_ORIGINS).
import qrcode from 'qrcode-terminal'
import QRCode from 'qrcode-terminal/vendor/QRCode/index.js'
import QRErrorCorrectLevel from 'qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js'
import { writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadEnv } from './env.mjs'

loadEnv()
const token = process.env.CTV_TOKEN
if (!token) {
  console.error('CTV_TOKEN missing. Run: npm run token')
  process.exit(1)
}


// Format must match parsePairing() in app/core/pairing.ts.
// Always carries the control token; instructions stay off until switched on in the app.
const control = process.env.CTV_CONTROL_TOKEN || ''
const payload = `ctv://pair?token=${encodeURIComponent(token)}`
  + (control ? `&control=${encodeURIComponent(control)}` : '')
console.log('This QR can control Claude Code on this PC. Do not share it.')
console.log('\nScan in Claude Task Viewer → "QR로 연결"\n')
qrcode.generate(payload, { small: true })

// Terminal QRs often fail to scan (font line gaps, dark themes), so also open a clean black-on-white one in the browser.
// qr.html holds the token(s): it is git-ignored and left out of release zips.
export function qrSvg(text) {
  const q = new QRCode(-1, QRErrorCorrectLevel.M)
  q.addData(text)
  q.make()
  const n = q.getModuleCount()
  let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4},${r + 4}h1v1h-1z`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`
}
const file = fileURLToPath(new URL('../qr.html', import.meta.url))
writeFileSync(file, `<!doctype html><meta charset="utf-8"><title>Claude Task Viewer QR</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#fff;font-family:sans-serif"><div style="text-align:center"><div style="width:min(80vmin,520px)">${qrSvg(payload)}</div><p>Claude Task Viewer → QR로 연결 → 이 화면을 찍으세요.</p></div>`, { mode: 0o600 })
console.log(`\nIf scanning fails, open this file (it opens automatically when possible): ${file}`)
if (!process.argv.includes('--no-open')) {
  const open = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', file]] : process.env.WSL_DISTRO_NAME ? null : ['xdg-open', [file]]
  if (open) spawn(open[0], open[1], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
}
