// Interactive setup: asks for the two personal values and writes ClaudeTaskViewer/.env.
// Relay URL defaults to the one server/scripts/install saved in server/.env.
// Usage: npm run setup   (npm run beta runs it automatically when .env is missing or unfilled)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline/promises'

const envPath = fileURLToPath(new URL('../.env', import.meta.url))
const serverEnvPath = fileURLToPath(new URL('../server/.env', import.meta.url))
const placeholder = /YOUR-|yourname|example\.com|com\.example\./

const read = p => existsSync(p) ? Object.fromEntries(readFileSync(p, 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])) : {}
const keep = v => v && !placeholder.test(v) ? v : ''

export const validPackageId = id => /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(id)
// Comma-separated list allowed (extra origins, e.g. http://localhost:8790 for wrangler dev).
export const validOrigin = u => u.split(',').every(o => /^https?:\/\/[^\s/*,]+$/.test(o.trim()))

export function needsSetup() {
  const env = read(envPath)
  return !keep(env.CTV_PACKAGE_ID) || !keep(env.CTV_RELAY_ORIGINS)
}

export async function setup() {
  const env = read(envPath)
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const ask = async (q, def, ok, hint) => {
    for (;;) {
      const a = (await rl.question(def ? `${q}\n  [Enter = ${def}] > ` : `${q}\n  > `)).trim() || def
      if (a && ok(a)) return a
      console.log(`  ✗ ${hint}`)
    }
  }
  console.log('\n== 플러그인 설정 (ClaudeTaskViewer/.env에 저장됩니다)\n')
  const pkg = await ask(
    '1) 내 앱 ID: 다른 사람과 겹치지 않는 이름. 영어 소문자와 점으로 (예: com.hong.claudetaskviewer)',
    keep(env.CTV_PACKAGE_ID), validPackageId, '영어 소문자/숫자와 점만, 점이 최소 1개 (예: com.hong.claudetaskviewer)')
  const url = await ask(
    '2) Relay URL: PC 설치 스크립트 마지막에 나온 주소 (https://claude-task-viewer.<이름>.workers.dev)',
    keep(env.CTV_RELAY_ORIGINS) || keep(read(serverEnvPath).CTV_WORKER_URL), validOrigin, 'https:// 로 시작하는 주소 하나 (끝에 / 나 경로 없이)')
  rl.close()
  writeFileSync(envPath, `CTV_PACKAGE_ID=${pkg}\nCTV_RELAY_ORIGINS=${url}\n`)
  console.log('\n✓ 저장했어요. 바꾸려면 언제든 npm run setup 을 다시 실행하세요.\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await setup()
