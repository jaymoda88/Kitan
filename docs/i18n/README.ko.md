![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>텍스트 게임과 비주얼 노벨을 위한 차세대 HTML 게임 엔진.</strong><br>
  <em>사전 컴파일 <code>.kitan</code> 대본, Proxy 차분 Undo, 다중 캐릭터 무대, 클릭 핫스팟, 내장 다국어 및 <code>.zip</code> 모드 패치.</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=ko"><img src="https://img.shields.io/badge/Live_Playground-바로_체험하기-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="Live Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_호환-69%25_%EC%99%84%EC%A0%84%EF%BC%8F85%25_%EB%B6%80%EB%B6%84_%ED%8F%AC%ED%95%A8-a78bfa?style=for-the-badge" alt="SugarCube 2 호환: 69% 완전／85% 부분 포함"></a>
  <a href="https://github.com/jaymoda88/Kitan/stargazers"><img src="https://img.shields.io/github/stars/jaymoda88/Kitan?style=for-the-badge&color=facc15" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <strong>한국어</strong> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.it.md">Italiano</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **설치 없는 5개 국어 온라인 Showcase & Playground**: 브라우저에서 `.kitan`과 CSS를 바로 편집하고 6가지 레이아웃과 390px 모바일 화면, React 상태 동기화 HUD를 체험한 뒤 단일 HTML 파일로 내보내 보세요 → **https://jaymoda88.github.io/Kitan/?lang=ko**

> [!NOTE]
> **SugarCube 2 또는 기존 Mise에서 이전하기**: `kitan import old.html new-game`으로 자동 변환 및 상세 리포트를 생성합니다. 0.1.0 이전 이름인 *Mise*의 `.mise`, `mise.json`, `{mise: …}`, `mise-engine` 임포트, `mise:` IndexedDB 저장소 모두 자동 호환 및 이전됩니다.

## 실제 실행 화면

동일한 엔진으로 전혀 다른 장르와 비주얼을 구현할 수 있습니다:

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=ko"><img src="../assets/shot-playground.jpg" alt="Kitan Live Playground"></a><br>
      <strong>온라인 Live Playground</strong> — <code>.kitan</code> + CSS 실시간 컴파일 및 단일 HTML 내보내기
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="항구 여관 다중 캐릭터 무대"><br>
      <strong>항구 여관</strong> — 다중 캐릭터 무대, <code>@click</code> 배경 핫스팟, NPC 일과, 복장 교체 스탠딩
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="Dive 포스터 스타일 React UI"><br>
      <strong>Dive (포스터 스킨 + React)</strong> — 엔진 상태와 실시간 동기화되는 커스텀 React HUD
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="읽지 않음 모바일 채팅 UI"><br>
      <strong>읽지 않음 (모바일 채팅)</strong> — 전체 레이아웃을 스마트폰 메신저 화면으로 교체
    </td>
  </tr>
</table>

## 문법 및 핵심 강점

```text
:: Kitchen
@scene kitchen
@show lin at=left
@if $temp < 35
[lin calm] 손끝이 아직 떨리고 있습니다.
@end

@group Actions
+ 따뜻한 수프 마시기
  @cost 5m
  @need $gold >= 10 :: 골드가 부족합니다
  @set $temp += 0.7
  @look smile
  목에서부터 속까지 따뜻해집니다.

@group Move
+ 나무 문 열기 -> Lobby
  @click door
```

- **사전 컴파일 & 60회 랜덤 검증**: 변수 선언 없이 `.kitan`을 작성하며 `kitan check`가 변수 오타·누락 에셋·깨진 링크와 60회 랜덤 플레이 오류를 잡아냅니다.
- **정지 시 0fps & 다중 무대**: 레이어 조합, 표정, 틴트, 눈 깜빡임과 `@show`/`@hide`/화자 강조, 다각형 `@click` 핫스팟을 기본 내장.
- **Proxy 차분 Undo & 트랜잭션**: 변경된 필드만 기록(200개 변수 기준 약 `0.075 ms`). 턴 도중 오류 시 전체 롤백되며 저장 후에도 10단계 Undo 지원.
- **4단계 UI 자유도**: 6종 프리셋, 부분 패널 교체, `kitan layout` HTML 추출, React/WebGL/GSAP 상주 패널 연동.
- **내장 다국어 & `.zip` 모드**: CSV 번역표로 플레이 중 언어 전환과 세이브 공유, `[修補]` 부분 패치 공존 지원.
- **원커맨드 패키징**: `kitan build --itch`로 단일 HTML 및 itch.io 업로드용 `.zip` 생성.

## 아키텍처 파이프라인

```mermaid
flowchart LR
  subgraph Author["1. 제작"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. CLI 컴파일 & 검증"]
    B1["kitan check (정적 검사 + 60회 탐색)"]
    B2["AOT 컴파일 -> JS 모듈"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. 브라우저 런타임"]
    C1["Proxy 차분 저장소 (Undo / 롤백)"]
    C2["다중 무대 & @click 핫스팟"]
    C3["상주 사이드바 & React 마운트"]
    C4["IndexedDB 세이브 & .zip 모드"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>빠른 시작 & 8종 내장 예제 (macOS / Linux / Windows)</strong></summary>

Node.js 20 이상이 필요합니다.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

| 예제 | 살펴볼 점 | 실행 명령 |
|---|---|---|
| `examples/harbor-inn` | 다중 캐릭터 무대, `@click` 핫스팟, NPC 일과, 복장 교체 | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 4가지 테마 전환 + 공유 [React 컴포넌트](../plugins.md#react) | `npm run demo` |
| `examples/hold-the-line` | 태풍 정전 스릴러 + WebGL 파티클 오디오 시각화 | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | 전체 화면 스마트폰 채팅 UI | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | 스프레드시트 기반 상점 시뮬레이션 | `node tools/cli.js dev examples/market` |
| `examples/duel` | 타이틀/전투 레이아웃 전환 + 2회차 분기 | `node tools/cli.js dev examples/duel` |
| `examples/letter` | `game.js` 0줄 순수 텍스트 소설(3개 국어 + `.zip` 모드) | `node tools/cli.js dev examples/letter` |
| `examples/libs` | 서드파티 라이브러리 쇼케이스 (PixiJS, Chart.js, anime.js, jQuery) | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

</details>

<details>
<summary>🛠️ <strong>CLI 명령어 및 프로젝트 구조</strong></summary>

| 명령어 | 용도 |
|---|---|
| `kitan dev` | 개발 서버 (`` ` `` 디버그 창, `/map` 문단 그래프) |
| `kitan import old.html new-game` | [SugarCube 게임을 Kitan으로 변환](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | 정적 검사 + 60회 랜덤 플레이 검증.[검사 항목](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | 내장 프리셋을 `layouts/`로 추출 |
| `kitan lang ko` | 대본 번역문 `lang/ko.csv` 생성/업데이트 |
| `kitan build` | `dist/` 빌드 (`--itch`로 itch.io `.zip` 생성) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` |

</details>

## 기술 스택

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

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
npm test              # 511개 자동화 단위·스트레스 테스트
npm run parity        # SugarCube 2 기능 커버리지
npm run test:browser  # Chromium 브라우저 전체 검증
```

## 기여자

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## 라이선스

엔진 본체는 [MIT License](../../LICENSE)로 배포됩니다. `examples/dive/ui/react-bits`와 `showcase/kit`에 포함된 React Bits 컴포넌트의 저작권은 David Haz에게 있으며 기존 [MIT + Commons Clause 라이선스](../../showcase/kit/LICENSE.md)가 적용됩니다(상업적 이용 포함 게임·웹사이트 내 사용은 가능하나 컴포넌트 자체의 재판매·재배포는 허용되지 않습니다).
