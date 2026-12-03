# Claude Task Viewer

PC에서 돌아가는 **Claude Code의 작업 상황을 Even G2 안경과 휴대폰에서 실시간으로 보는** Even Hub 플러그인입니다.

```
[PC: Claude Code] --hooks--> [PC: 중계 서버 :8788] <--HTTPS 터널(Cloudflare Tunnel)-- [휴대폰: Even 앱 > 이 플러그인] --> [안경]
```

- **중계 서버**: PC에서 실행하는 작은 Node 서버입니다. Claude Code가 보낸 이벤트를 모아 두었다가 플러그인에 실시간으로 보냅니다.
- **터널**: PC의 중계 서버를 **내 도메인 주소**(예: `https://ctv.example.com`)로 외부에 공개합니다(Cloudflare Tunnel). 휴대폰이 집 밖이나 LTE에 있어도 접속할 수 있습니다.
- **플러그인**: Even 앱 안에서 실행됩니다. 휴대폰 화면에는 설정과 세션 목록을, 안경에는 세션 목록과 실시간 작업 로그를 보여줍니다.
- **토큰**: 중계 서버에 아무나 접속하지 못하게 하는 비밀번호입니다. **직접 만드는 값이며, 어디서 발급받는 것이 아닙니다.** 보기 토큰과 제어 토큰 두 개가 있습니다.
- **원격 제어 (선택, 기본 꺼짐)**: 휴대폰에서 지시를 보내면 PC의 같은 세션이 이어서 작업하고, 위험한 도구는 안경 탭으로 허용/거부합니다.
- **음성 입력 (선택, 추가 설치)**: 휴대폰 마이크로 말하면 내 PC의 Whisper가 글자로 바꿔줍니다.
- **사용 설명서**: 휴대폰 화면 오른쪽 위 **설명서** 버튼을 누르면 팝업으로 사용법을 볼 수 있습니다.


## 프로젝트 목표

**스토어 공개 앱이 아니라, 각자 자기 Even 계정의 Beta 채널에 개인 설정으로 설치해서 쓰는 도구입니다.**

- Even 플러그인은 `app.json` 허용 목록에 적힌 주소로만 접속할 수 있고(와일드카드 불가), 이 목록은 패키징할 때 고정됩니다. 서버 주소는 사람마다 다르므로 **패키지 하나로 모두를 지원할 수 없습니다.**
- 그래서 이 저장소는 **템플릿**입니다. 사용하는 사람이 자기 서버 주소와 앱 ID를 `.env`에 적고, 직접 패키징해서, **자기 계정의 Beta로 올려** 씁니다.
- Beta는 심사가 없고(심사는 Public 제출 때만), 안경 메뉴에서 바로 실행되며, 폰을 잠가도 유지됩니다.

---

## 처음 설정 순서 (한눈에)

| # | 할 일 | 어디서 | 자세히 |
|---|---|---|---|
| 1 | **설치 스크립트 실행**: `server/scripts/install.bat`(Windows) 또는 `install.sh`(Linux) → Node.js, cloudflared, 토큰, 터널까지 자동 | PC | 준비물, 4단계 |
| 2 | 서버 켜기: `server/scripts/start.sh` 또는 `start.bat` → 토큰 자동 생성 | PC | 2단계, 실행 스크립트 |
| 3 | Claude Code hooks 설정에 `hook.mjs` 경로 넣기 | PC | 3단계 |
| 4 | 설치 마지막에 나온 터널 주소(`https://ctv.내도메인`) 확인 | PC | 4단계 |
| 5 | `ClaudeTaskViewer/.env`에 내 앱 ID와 터널 주소 적기 | PC | 4-4 |
| 6 | 플러그인 설치: `npm run beta` → 휴대폰 Even 앱 → Me → Beta tester → Install (처음엔 앱 등록·테스터 수락 필요) | PC → 휴대폰 | 5단계 |
| 7 | 플러그인에서 **QR로 연결** → 서버가 출력한 QR 스캔 (토큰 자동 입력) | 휴대폰 | 5단계 |
| 8 | (선택) 원격 제어: `server/.env`에 `CTV_REMOTE_CONTROL=1` → 서버 재시작 → 새 QR로 다시 연결 | PC → 휴대폰 | 원격 제어 |
| 9 | (선택) 음성 입력: `server/whisper/setup` 실행 → 앱에서 스위치 켜기 | PC → 휴대폰 | 음성 입력 |
| 10 | (선택) 자동 실행 등록: `autostart install` | PC | 실행 스크립트 |

개발 중에는 6번 대신 개발 모드(`evenhub qr`)를 쓸 수 있습니다. 그 QR은 **플러그인 화면을 여는 QR**이고, 7번은 **서버에 연결하는 QR**(토큰)이라 서로 다릅니다.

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
    tunnel/     Cloudflare Tunnel (sh, ps1)
    whisper/    음성 인식 추가 설치 (선택, 기본 설치에 미포함)
    .env        토큰과 설정 (자동 생성, git 제외)
```

플러그인 패키지는 `app/` + `glasses/`를 빌드한 결과물이고, `server/`는 PC에서만 실행합니다.

## PC 쪽만 설치하기 (저장소 전체 불필요)

사용자는 **`server/` 폴더만** 있으면 됩니다. 휴대폰 쪽은 Even 앱에서 플러그인을 설치하면 끝입니다.

1. [Releases](https://github.com/HongIsaac01/Project_SmartGlass_EvenG2_2026/releases)에서 `claude-task-viewer-server-<버전>.zip`을 받아 압축을 풉니다.
2. 압축을 푼 폴더에서 **`scripts\install.bat`**(Windows) 또는 **`scripts/install.sh`**(Linux)를 실행합니다. Node.js와 cloudflared가 없으면 설치하고, 토큰을 만들고, Cloudflare 로그인 → 터널 생성까지 이어서 진행합니다.
3. 이후로는 `scripts\start.bat` / `scripts/start.sh`로 켭니다. (음성 입력을 쓸 때만 Python 3.9 이상 + `whisper/setup`)

> Linux에서 실행 권한이 없다고 나오면 `chmod +x scripts/*.sh tunnel/*.sh whisper/*.sh` 를 한 번 실행하세요.

이 README의 경로 중 `server/`로 시작하는 것은, 압축을 푼 폴더 기준으로는 `server/`를 빼고 읽으면 됩니다.

### 서버 zip 만들기 (개발자)
```bash
npm run release:server          # → release/claude-task-viewer-server-<버전>.zip
```
- `.env`(토큰), 로그, `node_modules`, `.venv`는 들어가지 않습니다.
- GitHub에 자동으로 올리려면 `server/package.json`의 `version`을 올리고 태그를 푸시합니다. GitHub Actions가 테스트 후 Release를 만들고 zip을 붙입니다.
  ```bash
  git tag server-v0.1.0 && git push origin server-v0.1.0
  ```

## 준비물

- **Cloudflare 계정 + Cloudflare에 연결된 내 도메인** (계정은 무료, 도메인은 직접 구입). 도메인이 Cloudflare DNS를 쓰고 있어야 합니다.
- Node.js 22 이상과 cloudflared — **설치 스크립트가 자동으로 설치**합니다. 직접 받으려면: [Node.js](https://nodejs.org/en/download) · [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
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
- 터널 주소는 인터넷에 공개되어 있습니다. 토큰이 이 서버의 유일한 잠금장치입니다.
- 플러그인은 SSE 연결 주소에 `?token=`을 붙여 인증합니다. 브라우저 `EventSource`가 별도 인증 헤더를 지원하지 않기 때문입니다. 그래서 프록시 로그 등에 토큰이 남을 수 있습니다. 이상하면 바로 교체하세요.

---

## 2단계: 중계 서버 실행

```bash
npm run relay
# relay on :8788
```

- 기본 포트는 **8788**입니다. 8787은 다른 개발 도구와 자주 겹쳐서 피했습니다.
- 포트를 바꾸려면 `server/.env`에 `PORT=9000`처럼 추가하세요. 바꾼다면 hook용 `CTV_RELAY_URL`과 터널 실행 시의 `PORT`도 같은 값으로 맞춰야 합니다.
- 서버는 세션 정보를 **메모리에만** 저장합니다. 재시작하면 목록이 비워집니다. 플러그인은 마지막 상태를 휴대폰에 저장해 두므로 화면이 바로 사라지지는 않습니다.
- 동작 확인:
  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8788/events?token=틀린값"   # 401이면 정상
  ```

---

## 3단계: Claude Code hooks 연결

`server/relay/claude-settings.example.json`의 `hooks` 부분을 Claude Code 사용자 설정에 합칩니다.

| Claude Code 실행 위치 | 설정 파일 |
|---|---|
| Linux / WSL | `~/.claude/settings.json` |
| Windows | `%USERPROFILE%\.claude\settings.json` |

`/ABSOLUTE/PATH/TO/ClaudeTaskViewer`를 실제 경로로 바꿉니다.

- WSL 예: `node "/home/me/projects/ClaudeTaskViewer/server/relay/hook.mjs"`
- Windows 예: `node "C:/Users/me/ClaudeTaskViewer/server/relay/hook.mjs"` (슬래시 `/` 사용 권장)

> 이미 `hooks`가 있다면 덮어쓰지 말고 이벤트별 배열에 항목을 **추가**하세요.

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

## 4단계: 터널 열기 (Cloudflare Tunnel)

Cloudflare Tunnel은 PC의 중계 서버를 **내 도메인의 고정 HTTPS 주소**로 인터넷에 공개합니다. 공유기 포트포워딩이 필요 없고, 휴대폰에는 아무것도 설치하지 않습니다. 주소가 고정이라 플러그인 허용 목록에 한 번만 넣으면 됩니다.

> 도메인 없이 쓰는 임시 터널(`trycloudflare.com`)은 실행할 때마다 주소가 바뀌어서 이 앱에는 맞지 않습니다.

### 4-1. 준비 (한 번)
1. [Cloudflare 가입](https://dash.cloudflare.com/sign-up) (무료)
2. 도메인을 Cloudflare에 추가하고 네임서버를 Cloudflare로 바꿉니다: [도메인 추가 방법](https://developers.cloudflare.com/fundamentals/setup/manage-domains/add-site/). 도메인이 없다면 [Cloudflare Registrar](https://www.cloudflare.com/products/registrar/) 등에서 구입합니다.
3. 터널에 쓸 하위 주소를 정합니다. 예: `ctv.example.com` (미리 만들 필요 없음, 스크립트가 만듭니다)

### 4-2. 설치 스크립트로 한 번에 (추천)

| OS | 실행 |
|---|---|
| **Windows** (WSL 사용자 포함, Windows에서 실행) | `server\scripts\install.bat ctv.example.com` |
| **Linux** | `./server/scripts/install.sh ctv.example.com` |

스크립트가 하는 일:
1. Node.js 22+ 설치 (Windows: winget, Linux: NodeSource — sudo 필요)
2. cloudflared 설치 (Windows: winget, Linux: 공식 바이너리를 `~/.local/bin`에)
3. 서버 패키지 설치, 토큰 생성
4. **브라우저가 열리면 Cloudflare에 로그인하고 도메인을 선택** → 터널 생성 → `ctv.example.com`이 터널을 가리키도록 DNS 자동 등록
5. `server/.env`에 터널 이름과 주소 저장

마지막에 `Relay URL: https://ctv.example.com`이 출력됩니다. 이 주소를 4-4에서 씁니다.

### 4-3. 터널 따로 다루기
평소에는 `start`/`stop` 스크립트가 터널도 함께 켜고 끕니다. 직접 다룰 때:

```bash
./server/tunnel/tunnel.sh setup ctv.example.com   # Linux: 최초 설정 (install.sh가 이미 해줌)
./server/tunnel/tunnel.sh start | stop | status
```
```powershell
powershell -ExecutionPolicy Bypass -File server\tunnel\tunnel.ps1 setup ctv.example.com   # Windows
powershell -ExecutionPolicy Bypass -File server\tunnel\tunnel.ps1 start   # stop / status
```

- 확인: 휴대폰 브라우저에서 `https://ctv.example.com/events?token=틀린값` → `unauthorized`가 나오면 터널과 중계 서버 모두 정상입니다.
- 로그는 `server/tunnel.log`에 쌓입니다. Cloudflare 로그인 정보는 `~/.cloudflared/`(Windows: `%USERPROFILE%\.cloudflared\`)에 저장됩니다.

### 4-4. 내 설정 적기 (`.env`)

`app.json`은 **공용 템플릿**이라 직접 고치지 않습니다. 내 값은 `ClaudeTaskViewer/.env`에 적습니다.

```bash
cp .env.example .env
```
```ini
CTV_PACKAGE_ID=com.yourname.claudetaskviewer                       # 내 앱 ID (전 세계에서 유일, 소문자 역도메인)
CTV_RELAY_ORIGINS=https://ctv.example.com,http://localhost:8788       # 첫 번째 = 앱이 접속할 주소 (4-2에서 나온 터널 주소)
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
1. [hub.evenrealities.com](https://hub.evenrealities.com/login)에서 개발자 계정을 만들고, 휴대폰 Even 앱에서 Developer Mode를 켭니다 (Hardware → Enable Developer Mode).
2. `evenhub login`
3. `npm run pack` 후 `evenhub create claude-task-viewer.ehpk` 로 앱을 등록합니다.
4. 나를 테스터로 추가: `evenhub testers add <내 Even 계정 이메일>` → **초대 메일에서 수락** (상태가 Active여야 함).

**설치 / 업데이트 (매번)**
```bash
npm run beta -- "변경 내용"      # 설정 반영 → 빌드 → 패키징 → 업로드 → Beta 승격
```
휴대폰: Even 앱 → Me → **Beta tester** → Install. 이후 **안경 메뉴에서 바로 실행**되고 폰을 잠가도 유지됩니다.

- 다음 업데이트 전에는 `app.json`의 `version`을 올리세요 (같은 버전은 다시 올릴 수 없습니다). 앱 하나당 Beta 자리는 하나라 새 버전이 기존 것을 대체합니다.
- "test version expired"가 뜨면 ① Beta로 승격됐는지(`evenhub ls <package_id>`의 CHANNEL이 beta) ② 테스터가 Active인지 둘 다 확인하세요.
- `.env`의 앱 ID나 주소가 비어 있거나 템플릿 값 그대로면 `npm run beta`가 멈추고 알려줍니다.
- 만든 `.ehpk`에는 **내 주소**가 들어 있으니 다른 사람에게 주지 마세요. 다른 사람은 이 저장소를 받아 자기 값으로 직접 만듭니다.

### 휴대폰 화면에서 연결

**방법 1: QR로 연결 (추천)**
1. PC에서 `npm run qr` 실행 (또는 `server/scripts/start.sh`나 `scripts\start.bat` 실행 시 자동 출력)
2. 플러그인에서 **QR로 연결** → 카메라로 터미널의 QR 촬영
3. 토큰이 자동 입력되고 바로 연결됩니다.

- QR에는 **토큰만** 들어 있습니다 (`ctv://pair?token=...`, 원격 제어가 켜져 있으면 제어 토큰도). **QR 화면을 공유하지 마세요.**
- 서버 주소는 QR에 없습니다. 플러그인을 빌드할 때 `.env`의 `CTV_RELAY_ORIGINS` **첫 번째 주소**가 앱에 들어가고, 휴대폰 화면에 표시됩니다.
- 휴대폰 카메라 권한(`camera`)을 사용합니다.

**방법 2: 직접 입력**
2. **보기 토큰** (+ 원격 제어를 쓰면 **제어 토큰**): `npm run token`이 출력한 값
3. **연결하기**를 누르면 상단 배지가 `연결됨`으로 바뀝니다.

토큰은 휴대폰에 저장되어 다음 실행부터 자동으로 연결됩니다.

### 안경 조작

| 화면 | 조작 | 동작 |
|---|---|---|
| 세션 목록 | 위/아래 스와이프 | 세션 이동 |
| 세션 목록 | 탭 | 해당 세션의 실시간 로그 보기 |
| 세션 상세 | 더블탭 | 목록으로 돌아가기 |
| 세션 목록 | 더블탭 | 앱 종료 (시스템 확인 창) |

상태 아이콘: `▶` 작업 중 · `!` 확인 필요(권한 요청 등) · `■` 완료 · `○` 대기 · `·` 종료

---

## 실행 스크립트 (켜기 / 끄기 / 자동 실행)

`server/scripts/` 폴더에 있습니다. 모두 중계 서버와 터널을 함께 다룹니다.

| 동작 | Linux | Windows (WSL 사용자 포함) |
|---|---|---|
| 켜기 (백그라운드 실행 + 터널 + QR 출력) | `./server/scripts/start.sh` | `server\scripts\start.bat` |
| 끄기 (중계 서버 + 터널 종료) | `./server/scripts/stop.sh` | `server\scripts\stop.bat` |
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

## 원격 제어: 앱에서 지시하고, 안경에서 허용하기 (선택, 기본 꺼짐)

휴대폰 앱에서 쓴(또는 말한) 지시를 PC의 같은 Claude 세션에 이어서 실행합니다. 실행 중 위험할 수 있는 도구를 쓰려 하면 **안경에 허용 요청이 뜨고, 안경 터치로 허용/거부**합니다.

### 보안 장치 3가지
| 장치 | 내용 |
|---|---|
| **스위치 (기본 꺼짐)** | `server/.env`에 `CTV_REMOTE_CONTROL=1`이 있어야만 지시·허용·음성 인식 API가 열립니다 |
| **토큰 분리** | 보기 토큰(`CTV_TOKEN`)으로는 보기만 됩니다. 지시·허용·음성은 제어 토큰(`CTV_CONTROL_TOKEN`)이 필요합니다. 제어 토큰은 스위치가 켜져 있을 때만 QR에 들어갑니다 |
| **도구 제한** | 원격 실행에서는 읽기·파일 수정 도구(`Read, Glob, Grep, LS, Edit, MultiEdit, Write, NotebookEdit, TodoWrite`)만 자동 허용. 그 외(명령 실행 `Bash`, 웹 접근 등)는 **안경/앱에서 허용해야** 실행되고, 4분 안에 답이 없으면 거부됩니다 |

### 켜는 법
1. `npm run token` (기존 사용자는 제어 토큰이 자동 추가됩니다)
2. `server/.env`에 `CTV_REMOTE_CONTROL=1` 추가
3. hooks 설정을 최신 예시로 다시 합치기 (`PreToolUse`에 `timeout: 300`이 추가됨)
4. 서버 재시작 → 터미널의 **새 QR로 다시 연결** (제어 토큰이 들어갑니다)

### 쓰는 법
- 휴대폰: 세션을 열고 아래 입력칸에 지시 → **보내기**. 진행 상황은 평소처럼 앱과 안경에 나옵니다.
- 허용 요청: 안경 화면이 `! Allow Bash?`로 바뀝니다. **탭 = 허용, 더블탭 = 거부**. 휴대폰에서도 같은 카드로 고를 수 있습니다.

### 설정값 (`server/.env`)
| 키 | 기본값 | 설명 |
|---|---|---|
| `CTV_AUTO_ALLOW` | 위 목록 | 자동 허용할 도구 (쉼표 구분) |
| `CTV_APPROVAL_TIMEOUT_S` | `240` | 허용 대기 시간(초). 넘으면 거부 |
| `CTV_CLAUDE_BIN` | `claude` | Claude Code 실행 파일 경로 |
| `CTV_CLAUDE_VIA_WSL` | — | Windows에서 서버를, WSL에서 Claude Code를 쓰면 `1` |

### 알아둘 점
- 터미널에 열려 있는 대화형 Claude Code 창에 글을 넣는 것은 아닙니다. 같은 세션 기록을 이어받아 PC에서 `claude -p --resume`로 **백그라운드 실행**합니다. 결과는 앱/안경에 나오고, 터미널 창에는 나오지 않습니다.
- 같은 세션에 원격 실행은 한 번에 하나만 됩니다.

## 음성 입력: 로컬 Whisper (선택, 추가 설치)

**휴대폰 마이크**로 말하면 **내 PC의 Whisper large-v3-turbo**가 글자로 바꿔 지시 입력칸에 넣어줍니다. 음성은 내 PC 밖으로 나가지 않습니다(터널 → 내 PC). 기본 설치에는 들어 있지 않으며, 앱에서 켜려고 하면 설치 안내가 먼저 뜹니다.

### 설치 (한 번)
| OS | 명령 |
|---|---|
| Linux | `./server/whisper/setup.sh` |
| Windows (WSL 사용자 포함) | `server\whisper\setup.bat` |

- Python 3.9 이상 필요. `server/whisper/.venv`에 설치되어 시스템을 건드리지 않습니다.
- NVIDIA GPU가 있으면 CUDA 라이브러리까지 설치해 **GPU로**, 없거나 실패하면 **CPU로** 자동 전환합니다. 강제하려면 `.env`에 `CTV_WHISPER_DEVICE=cuda` 또는 `cpu`.
- 모델(약 1.6GB)을 한 번 받고, `server/.env`에 `CTV_STT=1`을 넣습니다. 이후 `start` 스크립트가 음성 서버(127.0.0.1:8789, 외부 비공개)도 같이 켭니다.
- 원격 제어 스위치(`CTV_REMOTE_CONTROL=1`)도 켜져 있어야 앱에 나타납니다.

### 앱에서
1. 세션 목록 화면의 **음성 입력** 스위치를 켭니다. PC에 모델이 아직 없으면 설치 안내가 뜹니다.
2. 세션 화면에서 **🎙 음성으로 입력** → 말하기 → 다시 눌러 끝내기 → 입력칸에 글자가 채워집니다 → **보내기**.

| 키 | 기본값 | 설명 |
|---|---|---|
| `CTV_WHISPER_LANGUAGE` | 자동 감지 | 예: `ko` |
| `CTV_WHISPER_PORT` | `8789` | 음성 서버 포트 |

## 할 수 없는 것 (플랫폼 제약)

| 원하는 것 | 가능 여부 | 이유 |
|---|---|---|
| 앱을 닫아도 백그라운드에서 계속 녹음 | 불가 | 플러그인은 Even 앱 안의 웹 화면(WebView)입니다. 화면을 벗어나면 OS가 멈출 수 있고(특히 Android), 마이크도 꺼집니다 |
| 다른 앱 위에 떠 있는 마이크·종료 버튼 | 불가 | 다른 앱 위에 그리려면 Android 네이티브 앱(오버레이 권한)이 필요합니다. iOS는 네이티브 앱으로도 불가합니다. 플러그인 SDK에는 이 기능이 없습니다 |
| 터미널에 열린 대화형 Claude Code 창에 직접 입력 | 불가 | 같은 세션을 이어받아 백그라운드로 실행합니다 (`claude -p --resume`) |
| claude.ai 웹/모바일 대화 기록 보기 | 불가 | 공개 API가 없습니다. hooks를 설정한 PC의 Claude Code 세션만 보입니다 |
| 안경에 고해상도·컬러 이미지 | 제한적 | 이미지 컨테이너는 4-bit 회색조, 최대 288×144, 한 장 갱신에 약 0.8초입니다 |

녹음은 **플러그인 화면을 연 상태에서** 🎙 버튼으로 시작/종료합니다. 앱 종료는 안경 첫 화면에서 더블탭(시스템 종료 확인)으로 합니다.

## 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 휴대폰 배지가 계속 `다시 연결 중` | ① 중계 서버가 켜져 있는지 ② `tunnel status` ③ 서버 주소 오타 ④ `app.json` 허용 목록에 주소가 있는지 (변경 후 재패키징했는지) |
| `연결됨`인데 세션이 안 보임 | hook 미설정. settings.json 경로와 `hook.mjs` 절대 경로 확인. 3단계 확인 명령 실행 |
| 토큰이 틀렸다고 나오거나 바로 끊김 | `.env`의 토큰과 휴대폰에 입력한 토큰이 같은지. 교체 후 서버를 재시작했는지 |
| `EADDRINUSE :8788` | 이미 중계 서버가 실행 중이거나 다른 프로그램이 사용 중. `server/.env`에 `PORT=다른번호` |
| `CTV_TOKEN missing` | `npm run token` 실행 |
| Windows Claude Code에서 hook 동작 안 함 | Windows에 Node 설치 여부 (`node -v`), 경로에 `\` 대신 `/` 사용 |
| WSL의 Claude Code hook이 서버에 닿지 않음 | Windows 방화벽이 WSL에서 오는 8788 접속을 막는지 확인. 또는 `server/.env`에 `CTV_RELAY_URL=http://<Windows IP>:8788` 지정 |
| 터널이 안 켜짐 (`tunnel.log`에 오류) | `tunnel setup`을 했는지, Cloudflare 대시보드에서 도메인이 Active인지, DNS에 `ctv` 레코드가 생겼는지 |
| 안드로이드에서 잠금 후 목록이 멈춤 | 정상 동작입니다. 앱이 다시 열리면 자동으로 재연결되고 최신 상태를 받아옵니다 |

---

## 보안 메모

- 터널 주소는 공개 인터넷에 노출됩니다. 보호 수단은 **토큰뿐**이므로 길고 랜덤한 값(기본 생성기 사용)을 유지하세요.
- hook은 프롬프트 앞부분, 실행한 명령, 파일 경로를 중계 서버로 보냅니다. 민감한 작업 내용이 휴대폰과 안경에 표시될 수 있습니다.
- 사용하지 않을 때는 `tunnel stop`으로 공개를 끄는 것을 권장합니다.

## 개발

```bash
npm test          # 이벤트 요약 로직 테스트
npx tsc --noEmit  # 타입 체크
npm run build     # dist/ 빌드
npm run manifest  # app.json + .env → app.local.json
npm run beta      # 내 Beta 채널로 배포
```
