import { connectRelay, controlCall } from './relayClient'
import { type Approval, type Caps, type ConnState, type Session, byRecent } from './session'
import type { Storage } from './storage'
import type { Pairing } from './pairing'
import { Observable } from './observable'

export interface RelayState {
  url: string // fixed at build time from .env
  token: string
  control: string // empty = view-only
  conn: ConnState
  caps: Caps
  sessions: Session[] // newest first
  approvals: Approval[] // pending tool approvals, oldest first
  notice?: string
}

// Shared state for every screen: relay connection, sessions, approvals, and control actions.
export class RelayViewModel extends Observable<RelayState> {
  private disconnect: (() => void) | null = null
  private saveTimer = 0
  private storage: Storage

  constructor(storage: Storage, url: string, initial: Pick<RelayState, 'token' | 'control' | 'sessions'>) {
    super({ ...initial, url, sessions: byRecent(initial.sessions), approvals: [], caps: { remote: false, stt: false }, conn: 'off' })
    this.storage = storage
  }

  // Remote actions need the control token AND the relay switch.
  get canControl() { return !!this.state.control && this.state.caps.remote }

  start() {
    if (!this.state.url) return this.set({ notice: '서버 주소 없이 빌드됐어요. PC의 ClaudeTaskViewer/.env에 CTV_RELAY_ORIGINS를 적고 다시 빌드하세요.' })
    if (this.state.token) this.connect(this.state.token, this.state.control)
  }

  connect(token: string, control = '') {
    if (!this.state.url) return this.start()
    this.set({ token, control, notice: undefined })
    this.storage.saveRelay(token, control)
    this.disconnect?.()
    this.disconnect = connectRelay(this.state.url, token, {
      sessions: update => {
        this.set({ sessions: byRecent(update(this.state.sessions)) })
        clearTimeout(this.saveTimer)
        this.saveTimer = window.setTimeout(() => this.storage.saveSessions(this.state.sessions), 1000)
      },
      approvals: approvals => this.set({ approvals }),
      caps: caps => this.set({ caps }),
      state: conn => this.set({ conn }),
    })
  }

  applyPairing(result: Pairing | 'cancel' | 'invalid') {
    if (result === 'cancel') return
    if (result === 'invalid') {
      this.set({ notice: 'QR을 읽지 못했어요. 터미널의 QR이 화면에 꽉 차게 다시 찍어주세요.' })
      return
    }
    this.connect(result.token, result.control)
  }

  notify(notice: string | undefined) { this.set({ notice }) }

  async sendPrompt(sessionId: string, text: string): Promise<boolean> {
    return this.call('/prompt', JSON.stringify({ sessionId, text }))
  }

  async decide(id: string, allow: boolean): Promise<boolean> {
    // Optimistic: hide it now; the relay broadcasts the real list right after.
    this.set({ approvals: this.state.approvals.filter(a => a.id !== id) })
    return this.call('/approval/decide', JSON.stringify({ id, allow }))
  }

  async transcribe(pcm: Uint8Array): Promise<string | null> {
    try {
      const r = await controlCall(this.state.url, this.state.control, '/transcribe', pcm as BodyInit, false)
      return typeof r.text === 'string' ? r.text : ''
    } catch (e) {
      this.notify(`음성 인식 실패: ${(e as Error).message}`)
      return null
    }
  }

  private async call(path: string, body: string): Promise<boolean> {
    try {
      await controlCall(this.state.url, this.state.control, path, body)
      return true
    } catch (e) {
      this.notify(`요청 실패: ${(e as Error).message}`)
      return false
    }
  }
}
