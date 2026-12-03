import type { Approval, Session, Status } from '../app/core/session'
import { Observable } from '../app/core/observable'
import type { RelayViewModel } from '../app/core/RelayViewModel'
import type { Recorder } from '../app/core/recorder'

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
export function detailText(s: Session, voice = ''): string {
  const head = `${ICON[s.status]} ${s.name}\n━━━━━━━━━━━━━━━━\n`
  const foot = voice ? `\n────────\n${voice}` : ''
  const out: string[] = []
  let used = head.length + foot.length
  for (let i = s.lines.length - 1; i >= 0; i--) {
    used += s.lines[i].length + 1
    if (used > SCREEN_CHARS) break
    out.unshift(s.lines[i])
  }
  return head + out.join('\n') + foot
}

// Glasses screen: turns sessions into display-ready text; knows nothing about the SDK.
export class GlassesViewModel extends Observable<GlassesState> {
  private selectedId: string | null = null
  private sessions: Session[] = []
  private approvals: Approval[] = []
  private relay: RelayViewModel
  private exitApp: () => void
  private recorder: Recorder
  private voice = '' // status line under the detail page (recording / sending / result)
  private voiceTimer = 0
  private holding = false

  constructor(relay: RelayViewModel, exitApp: () => void, recorder: Recorder) {
    super({ page: 'empty', text: '' })
    this.exitApp = exitApp
    this.recorder = recorder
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
    if (selected) return this.set({ page: 'detail', text: detailText(selected, this.voice) })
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

  // Long press on a session's detail page: record from the glasses mics until release,
  // then speech-to-text on the PC and send the text to that session as an instruction.
  async holdStart() {
    const sessionId = this.state.page === 'detail' ? this.selectedId : null
    if (!sessionId || this.holding) return
    if (!this.relay.canControl) return this.status('Voice: remote control is off (see phone)', 4000)
    if (!this.relay.state.caps.stt) return this.status('Voice: speech-to-text not installed on PC', 4000)
    if (this.recorder.busy) return this.status('Voice: phone is recording', 3000)
    this.holding = true
    const ok = await this.recorder.start('glasses').catch(() => false)
    if (!ok) { this.holding = false; return this.status('Voice: microphone failed', 3000) }
    this.status('● Recording... release to send')
  }

  async holdEnd() {
    if (!this.holding) return
    this.holding = false
    const sessionId = this.selectedId
    const pcm = await this.recorder.stop()
    if (pcm.length < 16000) return this.status('Voice: too short, hold longer', 3000) // < 0.5 s
    this.status('… Transcribing')
    const text = await this.relay.transcribe(pcm)
    if (!text) return this.status(text === '' ? 'Voice: no speech heard' : 'Voice: transcription failed', 4000)
    if (!sessionId) return this.status('', 0)
    this.status('… Sending')
    const sent = await this.relay.sendPrompt(sessionId, text)
    this.status(sent ? `▶ Sent: ${text.length > 80 ? text.slice(0, 79) + '…' : text}` : 'Voice: send failed', 6000)
  }

  private status(text: string, clearAfterMs = 0) {
    clearTimeout(this.voiceTimer)
    this.voice = text
    if (clearAfterMs) this.voiceTimer = window.setTimeout(() => { this.voice = ''; this.sync() }, clearAfterMs)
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
