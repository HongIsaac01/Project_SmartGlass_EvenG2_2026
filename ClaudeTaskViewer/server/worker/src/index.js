// Cloud relay between your PC (agent) and your phone(s), on your own Cloudflare account.
// One Durable Object holds every WebSocket via the Hibernation API, so it is not billed
// for duration while idle (no setTimeout/setInterval/outgoing connections here on purpose).
//
//   PC   --wss /agent?secret=AGENT_SECRET-->  Relay  <--wss /ws?token=VIEW[&control=CTL]--  phone
//
// The PC sends SHA-256 hashes of its tokens after connecting; phones are checked against them.
// The relay stores nothing else: sessions and approvals live on the PC.
import { DurableObject } from 'cloudflare:workers'

const enc = new TextEncoder()
async function sha256(s) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(s))
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('')
}
function equal(a, b) { // constant-time for equal-length strings
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let x = 0
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return x === 0
}
const json = (ws, o) => { try { ws.send(JSON.stringify(o)) } catch {} }

export class Relay extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    // Keepalive answered by the runtime without waking the object (not billed).
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  agent(except) { return this.ctx.getWebSockets('agent').find(w => w !== except && w.readyState === WebSocket.OPEN) }
  phones() { return this.ctx.getWebSockets('phone') }

  async fetch(req) {
    const url = new URL(req.url)
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 })

    let tags, attachment
    if (url.pathname === '/agent') {
      if (!this.env.AGENT_SECRET || !equal(url.searchParams.get('secret') ?? '', this.env.AGENT_SECRET)) {
        return new Response('unauthorized', { status: 401 })
      }
      for (const old of this.ctx.getWebSockets('agent')) old.close(4000, 'replaced by a new PC connection')
      tags = ['agent']
      attachment = { role: 'agent' }
    } else if (url.pathname === '/ws') {
      const role = await this.roleOf(url.searchParams.get('token') ?? '', url.searchParams.get('control') ?? '')
      if (!role) return new Response('unauthorized', { status: 401 })
      const id = crypto.randomUUID()
      tags = ['phone', id]
      attachment = { role, id }
    } else {
      return new Response('not found', { status: 404 })
    }

    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server, tags)
    server.serializeAttachment(attachment)

    if (attachment.role === 'agent') {
      for (const p of this.phones()) json(p, { type: 'agent', online: true })
    } else {
      const agent = this.agent()
      if (agent) json(agent, { type: 'hello', phone: attachment.id }) // PC answers with a snapshot
      else json(server, { type: 'agent', online: false })
    }
    return new Response(null, { status: 101, webSocket: client })
  }

  async roleOf(token, control) {
    const t = await this.ctx.storage.get('tokens')
    if (!t?.view || !token || !equal(await sha256(token), t.view)) return null
    return t.control && control && equal(await sha256(control), t.control) ? 'control' : 'view'
  }

  async webSocketMessage(ws, raw) {
    let m
    try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)) } catch { return }
    const me = ws.deserializeAttachment() ?? {}

    if (me.role === 'agent') {
      if (m.type === 'tokens') {
        const prev = await this.ctx.storage.get('tokens')
        const next = { view: String(m.view ?? ''), control: String(m.control ?? '') }
        if (prev?.view !== next.view || prev?.control !== next.control) {
          await this.ctx.storage.put('tokens', next)
          for (const p of this.phones()) p.close(4001, 'tokens changed') // re-auth with the new tokens
        }
        return
      }
      const targets = m.to === 'phones' ? this.phones() : this.ctx.getWebSockets(String(m.to))
      const data = JSON.stringify(m.data)
      for (const t of targets) { try { t.send(data) } catch {} }
      return
    }

    // Phone -> PC request; the PC re-checks the role with its own tokens.
    if (m.type === 'call') {
      const agent = this.agent()
      if (!agent) return json(ws, { type: 'reply', reqId: m.reqId, status: 503, body: { error: 'PC가 꺼져 있거나 연결되지 않았어요' } })
      json(agent, { type: 'call', phone: me.id, role: me.role, reqId: m.reqId, path: m.path, body: m.body })
    }
  }

  async webSocketClose(ws, code, reason) {
    try { ws.close(code, reason) } catch {}
    if (ws.deserializeAttachment()?.role === 'agent' && !this.agent(ws)) {
      for (const p of this.phones()) json(p, { type: 'agent', online: false })
    }
  }

  async webSocketError(ws) { await this.webSocketClose(ws, 1011, 'error') }
}

export default {
  fetch(req, env) {
    const { pathname } = new URL(req.url)
    if (pathname === '/') return new Response('Claude Task Viewer relay is running.\n')
    return env.RELAY.get(env.RELAY.idFromName('main')).fetch(req)
  },
}
