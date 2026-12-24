![Kitan 綺譚](docs/assets/banner.jpg)

<p align="center">
  <strong>A modern, text-first HTML engine for interactive fiction and visual novels.</strong><br>
  <em>Pre-compiled <code>.kitan</code> scripts, Proxy delta undo, multi-actor stage, clickable scene hotspots, native i18n, and modular <code>.zip</code> patching.</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="https://img.shields.io/badge/Live_Playground-Try_Online-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="Live Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="docs/sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_Parity-69%25_full_%C2%B7_85%25_incl._partial-a78bfa?style=for-the-badge" alt="SugarCube 2 Parity: 69% full · 85% incl. partial"></a>
  <a href="https://github.com/jaymoda88/Kitan/stargazers"><img src="https://img.shields.io/github/stars/jaymoda88/Kitan?style=for-the-badge&color=facc15" alt="GitHub Stars"></a>
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="docs/i18n/README.zh-TW.md">繁體中文</a> ·
  <a href="docs/i18n/README.zh-CN.md">简体中文</a> ·
  <a href="docs/i18n/README.ja.md">日本語</a> ·
  <a href="docs/i18n/README.ko.md">한국어</a> ·
  <a href="docs/i18n/README.fr.md">Français</a> ·
  <a href="docs/i18n/README.es.md">Español</a> ·
  <a href="docs/i18n/README.it.md">Italiano</a> ·
  <a href="docs/i18n/README.de.md">Deutsch</a> ·
  <a href="docs/i18n/README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **Zero-Setup Online Showcase & Live Playground (5 Languages)**: Edit `.kitan` scripts & CSS live in the browser, preview 6 built-in layouts + 390px mobile view, inspect React state telemetry synced to engine turns, and export standalone playable HTML files at **<https://jaymoda88.github.io/Kitan/?lang=en>**.

> [!NOTE]
> **Migrating from SugarCube 2 or Mise?** Run `kitan import old-game.html new-project` to convert Twine/SugarCube projects automatically with line-by-line diagnostics. Previously named *Mise*—legacy `.mise` scripts, `mise.json`, `{mise: …}`, `mise-engine` imports, and `mise:` IndexedDB saves are transparently migrated and supported out of the box.

## Showcase & Live Screenshots

Same engine—four completely different visual worlds, from pixel-art harbor mysteries to brutalist React-driven HUDs and phone messenger stories:

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="docs/assets/shot-playground.jpg" alt="Kitan Live Playground"></a><br>
      <strong>Live Web Playground</strong> — Edit <code>.kitan</code> + CSS side-by-side & export single-file HTML
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/shot-harbor.jpg" alt="Harbor Inn Multi-Actor Stage"><br>
      <strong>Harbor Inn</strong> — Multi-actor stage, clickable hotspots, NPC schedules & layered hero portrait
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/shot-dive.jpg" alt="Dive Editorial Poster React UI"><br>
      <strong>Dive (Poster Skin + React)</strong> — Custom React components synced live with engine state
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/shot-phone.jpg" alt="Phone Chat Custom Full-Page Layout"><br>
      <strong>Unread (Phone Chat)</strong> — Custom HTML shell replacing the entire UI with a chat app
    </td>
  </tr>
</table>

## Core Highlights & `.kitan` Syntax

```text
:: Kitchen
@scene kitchen
@show lin at=left
@if $temp < 35
[lin calm] Your fingers are still trembling.
@end

@group Actions
+ Drink a bowl of hot soup
  @cost 5m
  @need $gold >= 10 :: Not enough gold
  @set $temp += 0.7
  @look smile
  Warmth spreads straight down to your stomach.

@group Move
+ Push open the oak door -> Lobby
  @click door
```

- **Pre-Compiled & Typed-Safe Authoring**: Write plain-text `.kitan` passages without variable pre-declarations; compiles to plain JavaScript modules at build time, while `kitan check` catches typoed variables, missing assets, broken links, and runs 60 automated random playthroughs.
- **Zero-Rebuild Stage & Layered Portraits**: Compose expressions, outfits, tinting, frame animations, and blinking with `0 fps` idle CPU redraws, bounded LRU image caches (384 MB raw / 128 MB tinted), multi-actor staging (`@show`/`@hide`/speaker dimming), and polygon scene hotspots (`@click`).
- **True Delta Undo & Transactional Turns**: Only changed fields are recorded (~`0.075 ms`/step across large games). Errors mid-turn roll back the entire step cleanly, and IndexedDB slots retain up to 10 undo steps even after loading.
- **4-Tier UI Freedom**: Start zero-config with 6 built-in presets (`Minimal`, `Three-Column`, `Sidebar`, `Visual Novel`, `Mobile`, `Book Page`), swap slots, eject editable HTML (`kitan layout`), or drop in React, WebGL, PixiJS, GSAP, or Chart.js into persistent panels.
- **Native Multi-Language & Patch Mods**: Ship one script with CSV translation tables to switch languages mid-play with shared saves; players install `.zip` mods whose `[patch]` edits merge cleanly without clobbering each other.
- **One-Command Packaging**: Output single-file HTML (`<= 12 MB` inline assets), split folders, or upload-ready itch.io bundles (`kitan build --itch`).

## Architecture & Pipeline

```mermaid
flowchart LR
  subgraph Author["1. Authoring"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. CLI Compiler & QA"]
    B1["kitan check (Static + 60 Fuzz Runs)"]
    B2["AOT Compiler -> JS Modules"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. Browser Runtime"]
    C1["Proxy Delta Store (Undo / Rollback)"]
    C2["Stage, Layers & @click Hotspots"]
    C3["Persistent Sidebars & React Mounts"]
    C4["IndexedDB Saves & .zip Patch Mods"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>⚔️ <strong>Kitan vs. SugarCube 2 at a Glance</strong></summary>

| Feature | SugarCube 2 | Kitan (`0.1.0`) |
|---|---|---|
| **Turn History** | Full deep-copy of all variables twice per turn | Proxy delta tracking (only mutated fields); transactional rollback on error |
| **Script Execution** | Re-parsed & `eval`ed per passage display | Pre-compiled to standard JS at build time; zero `eval` |
| **Persistent Panels** | Rebuilt or manual update on turn | Permanent live panels synced reactively to state changes |
| **Visual Novel Stage & NPCs** | Build from scratch | Built-in layered portraits, multi-actor stage, NPC schedules & `@click` hotspots |
| **Saves & Security** | `localStorage`; `eval` deserialization on load | IndexedDB + sanitized HTML imports; 10-step compressed undo saved with slots |
| **Modding** | External ModLoader | Built-in `.zip` mods with `[patch]` partial edits & `gameVersion` checks |
| **Localization** | Duplicate passages per language | Single `.kitan` script + CSV tables; hot-swap mid-game with shared saves |
| **Tooling** | External CLI (`tweego`) + manual testing | Built-in `kitan dev` debugger, `/map` passage graph, `kitan check`, VS Code extension |

</details>

<details>
<summary>📦 <strong>Quick Start & All 8 Built-in Examples (macOS / Linux / Windows)</strong></summary>

Requires **Node.js 20+**.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

Open <http://localhost:4173> to play **Dive**, switching live between the default layout and three custom editorial/React themes sharing persistent [React components](docs/plugins.md#react).

| Example | Genre / Showcase | Launch Command |
|---|---|---|
| `examples/harbor-inn` | Multi-actor stage, `@click` hotspots, NPC schedules, layered hero portrait | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 4 interchangeable visual themes + shared React components | `npm run demo` |
| `examples/hold-the-line` | Blackout typhoon switchboard thriller + WebGL particle audio visualizer | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | Full-page smartphone messenger replacement with timed bubbles | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | Spreadsheet-driven commodities & dynamic shop simulation | `node tools/cli.js dev examples/market` |
| `examples/duel` | Dual title/combat layouts + New Game+ `@remember` branch | `node tools/cli.js dev examples/duel` |
| `examples/letter` | Zero-JS pure prose fiction in 3 languages (`zh-Hant`/`en`/`ja`) + sample `.zip` mod | `node tools/cli.js dev examples/letter` |
| `examples/libs` | Third-party JS/CSS integration (`PixiJS`, `Chart.js`, `anime.js`, `jQuery`, `animate.css`) | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

Create your own starter project:

```bash
node tools/cli.js new ../my-game
node tools/cli.js dev ../my-game
```

Pass `--from 聊天` (`商店`, `戰鬥`, `小說`) to start from an archetype, or `--ui 視覺小說` to pick a preset. Edits live-reload while keeping state; CSS-only edits hot-swap cleanly without refreshing.

</details>

<details>
<summary>🛠️ <strong>CLI Commands, Project Layout & Debugging Tools</strong></summary>

| Command | Purpose |
|---|---|
| `kitan dev` | Dev server. Press `` ` `` for the debug drawer, `/map` for the passage graph, or pass `--start <passage>` |
| `kitan import old.html new-game` | [Convert a SugarCube game into a Kitan project](docs/sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Static checks (links, typos, missing assets, `game.js`/data schemas) + 60 random playthroughs. [What it catches](docs/game.md#kitan-check-會抓什麼) |
| `kitan layout <preset>` | Eject a built-in layout preset into `layouts/` for full HTML customization |
| `kitan lang en` | Extract/update translatable lines into `lang/en.csv` |
| `kitan build` | Build into `dist/` (single-file HTML `<= 12 MB`, or `--folder`); pass `--itch` for an itch.io `.zip` |
| `kitan mod` | `kitan mod check <mod> [game]` validates & dry-runs `[patch]` blocks; `kitan mod pack <dir>` builds `.zip` mods |

```text
my-game/
  story/*.kitan    Passages (.md and legacy .mise also supported). Only this folder is required
  data/            Tables for items/enemies/events: csv, yaml, json
  game.js          Stats, portraits, stage actors, NPCs, scenes, player settings
  layouts/*.html   Custom page skeletons (omit to use built-in presets)
  assets/          Images, video, audio
  lang/*.csv       Translation tables generated via kitan lang
  vendor/          Drop-in classic .js / .css libraries
  style.css        Custom CSS (unlayered, higher cascade priority than @layer kitan)
  shell.html       Custom HTML shell and loading screen
  kitan.json       Title, id, default language, icon: { "title": "My Game", "id": "my-game", "lang": "en" }
```

- **In-Browser Debug Drawer (`` ` ``)**: Inspect, search, pin, and mutate state variables live; step backward/forward across every turn with diffs; click inline flags to jump to the exact passage and line number.
- **Visual Passage Graph (`/map`)**: Highlights unreachable passages, dead ends, and broken links; click any node to jump straight there in-game.

</details>

<details>
<summary>📋 <strong>v0.1.0 Release Highlights</strong></summary>

- Renamed from *Mise* to **Kitan（綺譚）** (`kitan` CLI, `.kitan`, `kitan.json`, `@layer kitan`) with full automatic compatibility and save migration (`src/core/oldname.js`) for legacy projects.
- Visual Novel auto-advance (`data-action="auto"`) & read skip + 300 ms `Ctrl` hold (`data-action="skip"`), halting safely on choices/unread passages/modals and ignoring repeatable shop/back choices.
- Multi-actor stage (`@show`/`@hide`/speaker dimming) and clickable scene hotspots (`@click` polygons + obstructed fallback protection).
- Bounded LRU image caches, 0-fps idle sprite redraws, 10-step undo history saved inside IndexedDB slots, and instant CSS hot-reload.
- Publisher & modder toolchain: `kitan build --itch`, `kitan mod check` / `kitan mod pack` (`gameVersion`), CG Gallery recipe, zero-dependency VS Code extension (`editors/vscode/`), MIT + React Bits licensing, and a 5-language Online Showcase & Live Playground.

</details>

## Tech Stack

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack: JS, TS, HTML, CSS, Node.js, React, VS Code, GitHub Actions">
  </a>
</p>

## Documentation

> Detailed reference manuals below are currently maintained in Traditional Chinese:

- [Script Syntax (`story.kitan`)](docs/story.md)
- [Common Recipes](docs/recipes.md): live-updating shops, timed choices, transcript log, CG gallery & ending tracker
- [Layouts & Styling](docs/layout.md)
- [`game.js`: Stats, Portraits, NPCs, Scenes, Panels](docs/game.md)
- [API Reference (Panels & Plugins)](docs/api.md)
- [Plugins, Mods & Third-Party Libraries](docs/plugins.md)
- [Kitan vs. SugarCube 2](docs/sugarcube.md)
- [Roadmap (0.0.2 → 0.1.0)](docs/roadmap.md)
- [VS Code Extension](editors/vscode/README.md) (`.kitan` syntax highlighting, passage outline, go-to-definition, and `kitan check` diagnostics)
- [Live 5-Language UI/UX Showcase & Playground](https://jaymoda88.github.io/Kitan/?lang=en) (build locally with `npm run showcase:build` → `showcase/dist/index.html`)

## Testing

```bash
npm test              # 511 automated unit & stress tests
npm run parity        # SugarCube 2 feature parity breakdown (85% incl. partial)
npm run test:browser  # Chromium browser suite (requires npm install --no-save playwright-core)
```

## Contributors

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## License

Kitan is released under the [MIT License](LICENSE). The React Bits components in `examples/dive/ui/react-bits` and `showcase/kit` are by David Haz and stay under their own [MIT + Commons Clause license](showcase/kit/LICENSE.md): you may use them in a game or site, but not resell or redistribute the components themselves.
