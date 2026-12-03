import type { Approval, Session, Status } from '../app/core/session'
import { Observable } from '../app/core/observable'
import type { RelayViewModel } from '../app/core/RelayViewModel'
import type { Recorder } from '../app/core/recorder'

const ICON: Record<Status, string> = { idle: '○', working: '▶', waiting: '!', done: '■', ended: '·' }
const SCREEN_CHARS = 450 // full-screen text container holds ~400-500 chars
const LIST_ROWS = 7 // rows that fit under the header without firmware scrolling
const ROW_CHARS = 40

export type Side = 'L' | 'R' | undefined // undefined: firmware did not say which temple
export type Gesture = 'tap' | 'double' | 'up' | 'down' | 'hold' | 'release'
type Focus = 'allow' | 'deny' | null

export interface GlassesState { text: string }

// Approval inside a session: swipe picks Allow/Deny, right tap confirms.
export function approvalText(a: Approval, session: string | undefined, more: number, focus: Focus): string {
  const body = a.summary.length > 220 ? a.summary.slice(0, 219) + '…' : a.summary
  const opt = (f: Focus, label: string) => `${focus === f ? '▶' : '  '} ${label}`
  return `! Allow ${a.tool}?${more ? `  (+${more})` : ''}\n${session ?? ''}\n━━━━━━━━━━━━━━━━\n${body}\n\n${opt('allow', 'Allow  (swipe up)')}\n${opt('deny', 'Deny   (swipe down)')}\nTap: confirm`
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

// Session list with a ▶ cursor; shows a window of rows around the cursor.
export function listText(sessions: Session[], cursor: number, note: string): string {
  const start = Math.max(0, Math.min(cursor - LIST_ROWS + 1, sessions.length - LIST_ROWS))
  const rows = sessions.slice(start, start + LIST_ROWS).map((s, i) =>
    `${start + i === cursor ? '▶' : '  '} ${ICON[s.status]} ${s.name}`.slice(0, ROW_CHARS))
  return `${note || `Claude sessions (${sessions.length})`}\n━━━━━━━━━━━━━━━━\n${rows.join('\n')}`
}

// Glasses screen: maps temple gestures to actions; knows nothing about the SDK.
// Left temple = navigation (list), right temple = acting on the open session.
export class GlassesViewModel extends Observable<GlassesState> {
  private view: 'list' | 'detail' = 'list'
  private cursor = 0
  private selectedId: string | null = null
  private focus: Focus = null
  private sessions: Session[] = []
  private approvals: Approval[] = []
  private relay: RelayViewModel
  private exitApp: () => void
  private recorder: Recorder
  private voice = '' // status line (recording / sending / result / hints)
  private voiceTimer = 0
  private holding = false

  constructor(relay: RelayViewModel, exitApp: () => void, recorder: Recorder) {
    super({ text: '' })
    this.exitApp = exitApp
    this.recorder = recorder
    this.relay = relay
    relay.subscribe(r => {
      const keep = this.sessions[this.cursor]?.id
      this.sessions = r.sessions
      const i = this.sessions.findIndex(s => s.id === keep)
      this.cursor = i >= 0 ? i : Math.min(this.cursor, Math.max(0, this.sessions.length - 1))
      if (this.approvals[0]?.id !== r.approvals[0]?.id) this.focus = null
      this.approvals = r.approvals
      this.sync()
    })
  }

  private get selected() { return this.sessions.find(s => s.id === this.selectedId) }
  private get pending() { return this.approvals.find(a => a.sessionId === this.selectedId) ?? this.approvals[0] }

  private sync() {
    if (!this.sessions.length) {
      return this.set({ text: `Claude Task Viewer\n\nWaiting for Claude Code...\nSet the relay on your phone.\n\nRight double-tap: exit${this.voice ? `\n\n${this.voice}` : ''}` })
    }
    const s = this.selected
    if (this.view === 'detail' && s) {
      const a = this.pending
      if (a) {
        const name = this.sessions.find(x => x.id === a.sessionId)?.name
        return this.set({ text: approvalText(a, name, this.approvals.length - 1, this.focus) })
      }
      return this.set({ text: detailText(s, this.voice) })
    }
    this.view = 'list'
    const waiting = this.approvals.length ? `! ${this.approvals.length} approval waiting - open a session` : ''
    this.set({ text: listText(this.sessions, this.cursor, this.voice || waiting) })
  }

  input(g: Gesture, side: Side) {
    if (g === 'hold') return void (side !== 'L' && this.holdStart())
    if (g === 'release') return void this.holdEnd()
    const detail = this.view === 'detail' && !!this.selected

    if (g === 'double') {
      if (side === 'L' || (side === undefined && detail)) return this.openList()
      return detail ? this.cancelTask() : this.exitApp() // exitApp: system exit confirmation
    }
    if (!detail) { // list: swipe moves, tap opens
      if (g === 'up') this.cursor = Math.max(0, this.cursor - 1)
      else if (g === 'down') this.cursor = Math.min(this.sessions.length - 1, this.cursor + 1)
      else return this.open(this.cursor)
      return this.sync()
    }
    const a = this.pending
    if (!a) return
    if (g === 'up' || g === 'down') { this.focus = g === 'up' ? 'allow' : 'deny'; return this.sync() }
    if (g === 'tap' && side !== 'L' && this.focus) { this.relay.decide(a.id, this.focus === 'allow'); this.focus = null }
  }

  openList() {
    this.view = 'list'
    const i = this.sessions.findIndex(s => s.id === this.selectedId)
    if (i >= 0) this.cursor = i
    this.sync()
  }

  open(index: number) {
    const s = this.sessions[index]
    if (!s) return
    this.selectedId = s.id
    this.view = 'detail'
    this.focus = null
    this.sync()
  }

  private async cancelTask() {
    const s = this.selected
    if (!s) return
    if (!this.relay.canControl) return this.status('Cancel: remote control is off (see phone)', 4000)
    if (!s.running) return this.status('Cancel: only tasks started from phone/glasses', 4000)
    this.status('■ Cancelling...')
    this.status(await this.relay.cancel(s.id) ? '■ Task cancelled' : 'Cancel failed', 4000)
  }

  // Right long press on a session: record from the glasses mics until release,
  // then speech-to-text on the PC and send the text to that session as an instruction.
  async holdStart() {
    if (this.holding) return
    if (this.view !== 'detail') return this.status('Voice: open a session first, then hold', 3000)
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
    this.status('■ Recording stopped · transcribing...')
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
    if (clearAfterMs) this.voiceTimer = setTimeout(() => { this.voice = ''; this.sync() }, clearAfterMs)
    this.sync()
  }
}
