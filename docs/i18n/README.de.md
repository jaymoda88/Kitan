![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>Eine moderne, textbasierte HTML-Engine für Interactive Fiction und Visual Novels.</strong><br>
  <em>Vorkompilierte <code>.kitan</code>-Skripte, Proxy-Delta-Undo, Mehrcharakter-Bühne, klickbare Hotspots, natives i18n &amp; <code>.zip</code>-Mods.</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="https://img.shields.io/badge/Live_Playground-Online_Testen-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="Live Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_Parity-69%25_voll_%C2%B7_85%25_inkl._teilweise-a78bfa?style=for-the-badge" alt="SugarCube 2 Parity: 69% voll · 85% inkl. teilweise"></a>
  <a href="https://github.com/jaymoda88/Kitan/stargazers"><img src="https://img.shields.io/github/stars/jaymoda88/Kitan?style=for-the-badge&color=facc15" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.it.md">Italiano</a> ·
  <strong>Deutsch</strong> ·
  <a href="README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **5-sprachiges UI/UX-Showcase & Installationsfreier Playground**: `.kitan`-Skripte und CSS direkt im Browser bearbeiten, 6 Layouts + 390px-Mobilansicht testen und eigenständige HTML-Spiele exportieren → **https://jaymoda88.github.io/Kitan/?lang=en**

> [!NOTE]
> **Umstieg von SugarCube 2 oder *Mise*?** `kitan import alt.html neu` konvertiert Projekte samt Zeilenbericht. Bestehende *Mise*-Projekte (`.mise`, `mise.json`, `{mise: …}`, `mise-engine`, `mise:`-Speicherstände) bleiben abwärtskompatibel und werden automatisch migriert.

## Live-Screenshots

Eine Engine – völlig unterschiedliche Welten und Oberflächen:

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="../assets/shot-playground.jpg" alt="Kitan Live Playground"></a><br>
      <strong>Online Live Playground</strong> — <code>.kitan</code> &amp; CSS live editieren &amp; als HTML exportieren
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="Harbor Inn"><br>
      <strong>Harbor Inn</strong> — Mehrcharakter-Bühne, <code>@click</code>-Hotspots, NPC-Tagespläne &amp; Layer-Porträts
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="Dive React UI"><br>
      <strong>Dive (Poster-Skin + React)</strong> — Persistente React-Panels synchron mit Engine-Status
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="Mobile Chat UI"><br>
      <strong>Unread (Smartphone-Chat)</strong> — Eigenes HTML-Layout ersetzt die gesamte Seite
    </td>
  </tr>
</table>

## Beispiel & Highlights

```text
:: Kitchen
@scene kitchen
@show lin at=left
@if $temp < 35
[lin calm] Deine Finger zittern noch.
@end

@group Actions
+ Eine Schale heiße Suppe trinken
  @cost 5m
  @need $gold >= 10 :: Nicht genug Gold
  @set $temp += 0.7
  @look smile
  Sofort breitet sich Wärme bis in deinen Magen aus.

@group Move
+ Eichentür öffnen -> Lobby
  @click door
```

- **Vorkompiliert & `kitan check`**: keine Variablendeklaration nötig; statische Prüfung + 60 automatische Zufallsdurchläufe.
- **`0 fps` im Leerlauf & native Bühne**: Ebenen, Blinzeln, Einfärben, `@show`/`@hide`, Sprecher-Fokus und `@click`-Polygone.
- **Proxy-Delta-Undo**: ~`0,075 ms`/Schritt, transaktionaler Rollback bei Fehlern, 10 Undo-Schritte in IndexedDB gespeichert.
- **4 Stufen UI-Freiheit**: 6 Presets, Slot-Tausch, HTML-Export (`kitan layout`) sowie React/WebGL/GSAP in persistenten Panels.
- **CSV-Mehrsprachigkeit & `.zip`-Mods**: Sprachwechsel im Spiel mit gemeinsamen Spielständen und sauberen `[patch]`-Merges.
- **Ein-Befehl-Export**: `kitan build --itch` erzeugt Einzel-HTML und itch.io-`.zip`.

## Architektur

```mermaid
flowchart LR
  subgraph Author["1. Erstellung"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. CLI & QA"]
    B1["kitan check (Statisch + 60 Läufe)"]
    B2["AOT-Compiler -> JS-Module"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. Browser-Runtime"]
    C1["Proxy-Delta-Store (Undo)"]
    C2["Bühne, Ebenen & @click"]
    C3["Persistente Panels & React"]
    C4["IndexedDB-Saves & .zip-Mods"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>Schnellstart & alle 8 mitgelieferten Beispiele</strong></summary>

Benötigt Node.js 20+.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

| Beispiel | Inhalt | Start |
|---|---|---|
| `examples/harbor-inn` | Bühne, `@click`-Hotspots, NPCs, Porträts | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 4 Themes + geteilte [React-Komponenten](../plugins.md#react) | `npm run demo` |
| `examples/hold-the-line` | Telefon-Thriller + WebGL-Partikel | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | Vollbild-Smartphone-Chat | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | Markt-Simulation per CSV/YAML | `node tools/cli.js dev examples/market` |
| `examples/duel` | Titel + Kampf & New-Game+-Pfad | `node tools/cli.js dev examples/duel` |
| `examples/letter` | Reine Textgeschichte in 3 Sprachen + Mod | `node tools/cli.js dev examples/letter` |
| `examples/libs` | PixiJS, Chart.js, anime.js, jQuery | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

</details>

<details>
<summary>🛠️ <strong>CLI-Befehle & Projektstruktur</strong></summary>

| Befehl | Zweck |
|---|---|
| `kitan dev` | Dev-Server (`` ` `` Debug-Panel, `/map` Passagen-Graph) |
| `kitan import alt.html neu` | [SugarCube-Spiel nach Kitan konvertieren](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Statische Prüfung + 60 Zufallsdurchläufe ([Details](../game.md#kitan-check-會抓什麼)) |
| `kitan layout 側欄` | Layout-Preset nach `layouts/` exportieren |
| `kitan lang de` | `lang/de.csv` generieren/aktualisieren |
| `kitan build` | Build nach `dist/` (`--itch` für `.zip`) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` |

</details>

## Tech-Stack

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

## Dokumentation

> Die ausführlichen Referenzhandbücher werden derzeit auf Traditionellem Chinesisch gepflegt:

- [Skriptsyntax](../story.md)
- [Häufige Rezepte](../recipes.md): Live-Shop, Zeitwahl, Textverlauf, CG-Galerie & Enden-Sammlung
- [Layouts & Styling](../layout.md)
- [`game.js`-Referenz](../game.md)
- [API-Referenz](../api.md)
- [Plugins, Mods & Drittanbieter-Bibliotheken](../plugins.md)
- [Kitan vs. SugarCube 2](../sugarcube.md)
- [Roadmap](../roadmap.md)
- [VS-Code-Erweiterung](../../editors/vscode/README.md); [Online-Showcase & Playground](https://jaymoda88.github.io/Kitan/?lang=en)

## Tests

```bash
npm test
npm run parity
npm run test:browser
```

## Mitwirkende

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## Lizenz

Die Engine Kitan steht unter der [MIT-Lizenz](../../LICENSE). Die React-Bits-Komponenten in `examples/dive/ui/react-bits` und `showcase/kit` stammen von David Haz und bleiben unter ihrer eigenen [MIT + Commons Clause-Lizenz](../../showcase/kit/LICENSE.md): Sie dürfen in Spielen und Websites genutzt, jedoch nicht eigenständig weiterverkauft oder weiterverbreitet werden.
