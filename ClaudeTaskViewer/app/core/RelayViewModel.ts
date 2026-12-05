import { type RelayConnection, connectRelay, toBase64 } from './relayClient'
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
  private conn: RelayConnection | null = null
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
    this.set({ token, control, notice: '연결하는 중…' })
    this.storage.saveRelay(token, control)
    this.conn?.close()
    this.conn = connectRelay(this.state.url, token, control, {
      sessions: update => {
        this.set({ sessions: byRecent(update(this.state.sessions)) })
        clearTimeout(this.saveTimer)
        this.saveTimer = window.setTimeout(() => this.storage.saveSessions(this.state.sessions), 1000)
      },
      approvals: approvals => this.set({ approvals }),
      caps: caps => this.set({ caps }),
      state: conn => this.set(conn === 'connected' && this.state.notice === '연결하는 중…' ? { conn, notice: undefined } : { conn }),
      pcOnline: online => this.set({ notice: online ? undefined : 'PC가 꺼져 있거나 서버가 실행 중이 아니에요. PC에서 start를 실행하세요.' }),
    })
  }

  disconnect() {
    this.conn?.close()
    this.conn = null
    this.storage.saveRelay('', '')
    this.set({ token: '', control: '', conn: 'off', approvals: [], caps: { remote: false, stt: false }, notice: undefined })
  }

  applyPairing(result: Pairing | 'cancel' | 'invalid') {
    if (result === 'cancel') return
    if (result === 'invalid') {
      this.set({ notice: 'QR을 읽지 못했어요. PC 브라우저에 열린 QR이 화면에 꽉 차게 다시 찍어주세요.' })
      return
    }
    this.connect(result.token, result.control)
  }

  notify(notice: string | undefined) { this.set({ notice }) }

  async sendPrompt(sessionId: string, text: string): Promise<boolean> {
    return this.call('/prompt', { sessionId, text })
  }

  // App switch for phone/glasses instructions; the PC broadcasts the new caps back.
  async setRemote(on: boolean): Promise<boolean> {
    return this.call('/remote', { on })
  }

  // New Claude session in the PC work folder (CTV_WORK_DIR).
  // Resolves to the new session id (null on failure).
  async newSession(text: string): Promise<string | null> {
    try {
      if (!this.conn) throw new Error('서버에 연결되지 않았어요')
      return (await this.conn.call('/new', { text }))?.id ?? null
    } catch (e) {
      this.notify(`요청 실패: ${(e as Error).message}`)
      return null
    }
  }

  // Open this session in a terminal window on the PC (shows up in claude.ai/code with Remote Control).
  openOnPc(sessionId: string): Promise<boolean> { return this.call('/open', { sessionId }) }

  cancel(sessionId: string): Promise<boolean> { return this.call('/cancel', { sessionId }) }

  async decide(id: string, allow: boolean): Promise<boolean> {
    // Optimistic: hide it now; the relay broadcasts the real list right after.
    this.set({ approvals: this.state.approvals.filter(a => a.id !== id) })
    return this.call('/approval/decide', { id, allow })
  }

  async transcribe(pcm: Uint8Array): Promise<string | null> {
    try {
      if (!this.conn) throw new Error('서버에 연결되지 않았어요')
      const r = await this.conn.call('/transcribe', toBase64(pcm), 120_000) // model load can be slow
      return typeof r.text === 'string' ? r.text : ''
    } catch (e) {
      this.notify(`음성 인식 실패: ${(e as Error).message}`)
      return null
    }
  }

  private async call(path: string, body: unknown): Promise<boolean> {
    try {
      if (!this.conn) throw new Error('서버에 연결되지 않았어요')
      await this.conn.call(path, body)
      return true
    } catch (e) {
      this.notify(`요청 실패: ${(e as Error).message}`)
      return false
    }
  }
}
