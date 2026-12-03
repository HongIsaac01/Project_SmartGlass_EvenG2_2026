import type { Approval, Caps, ConnState, Session } from './session'

export interface RelayHandlers {
  sessions: (update: (prev: Session[]) => Session[]) => void
  approvals: (list: Approval[]) => void
  caps: (caps: Caps) => void
  state: (s: ConnState) => void
}

// SSE stream from server/relay/server.mjs. EventSource reconnects on its own and the
// relay re-sends a full snapshot on every (re)connect, so state self-heals
// after Android suspends the WebView.
export function connectRelay(url: string, token: string, on: RelayHandlers): () => void {
  on.state('connecting')
  const es = new EventSource(`${base(url)}/events?token=${encodeURIComponent(token)}`)
  es.onopen = () => on.state('connected')
  es.onerror = () => on.state(es.readyState === EventSource.CLOSED ? 'off' : 'reconnecting')
  es.onmessage = e => {
    const msg = JSON.parse(e.data)
    if (msg.type === 'snapshot') {
      on.sessions(() => msg.sessions)
      on.approvals(msg.approvals ?? [])
      on.caps(msg.caps ?? { remote: false, stt: false })
    }
    if (msg.type === 'session') on.sessions(prev => [msg.session, ...prev.filter(s => s.id !== msg.session.id)])
    if (msg.type === 'approvals') on.approvals(msg.approvals)
    if (msg.type === 'caps') on.caps(msg.caps)
  }
  return () => es.close()
}

const base = (url: string) => url.replace(/\/$/, '')

// Control-token calls (prompt, approve, transcribe). Throws with the relay's error message.
export async function controlCall(url: string, control: string, path: string, body: BodyInit, json = true) {
  const r = await fetch(`${base(url)}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${control}`, 'Content-Type': json ? 'application/json' : 'application/octet-stream' },
    body,
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`)
  return data
}
