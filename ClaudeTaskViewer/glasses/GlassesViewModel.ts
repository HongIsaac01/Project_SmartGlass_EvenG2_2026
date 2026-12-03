import type { Approval, Session, Status } from '../app/core/session'
import { Observable } from '../app/core/observable'
import type { RelayViewModel } from '../app/core/RelayViewModel'
import type { Recorder } from '../app/core/recorder'

const ICON: Record<Status, string> = { idle: '○', working: '▶', waiting: '!', done: '■', ended: '·' }
const DETAIL_BYTES = 1800 // textContainerUpgrade limit is 2,000; counted in UTF-8 bytes to be safe with Korean
const MAX_ITEMS = 20 // list container limit
const ITEM_CHARS = 64

export type Side = 'L' | 'R' | undefined // undefined: firmware did not say which temple
export type Gesture = 'tap' | 'double' | 'up' | 'down' | 'hold' | 'release'

// items set = session list page (native list: firmware moves the highlight on swipe); text is then its header.
export interface GlassesState { text: string; items?: string[]; tall?: boolean } // tall: big header (approval), short list

// Approval inside a session: swipe forward/back picks Allow/Deny, right tap confirms.
export function approvalText(a: Approval, session: string | undefined, more: number): string {
  const body = a.summary.length > 200 ? a.summary.slice(0, 199) + '…' : a.summary
  return `! Allow ${a.tool}?${more ? `  (+${more})` : ''}  ${session ?? ''}\n━━━━━━━━━━━━━━━━\n${body}`
}

// Newest line first, so the latest action is on top; swipe forward/back scrolls to older lines
// (firmware scrolls overflowing text). Kept under the 1,000-char rebuild limit.
export function detailText(s: Session, voice = ''): string {
  const head = `[ OPEN ] ${ICON[s.status]} ${s.name}\n${voice || 'L tap: list · R tap: speak · R double: cancel'}\n━━━━━━━━━━━━━━━━\n`
  const out: string[] = []
  const bytes = (t: string) => new TextEncoder().encode(t).length
  let used = bytes(head)
  for (let i = s.lines.length - 1; i >= 0; i--) {
    used += bytes(s.lines[i]) + 1
    if (used > DETAIL_BYTES) break
    out.push(s.lines[i])
  }
  return head + out.join('\n')
}

const NEW_ROW = '+ New session'

// Full screen while the right temple is held, so recording is unmistakable.
export function recordingText(target: string): string {
  return `●  REC  ●\n━━━━━━━━━━━━━━━━\n\nRecording...\nSpeak now.\nTap: stop and send · Double-tap: discard\n\nTo: ${target}`
}

// Glasses screen: maps temple gestures to actions; knows nothing about the SDK.
// Left temple = navigation (list), right temple = acting on the open session.
export class GlassesViewModel extends Observable<GlassesState> {
  private view: 'list' | 'detail' | 'new' = 'list'
  private overlay = '' // full-screen recording / transcribing page
  private cursor = 0
  private selectedId: string | null = null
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
      this.approvals = r.approvals
      this.sync()
    })
  }

  private get selected() { return this.sessions.find(s => s.id === this.selectedId) }
  private get pending() { return this.approvals.find(a => a.sessionId === this.selectedId) ?? this.approvals[0] }

  private sync() {
    if (this.overlay) return this.set({ text: this.overlay })
    if (this.view === 'new') {
      return this.set({ text: `+ NEW SESSION\n━━━━━━━━━━━━━━━━\nRight tap, say the task, tap again.\nClaude opens in a new window on the PC\n(work folder: CTV_WORK_DIR).\n\nL tap: back${this.voice ? `\n────────\n${this.voice}` : ''}` })
    }
    if (!this.sessions.length) {
      return this.set({ text: `Claude Task Viewer\n\nNo sessions yet. Start Claude Code on the PC,\nor right tap here for a new session.\n\nRight double-tap: exit${this.voice ? `\n\n${this.voice}` : ''}` })
    }
    const s = this.selected
    if (this.view === 'detail' && s) {
      const a = this.pending
      if (a) {
        const name = this.sessions.find(x => x.id === a.sessionId)?.name
        // Native list: firmware moves the highlight on swipe, tap reports the row.
        return this.set({ text: approvalText(a, name, this.approvals.length - 1), items: ['Allow', 'Deny'], tall: true })
      }
      return this.set({ text: detailText(s, this.voice) })
    }
    this.view = 'list'
    const waiting = this.approvals.length ? `! ${this.approvals.length} approval waiting - open a session` : ''
    this.set({ text: this.voice || waiting || `Claude sessions (${this.sessions.length})`, items: [NEW_ROW, ...this.sessions.slice(0, MAX_ITEMS - 1).map(x => `${ICON[x.status]} ${x.name}`.slice(0, ITEM_CHARS))] })
  }

  // index: list row the firmware had highlighted (list taps only).
  input(g: Gesture, side: Side, index?: number) {
    if (g === 'hold' || g === 'release') return // tap toggles recording instead (long press stays free for the OS)
    if (this.holding) { // recording: tap = stop and send, double-tap = discard
      if (g === 'tap') void this.holdEnd()
      else if (g === 'double') void this.discardRecording()
      return
    }
    if (this.view === 'new') {
      if (side === 'L' && (g === 'tap' || g === 'double')) return this.openList()
      if (g === 'tap') void this.holdStart()
      return
    }
    if (!this.sessions.length) return void (g === 'double' ? this.exitApp() : g === 'tap' && this.openNew())
    const detail = this.view === 'detail' && !!this.selected

    if (g === 'double') {
      if (side === 'L') return this.openList()
      return detail ? this.cancelTask() : this.exitApp() // exitApp: system exit confirmation
    }
    if (!detail) { // list: swipe moves, tap opens
      if (g === 'up') this.cursor = Math.max(0, this.cursor - 1)
      else if (g === 'down') this.cursor = Math.min(this.sessions.length - 1, this.cursor + 1)
      else if (index === 0) return this.openNew()
      else return this.open(index !== undefined ? index - 1 : this.cursor)
      return this.sync()
    }
    if (g === 'tap' && side === 'L') return this.openList() // left tap: back to the session list
    const a = this.pending
    if (!a) return void (g === 'tap' && this.holdStart()) // right tap on the log: start recording
    // Choices first: any tap on the Allow/Deny list confirms the highlighted row (side reporting varies by firmware).
    if (g === 'tap') void this.decide(a.id, (index ?? 0) === 0)
  }

  private async decide(id: string, allow: boolean) {
    if (!this.relay.canControl) return this.status('Approve: remote control is off (see phone)', 4000)
    this.status(await this.relay.decide(id, allow) ? (allow ? '✓ Allowed' : '✕ Denied') : 'Approve failed (see phone)', 3000)
  }

  openNew() { this.view = 'new'; this.sync() }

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
    this.sync()
  }

  private async cancelTask() {
    const s = this.selected
    if (!s) return
    if (!this.relay.canControl) return this.status('Cancel: remote control is off (see phone)', 4000)
    this.status('■ Cancelling...')
    // The PC can only close windows it opened (phone/glasses instructions, new sessions, startup window).
    this.status(await this.relay.cancel(s.id) ? '■ Cancelled: window closed' : 'Cancel: only windows opened from phone/glasses', 4000)
  }

  private async discardRecording() {
    this.holding = false
    await this.recorder.stop()
    this.status('Recording discarded', 2000)
  }

  // Right tap on a session: record from the glasses mics until the next tap,
  // then speech-to-text on the PC and send the text to that session as an instruction.
  async holdStart() {
    if (this.holding) return
    if (this.view === 'list') return
    if (!this.relay.canControl) return this.status('Voice: remote control is off (see phone)', 4000)
    if (!this.relay.state.caps.stt) return this.status('Voice: speech-to-text not installed on PC', 4000)
    if (this.recorder.busy) return this.status('Voice: phone is recording', 3000)
    this.holding = true
    const ok = await this.recorder.start('glasses').catch(() => false)
    if (!ok) { this.holding = false; return this.status('Voice: microphone failed', 3000) }
    this.status('')
    this.overlay = recordingText(this.view === 'new' ? 'NEW session' : this.selected?.name ?? 'session')
    this.sync()
  }

  async holdEnd() {
    if (!this.holding) return
    this.holding = false
    const sessionId = this.view === 'new' ? null : this.selectedId
    this.overlay = '■  Recording stopped\n━━━━━━━━━━━━━━━━\n\nTranscribing...'
    this.sync()
    const pcm = await this.recorder.stop()
    if (pcm.length < 16000) return this.status('Voice: too short, hold longer', 3000) // < 0.5 s
    const text = await this.relay.transcribe(pcm)
    if (!text) return this.status(text === '' ? 'Voice: no speech heard' : 'Voice: transcription failed', 4000)
    this.status('… Sending')
    const sent = sessionId ? await this.relay.sendPrompt(sessionId, text) : await this.relay.newSession(text)
    if (sent && !sessionId) this.view = 'list' // the new session shows up in the list
    this.status(sent ? `▶ Sent: ${text.length > 80 ? text.slice(0, 79) + '…' : text}` : 'Voice: send failed', 6000)
  }

  private status(text: string, clearAfterMs = 0) {
    this.overlay = ''
    clearTimeout(this.voiceTimer)
    this.voice = text
    if (clearAfterMs) this.voiceTimer = setTimeout(() => { this.voice = ''; this.sync() }, clearAfterMs)
    this.sync()
  }
}
