// Relay: Claude Code hooks POST here. The phone reaches it through your cloud relay
// (server/worker, see bridge.mjs); a local SSE stream at /events is kept for testing.
// Optional (off by default): remote prompts, tool approvals, speech-to-text proxy.
// Node stdlib only. Run: npm run relay (settings from server/.env, see README).
import http from 'node:http'
import { spawn } from 'node:child_process'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { homedir } from 'node:os'
import { summarize } from './summarize.mjs'
import { loadEnv, setEnv } from './env.mjs'
import { startBridge } from './bridge.mjs'

loadEnv()
const PORT = Number(process.env.PORT ?? 8788)
const VIEW_TOKEN = process.env.CTV_TOKEN
const CONTROL_TOKEN = process.env.CTV_CONTROL_TOKEN
// Switched from the app (POST /remote, control token only); saved to server/.env so it survives restarts.
let remoteOn = process.env.CTV_REMOTE_CONTROL === '1' && !!CONTROL_TOKEN
const WHISPER_URL = (process.env.CTV_WHISPER_URL || 'http://127.0.0.1:8789').replace(/\/$/, '')
const CLAUDE_BIN = process.env.CTV_CLAUDE_BIN || 'claude'
// Folder where sessions started from the phone/glasses run (default: your home folder).
const WORK_DIR = process.env.CTV_WORK_DIR || homedir()
// Relay on Windows, Claude Code inside WSL: run `wsl --cd <cwd> -- claude ...` instead.
const VIA_WSL = process.platform === 'win32' && process.env.CTV_CLAUDE_VIA_WSL === '1'
const APPROVAL_TIMEOUT_MS = Number(process.env.CTV_APPROVAL_TIMEOUT_S ?? 240) * 1000
if (!VIEW_TOKEN) {
  console.error('CTV_TOKEN missing. Run: npm run token')
  process.exit(1)
}

const MAX_LINES = 50
const MAX_SESSIONS = 20 // glasses list holds 20 items
const MAX_BODY = 1_000_000
const MAX_AUDIO = 8_000_000 // ~4 min of 16 kHz s16le mono
const MAX_PROMPT = 4000
const RUN_TIMEOUT_MS = 30 * 60_000

// shortcut: state lives in memory only, lost on relay restart; persist to disk if that matters.
const sessions = new Map() // id -> { id, name, status, updatedAt, lines, running, cwd }
const approvals = new Map() // id -> { id, sessionId, tool, summary, createdAt, resolve }
const clients = new Set()
let sttReady = false

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
}

function safeEqual(a, b) {
  if (!b) return false
  const x = Buffer.from(String(a)), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

// 'control' implies 'view'. EventSource can't set headers, so SSE passes the token as a query param.
function roleOf(req, url) {
  const t = req.headers.authorization?.replace(/^Bearer /, '') ?? url.searchParams.get('token') ?? ''
  if (safeEqual(t, CONTROL_TOKEN)) return 'control'
  if (safeEqual(t, VIEW_TOKEN)) return 'view'
  return null
}

function send(res, code, body) {
  res.writeHead(code, { ...CORS, 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', c => {
      size += c.length
      if (size > limit) { reject(new Error('too large')); req.destroy() } else chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

const pub = ({ id, name, status, updatedAt, lines, running }) => ({ id, name, status, updatedAt, lines, running: !!running })
const pubApproval = ({ id, sessionId, tool, summary, createdAt }) => ({ id, sessionId, tool, summary, createdAt })
// stt = the local Whisper server answers (independent of the remote switch; /transcribe still needs it on).
const caps = () => ({ remote: remoteOn, stt: sttReady })
const snapshot = () => ({
  type: 'snapshot',
  sessions: [...sessions.values()].map(pub),
  approvals: [...approvals.values()].map(pubApproval),
  caps: caps(),
})

let bridge = null
function broadcast(msg) {
  const data = `data: ${JSON.stringify(msg)}\n\n`
  for (const res of clients) res.write(data)
  bridge?.broadcast(msg)
}
const pushSession = s => broadcast({ type: 'session', session: pub(s) })
const pushApprovals = () => broadcast({ type: 'approvals', approvals: [...approvals.values()].map(pubApproval) })

function addLine(s, line) {
  s.lines.push(line)
  if (s.lines.length > MAX_LINES) s.lines.splice(0, s.lines.length - MAX_LINES)
  s.updatedAt = Date.now()
}

function applyHook(p) {
  if (typeof p?.session_id !== 'string') return false
  let s = sessions.get(p.session_id)
  if (!s) {
    s = { id: p.session_id, name: `${basename(p.cwd ?? '') || 'session'} ${p.session_id.slice(0, 4)}`, status: 'idle', updatedAt: 0, lines: [] }
    sessions.set(s.id, s)
  }
  if (typeof p.cwd === 'string') s.cwd = p.cwd
  const { status, line } = summarize(p)
  if (status) s.status = status
  addLine(s, line)

  if (sessions.size > MAX_SESSIONS) {
    const oldest = [...sessions.values()].filter(x => !x.running).sort((a, b) => a.updatedAt - b.updatedAt)[0]
    if (oldest) sessions.delete(oldest.id)
    broadcast(snapshot())
  } else {
    pushSession(s)
  }
  return true
}

// Continues an existing session headlessly: `claude -p --resume <id>`, prompt on stdin.
// fresh: start a new conversation under this id instead (new session, or one with no saved conversation).
// Tool calls go through hook.mjs (CTV_REMOTE_RUN=1), which auto-allows safe tools and asks the glasses for the rest.
function runPrompt(s, text, fresh = false) {
  s.running = true
  s.status = 'working'
  addLine(s, '~ remote prompt sent')
  pushSession(s)

  const args = ['-p', fresh ? '--session-id' : '--resume', s.id, '--output-format', 'text']
  const env = { ...process.env, CTV_REMOTE_RUN: '1', WSLENV: [process.env.WSLENV, 'CTV_REMOTE_RUN'].filter(Boolean).join(':') }
  const child = VIA_WSL
    ? spawn('wsl.exe', ['--cd', s.cwd, '--', CLAUDE_BIN, ...args], { env, stdio: ['pipe', 'ignore', 'pipe'] })
    : spawn(CLAUDE_BIN, args, {
      cwd: s.cwd,
      env,
      shell: process.platform === 'win32', // resolve claude.cmd; args are validated constants + session id
      stdio: ['pipe', 'ignore', 'pipe'],
    })
  let err = ''
  s.child = child
  child.stderr.on('data', c => { err = (err + c).slice(-300) })
  const timer = setTimeout(() => child.kill(), RUN_TIMEOUT_MS)
  const finish = (ok, why) => {
    clearTimeout(timer)
    s.running = false
    s.child = null
    if (s.cancelled) { s.cancelled = false; s.status = 'done'; addLine(s, '■ cancelled from phone/glasses'); return pushSession(s) }
    // Claude Code ended without saving a conversation (e.g. opened and closed): start one under the same id.
    if (!ok && !fresh && /No conversation found/i.test(why)) {
      addLine(s, '~ no saved conversation: starting a new one in this folder')
      return runPrompt(s, text, true)
    }
    if (!ok) { s.status = 'done'; addLine(s, `! remote run failed: ${why}`.slice(0, 120)) }
    pushSession(s)
  }
  child.on('error', e => finish(false, e.code === 'ENOENT' ? `${CLAUDE_BIN} not found` : e.message))
  child.on('close', code => finish(code === 0, `exit ${code} ${err.trim().split('\n').at(-1) ?? ''}`))
  child.stdin.end(text)
}

// Stops a remote run (whole process tree: claude.cmd runs via a shell on Windows) and denies its pending approvals.
function cancelRun(s) {
  if (!s.child) return false
  s.cancelled = true
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(s.child.pid), '/T', '/F'], { stdio: 'ignore' })
  else s.child.kill()
  for (const a of [...approvals.values()]) if (a.sessionId === s.id) a.resolve('deny')
  return true
}

function waitForApproval(req, info) {
  return new Promise(resolve => {
    const id = randomUUID()
    const done = decision => {
      if (!approvals.delete(id)) return
      clearTimeout(timer)
      pushApprovals()
      resolve(decision)
    }
    const timer = setTimeout(() => done('deny'), APPROVAL_TIMEOUT_MS)
    approvals.set(id, { id, ...info, createdAt: Date.now(), resolve: done })
    req.on('close', () => done('deny')) // hook gave up (Claude Code timeout)
    pushApprovals()
  })
}

async function probeStt() {
  let ok = false
  try { ok = (await fetch(`${WHISPER_URL}/health`, { signal: AbortSignal.timeout(1500) })).ok } catch {}
  if (ok !== sttReady) {
    sttReady = ok
    broadcast({ type: 'caps', caps: caps() })
  }
}
probeStt(); setInterval(probeStt, 10_000) // model load takes ~1 min after start

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end()
  const role = roleOf(req, url)
  if (!role) return send(res, 401, { error: 'unauthorized' })
  const route = `${req.method} ${url.pathname}`

  try {
    if (route === 'GET /events') {
      res.writeHead(200, { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
      res.write(`data: ${JSON.stringify(snapshot())}\n\n`)
      clients.add(res)
      const ping = setInterval(() => res.write(': ping\n\n'), 25_000)
      req.on('close', () => { clearInterval(ping); clients.delete(res) })
      return
    }

    if (route === 'POST /hook') {
      let payload
      try { payload = JSON.parse(await readBody(req, MAX_BODY)) } catch { return send(res, 400, { error: 'bad json' }) }
      return send(res, applyHook(payload) ? 200 : 400, { ok: true })
    }

    // Everything below changes things on this PC: control token + remote switch required.
    if (role !== 'control') return send(res, 403, { error: 'control token required' })

    if (route === 'POST /remote') { // app switch: allow phone/glasses instructions
      const b = JSON.parse(await readBody(req, MAX_BODY))
      remoteOn = b.on === true
      setEnv('CTV_REMOTE_CONTROL', remoteOn ? '1' : '0')
      if (remoteOn) await probeStt()
      broadcast({ type: 'caps', caps: caps() })
      return send(res, 200, { remote: remoteOn })
    }

    if (!remoteOn) return send(res, 403, { error: '앱에서 "휴대폰·안경 지시 허용"을 켜세요' })

    if (route === 'POST /cancel') {
      const b = JSON.parse(await readBody(req, MAX_BODY))
      const s = sessions.get(b.sessionId)
      if (!s) return send(res, 404, { error: 'unknown session' })
      return cancelRun(s) ? send(res, 200, { ok: true }) : send(res, 409, { error: 'no task started from phone/glasses is running' })
    }

    if (route === 'POST /new') { // new session in the work folder
      const b = JSON.parse(await readBody(req, MAX_BODY))
      const text = str(b.text, MAX_PROMPT).trim()
      if (!text) return send(res, 400, { error: 'empty prompt' })
      if (!VIA_WSL && !existsSync(WORK_DIR)) return send(res, 409, { error: `work folder not found: ${WORK_DIR} (set CTV_WORK_DIR in server/.env)` })
      const id = randomUUID()
      const s = { id, name: `${basename(WORK_DIR) || 'session'} ${id.slice(0, 4)}`, status: 'idle', updatedAt: Date.now(), lines: [], cwd: WORK_DIR }
      sessions.set(id, s)
      runPrompt(s, text, true)
      return send(res, 202, { ok: true })
    }

    if (route === 'POST /prompt') {
      const b = JSON.parse(await readBody(req, MAX_BODY))
      const s = sessions.get(b.sessionId)
      const text = str(b.text, MAX_PROMPT).trim()
      if (!s || !/^[\w-]{8,64}$/.test(s.id)) return send(res, 404, { error: 'unknown session' })
      if (!text) return send(res, 400, { error: 'empty prompt' })
      if (!s.cwd || (!VIA_WSL && !existsSync(s.cwd))) return send(res, 409, { error: 'session folder not found on this PC' })
      if (s.running) return send(res, 409, { error: 'session is already running a remote prompt' })
      runPrompt(s, text)
      return send(res, 202, { ok: true })
    }

    if (route === 'POST /approval') { // from hook.mjs; long-polls until the user decides
      const b = JSON.parse(await readBody(req, MAX_BODY))
      const decision = await waitForApproval(req, {
        sessionId: str(b.sessionId, 64), tool: str(b.tool, 64), summary: str(b.summary, 300),
      })
      if (!res.destroyed) send(res, 200, { decision })
      return
    }

    if (route === 'POST /approval/decide') {
      const b = JSON.parse(await readBody(req, MAX_BODY))
      const a = approvals.get(b.id)
      if (!a) return send(res, 404, { error: 'no such approval (expired?)' })
      a.resolve(b.allow === true ? 'allow' : 'deny')
      return send(res, 200, { ok: true })
    }

    if (route === 'POST /transcribe') {
      if (!sttReady) return send(res, 503, { error: 'speech-to-text not set up (see server/whisper)' })
      const audio = await readBody(req, MAX_AUDIO)
      const r = await fetch(`${WHISPER_URL}/transcribe`, { method: 'POST', body: audio, signal: AbortSignal.timeout(120_000) })
      return send(res, r.ok ? 200 : 502, r.ok ? await r.json() : { error: 'transcription failed' })
    }
  } catch (e) {
    return send(res, 400, { error: e.message === 'too large' ? 'body too large' : 'bad request' })
  }

  send(res, 404, { error: 'not found' })
}).listen(PORT, () => { // all interfaces: WSL hooks may reach a Windows relay via the host IP
  console.log(`relay on :${PORT} (remote control ${remoteOn ? 'ON' : 'off'})`)
  const { CTV_WORKER_URL: workerUrl, CTV_AGENT_SECRET: secret } = process.env
  if (!workerUrl || !secret) return console.log('cloud relay not set up — run: node worker/deploy.mjs')
  bridge = startBridge({ workerUrl, secret, viewToken: VIEW_TOKEN, controlToken: CONTROL_TOKEN, port: PORT, snapshot })
})
