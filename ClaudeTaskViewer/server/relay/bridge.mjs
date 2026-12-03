// Keeps an outgoing WebSocket from this PC to your cloud relay (server/worker) and mirrors
// the local relay to your phone: pushes every update, answers snapshot requests, and forwards
// phone requests (prompt / approve / transcribe) to the local HTTP API with the matching token,
// so all validation and auth stay in server.mjs.
import { createHash } from 'node:crypto'

const sha = s => (s ? createHash('sha256').update(s).digest('hex') : '')
const CALLS = new Set(['/prompt', '/approval/decide', '/transcribe', '/remote', '/cancel', '/new', '/open'])

export function startBridge({ workerUrl, secret, viewToken, controlToken, port, snapshot }) {
  const base = workerUrl.replace(/^http/, 'ws').replace(/\/$/, '')
  const local = `http://127.0.0.1:${port}`
  let ws = null
  let retry = 1000
  let ping = null

  const send = o => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(o)) }

  async function call(m) {
    if (!CALLS.has(m.path)) return { status: 404, body: { error: 'not found' } }
    const audio = m.path === '/transcribe'
    try {
      const r = await fetch(local + m.path, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${m.role === 'control' ? controlToken : viewToken}`,
          'Content-Type': audio ? 'application/octet-stream' : 'application/json',
        },
        body: audio ? Buffer.from(String(m.body ?? ''), 'base64') : JSON.stringify(m.body ?? {}),
      })
      return { status: r.status, body: await r.json().catch(() => ({})) }
    } catch {
      return { status: 502, body: { error: 'local relay unreachable' } }
    }
  }

  function connect() {
    ws = new WebSocket(`${base}/agent?secret=${encodeURIComponent(secret)}`)
    ws.onopen = () => {
      retry = 1000
      console.log(`cloud relay connected: ${workerUrl}`)
      send({ type: 'tokens', view: sha(viewToken), control: controlToken ? sha(controlToken) : '' })
      send({ to: 'phones', data: snapshot() })
      ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send('ping'), 30_000)
    }
    ws.onmessage = async e => {
      if (e.data === 'pong') return
      let m
      try { m = JSON.parse(e.data) } catch { return }
      if (m.type === 'hello') send({ to: m.phone, data: snapshot() })
      if (m.type === 'call') send({ to: m.phone, data: { type: 'reply', reqId: m.reqId, ...(await call(m)) } })
    }
    ws.onclose = e => {
      clearInterval(ping)
      if (e.code === 4000) console.log('cloud relay: another PC connected with the same secret')
      setTimeout(connect, retry)
      retry = Math.min(retry * 2, 60_000)
    }
    ws.onerror = () => {} // onclose follows and schedules the retry
  }

  connect()
  return { broadcast: msg => send({ to: 'phones', data: msg }) }
}
