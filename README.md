![Kitan 綺譚](docs/assets/banner.jpg)

# Kitan 綺譚

**English** | [繁體中文](docs/i18n/README.zh-TW.md) | [简体中文](docs/i18n/README.zh-CN.md) | [日本語](docs/i18n/README.ja.md) | [한국어](docs/i18n/README.ko.md) | [Français](docs/i18n/README.fr.md) | [Español](docs/i18n/README.es.md) | [Italiano](docs/i18n/README.it.md) | [Deutsch](docs/i18n/README.de.md) | [Português (BR)](docs/i18n/README.pt-BR.md)

A text-first HTML game engine with built-in scene animations, stat rules, layered character portraits, and a fully customizable layout.

> **Live 5-Language UI/UX Showcase & Zero-Setup Playground**: <https://jaymoda88.github.io/Kitan/?lang=en>

- Scripts are authored in plain-text `.kitan` files and compiled into JavaScript at build time. A single `.kitan` file is enough to play, with no variable pre-declaration required.
- Buttons, inputs, timers, and custom components live right in your script—no JavaScript needed.
- Character portraits support composable layers, expressions/variants, tinting, masks, frame-by-frame animation, and blinking.
- Multi-character stage (`@show` / `@hide` / speaker highlighting) and clickable scene hotspots (`@click`) work out of the box.
- NPCs follow daily schedules on their own—moving between rooms, performing actions, and idling.
- Declare stats once and Kitan handles the left sidebar, clamping (`min`/`max`), choice cost checks, and saving automatically.
- Sidebars, menus, inventories, headers, footers, modals, and tooltips can all be scripted without JavaScript.
- Includes six built-in layouts (`Minimal`, `Three-Column`, `Sidebar`, `Visual Novel`, `Mobile`, `Book Page`), each supporting partial slot overrides, ejection into custom HTML, or completely custom full-page layouts.
- Fonts, type scale, colors, border radii, and animation speeds are exposed as CSS variables; choices support custom HTML templates and vertical writing mode, and layouts can be hot-swapped mid-playthrough.
- Animation libraries like GSAP and anime.js hook directly into passage and layout transitions—the engine waits for animations to finish.
- Player settings require just one line of config. Built-in UI localization supports English, Traditional Chinese, Simplified Chinese, Japanese, and Korean, with every string customizable.
- One script can ship with multiple translation CSV tables—players switch languages mid-game with shared saves.
- Built-in mod system: players drop in `.zip` mods, and multiple mods patching different parts of the same passage all apply cleanly.
- Images, video, SVG, and tables sit directly in `.kitan` passages and persist cleanly across saves and loads.
- Items and events can be authored in CSV, YAML, or JSON, and strings inside data files can execute as Kitan scripts.
- Background music, ambient loops, and playlists support crossfades and resume cleanly after loading a save.
- Cross-run memory (`@remember`), continue game, save codes, and full bundle export/import are built in.
- Embed any JS or CSS library (e.g., React, WebGL, PixiJS, Chart.js) inside persistent panels that are never destroyed on page turns.
- Package an entire game into a single double-click-playable HTML file or an itch.io-ready `.zip` (`kitan build --itch`).
- Migrate existing SugarCube 2 games automatically, with an import report pinpointing filenames, line numbers, and anything needing manual conversion.

## Getting Started

Requires Node.js 20 or later.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

Open <http://localhost:4173> to play **Dive**, an interactive showcase running the same script across four radically different themes (one default preset plus three demonstrating custom typography, layout, color, and motion). The checklist, hold button, sonar orb, ballast gauges, and settings toggles are shared [React components](docs/plugins.md#react).

One engine, completely different looks and genres:

| Example | Highlights |
|---|---|
| `examples/hold-the-line` | *Hold the Line* — Blackout typhoon night, three switchboard lines, one battery; WebGL particles visualize what you hear over the phone |
| `examples/harbor-inn` | *Harbor Inn* — Animated scene backgrounds, scheduled NPCs, multi-character stage & clickable hotspots |
| `examples/phone-chat` | *Phone Chat* — Replaces the entire layout with a smartphone UI with timed chat bubbles and text input |
| `examples/market` | *Harbor Market* — Spreadsheet-driven commodities, prices, and events |
| `examples/duel` | *Duel* — Title screen and tactical combat swapping layouts mid-game, plus a New Game+ branch |
| `examples/letter` | *The Letter* — Pure prose interactive fiction with zero `game.js`, 3 languages (`zh-Hant`/`en`/`ja`), and a sample mod in `examples/mods` |

```bash
node tools/cli.js dev examples/duel
```

For *Hold the Line* and the third-party showcase (`examples/libs`), install their local dependencies first:

```bash
npm install --prefix examples/hold-the-line
node tools/cli.js dev examples/hold-the-line

npm install --prefix examples/libs
node tools/cli.js dev examples/libs
```

Create and run your own project:

```bash
node tools/cli.js new ../my-game
node tools/cli.js dev ../my-game
```

`kitan new` generates a playable starter with a title screen, menu, and inventory sidebar—all written in `.kitan`. Start from a specific template with `--from 聊天` (`商店`, `戰鬥`, `小說`), or choose a layout preset with `--ui 視覺小說`. Saving edits live-reloads the browser while preserving your play state; CSS-only edits hot-swap without even reloading.

| Command | Purpose |
|---|---|
| `kitan dev` | Dev server. Press `` ` `` for the debug drawer, open `/map` for the passage graph, or pass `--start <passage>` |
| `kitan import old.html new-game` | [Convert a SugarCube game into a Kitan project](docs/sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Static checks (broken links, typos in variables, missing assets, invalid `game.js`/data) plus 60 automated random playthroughs. [What it catches](docs/game.md#kitan-check-會抓什麼) |
| `kitan layout <preset>` | Eject a built-in layout preset into `layouts/` for full HTML customization |
| `kitan lang en` | Generate/update `lang/en.csv` from translatable lines in your script |
| `kitan build` | Build into `dist/` (single-file HTML when assets <= 12 MB, or split folder); pass `--itch` for an upload-ready `.zip` |
| `kitan mod` | `kitan mod check <mod> [game]` validates & dry-runs `[patch]` blocks; `kitan mod pack <dir>` builds a `.zip` mod |

Without a global install, substitute `kitan` with `node tools/cli.js`.

## Project Layout

```
my-game/
  story/*.kitan    Passages (.md also supported). Only this folder is required
  data/            Tables for items/enemies/events: csv, yaml, json
  game.js          Stats, portraits, stage actors, NPCs, scenes, player settings
  layouts/*.html   Custom page skeletons (omit to use built-in presets)
  assets/          Images, video, audio
  lang/*.csv       Translation tables generated via kitan lang
  vendor/          Drop-in classic .js / .css libraries
  style.css        Custom CSS (guaranteed higher cascade priority than engine defaults)
  shell.html       Custom HTML shell and loading screen
  kitan.json       Title, id, default language, icon: { "title": "My Game", "id": "my-game", "lang": "en" }
```

```
:: Kitchen
@scene kitchen
{if $temp < 35}Your fingers are still trembling.{/if}

@group Actions
+ Drink a bowl of hot soup
  @cost 5m
  @need $gold >= 10 :: Not enough gold
  @set $temp += 0.7
  @look smile
  Warmth spreads straight down to your stomach.

@group Move
+ Back to lobby -> Lobby
```

## Debugging

While running `kitan dev`, press `` ` `` to open the debug drawer:

- Inspect, pin, search, and edit any state variable live.
- Browse every turn taken, jump backward or forward to any step, and inspect per-step diffs.
- Lines that errored or resolved to missing values are flagged inline—click to view source passage and line number.

Visit <http://localhost:4173/map> for the passage graph highlighting unreachable nodes, dead ends, and broken links—click any node to jump straight there in-game.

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
npm test
```

Browser integration checks require `playwright-core`:

```bash
npm install --no-save playwright-core
npm run test:browser
```

SugarCube 2 feature parity breakdown:

```bash
npm run parity
```

## License

Kitan is released under the [MIT License](LICENSE). The React Bits components in `examples/dive/ui/react-bits` and `showcase/kit` are by David Haz and stay under their own [MIT + Commons Clause license](showcase/kit/LICENSE.md): you may use them in a game or site, but not resell or redistribute the components themselves.
