# Steam에 올리기

Hemicycle 본편(App ID `5767270`)과 데모를 Steam에 올리는 방법입니다. 게임 코드는 이미 Steam 판을 지원합니다.

## 지금 되어 있는 것

| 항목 | 상태 | 어디서 |
|---|---|---|
| Steam 판 빌드 | 됨 | Actions › **Steam build (Windows)** |
| 데모 빌드 | 됨 | Actions › **Steam demo** |
| Steam 오버레이 · 창작마당 | 됨 | `electron/mods.js` (`steamworks.js`, Steam 판에만 들어감) |
| GitHub 자동 업데이트 끄기 | 됨 | `electron/updater.js` — Steam 판은 Steam이 업데이트 |
| Steam 없이도 켜지는지 | 빌드마다 확인 | `steam.yml`의 Launch check |
| 세이브 이어서 하기 | 됨 | 설치판과 같은 폴더를 써서 그대로 보임 |
| Steam 클라우드 | 설정 필요 | 아래 3 |
| 상점 링크 | 설정 필요 | `js/official.js`의 `steamUrl` |

## 1. 빌드 받기

1. GitHub › Actions › **Steam build (Windows)** › Run workflow. 버전은 `v` 없이 적습니다.
2. 끝나면 실행 화면 아래 Artifacts에서 `Hemicycle-steam-win64-<버전>`을 받아 압축을 풉니다. 안에 `Hemicycle.exe`가 있어야 합니다.

## 2. SteamPipe로 올리기

Steamworks SDK의 `tools/ContentBuilder`를 씁니다. 푼 폴더의 내용을 `content/`에 넣고 `scripts/app_5767270.vdf`를 만듭니다. `<디포 번호>`는 Steamworks › SteamPipe › Depots에 적힌 번호입니다(보통 App ID + 1).

```
"AppBuild"
{
  "AppID" "5767270"
  "Desc" "1.7.8"
  "ContentRoot" "..\content\"
  "BuildOutput" "..\output\"
  "Depots"
  {
    "<디포 번호>" { "FileMapping" { "LocalPath" "*" "DepotPath" "." "recursive" "1" } }
  }
}
```

```bash
builder\steamcmd.exe +login <Steam 빌드 계정> +run_app_build ..\scripts\app_5767270.vdf +quit
```

올린 뒤 Steamworks › SteamPipe › Builds에서 먼저 `beta` 브랜치로 켜 보고, 괜찮으면 `default`로 바꿉니다.

- 실행 옵션(Installation › General): 실행 파일 `Hemicycle.exe`, 운영 체제 Windows, 64비트.
- 바뀐 파일만 내려받으므로 `app.asar` 안의 프리셋이 그대로면 업데이트가 작습니다.

## 3. Steam 클라우드 (코드 없이)

Steamworks › Cloud › **Steam Auto-Cloud**에 한 줄을 더합니다.

| Root | Subdirectory | Pattern | Recursive |
|---|---|---|---|
| `WinMyDocuments` | `Hemicycle/Saves` | `*` | 예 |

용량은 한 사람당 1GB · 파일 1,000개를 권합니다(사진이 많은 세이브는 하나에 수 MB). 게임 안에서 저장 폴더를 다른 곳으로 바꾼 사람의 세이브는 클라우드에 올라가지 않습니다.

## 4. 출시하는 날

1. `js/official.js`의 `steamUrl`에 상점 주소를 넣습니다.
2. `official: true`로 바꾸면 웹과 GitHub 설치판의 플레이가 막히고 Steam으로 안내합니다. 되돌리기 전에는 모든 사람에게 적용되므로 마지막에 합니다.

## 용량

Windows에 풀었을 때의 크기입니다.

| 부분 | 줄이기 전 | 줄인 뒤 | 방법 |
|---|---|---|---|
| 앱 틀 (Electron 32) | 278 MB | 239 MB | 쓰지 않는 언어 파일 52개를 뺌 |
| 내장 프리셋 · 지도 | 46 MB | 33 MB | 같은 사진을 한 번만 적음 (화질 그대로) |
| 게임 코드 · 글꼴 · 그림 | 12 MB | 12 MB | |

**Rust로 바꾸면?** 용량의 대부분은 게임이 아니라 Electron에 든 크로뮴(실행 파일 하나가 186 MB)입니다. 게임 코드를 Rust로 옮겨도 줄어드는 것은 많아야 몇 MB입니다. 크게 줄이려면 앱 틀을 Tauri(Rust)로 바꿔 Windows에 이미 있는 WebView2를 써야 하는데, Steam 오버레이가 WebView2 위에는 잘 뜨지 않는 것으로 알려져 있고 저장 · 업데이트 · 모드 · 창작마당을 모두 다시 만들어야 합니다. 그래서 지금은 넣지 않고 2.0의 시스템 업그레이드에서 함께 다룹니다.
