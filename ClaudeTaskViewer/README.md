# Claude Task Viewer

PC에서 돌아가는 **Claude Code의 작업 상황을 Even G2 안경과 휴대폰에서 실시간으로 보는** Even Hub 플러그인입니다.

```
[PC: Claude Code] --hooks--> [PC: 중계 서버] ==WebSocket(밖으로 연결)==> [내 Cloudflare Worker] <==WebSocket== [휴대폰: Even 앱 > 이 플러그인] --> [안경]
```

- **중계 서버**: PC에서 실행하는 작은 Node 서버입니다. Claude Code가 보낸 이벤트를 모아 두었다가 플러그인에 실시간으로 보냅니다.
- **클라우드 중계 (Cloudflare Worker)**: 내 Cloudflare 계정에 배포하는 작은 중계소입니다. PC와 휴대폰이 둘 다 **밖으로** 접속해서 만나므로 포트포워딩·도메인이 필요 없고, 주소는 `https://<Worker 이름>.<계정 이름>.workers.dev`로 고정입니다. Durable Objects + Hibernation으로 **무료 플랜** 안에서 동작합니다.
- **플러그인**: Even 앱 안에서 실행됩니다. 휴대폰 화면에는 설정과 세션 목록을, 안경에는 세션 목록과 실시간 작업 로그를 보여줍니다.
- **토큰**: 중계 서버에 아무나 접속하지 못하게 하는 비밀번호입니다. **직접 만드는 값이며, 어디서 발급받는 것이 아닙니다.** 보기 토큰과 제어 토큰 두 개가 있습니다.
- **원격 제어 (앱 스위치, 기본 꺼짐)**: 휴대폰에서 지시를 보내면 PC의 같은 세션이 이어서 작업하고, 위험한 도구는 안경 탭으로 허용/거부합니다.
- **음성 입력 (선택, 추가 설치)**: 휴대폰 마이크로 말하면 내 PC의 Whisper가 글자로 바꿔줍니다.
- **사용 설명서**: 휴대폰 화면 오른쪽 위 **설명서** 버튼을 누르면 팝업으로 사용법을 볼 수 있습니다.


## 프로젝트 목표

**스토어 공개 앱이 아니라, 각자 자기 Even 계정의 Beta 채널에 개인 설정으로 설치해서 쓰는 도구입니다.**

- Even 플러그인은 `app.json` 허용 목록에 적힌 주소로만 접속할 수 있고(와일드카드 불가), 이 목록은 패키징할 때 고정됩니다. 서버 주소는 사람마다 다르므로 **패키지 하나로 모두를 지원할 수 없습니다.**
- 그래서 이 저장소는 **템플릿**입니다. 사용하는 사람이 자기 서버 주소와 앱 ID를 `.env`에 적고, 직접 패키징해서, **자기 계정의 Beta로 올려** 씁니다.
- Beta는 심사가 없고(심사는 Public 제출 때만), 안경 메뉴에서 바로 실행되며, 폰을 잠가도 유지됩니다.

---

## 시작하기 전에 (요약)

### 1. 준비물

**필수** (순서대로 하세요)

| # | 할 일 | 링크 |
|---|---|---|
| 1 | Claude Code를 설치하세요. | [설치 안내](https://docs.claude.com/en/docs/claude-code/setup) |
| 2 | `claude-task-viewer-<버전>.zip`을 받아 압축을 푸세요. (PC 서버 + 플러그인 전체) | [Releases](https://github.com/HongIsaac01/Project_SmartGlass_EvenG2_2026/releases) |
| 3 | Cloudflare에 가입하고 **Hello World Worker를 하나 배포**하세요. → [4-1](#4-1-cloudflare-계정-준비-한-번-약-3분) | [가입](https://dash.cloudflare.com/sign-up) |
| 4 | Even 개발자 계정에 로그인하세요. Even 앱 계정을 쓰세요. | [hub.evenrealities.com](https://hub.evenrealities.com/login) |
| 5 | 휴대폰 Even 앱 → Hardware → **Enable Developer Mode**를 켜세요. | — |

**자동 설치** (직접 설치하지 않아도 됩니다)

| 프로그램 | 설치 시점 | 직접 설치하려면 |
|---|---|---|
| Node.js | `install` 실행 시 | 22 이상을 설치하세요: [nodejs.org](https://nodejs.org/en/download) |
| Python | `whisper/setup` 실행 시 | 3.9 이상을 설치하세요: [python.org](https://www.python.org/downloads/) |

**선택**

| 프로그램 | 용도 | 링크 |
|---|---|---|
| VS Code | 터미널을 편하게 쓰려면 설치하세요. | [code.visualstudio.com](https://code.visualstudio.com/) |

### 2. 터미널 여는 법

`npm run ...` 같은 명령어는 터미널에 붙여넣고 Enter를 누르세요.

- **Windows**: 폴더를 열고 탐색기 주소창에 `cmd`를 입력한 뒤 Enter를 누르세요.
  - `install.bat`이 PowerShell에서 `npm`이 실행되도록 자동 설정합니다. 그래도 "npm.ps1 파일을 로드할 수 없습니다"가 나오면 아래 한 줄을 PowerShell에 실행하세요. 또는 `cmd`를 쓰세요.
    ```
    Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
    ```
- **VS Code**: 파일 → 폴더 열기 → `ClaudeTaskViewer`를 선택하세요. 보기 → 터미널(``Ctrl + ` ``)을 여세요. (VS Code 터미널도 기본이 PowerShell이라 위 오류가 나면 같은 방법으로 해결하세요)
- **Linux**: `Ctrl + Alt + T`를 누르고 `cd 폴더경로`를 입력하세요.

`.bat` / `.sh` 파일은 더블클릭해서 실행하세요.
"Windows의 PC 보호" 창이 뜨면 **추가 정보 → 실행**을 누르세요.

### 3. 파일 위치

| 용도 | 실행할 것 |
|---|---|
| PC 설치 | `server/scripts/install.bat` (Windows) · `install.sh` (Linux) |
| 서버 켜기 / 끄기 / 자동 실행 | `server/scripts/start` · `stop` · `autostart` |
| 음성 입력 설치 (선택) | `server/whisper/setup.bat` · `setup.sh` (실행은 `start`가 같이 함) |
| 플러그인 설정 | `ClaudeTaskViewer` 폴더에서 `npm run setup` |
| 플러그인 업로드 | `ClaudeTaskViewer` 폴더에서 `npm run beta` (새 zip 받은 뒤엔 `npm run beta -- --bump`) |

---

## 처음 설정 순서

A를 먼저 하고 B·C는 나중에 해도 됩니다.

### A. PC 설치

1. Cloudflare에서 Hello World Worker를 배포하세요. → [4-1](#4-1-cloudflare-계정-준비-한-번-약-3분)
2. `ClaudeTaskViewer/server/scripts/install.bat` (Windows) / `install.sh` (Linux)를 실행하세요.
   - Node.js, 토큰, Claude Code hook 연결, 중계 서버 배포는 자동으로 진행됩니다.
   - Worker 이름을 입력하세요. 주소 앞부분이 됩니다. (Enter = `claude-task-viewer`)
   - 브라우저가 열리면 Cloudflare에 로그인하고 **Allow**를 누르세요.
   - 마지막에 **Relay URL**이 나옵니다. 자동 저장됩니다.
3. Fusion 360 MCP를 Claude Code에 연결하세요. → [Fusion MCP 연결](#fusion-360-mcp를-claude-code에-연결하기-필수)
4. **Windows: PC를 다시 시작하세요.** (또는 로그아웃 후 다시 로그인)
   - 2번에서 Node.js가 새로 설치됐다면 꼭 하세요. 안 하면 `start.bat`이 "Node.js not found"로 멈춥니다.
5. `server/scripts/start.bat` / `start.sh`를 실행하세요. 브라우저에 QR이 열립니다.

### B. 플러그인 설치

5. `ClaudeTaskViewer` 폴더에서 터미널을 열고 `npm install`을 실행하세요.
6. `npm run setup`을 실행하세요.
   - 앱 ID를 입력하세요. 예: `com.hong.claudetaskviewer` (영어 소문자, 다른 사람과 겹치지 않게)
   - Relay URL은 Enter를 누르세요. (A-2에서 저장된 값. 비어 있으면 A-2의 Relay URL을 붙여넣으세요.)
7. `npx evenhub login` → `npm run register`를 실행하고, 메일로 온 테스터 초대를 수락하세요. (처음 한 번) → [Beta 설치](#평소-사용-내-계정에-beta로-설치-최종-목표-심사-없음)
8. `npm run beta`를 실행하세요.
9. 휴대폰 Even 앱 → Me → Beta tester → **Install**을 누르세요.

### C. 연결

10. 플러그인에서 **QR로 연결**을 누르고 A-5의 QR을 스캔하세요.

### 매일 사용

- PC에서 `start`를 실행하세요.
- 부팅 시 자동 실행하려면 `server/scripts/autostart install`을 실행하세요. → [실행 스크립트](#실행-스크립트-켜기--끄기--자동-실행)
- 휴대폰·안경에서 지시하려면 앱 첫 화면의 **휴대폰·안경 지시 허용** 스위치를 켜세요. → [원격 제어](#원격-제어-앱에서-지시하고-안경에서-허용하기-앱-스위치-기본-꺼짐)
- (선택) 음성 입력을 쓰려면 `server/whisper/setup`을 실행하고 `stop` → `start`로 서버를 다시 켠 뒤 앱에서 스위치를 켜세요. 자동 실행은 `autostart`에 포함됩니다. → [음성 입력](#음성-입력-로컬-whisper-선택-추가-설치)
- 휴대폰·웹(Claude 앱)에서 Claude Code 대화를 보려면 → [Remote Control](#휴대폰웹에서-claude-code-대화-보기-remote-control-추천)
- **(필수)** Fusion 360 MCP를 Claude Code에 연결하세요. → [Fusion MCP 연결](#fusion-360-mcp를-claude-code에-연결하기-필수)

> 개발 중에는 8~9번 대신 `npx evenhub qr`(플러그인 화면을 여는 QR)을 써도 됩니다. 10번 QR(서버 연결용)과는 다릅니다.

## 폴더 구조

```
ClaudeTaskViewer/
  app/        휴대폰 화면 + 공유 로직 (Even Hub 플러그인)
    main.ts     진입점: Model → ViewModel → View 조립
    core/       공유 Model/ViewModel: 세션 타입, 중계 서버 연결, 저장소, QR, 마이크 녹음, RelayViewModel
    phone/      휴대폰 화면: PhoneViewModel + PhoneView (HTML, Toss TDS 스타일)
  glasses/    안경 화면: GlassesViewModel + GlassesView (Even SDK 컨테이너, 터치 입력)
  server/     내 PC에서 도는 것들 (플러그인에 포함되지 않음)
    relay/      중계 서버, Claude Code hook, 토큰·QR 도구, hooks 설정 예시
    scripts/    켜기 / 끄기 / 자동 실행 (sh, bat)
    worker/     클라우드 중계 (Cloudflare Worker + Durable Object) 코드와 배포 스크립트
    whisper/    음성 인식 추가 설치 (선택, 기본 설치에 미포함)
    .env        토큰과 설정 (자동 생성, git 제외)
```

플러그인 패키지는 `app/` + `glasses/`를 빌드한 결과물이고, `server/`는 PC에서만 실행합니다.

## PC 쪽만 설치하기 (저장소 전체 불필요)

PC에는 `server/` 폴더만 있으면 됩니다.

1. [Releases](https://github.com/HongIsaac01/Project_SmartGlass_EvenG2_2026/releases)에서 `claude-task-viewer-server-<버전>.zip`(서버만)을 받아 압축을 푸세요.
2. [Cloudflare에 가입](#4-1-cloudflare-계정-준비-한-번-약-3분)하세요.
3. `scripts\install.bat` (Windows) / `scripts/install.sh` (Linux)를 실행하세요. Node.js는 자동 설치됩니다.
4. `scripts\start.bat` / `scripts/start.sh`로 서버를 켜세요.
5. (선택) 음성 입력: `install` 마지막에 "Install voice input too?"가 나오면 `y`를 입력하세요. 나중에 설치하려면 `whisper/setup`을 실행하세요. Python은 자동 설치됩니다.

> Linux에서 권한 오류가 나면 `chmod +x scripts/*.sh whisper/*.sh`를 실행하세요.
> zip 기준으로는 README의 `server/` 경로에서 `server/`를 빼고 읽으세요.

### 서버 zip 만들기 (개발자)
```bash
npm run release:server          # → release/claude-task-viewer-server-<버전>.zip
```
- `.env`(토큰), 로그, `node_modules`, `.venv`는 들어가지 않습니다.
- GitHub에 자동으로 올리려면 `server/package.json`의 `version`을 올리고 태그를 푸시합니다. GitHub Actions가 테스트 후 Release를 만들고 zip을 붙입니다.
  ```bash
  git tag server-v0.2.0 && git push origin server-v0.1.0
  ```

## 준비물

- **Cloudflare 계정** ([무료 가입](https://dash.cloudflare.com/sign-up)). 도메인은 필요 없습니다.
- Node.js 22 이상 — **설치 스크립트가 자동으로 설치**합니다. 직접 받으려면: [Node.js](https://nodejs.org/en/download). Worker 배포 도구(wrangler)는 설치 없이 `npx`로 실행됩니다.
- Windows에서 Claude Code hook을 쓰려면 Windows에도 Node가 있어야 합니다(설치 스크립트가 설치).
- Even 앱이 설치된 휴대폰, Even G2 안경 (개발 중에는 `evenhub-simulator`로 대체 가능)

```bash
cd ClaudeTaskViewer
npm install
```

---

## 1단계: 토큰 만들기

```bash
npm run token
```

- 랜덤 토큰을 만들어 `ClaudeTaskViewer/.env`에 `CTV_TOKEN=...` 형태로 저장하고, 화면에 출력합니다.
- 이미 토큰이 있으면 새로 만들지 않고 기존 값을 보여줍니다.
- 중계 서버와 hook 모두 이 `server/.env`를 자동으로 읽습니다. 환경변수를 따로 설정할 필요가 없습니다.
- 출력된 토큰은 **3단계에서 휴대폰에 한 번 입력**합니다.

### 토큰을 바꾸고 싶을 때 (유출이 의심될 때)

```bash
npm run token:rotate
```

그다음 중계 서버를 재시작하고, 휴대폰 플러그인에서 새 토큰을 다시 입력하세요. hook은 `server/.env`를 매번 새로 읽으므로 따로 할 일이 없습니다.

### 토큰 취급 주의

- `.env`는 `.gitignore`에 들어 있습니다. **커밋하거나 채팅, 스크린샷으로 공유하지 마세요.**
- Worker 주소는 인터넷에 공개되어 있습니다. 토큰(휴대폰)과 연결 비밀값(PC, `CTV_AGENT_SECRET`)이 잠금장치입니다.
- 플러그인은 WebSocket 연결 주소에 `?token=`을 붙여 인증합니다(브라우저 WebSocket은 인증 헤더를 못 붙입니다). Worker는 토큰 원문이 아니라 **해시만** 보관합니다. 이상하면 바로 교체하세요(`npm run token:rotate` → 서버 재시작 → QR 다시 찍기).

---

## 2단계: 중계 서버 실행

```bash
npm run relay
# relay on :8788
```

- 기본 포트는 **8788**입니다. 8787은 다른 개발 도구와 자주 겹쳐서 피했습니다.
- 포트를 바꾸려면 `server/.env`에 `PORT=9000`처럼 추가하세요. 바꾼다면 hook용 `CTV_RELAY_URL`도 같은 포트로 맞춰야 합니다. 이 포트는 PC 안에서만 쓰입니다(휴대폰은 Worker로 접속).
- 서버는 세션 정보를 **메모리에만** 저장합니다. 재시작하면 목록이 비워집니다. 플러그인은 마지막 상태를 휴대폰에 저장해 두므로 화면이 바로 사라지지는 않습니다.
- 동작 확인:
  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8788/events?token=틀린값"   # 401이면 정상
  ```

---

## 3단계: Claude Code hooks 연결

**자동으로 됩니다.** `install`과 `start`가 Claude Code 설정(`~/.claude/settings.json`)에 hook을 추가합니다. `start`는 hook이 없을 때만 추가합니다.

- hook이 추가된 뒤에는 **열려 있던 Claude Code를 껐다 켜세요.** 그래야 세션이 휴대폰·안경에 나타납니다.
- 안경에 "Waiting for Claude Code"만 보이면 `server` 폴더에서 `npm run hooks`를 실행하고 Claude Code를 다시 켜세요.

- 파일이 없으면 새로 만듭니다. 기존 설정과 다른 hook은 그대로 둡니다.
- 경로는 지금 폴더 위치로 자동으로 채워집니다. 직접 복붙하지 않아도 됩니다.
- 폴더를 옮겼다면 `server` 폴더에서 `npm run hooks`를 다시 실행하세요.
- 제거하려면 `node relay/hooks-install.mjs --remove`를 실행하세요. 직전 설정은 `settings.json.bak`에 남습니다.
- 설정 위치는 자동으로 찾습니다. Windows와 WSL 양쪽에 Claude Code 설정이 있으면 목록이 나옵니다. 번호를 입력하세요.

직접 넣고 싶으면 `server/relay/claude-settings.example.json`의 `hooks`를 설정 파일에 합치고, `/ABSOLUTE/PATH/TO/ClaudeTaskViewer`를 실제 폴더 경로로 바꾸세요. 모든 항목이 같은 `hook.mjs` 하나를 가리킵니다.

참고:
- hook은 `curl`이나 셸 변수 없이 Node로만 동작하므로 WSL과 Windows에서 같은 방식으로 씁니다.
- 중계 서버가 꺼져 있거나 응답이 없어도 2초 뒤 조용히 끝납니다. Claude Code 작업을 막지 않습니다.
- 중계 서버가 다른 PC나 포트에 있다면 `server/.env`에 `CTV_RELAY_URL=http://주소:포트`를 추가하세요.
- **WSL과 Windows에서 Claude Code를 둘 다 쓴다면** 각각의 settings.json에 넣으세요. 중계 서버는 한 곳(예: WSL)에서만 실행하면 됩니다. WSL2는 `localhost`를 Windows와 공유하므로 Windows hook도 `http://localhost:8788`로 도달합니다.

확인: Claude Code에서 아무 작업이나 시키고 아래를 실행해 보세요.
```bash
curl -sN -m 2 "http://localhost:8788/events?token=$(grep ^CTV_TOKEN= server/.env | cut -d= -f2)"
# data: {"type":"snapshot","sessions":[...]}  ← 세션이 보이면 성공
```

---

## 4단계: 클라우드 중계 배포 (Cloudflare Worker, 무료)

PC와 휴대폰이 직접 연결되지 않고, **내 Cloudflare 계정의 Worker**에서 만납니다. 둘 다 밖으로 접속하므로 공유기 설정·도메인·터널 프로그램이 필요 없습니다.

```
PC 중계 서버 ──(밖으로 WebSocket, 비밀값)──▶ Worker ◀──(WebSocket, 토큰)── 휴대폰 플러그인
```

- 주소: `https://<Worker 이름>.<계정 이름>.workers.dev` (고정)
- **무료 플랜**으로 충분합니다. 연결은 [WebSocket Hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)을 써서, 메시지가 없을 때는 실행 시간이 차감되지 않습니다. 무료 한도(하루 요청 10만·실행 13,000 GB-s)를 넘으면 요금이 아니라 그날 오류가 납니다 — [요금 안내](https://developers.cloudflare.com/durable-objects/platform/pricing/).
- Worker는 세션 내용을 **저장하지 않고** 전달만 합니다. 저장하는 것은 토큰의 해시뿐입니다.

### 4-1. Cloudflare 계정 준비 (한 번, 약 3분)

1. [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up)에서 가입하세요. 메일로 온 인증 링크를 누르세요. 결제 수단은 필요 없습니다.
2. 대시보드 왼쪽 **Compute (Workers) → Workers & Pages**를 여세요.
3. **Create** → **Hello World** 템플릿 → **Deploy**를 누르세요.
   - 처음이면 **계정 이름**(workers.dev 하위 도메인)을 정하라는 화면이 나옵니다. 원하는 영문 이름을 입력하세요.
   - 이 단계를 해야 계정의 workers.dev 주소가 활성화됩니다.
   - 배포한 Hello World Worker는 지워도 됩니다.
4. 주소는 `https://<Worker 이름>.<계정 이름>.workers.dev` 형태입니다.
   - **계정 이름**: 3번에서 정한 이름. 확인: Workers & Pages 오른쪽 **Account details → Subdomain**
   - **Worker 이름**: 4-2 설치 중에 입력합니다. (Enter = `claude-task-viewer`)
   - 예: `https://my-claude.hong.workers.dev`

> 도메인, DNS, 터널 프로그램은 필요 없습니다. 안내: [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

### 4-2. 설치 스크립트로 배포 (추천)

| OS | 실행 |
|---|---|
| **Windows** (WSL 사용자 포함, Windows에서 실행) | 탐색기에서 `server\scripts\install.bat` 더블클릭, 또는 명령 프롬프트에서 실행 |
| **Linux** | `./server/scripts/install.sh` |

진행 순서 (화면에 `== 1/3`, `== 2/3`, `== 3/3` 으로 표시됩니다):
1. **Node.js 22+** 가 없으면 설치합니다 (Windows: winget, Linux: NodeSource — sudo 비밀번호를 물어봅니다).
2. 서버 패키지를 설치하고 **토큰**을 만들어 `server/.env`에 저장합니다.
3. **Cloudflare 배포** — Cloudflare 공식 배포 도구 [wrangler](https://developers.cloudflare.com/workers/wrangler/)를 `npx`로 실행합니다(별도 설치 없음).
   1. 브라우저가 열리고 Cloudflare 로그인 화면이 나옵니다 → 로그인 → **Allow(허용)** 를 누릅니다. 터미널에 `Successfully logged in`이 뜹니다.
   2. Worker 이름을 물어봅니다. 입력하거나 Enter(= `claude-task-viewer`)를 누르세요.
   3. Worker와 Durable Object가 내 계정에 배포됩니다. (실패하면 4-1의 3번 Hello World 배포를 먼저 하세요)
   4. PC 연결용 비밀값(`AGENT_SECRET`)을 Worker에 등록합니다.
   5. `server/.env`에 `CTV_WORKER_NAME`, `CTV_WORKER_URL`, `CTV_AGENT_SECRET`가 저장됩니다.

마지막에 이렇게 출력되면 성공입니다:
```
Relay URL: https://<Worker 이름>.<계정 이름>.workers.dev
Copy this URL: paste it when  npm run setup  asks for the Relay URL.
```
이 주소를 4-4에서 씁니다.

**배포 확인**
- 브라우저로 Relay URL을 열면 `Claude Task Viewer relay is running.` 이 보입니다.
- Cloudflare 대시보드 **Workers & Pages** 목록에 입력한 Worker 이름이 생깁니다.
- PC에서 서버를 켜면(`start`) 터미널/로그에 `cloud relay connected: https://…workers.dev` 가 나옵니다.

### 4-3. 직접 배포하기 (스크립트 없이 / 다시 배포)

코드를 업데이트했거나 4-2의 3단계만 다시 하고 싶을 때:
```bash
cd server
npm run deploy                # = node worker/deploy.mjs, 다시 실행해도 안전 (비밀값 유지)
```

wrangler 명령을 직접 쓰고 싶다면 (`server/worker` 폴더에서):
```bash
npx wrangler@4 login                          # 브라우저 로그인
npx wrangler@4 deploy --name <Worker 이름>     # Worker + Durable Object 배포, 주소 출력
npx wrangler@4 secret put AGENT_SECRET --name <Worker 이름>   # 비밀값 입력 (긴 랜덤 문자열)
```
그다음 `server/.env`에 직접 적습니다:
```ini
CTV_WORKER_URL=https://<Worker 이름>.<계정 이름>.workers.dev
CTV_AGENT_SECRET=<위에서 입력한 비밀값>
```

**관리**
- 사용량 보기: 대시보드 → Workers & Pages → `claude-task-viewer` → **Metrics**. 무료 한도는 하루 기준이며 매일 오전 9시(한국)에 초기화됩니다.
- 로그 보기: `npx wrangler@4 tail` (`server/worker`에서) 또는 대시보드 **Logs**.
- 삭제: 대시보드 → `claude-task-viewer` → **Settings → Delete**.
- 다른 PC로 옮길 때: 새 PC에서 install을 다시 실행하면 같은 Worker를 업데이트하고 새 비밀값으로 바꿉니다(예전 PC는 연결이 끊깁니다).

**자주 나는 문제**
| 증상 | 해결 |
|---|---|
| `You need to register a workers.dev subdomain` | 4-1의 3번(Hello World Worker 배포) 후 다시 실행 |
| 브라우저가 안 열림 (WSL/원격) | 터미널에 나온 로그인 URL을 복사해 브라우저에 붙여넣기 |
| `Durable Objects ... free plan` / migration 오류 | `server/worker/wrangler.toml`의 `new_sqlite_classes` 를 바꾸지 마세요 (무료 플랜은 SQLite 방식만 지원) |
| 서버에 `cloud relay not set up` | `server/.env`에 `CTV_WORKER_URL`, `CTV_AGENT_SECRET`가 있는지 확인 → 없으면 `npm run deploy` |

### 4-4. 내 설정 적기 (`.env`)

`app.json`은 **공용 템플릿**이라 직접 고치지 않습니다. 내 값은 `ClaudeTaskViewer/.env`에 들어갑니다. **직접 파일을 만들 필요 없이** 아래 명령으로 질문에 답하면 저장됩니다. (`npm run beta`도 설정이 비어 있으면 이 질문을 먼저 띄웁니다.)

```bash
npm run setup
```

결과로 만들어지는 `.env` 내용(직접 편집해도 됩니다):

```ini
CTV_PACKAGE_ID=com.yourname.claudetaskviewer                       # 내 앱 ID (전 세계에서 유일, 소문자 역도메인)
CTV_RELAY_ORIGINS=https://<Worker 이름>.<계정 이름>.workers.dev   # 4-2에서 나온 Relay URL
```

- 패키징할 때 `app.json` + `.env` → **`app.local.json`**이 자동 생성되고, 이 파일이 패키지에 들어갑니다. `.env`와 `app.local.json`은 git에 올라가지 않으므로, **내 주소가 공개 저장소에 실수로 올라갈 일이 없습니다.**
- **첫 번째 주소가 앱이 실제로 접속하는 서버 주소**로 빌드에 들어갑니다. 나머지는 허용 목록에만 추가됩니다(예: 시뮬레이터용 localhost).
- 허용 목록은 정확한 주소만 됩니다. 여러 개는 쉼표로, 경로는 자동 제거, `*`가 있으면 오류로 멈춥니다.
- 생성 결과만 보려면 `npm run manifest`.
- 이 `.env`는 플러그인 빌드용입니다. 토큰이 든 `server/.env`와는 다른 파일입니다. 서버 설정값 전체는 `server/.env.example`에 정리돼 있습니다.

---

## 5단계: 플러그인 실행

> **이 플러그인은 Even Hub 스토어에 공개하지 않습니다.** 허용 목록에 사용자별 주소가 들어가야 해서 패키지 하나로 모두를 지원할 수 없기 때문입니다. 각자 자기 주소를 `.env`에 넣고 **자기 계정으로 직접 설치**합니다. 심사는 공개(Public) 제출 때만 있으므로, 아래 방법은 모두 심사가 없습니다.

| 방법 | 언제 | 폰 잠금 후 | 안경 메뉴에서 실행 |
|---|---|---|---|
| 개발 모드 (Local) | 개발 중, PC와 같은 와이파이 | 꺼짐 (QR 재스캔) | 불가 |
| Private 빌드 | 패키지 확인용 | 잠깐만 유지 | 불가 |
| **Beta 빌드 (추천: 평소 사용)** | 매일 쓰기, 밖에서도 | **유지** | **가능** |

### 시뮬레이터 (PC에서 확인)
```bash
npm run dev                                  # 터미널 1
evenhub-simulator http://localhost:5173      # 터미널 2
```

### 내 휴대폰에서 쓰기 (개발 모드)
```bash
npm run dev -- --host 0.0.0.0                # 휴대폰에서 접속할 수 있게 열기
evenhub qr --url "http://<PC의 IP>:5173"     # 나온 QR을 Even 앱으로 스캔
```
- 휴대폰과 PC가 같은 와이파이여야 하고, 이 동안 `npm run dev`가 켜져 있어야 합니다.
- PC IP 확인: Linux `hostname -I`, Windows `ipconfig`. WSL이면 Windows 쪽 IP를 쓰고 5173 포트를 열어야 합니다.

### 평소 사용: 내 계정에 Beta로 설치 (최종 목표, 심사 없음)

**처음 한 번**

1. [hub.evenrealities.com](https://hub.evenrealities.com/login)에서 Even 앱 계정으로 로그인하세요. 휴대폰 Even 앱 → Hardware → **Enable Developer Mode**를 켜세요.
2. `ClaudeTaskViewer` 폴더에서 터미널을 열고 실행하세요.
   ```
   npx evenhub login
   ```
   브라우저가 열리면 로그인하세요.
3. 실행하세요.
   ```
   npm run register
   ```
   - 앱 ID / Relay URL이 비어 있으면 먼저 물어봅니다. (`npm run setup`과 같음)
   - **Even 계정 이메일**을 물어보면 입력하세요. 나를 Beta 테스터로 추가합니다.
   - 빌드 → 패키징 → 앱 등록(이름 `Claude Task Viewer`) → 테스터 추가까지 자동입니다. 복붙할 값은 없습니다.
4. 메일함에서 Even 테스터 **초대 메일 → 수락**을 누르세요. (상태가 Active여야 설치됩니다)

<details><summary>직접 명령으로 하려면</summary>

`<내 앱 ID>`는 `ClaudeTaskViewer/.env`의 `CTV_PACKAGE_ID=` 뒤의 값을 복사해 넣으세요.

```
npm run pack
npx evenhub create claude-task-viewer.ehpk --package-id <내 앱 ID> --name "Claude Task Viewer" --tagline "Watch and steer Claude Code"
npx evenhub testers add <내 Even 이메일> --package-id <내 앱 ID>
```

- `--name`(20자 이하), `--tagline`(50자 이하)은 필수입니다.
- `--package-id`를 빼면 공용 템플릿 `app.json`의 `com.example...`로 처리됩니다. 꼭 넣으세요.
</details>

**설치 / 업데이트 (매번)**
| 언제 | 실행할 것 |
|---|---|
| 처음 (`register` 직후) | `npm run beta` |
| **새 zip을 받았을 때** (앱 업데이트) | `npm run beta -- --bump` |
| 같은 빌드를 다시 Beta로 올릴 때 | `npm run beta` |

- `npm run beta`: 지금 버전을 Beta로 올립니다. Even에 이미 있는 버전이면 업로드는 건너뛰고 승격만 합니다.
- `npm run beta -- --bump`: 버전을 하나 올려(0.1.0 → 0.1.1) 새로 업로드하고 Beta로 올립니다. 버전은 `.env`의 `CTV_APP_VERSION`에 저장됩니다.
- 변경 메모를 남기려면 뒤에 붙이세요: `npm run beta -- --bump "음성 기능 추가"`
휴대폰: Even 앱 → Me → **Beta tester** → Install. 이후 **안경 메뉴에서 바로 실행**되고 폰을 잠가도 유지됩니다.

- 앱 하나당 Beta 자리는 하나라 새 버전이 기존 것을 대체합니다.
- "test version expired"가 뜨면 ① Beta로 승격됐는지(`npx evenhub ls <내 앱 ID>`의 CHANNEL이 beta) ② 테스터가 Active인지 둘 다 확인하세요.
- `.env`의 앱 ID나 주소가 비어 있거나 템플릿 값 그대로면 `npm run beta`가 멈추고 알려줍니다.
- 만든 `.ehpk`에는 **내 주소**가 들어 있으니 다른 사람에게 주지 마세요. 다른 사람은 이 저장소를 받아 자기 값으로 직접 만듭니다.

### 휴대폰 화면에서 연결

**방법 1: QR로 연결 (추천)**
1. PC에서 `npm run qr` 실행 (또는 `server/scripts/start.sh`나 `scripts\start.bat` 실행 시 자동 출력)
2. 플러그인에서 **QR로 연결** → 카메라로 브라우저에 열린 QR 촬영
3. 토큰이 자동 입력되고 바로 연결됩니다.

- QR에는 **토큰만** 들어 있습니다 (`ctv://pair?token=...&control=...`). **QR 화면을 공유하지 마세요.**
- `start`를 실행하면 **브라우저에 QR이 열립니다.** (자동으로 안 열리면 `server/qr.html`을 여세요)
- 서버 주소는 QR에 없습니다. 플러그인을 빌드할 때 `.env`의 `CTV_RELAY_ORIGINS` **첫 번째 주소**가 앱에 들어가고, 휴대폰 화면에 표시됩니다.
- 휴대폰 카메라 권한(`camera`)을 사용합니다.

**방법 2: 직접 입력**
2. **보기 토큰** (+ 원격 제어를 쓰면 **제어 토큰**): `npm run token`이 출력한 값
3. **연결하기**를 누르면 상단 배지가 `연결됨`으로 바뀝니다.

토큰은 휴대폰에 저장되어 다음 실행부터 자동으로 연결됩니다.

### 안경 조작

| 화면 | 조작 | 동작 |
|---|---|---|
| 세션 목록 | 앞·뒤 스와이프 | 세션 이동 (맨 위 = `+ New session`) |
| 세션 목록 | 왼쪽 탭 | 세션 열기 (최근 대화가 맨 위) / `+ New session`이면 새 세션 화면 |
| 세션 목록 | 오른쪽 더블탭 | 앱 종료 (시스템 확인 창) |
| 세션 화면 | 앞·뒤 스와이프 | 대화 스크롤 |
| 세션 화면 | 왼쪽 탭 | 세션 목록 (작업은 계속 진행) |
| 세션 화면 | 오른쪽 탭 → 말하기 → 다시 탭 | 음성으로 지시 (녹음 중 더블탭 = 녹음 버리기) |
| 세션 화면 | 오른쪽 길게 누르기 | 진행 중 작업 취소 (PC에서 이 앱이 연 창을 닫음) |
| 허용 요청 | 앞·뒤 스와이프 → 탭 | `Allow` / `Deny` 고르고 확정. 이때는 탭이 녹음보다 먼저입니다 (`Allow`가 기본 선택) |
| 새 세션 화면 | 오른쪽 탭 → 말하기 → 다시 탭 | PC에 새 Claude Code 창으로 시작 |

상태 아이콘: `▶` 작업 중 · `!` 확인 필요(권한 요청 등) · `■` 완료 · `○` 대기 · `·` 종료

---

## 실행 스크립트 (켜기 / 끄기 / 자동 실행)

`server/scripts/` 폴더에 있습니다. 중계 서버를 켜면 클라우드 중계(Worker)에 자동으로 연결됩니다.

| 동작 | Linux | Windows (WSL 사용자 포함) |
|---|---|---|
| 켜기 (백그라운드 실행 + QR 출력) | `./server/scripts/start.sh` | `server\scripts\start.bat` |
| 끄기 (중계 서버 + 음성 서버 종료) | `./server/scripts/stop.sh` | `server\scripts\stop.bat` |
| 자동 실행 등록 (부팅/로그인 시) | `./server/scripts/autostart.sh install` | `server\scripts\autostart.bat install` |
| 자동 실행 해제 | `./server/scripts/autostart.sh uninstall` | `server\scripts\autostart.bat uninstall` |

- `start`는 `.env`가 없으면 토큰을 자동으로 만듭니다. 이미 실행 중이면 다시 띄우지 않습니다.
- 로그는 `relay.log`에 쌓입니다.
- **QR은 `start`를 실행할 때와 `autostart install`로 처음 등록할 때 자동으로 나옵니다.** 그때 휴대폰으로 찍으면 연결이 끝납니다. 부팅 후 자동 실행될 때는 화면이 없으므로 QR을 출력하지 않습니다. 휴대폰을 바꿨거나 토큰을 교체해서 다시 필요하면 `npm run qr`을 실행하세요.
- **WSL을 쓰는 경우 Windows 스크립트(`.bat`)를 쓰세요.** 탐색기에서 `\\wsl.localhost\...\ClaudeTaskViewer\scripts`를 열고 실행하면 됩니다. Windows용 Node.js가 필요합니다. WSL 안의 Claude Code hook은 Windows에서 도는 중계 서버를 자동으로 찾아갑니다.

## 매일 쓰는 순서 (요약)

자동 실행을 등록했다면 **할 일이 없습니다.** PC를 켜고 Claude Code를 쓰면 안경에 나타납니다.
등록하지 않았다면 `server/scripts/start.sh`나 `scripts\start.bat`을 한 번 실행하세요.

---

## 원격 제어: 앱에서 지시하고, 안경에서 허용하기 (앱 스위치, 기본 꺼짐)

휴대폰 앱에서 쓴(또는 말한) 지시를 PC의 같은 Claude 세션에 이어서 실행합니다. 실행 중 위험할 수 있는 도구를 쓰려 하면 **안경에 허용 요청이 뜨고, 안경 터치로 허용/거부**합니다.

### 보안 장치 3가지
| 장치 | 내용 |
|---|---|
| **스위치 (기본 꺼짐)** | 앱의 **휴대폰·안경 지시 허용**을 켜야만 지시·허용·음성 인식이 열립니다. 상태는 `server/.env`의 `CTV_REMOTE_CONTROL`에 저장되어 PC를 재시작해도 유지됩니다 |
| **토큰 분리** | 보기 토큰(`CTV_TOKEN`)으로는 보기만 됩니다. 지시·허용·음성은 제어 토큰(`CTV_CONTROL_TOKEN`)이 필요합니다. 제어 토큰은 스위치가 켜져 있을 때만 QR에 들어갑니다 |
| **도구 제한** | 원격 실행에서는 읽기·파일 수정 도구(`Read, Glob, Grep, LS, Edit, MultiEdit, Write, NotebookEdit, TodoWrite`)만 자동 허용. 그 외(명령 실행 `Bash`, 웹 접근 등)는 **안경/앱에서 허용해야** 실행되고, 4분 안에 답이 없으면 거부됩니다 |

### 켜는 법
1. 앱 첫 화면에서 **휴대폰·안경 지시 허용**을 켜세요.
   - 스위치가 안 보이면 PC에서 나온 최신 QR로 다시 연결하세요. (제어 토큰이 들어 있는 QR)
2. 끄려면 같은 스위치를 끄세요.

### 쓰는 법
- 서버를 켜면 PC에 **Claude Code 창이 하나 자동으로 열립니다** (작업 폴더에서 새 세션). 끄려면 `server/.env`에 `CTV_AUTO_CLAUDE=0`.
- 휴대폰: 세션을 열고 아래 입력칸에 지시 → **보내기**. **PC에서 이 세션 창 열기**로 지난 세션을 PC 창에서 다시 열 수 있습니다.
- 새 세션: 휴대폰 첫 화면 **새 세션 시작**, 또는 안경 목록 맨 위 **+ New session** → 오른쪽 탭, 말하고 다시 탭.
- 지시와 새 세션은 모두 PC에 **보이는 Claude Code 창**으로 열립니다. [Remote Control](#휴대폰웹에서-claude-code-대화-보기-remote-control-추천)을 켜 두면 claude.ai/code와 Claude 모바일 앱에도 나타납니다.
  - 작업 폴더는 기본이 `사용자폴더\claude-work`입니다 (자동 생성). 사용자 폴더 자체는 Claude Code가 "이 폴더를 신뢰" 선택을 기억하지 않아 매번 묻기 때문입니다. 바꾸려면 `server/.env`에 `CTV_WORK_DIR=C:/Users/me/claude-work`처럼 적고 `stop` → `start` 하세요.
- 허용 요청: 안경에 `Allow` / `Deny` 목록이 나옵니다. 앞·뒤 스와이프로 고르고 **오른쪽 탭**으로 확정하세요. 휴대폰에서도 같은 카드로 고를 수 있습니다.

### 설정값 (`server/.env`)
| 키 | 기본값 | 설명 |
|---|---|---|
| `CTV_AUTO_ALLOW` | 위 목록 | 자동 허용할 도구 (쉼표 구분) |
| `CTV_APPROVAL_TIMEOUT_S` | `240` | 허용 대기 시간(초). 넘으면 거부 |
| `CTV_CLAUDE_BIN` | `claude` | Claude Code 실행 파일 경로 |
| `CTV_CLAUDE_VIA_WSL` | — | Windows에서 서버를, WSL에서 Claude Code를 쓰면 `1` |
| `CTV_WORK_DIR` | `사용자폴더\claude-work` (자동 생성) | 새 세션(자동 창 포함)이 열리는 폴더 |
| `CTV_AUTO_CLAUDE` | `1` | 서버를 켤 때 Claude Code 창 하나 자동으로 열기 (`0` = 끔) |

### 알아둘 점
- 이미 열려 있는 창에 글자를 대신 입력할 수는 없습니다 (Windows 제약). 그래서 지시를 보내면 이 앱이 연 그 세션의 창(작업 중이 아닐 때)을 닫고, 같은 세션을 `claude --resume`으로 **새 창에서 이어서** 지시와 함께 엽니다. 직접 연 창은 닫지 않으므로 같은 세션이 두 창에 열릴 수 있습니다.
- 작업 중(`▶`, `!`)인 세션에는 새 지시를 보낼 수 없습니다. 끝나거나 취소한 뒤 보내세요.
- 지시 문장의 `" % ! ^ & | < > ` + "`" + ` $ ' ;` 기호는 명령줄 안전을 위해 빠집니다.

## 음성 입력: 로컬 Whisper (선택, 추가 설치)

말하면 **내 PC의 Whisper large-v3-turbo**가 글자로 바꿉니다. 음성은 Cloudflare 중계를 지나 내 PC에서만 처리되고 저장되지 않습니다.

| 어디서 | 방법 | 결과 |
|---|---|---|
| **안경** | 세션 상세 화면에서 안경 터치패드를 **길게 누른 채 말하고 떼세요.** | 글자로 바뀐 뒤 **바로 그 세션에 지시로 전송**됩니다. 화면 아래에 `● Recording` → `… Transcribing` → `▶ Sent: …`가 표시됩니다. |
| **휴대폰** | 앱의 마이크 버튼을 누르고 말한 뒤 다시 누르세요. | 지시 입력칸에 들어갑니다. 확인 후 보내세요. |

- 안경 음성은 앱의 **휴대폰·안경 지시 허용**과 음성 입력 설치가 둘 다 되어 있어야 합니다.
- 0.5초보다 짧으면 무시됩니다. 최대 60초.
- 탭 후 길게 누르기는 시스템 메뉴가 열립니다. **바로 길게 누르세요.** 기본 설치에는 들어 있지 않으며, 앱에서 켜려고 하면 설치 안내가 먼저 뜹니다.

### 설치와 실행

1. **설치 (한 번)**: `install` 마지막 질문에 `y`를 입력하세요. 나중에 설치하려면 `server/whisper/setup.bat` (Windows) / `setup.sh` (Linux)를 실행하세요.
   - Python 3.9 이상은 없으면 자동 설치됩니다. `server/whisper/.venv`에만 설치되어 시스템을 건드리지 않습니다.
   - 모델(약 1.6GB)을 받습니다. 몇 분 걸립니다.
   - **NVIDIA GPU가 있으면** GPU용 CUDA 라이브러리(약 1~2GB)를 추가로 받습니다. **5~20분** 걸릴 수 있습니다. 창이 멈춘 것처럼 보여도 닫지 마세요.
   - NVIDIA GPU가 있으면 **GPU**, 없으면 **CPU**로 자동 선택됩니다. 강제하려면 `server/.env`에 `CTV_WHISPER_DEVICE=cuda` 또는 `cpu`를 넣으세요.
2. **실행**: `server/scripts/stop` → `start`를 실행하세요.
   - 설치하면 `server/.env`에 `CTV_STT=1`이 들어가고, 그다음부터 `start`가 음성 서버도 같이 켭니다. (`whisper/run`은 직접 실행하지 않아도 됩니다)
   - 처음 켤 때 모델을 불러오느라 1분 정도 걸립니다. 로그: `server/whisper.log`
3. **자동 실행**: 따로 할 것 없습니다. `server/scripts/autostart install`을 해뒀다면 부팅 때 relay와 음성 서버가 같이 켜집니다.
4. 앱의 **휴대폰·안경 지시 허용**을 켜세요. 음성 입력은 이게 켜져 있어야 동작합니다.

- 음성 서버는 `127.0.0.1:8789`에서만 열립니다. 외부에서 접근할 수 없습니다.
- 끄려면 `server/.env`에서 `CTV_STT=1` 줄을 지우고 `stop` → `start`를 실행하세요.

### 앱에서
1. 세션 목록 화면의 **음성 입력** 스위치를 켭니다. PC에 모델이 아직 없으면 설치 안내가 뜹니다.
2. 세션 화면에서 **🎙 음성으로 입력** → 말하기 → 다시 눌러 끝내기 → 입력칸에 글자가 채워집니다 → **보내기**.

| 키 | 기본값 | 설명 |
|---|---|---|
| `CTV_WHISPER_LANGUAGE` | 자동 감지 | 예: `ko` |
| `CTV_WHISPER_PORT` | `8789` | 음성 서버 포트 |

## 휴대폰·웹에서 Claude Code 대화 보기 (Remote Control, 추천)

로컬 Claude Code 세션을 [claude.ai/code](https://claude.ai/code)와 Claude 앱(iOS/Android)에서 보고 이어서 지시할 수 있습니다. PC의 파일·MCP(예: Fusion 360)는 그대로 쓰입니다.

**준비**: Claude Pro / Max / Team / Enterprise 계정으로 Claude Code에 로그인하세요. (API 키 로그인은 안 됩니다)

**항상 켜두기 (한 번만)**

1. 터미널에서 `claude`를 실행하세요.
2. `/config`를 입력하세요.
3. **Enable Remote Control for all sessions**를 켜세요.
4. 이후 시작하는 모든 세션이 Claude 앱과 claude.ai/code에 자동으로 나타납니다.

한 번만 켜려면 실행 중인 세션에서 `/remote-control`을 입력하거나, `claude --remote-control`로 시작하세요.

- PC가 켜져 있고 `claude`가 실행 중이어야 합니다.
- Remote Control을 켜기 전의 지난 대화는 앱에 나오지 않을 수 있습니다.
- 공식 안내: [Remote Control](https://code.claude.com/docs/en/remote-control)

## Fusion 360 MCP를 Claude Code에 연결하기 (필수)

Autodesk 공식 **Fusion MCP Server**는 Fusion 360 안에서 켜지는 로컬 서버(`http://127.0.0.1:27182/mcp`)입니다. Claude 앱은 마켓플레이스(커넥터)로 여기에 붙고, Claude Code는 이 주소를 직접 등록하면 됩니다. 별도 설치·로그인은 없습니다.

### 1. Fusion 360에서 서버 켜기 (한 번)

1. Fusion 360을 켜세요.
2. **Preferences(환경설정) → General(일반) → API**를 여세요.
3. **Fusion MCP Server (runs locally on this device)**를 체크하세요.
4. 같은 화면의 **포트 번호**를 확인하세요. 기본값은 `27182`입니다.

### 2. Claude Code에 등록 (한 번)

**Windows의 cmd**에서 실행하세요. (WSL·Linux 터미널 아님)
```
claude mcp add --transport http autodesk-fusion --scope user http://127.0.0.1:27182/mcp
```
- 1-4에서 포트가 `27182`가 아니면 주소의 숫자를 바꾸세요.
- `--scope user`: 모든 폴더에서 쓸 수 있게 등록합니다. (`user` 정확히. 오타면 "Invalid scope")
- `claude mcp add-from-claude-desktop`은 Windows에서 안 됩니다("Unsupported platform"). 위 명령을 쓰세요.

### 3. 확인

1. Fusion 360을 켜고 문서를 하나 여세요.
2. Claude Code에서 `/mcp`를 입력하세요. `autodesk-fusion`이 **connected**면 끝입니다.
3. "Fusion에서 50mm 정육면체 만들어줘"처럼 시켜 보세요.

- **Fusion이 켜져 있을 때만** 연결됩니다. Fusion을 껐다 켜면 Claude Code에서 `/mcp` → 다시 연결하세요.
- Claude 앱의 마켓플레이스 커넥터는 그대로 둬도 됩니다. 같은 Fusion 서버를 함께 씁니다.
- 제거: `claude mcp remove autodesk-fusion`

### 환경별 차이

명령어는 같지만, `127.0.0.1`은 **명령을 실행한 컴퓨터 자신**을 뜻합니다. 그래서 Fusion과 같은 Windows에서 실행해야 연결됩니다.

| 환경 | 연결 |
|---|---|
| **Windows (cmd)** | ✅ 됩니다. **이걸 쓰세요.** Claude Code도 cmd에서 `claude`로 실행하세요. |
| WSL | ❌ 기본 설정으로는 안 됩니다. WSL의 `127.0.0.1`은 WSL 자신입니다. |
| Linux | ❌ Fusion 360에 Linux 버전이 없습니다. |

<details><summary>WSL에서 꼭 써야 한다면 (Windows 11 22H2 이상, 검증 안 됨)</summary>

1. `C:\Users\<이름>\.wslconfig` 파일을 메모장으로 만들고 아래를 넣으세요.
   ```
   [wsl2]
   networkingMode=mirrored
   ```
2. cmd에서 `wsl --shutdown`을 실행한 뒤 WSL을 다시 여세요.
3. WSL에서 위 2번 명령을 실행하세요.
- Fusion 서버가 외부 접속을 막으면 이 방법으로도 안 될 수 있습니다.
</details>
- 공식 안내: [Connecting to the Autodesk Fusion MCP Server](https://help.autodesk.com/cloudhelp/ENU/ADSKMCP-FusionDesktopMcp/files/ADSKMCP_FusionDesktopMcp_connecting_to_the_fusion_mcp_server_html.html) · [Claude Code MCP](https://code.claude.com/docs/en/mcp)

## 할 수 없는 것 (플랫폼 제약)

| 원하는 것 | 가능 여부 | 이유 |
|---|---|---|
| 앱을 닫아도 백그라운드에서 계속 녹음 | 불가 | 플러그인은 Even 앱 안의 웹 화면(WebView)입니다. 화면을 벗어나면 OS가 멈출 수 있고(특히 Android), 마이크도 꺼집니다 |
| 다른 앱 위에 떠 있는 마이크·종료 버튼 | 불가 | 다른 앱 위에 그리려면 Android 네이티브 앱(오버레이 권한)이 필요합니다. iOS는 네이티브 앱으로도 불가합니다. 플러그인 SDK에는 이 기능이 없습니다 |
| 이미 열린 Claude Code 창에 직접 입력 | 불가 | 같은 세션을 새 창에서 이어서 엽니다 (`claude --resume`) |
| claude.ai 웹/모바일 대화 기록 보기 | 불가 | 공개 API가 없습니다. hooks를 설정한 PC의 Claude Code 세션만 보입니다 |
| 안경에 고해상도·컬러 이미지 | 제한적 | 이미지 컨테이너는 4-bit 회색조, 최대 288×144, 한 장 갱신에 약 0.8초입니다 |

녹음은 **플러그인 화면을 연 상태에서** 🎙 버튼으로 시작/종료합니다. 앱 종료는 안경 첫 화면에서 더블탭(시스템 종료 확인)으로 합니다.

## 문제 해결

| 증상 | 확인할 것 |
|---|---|
| PowerShell: `npm.ps1 파일을 로드할 수 없습니다` | `cmd`에서 실행하세요. 또는 PowerShell에서 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`를 한 번 실행하세요. |
| 휴대폰 배지가 계속 `다시 연결 중` | ① `.env`의 `CTV_RELAY_ORIGINS`가 Worker 주소인지(변경 후 다시 패키징했는지) ② 브라우저로 Worker 주소가 열리는지 ③ 토큰을 교체했다면 QR을 다시 찍었는지 |
| `연결됨`인데 세션이 안 보임 | hook 미설정. settings.json 경로와 `hook.mjs` 절대 경로 확인. 3단계 확인 명령 실행 |
| 토큰이 틀렸다고 나오거나 바로 끊김 | `.env`의 토큰과 휴대폰에 입력한 토큰이 같은지. 교체 후 서버를 재시작했는지 |
| `EADDRINUSE :8788` | 이미 중계 서버가 실행 중이거나 다른 프로그램이 사용 중. `server/.env`에 `PORT=다른번호` |
| `CTV_TOKEN missing` | `npm run token` 실행 |
| Windows Claude Code에서 hook 동작 안 함 | Windows에 Node 설치 여부 (`node -v`), 경로에 `\` 대신 `/` 사용 |
| WSL의 Claude Code hook이 서버에 닿지 않음 | Windows 방화벽이 WSL에서 오는 8788 접속을 막는지 확인. 또는 `server/.env`에 `CTV_RELAY_URL=http://<Windows IP>:8788` 지정 |
| "PC가 꺼져 있거나…" 안내가 뜸 | PC에서 `start` 실행 여부, 서버 로그에 `cloud relay connected`가 있는지. 없으면 `npm run deploy` 다시 실행 |
| 안드로이드에서 잠금 후 목록이 멈춤 | 정상 동작입니다. 앱이 다시 열리면 자동으로 재연결되고 최신 상태를 받아옵니다 |

---

## 보안 메모

- Worker 주소는 공개 인터넷에 있습니다. 보호 수단은 **토큰과 PC 비밀값**이므로 기본 생성기가 만든 긴 값을 유지하세요.
- hook은 프롬프트 앞부분, 실행한 명령, 파일 경로를 중계 서버로 보냅니다. 민감한 작업 내용이 휴대폰과 안경에 표시될 수 있습니다.
- PC에서 서버를 끄면(`stop`) 휴대폰에서는 아무 데이터도 볼 수 없습니다.

## 개발

```bash
npm test          # 이벤트 요약 로직 테스트
npx tsc --noEmit  # 타입 체크
npm run build     # dist/ 빌드
npm run manifest  # app.json + .env → app.local.json
npm run beta      # 내 Beta 채널로 배포
```
