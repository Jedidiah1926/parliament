# 스크립트 (1.7.9 미리보기)

시나리오(`.hemicmp`)와 챌린지(`.hemichl`)에 JavaScript · Lua · Python 코드를 넣을 수 있습니다. 지금은 개발자 모드의 1.7.9 미리보기에서만 돌아갑니다. 본편은 `scripts` 칸을 읽지 않습니다.

대부분의 이야기는 코드 없이 만들 수 있습니다. 새 메이커(만들기 › 새 메이커)에서 조건과 효과를 문장으로 고르세요. 스크립트는 반복, 계산, 여러 정당을 훑는 일처럼 문장으로 적기 어려울 때 씁니다.

## 모양

```json
"scripts": [
  { "id": "monthly", "name": "달마다 할 일", "lang": "js", "code": "function on_month() { … }" }
]
```

| 칸 | 내용 |
|---|---|
| `id` | 영문 · 숫자 · `_` · `-`. 겹치지 않게 |
| `lang` | `js` · `lua` · `python` |
| `code` | 코드 전체 |
| `off` | `true`면 돌리지 않음 |

## 같은 일을 세 언어로

```js
function on_month() {
  if (game.approval() < 30) {
    game.change_support("ruling", -1);
    game.notice("지지율이 낮아 여당이 흔들립니다");
  }
}
```

```lua
function on_month()
  if game.approval() < 30 then
    game.change_support("ruling", -1)
    game.notice("지지율이 낮아 여당이 흔들립니다")
  end
end
```

```python
def on_month():
    if game.approval() < 30:
        game.change_support("ruling", -1)
        game.notice("지지율이 낮아 여당이 흔들립니다")
```

## 게임이 부르는 함수

필요한 것만 적습니다.

| 함수 | 부르는 때 | 받는 값 |
|---|---|---|
| `on_start()` | 처음 시작할 때 한 번 | |
| `on_day(days)` | 날짜가 바뀔 때 | 지난 날수 |
| `on_month()` · `on_year()` | 달 · 해가 바뀔 때마다 | |
| `on_election()` | 선거 결과가 의회에 들어온 뒤 | |
| `on_event(id, choice)` | 이벤트에서 골랐을 때 | 이벤트 ID, 몇 번째 단추인지 (1부터) |
| `on_decision(id)` | 결정을 내렸을 때 | 결정 ID |
| `on_focus(id)` | 방향성을 끝냈을 때 | 방향성 ID |

## `game`

| 기능 | 내용 |
|---|---|
| `year()` `month()` `day()` `date()` | 게임 속 날짜. `date()`는 `"1983-03-29"` |
| `nation()` | 나라 이름 |
| `approval(of)` | 국정 지지율. `of`는 `cabinet` · `president` · `pm` · `chair`, 비우면 `cabinet` |
| `change_approval(n, of)` | 국정 지지율을 n만큼 바꿈 |
| `parties()` | 모든 정당 |
| `party(ref)` | 정당 하나. `ref`는 이름이나 `ruling` · `largest` · `opposition`. 없으면 `null` · `nil` · `None` |
| `seats(ref)` `support(ref)` | 의석 수 · 지지율 |
| `ruling_seats()` | 여당 의석 비율(%) |
| `change_support(ref, n)` | 정당 지지율을 n만큼 바꿈 |
| `economy(key)` `change_economy(key, n)` | `growth` · `infl` · `unemp` · `rate` · `yield` · `debt` · `balance` · `mood` |
| `var(name)` `set_var(name, n)` `add_var(name, n)` | 시나리오의 값 |
| `flag(name)` `set_flag(name)` `clear_flag(name)` | 표식 |
| `event(id)` | 이벤트 일으키기 |
| `notice(text)` `message(title, text)` `news(title, body)` | 알림 · 소식 창 · 신문 기사 |
| `chance(percent)` `random(a, b)` | percent% 확률로 참 · a부터 b까지 정수 |
| `effect(object)` | [MODDING.md](MODDING.md)의 효과를 그대로 적용. 예: `game.effect({"rename_party": {"party": "ruling", "name": "새 이름"}})` |
| `log(…)` `print(…)` | 메이커 오른쪽 기록에 적기 |

정당은 `id` · `name` · `short` · `seats` · `share`(%) · `support` · `ruling` · `color`를 가집니다. JavaScript와 Lua는 `p.name`, Python은 `p["name"]`으로 읽습니다.

## 알아 둘 것

- **남기려면 `set_var`** — 코드 안의 변수는 세이브를 다시 열면 처음 값으로 돌아갑니다.
- **1초** — 한 번 부를 때 1초 안에 끝나야 합니다. 넘기면 그 스크립트만 멈추고 게임은 이어집니다.
- **격리** — 코드는 게임과 떨어진 곳에서 돕니다. 파일, 인터넷, 게임 화면, 다른 세이브에는 닿지 못합니다. 할 수 있는 일은 위 표가 전부입니다.
- **효과는 함수가 끝난 뒤 한꺼번에** 적용됩니다. 같은 함수 안에서 바꾼 지지율과 값은 바로 다시 읽을 수 있습니다.
- Python은 MicroPython입니다. `math` · `json` 같은 기본 모듈만 있고 `numpy`는 없습니다. Lua는 5.4이고 `os` · `io` · `require`가 없습니다.

## AI에게 맡기기

새 메이커의 **AI로 만들기**가 형식 설명과 지금까지 만든 내용을 담은 안내문을 만들어 줍니다. 쓰는 AI에게 건네고, 받은 JSON을 같은 화면에 붙여 넣으세요. `id`가 같은 것은 바뀌고 새것은 더해집니다. 넣기 전에 무엇이 바뀌는지 보여 주며, 되돌리기로 돌아올 수 있습니다. 게임은 AI 서비스에 직접 연결하지 않습니다.

## 개발 메모

- `js/preview/sandbox.js` — 격리된 iframe과 워커. 세 언어의 `game`은 여기 `api` 하나에서 나옵니다. 기능을 더하면 이 문서, `js/preview/ai-guide.js`의 `API`, `lang/preview.js`의 `pv.studio.a_*`도 함께 고칩니다.
- `js/preview/script.js` — 언제 부를지 정하고, 돌아온 효과를 적용합니다.
- `js/preview/lang/` — Lua(wasmoon, MIT) · Python(MicroPython, MIT) 실행기. `node tools/build-langs.js <npm 폴더>`로 다시 만듭니다.
- 시험: `tests/studio.browser.cjs` · `tests/studio.electron.cjs`

## 세이브 폴더 안의 파일 (데스크톱 앱)

앱에서 세이브는 폴더 하나로 저장됩니다 (설정 › 기타 설정 › 저장 위치). 시나리오나 챌린지를 플레이하는 세이브라면 그 내용도 파일로 나뉘어 들어갑니다.

```
<세이브 이름>/
  save.json      글자와 숫자. 그림 자리에는 "hemi-asset:assets/홍길동.webp"처럼 파일 이름만 적힙니다
  assets/        사진 · 로고 · 국기 (.webp · .png · .jpg · .svg …)
  scenario/      세이브에 든 시나리오 · 챌린지 (.json)
  scripts/       그 안의 스크립트 (.js · .lua · .py)
```

- 파일을 고치거나 같은 이름의 다른 그림으로 바꾸면 다음에 세이브를 열 때 보입니다. 지운 그림과 스크립트는 빈칸이 됩니다.
- 게임에서 지우거나 바꾼 그림의 파일은 저장할 때 정리됩니다. 폴더에 따로 넣은 파일은 건드리지 않습니다.
- 모드 폴더에 넣은 스크립트 모드(.json)는 세이브에 들어가지 않습니다. 함께 쓰려면 모드 폴더도 따로 보내야 합니다.

## 메이커 제작물 폴더 (데스크톱 앱)

메이커에서 만드는 시나리오와 챌린지도 저장 폴더의 `메이커` 안에 제작물마다 폴더 하나로 저장됩니다. 만들기 화면의 "폴더 열기"로 엽니다.

```
메이커/
  시나리오/<제목>/
    scenario.json   시나리오 전체. 그림 · 스크립트 · 시작 세이브 자리에는 파일 이름만 적힙니다
    assets/         그림
    scripts/        스크립트 (.js · .lua · .py)
    start/          직접 넣은 시작 세이브 (.json)
  챌린지/<제목>/
    challenge.json  챌린지 전체. 나머지는 같습니다
```

- 다른 편집기에서 고치고 게임으로 돌아오면 열려 있는 메이커가 다시 읽습니다.
- 메이커와 다른 편집기에서 같은 파일을 함께 고쳤으면 메이커의 것으로 저장하고, 다른 편집기에서 고친 것은 "(바깥에서 고침)"을 붙여 남깁니다.
- 받은 제작물 폴더를 `시나리오`나 `챌린지` 안에 넣으면 목록에 보입니다. `format`이 맞는 json 하나만 넣은 폴더도 됩니다.
