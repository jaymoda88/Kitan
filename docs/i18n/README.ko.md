![Kitan 綺譚](../assets/banner.jpg)

# Kitan 綺譚

[English](../../README.md) | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | **한국어** | [Français](README.fr.md) | [Español](README.es.md) | [Italiano](README.it.md) | [Deutsch](README.de.md) | [Português (BR)](README.pt-BR.md)

텍스트 중심의 HTML 게임 엔진. 배경 애니메이션, 스탯 규칙, 다층 스탠딩 일러스트, 자유로운 레이아웃 구성을 기본 제공합니다.

> **5개 국어 UI/UX 쇼케이스 & 설치 없는 Playground**: <https://jaymoda88.github.io/Kitan/?lang=ko>

- 대본은 일반 텍스트 `.kitan` 파일로 작성하며 빌드 시 JavaScript로 사전 컴파일됩니다. `.kitan` 파일 하나만으로도 실행되며 변수 사전 선언이 필요 없습니다.
- 버튼, 입력창, 타이머, 커스텀 컴포넌트를 JS 없이 대본 안에서 바로 작성합니다.
- 스탠딩 일러스트는 레이어 조합, 표정 차분, 틴트, 마스크, 프레임 애니메이션, 눈 깜빡임을 지원합니다.
- 다중 캐릭터 무대(`@show` / `@hide` / 화자 강조)와 클릭 가능한 배경 핫스팟(`@click`)을 기본 내장했습니다.
- NPC는 일정표에 따라 스스로 이동하고 행동하며 대기합니다.
- 스탯을 한 번 선언하면 왼쪽 패널, 상하한 제한, 비용 검사, 세이브 저장까지 자동으로 처리됩니다.
- 사이드바, 메뉴, 인벤토리, 헤더/푸터, 모달, 툴팁까지 JavaScript 없이 대본으로 작성할 수 있습니다.
- 6가지 기본 레이아웃(심플, 3단, 사이드바, 비주얼 노벨, 모바일, 책 페이지)을 제공하며, 일부 영역 교체·HTML 추출·전체 커스텀을 지원합니다.
- 글꼴, 글자 크기, 색상, 둥글기, 애니메이션 속도를 CSS 변수로 노출하며 선택지 HTML 커스텀, 세로쓰기, 플레이 중 레이아웃 전환도 가능합니다.
- GSAP, anime.js 같은 애니메이션 라이브러리를 장면 전환 훅에 연결하면 엔진이 애니메이션 종료를 기다려 줍니다.
- 플레이어 환경설정은 한 줄로 추가되며 기본 UI는 번체 중문·간체 중문·영어·일본어·한국어를 지원하고 모든 문구를 바꿀 수 있습니다.
- 하나의 대본에 다국어 CSV 번역표를 연결해 플레이 도중 언어를 바꿔도 세이브가 그대로 호환됩니다.
- `.zip` 모드를 기본 지원하며 여러 모드가 같은 문단의 서로 다른 부분을 수정해도 모두 정상 적용됩니다.
- 이미지, 동영상, SVG, 표를 대본에 바로 넣어도 세이브·로드 후 유실되지 않습니다.
- 아이템·이벤트를 CSV, YAML, JSON으로 작성할 수 있으며 데이터 파일 내부 문자열도 대본으로 실행됩니다.
- BGM·환경음·재생목록의 페이드 인/아웃과 불러오기 후 이어 듣기를 지원합니다.
- 다회차 메모리(`@remember`), 이어하기, 세이브 코드, 전체 백업 내보내기/가져오기를 내장했습니다.
- React, WebGL 등 어떤 JS/CSS 라이브러리도 페이지를 넘겨도 유지되는 패널에 넣을 수 있습니다.
- 게임 전체를 더블 클릭으로 실행되는 단일 HTML로 빌드하거나 `kitan build --itch`로 itch.io 업로드용 `.zip`을 만들 수 있습니다.
- 기존 SugarCube 2 게임을 자동 변환하며 수동 변환이 필요한 위치의 파일명·줄 번호·사유를 보고서로 알려 줍니다.

## 시작하기

Node.js 20 이상이 필요합니다.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

<http://localhost:4173>에서 데모 게임 **Dive**를 실행할 수 있습니다. 동일한 대본으로 상단에서 4가지 완전히 다른 화면 구성을 전환할 수 있으며 공유 [React 컴포넌트](../plugins.md#react)가 함께 동작합니다.

| 예제 | 살펴볼 점 |
|---|---|
| `examples/hold-the-line` | 정전된 태풍의 밤, 전화선 3개와 배터리 1개. WebGL 파티클로 전화 너머 소리를 시각화 |
| `examples/harbor-inn` | 항구 여관. 배경 애니메이션, 일과표 NPC, 복장 교체 스탠딩, 다중 캐릭터 무대 & 핫스팟 |
| `examples/phone-chat` | 모바일 채팅. 화면 전체를 스마트폰 채팅 UI로 교체 |
| `examples/market` | 항구 잡화점. 스프레드시트 기반 시세 및 이벤트 |
| `examples/duel` | 타이틀·전투 레이아웃 실시간 전환 및 2회차 분기 |
| `examples/letter` | `game.js` 없이 동작하는 순수 텍스트 소설(중/영/일 3개 국어 및 `examples/mods` 예제 포함) |

```bash
node tools/cli.js dev examples/duel
```

새 프로젝트 생성 및 실행:

```bash
node tools/cli.js new ../my-game
node tools/cli.js dev ../my-game
```

| 명령어 | 용도 |
|---|---|
| `kitan dev` | 개발 서버. `` ` `` 키로 디버그 창 열기, `/map`에서 문단 그래프 보기 (`--start` 지원) |
| `kitan import old.html new-game` | [SugarCube 게임을 Kitan 프로젝트로 변환](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | 깨진 링크, 변수 오타, 누락 에셋, `game.js`/데이터 오류 검사 후 60회 랜덤 플레이 테스트 실행. [검사 항목](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | 기본 레이아웃을 `layouts/`로 복사해 자유롭게 수정 |
| `kitan lang ko` | 대본의 번역 대상 문장을 `lang/ko.csv`로 추출·갱신 |
| `kitan build` | `dist/`로 빌드(12 MB 이내는 단일 HTML). `--itch` 추가 시 itch.io용 `.zip` 생성 |
| `kitan mod` | `kitan mod check <mod> [game]` 모드 검증 및 패치 테스트, `kitan mod pack <dir>` 압축 |

## 프로젝트 구조

```
my-game/
  story/*.kitan    대본 (.md 지원). 이 폴더만 있으면 실행 가능
  data/            아이템·적 테이블: csv, yaml, json
  game.js          스탯, 스탠딩, NPC, 배경, 플레이어 설정
  layouts/*.html   커스텀 페이지 골격 (생략 시 기본 프리셋 사용)
  assets/          이미지, 동영상, 사운드
  lang/*.csv       kitan lang으로 생성한 번역표
  vendor/          기존 .js / .css 라이브러리
  style.css        커스텀 CSS (엔진 기본 스타일보다 우선)
  shell.html       커스텀 HTML 외곽 및 로딩 화면
  kitan.json       게임 제목, ID, 기본 언어, 아이콘
```

```
:: Kitchen
@scene kitchen
{if $temp < 35}손끝이 아직 떨리고 있습니다.{/if}

@group Actions
+ 따뜻한 수프 마시기
  @cost 5m
  @need $gold >= 10 :: 골드가 부족합니다
  @set $temp += 0.7
  @look 미소
  목에서부터 속까지 따뜻해집니다.

@group Move
+ 로비로 돌아가기 -> Lobby
```

## 문서

> 상세 레퍼런스 문서는 현재 번체 중국어로 제공됩니다:

- [대본 문법](../story.md)
- [자주 쓰는 패턴](../recipes.md): 실시간 상점, 제한 시간 선택지, 대사 로그, CG 갤러리 & 엔딩 수집
- [레이아웃과 스타일](../layout.md)
- [game.js 레퍼런스](../game.md)
- [API 레퍼런스](../api.md)
- [플러그인·모드·외부 라이브러리](../plugins.md)
- [SugarCube 2와의 차이점](../sugarcube.md)
- [로드맵](../roadmap.md)
- [VS Code 확장](../../editors/vscode/README.md) (문법 강조, 개요, 정의 이동, 저장 시 검사); [온라인 5개 국어 Showcase & Playground](https://jaymoda88.github.io/Kitan/?lang=ko)

## 테스트

```bash
npm test
npm run test:browser
npm run parity
```

## 라이선스

Kitan은 [MIT 라이선스](../../LICENSE)로 배포됩니다. `examples/dive/ui/react-bits`와 `showcase/kit`의 React Bits 컴포넌트는 David Haz의 작품이며 별도의 [MIT + Commons Clause 라이선스](../../showcase/kit/LICENSE.md)를 따릅니다. 게임이나 사이트에 사용할 수 있지만, 컴포넌트 자체를 판매하거나 재배포할 수는 없습니다.
