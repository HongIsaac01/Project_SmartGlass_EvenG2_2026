import type { Approval, Session, Status } from '../app/core/session'
import { Observable } from '../app/core/observable'
import type { RelayViewModel } from '../app/core/RelayViewModel'

const ICON: Record<Status, string> = { idle: '○', working: '▶', waiting: '!', done: '■', ended: '·' }
const SCREEN_CHARS = 450 // full-screen text container holds ~400-500 chars
const MAX_ITEMS = 20 // list container limit
const MAX_ITEM_CHARS = 64

export type GlassesState =
  | { page: 'empty'; text: string }
  | { page: 'list'; header: string; items: string[] }
  | { page: 'detail'; text: string }
  | { page: 'approval'; text: string; id: string }

// Shown on top of everything while Claude waits: tap = allow, double-tap = deny.
export function approvalText(a: Approval, session: string | undefined, more: number): string {
  const body = a.summary.length > 260 ? a.summary.slice(0, 259) + '…' : a.summary
  return `! Allow ${a.tool}?${more ? `  (+${more})` : ''}\n${session ?? ''}\n━━━━━━━━━━━━━━━━\n${body}\n\n> Tap: Allow\n> Double-tap: Deny`
}

// Keeps the newest lines that fit one screen, so the latest action is visible without scrolling.
export function detailText(s: Session): string {
  const head = `${ICON[s.status]} ${s.name}\n━━━━━━━━━━━━━━━━\n`
  const out: string[] = []
  let used = head.length
  for (let i = s.lines.length - 1; i >= 0; i--) {
    used += s.lines[i].length + 1
    if (used > SCREEN_CHARS) break
    out.unshift(s.lines[i])
  }
  return head + out.join('\n')
}

// Glasses screen: turns sessions into display-ready text; knows nothing about the SDK.
export class GlassesViewModel extends Observable<GlassesState> {
  private selectedId: string | null = null
  private sessions: Session[] = []
  private approvals: Approval[] = []
  private relay: RelayViewModel
  private exitApp: () => void

  constructor(relay: RelayViewModel, exitApp: () => void) {
    super({ page: 'empty', text: '' })
    this.exitApp = exitApp
    this.relay = relay
    relay.subscribe(r => {
      this.sessions = r.sessions.slice(0, MAX_ITEMS)
      this.approvals = r.approvals
      this.sync()
    })
  }

  private sync() {
    const pending = this.approvals[0]
    if (pending) {
      const name = this.sessions.find(s => s.id === pending.sessionId)?.name
      return this.set({ page: 'approval', id: pending.id, text: approvalText(pending, name, this.approvals.length - 1) })
    }
    const selected = this.sessions.find(s => s.id === this.selectedId)
    if (selected) return this.set({ page: 'detail', text: detailText(selected) })
    this.selectedId = null
    if (!this.sessions.length) {
      return this.set({ page: 'empty', text: 'Claude Task Viewer\n\nWaiting for Claude Code...\nSet the relay on your phone.\n\nDouble-tap to exit' })
    }
    this.set({
      page: 'list',
      header: `Claude sessions (${this.sessions.length})`,
      items: this.sessions.map(s => `${ICON[s.status]} ${s.name}`.slice(0, MAX_ITEM_CHARS)),
    })
  }

  // Approval page input. Returns true when the gesture was consumed.
  answer(allow: boolean): boolean {
    const st = this.state
    if (st.page !== 'approval') return false
    this.relay.decide(st.id, allow)
    return true
  }

  open(index: number) {
    const s = this.sessions[index]
    if (!s) return
    this.selectedId = s.id
    this.sync()
  }

  back() {
    if (this.selectedId) {
      this.selectedId = null
      this.sync()
    } else {
      this.exitApp() // root page: system exit confirmation
    }
  }
}
