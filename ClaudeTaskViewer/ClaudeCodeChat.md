# Claude Code 대화 기록 옮기기

Claude Code 대화를 휴대폰·웹에서 보는 방법은 [README → Remote Control](README.md#휴대폰웹에서-claude-code-대화-보기-remote-control-추천)을 보세요.

## 기록 위치

| PC | 위치 |
|---|---|
| Windows | `C:\Users\<이름>\.claude\projects\<프로젝트 폴더 이름>\` |
| Linux / WSL | `~/.claude/projects/<프로젝트 폴더 이름>/` |

- 대화 하나 = `<세션ID>.jsonl` 파일 하나 (텍스트 파일)
- `<프로젝트 폴더 이름>`은 Claude Code를 실행한 폴더 경로로 정해집니다. 예: `C:\work\fusion` → `C--work-fusion`

## 다른 PC로 옮기기

대화 파일은 자동 동기화되지 않습니다. 복사해서 옮기세요.

1. 기존 PC에서 `.claude\projects\<프로젝트 폴더 이름>` 폴더를 복사하세요.
2. 새 PC의 같은 위치에 붙여넣으세요.
3. 새 PC에서 **기존과 같은 경로**의 프로젝트 폴더를 만드세요. (경로가 다르면 목록에 안 나옵니다)
4. 그 폴더에서 `claude --resume`을 실행하고 대화를 고르세요.

## 여러 PC에서 자동으로 맞추기 (선택)

- `.claude\projects` 폴더를 OneDrive, Syncthing 같은 동기화 폴더로 맞추세요.
- 같은 대화를 두 PC에서 동시에 이어 쓰지 마세요. 파일이 충돌합니다.

## 백업

- `.claude\projects` 폴더를 통째로 복사해 두세요.

## 안 되는 것

- claude.ai 앱(웹·폰) 대화 목록으로 가져오기: 불가. 앱 기록과 Claude Code 기록은 별개입니다.
- 대화 파일 자동 동기화: 없습니다. (보기·지시는 Remote Control로 됩니다)

## 참고

- ClaudeTaskViewer는 세션 목록과 최근 상태를 휴대폰·안경에 보여줍니다. 대화 전문은 위 파일에만 있습니다.
- 경로 규칙과 동기화 동작은 Claude Code 버전에 따라 달라질 수 있습니다.
