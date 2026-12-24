![Kitan 綺譚](../assets/banner.jpg)

# Kitan 綺譚

[English](../../README.md) | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Italiano](README.it.md) | **Deutsch** | [Português (BR)](README.pt-BR.md)

Eine textbasierte HTML-Game-Engine mit integrierten Szenenanimationen, Statusregeln, mehrschichtigen Charakterporträts und frei gestaltbarem Layout.

> **5-sprachiges UI/UX-Showcase & Installationsfreier Online-Playground**: <https://jaymoda88.github.io/Kitan/?lang=en>

- Skripte werden in Klartext-`.kitan`-Dateien geschrieben und beim Build in JavaScript vorkompiliert. Eine einzige `.kitan`-Datei genügt; Variablen müssen nicht vorab deklariert werden.
- Schaltflächen, Eingabefelder, Timer und eigene Komponenten stehen direkt im Skript – ganz ohne JavaScript.
- Charakterporträts unterstützen kombinierbare Ebenen, Ausdrücke, Einfärbungen, Masken, Einzelbild-Animation und Blinzeln.
- Native Mehrcharakter-Bühne (`@show` / `@hide` / Sprecher-Hervorhebung) sowie klickbare Szenen-Hotspots (`@click`).
- NPCs folgen automatisch Tagesplänen zwischen Räumen, Aktionen und Wartezeiten.
- Statuswerte einmal deklarieren: Seitenleiste, Grenzwerte (`min`/`max`), Kostenprüfungen und Speichern übernimmt die Engine.
- Seitenleisten, Menüs, Inventare, Kopf-/Fußzeilen, Dialoge und Tooltips lassen sich komplett ohne JS skripten.
- Sechs integrierte Layouts (`Minimal`, `Dreispalter`, `Seitenleiste`, `Visual Novel`, `Mobil`, `Buchseite`) mit Teil-Overrides, HTML-Export oder komplett eigenem HTML.
- Schriften, Schriftgrößen, Farben, Rundungen und Tempi über CSS-Variablen steuerbar; eigene Auswahl-Buttons, vertikaler Satz und Layoutwechsel im laufenden Spiel möglich.
- Animationsbibliotheken wie GSAP und anime.js klinken sich in Übergänge ein – die Engine wartet auf das Animationsende.
- Spielereinstellungen mit nur einer Zeile Konfiguration. Integrierte UI-Übersetzungen für Englisch, Traditionelles/Vereinfachtes Chinesisch, Japanisch und Koreanisch.
- Ein Skript + mehrsprachige CSV-Tabellen erlauben Sprachwechsel im Spiel bei gemeinsamen Spielständen.
- Integriertes `.zip`-Mod-System: Mehrere Mods, die unterschiedliche Stellen derselben Passage patchen, greifen sauber ineinander.
- Bilder, Videos, SVGs und Tabellen bleiben beim Speichern und Laden vollständig erhalten.
- Items und Events in CSV, YAML oder JSON; Strings aus Datendateien können direkt als Kitan-Skript laufen.
- Hintergrundmusik, Umgebungsgeräusche und Playlists mit Überblendung und Fortsetzung nach dem Laden.
- Durchlaufübergreifender Speicher (`@remember`), Spiel fortsetzen, Speicher-Codes und Komplett-Export/-Import inklusive.
- Beliebige JS-/CSS-Bibliotheken (React, WebGL, Chart.js...) in persistenten Panels einbinden, die bei Seitenwechseln erhalten bleiben.
- Gesamtes Spiel als einzelne per Doppelklick startbare HTML-Datei oder als itch.io-fertiges `.zip` bauen (`kitan build --itch`).
- Bestehende SugarCube-2-Spiele automatisch konvertieren – inklusive Bericht über Dateien, Zeilennummern und manuell anzupassende Stellen.

## Erste Schritte

Benötigt Node.js 20 oder neuer.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

Öffne <http://localhost:4173> für **Dive**, eine Demo mit vier unterschiedlichen UI-Stilen auf Basis gemeinsamer [React-Komponenten](../plugins.md#react).

| Beispiel | Inhalt |
|---|---|
| `examples/hold-the-line` | Taifunnacht ohne Strom, drei Telefonleitungen, ein Akku und WebGL-Partikel |
| `examples/harbor-inn` | Hafengasthof: animierte Hintergründe, NPC-Tagesabläufe, Mehrcharakter-Bühne & Hotspots |
| `examples/phone-chat` | Smartphone-Chat-UI ersetzt die gesamte Seitenstruktur |
| `examples/market` | Hafenmarkt auf Tabellenbasis (CSV/YAML) |
| `examples/duel` | Titelbildschirm und Kampf-Layout mit Wechsel im Spiel + New-Game+-Pfad |
| `examples/letter` | Reine Textgeschichte ohne `game.js` in 3 Sprachen inklusive Beispiel-Mod in `examples/mods` |

```bash
node tools/cli.js dev examples/duel
```

Eigenes Projekt anlegen und starten:

```bash
node tools/cli.js new ../mein-spiel
node tools/cli.js dev ../mein-spiel
```

| Befehl | Zweck |
|---|---|
| `kitan dev` | Entwicklungsserver (`` ` `` öffnet das Debug-Panel, `/map` zeigt den Passagen-Graphen) |
| `kitan import alt.html neu` | [SugarCube-Spiel in ein Kitan-Projekt umwandeln](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Statische Prüfung (Links, Variablen, Assets, Daten) + 60 automatische Zufallsdurchläufe. [Details](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | Integriertes Layout nach `layouts/` zum freien Anpassen kopieren |
| `kitan lang de` | Übersetzungsdatei `lang/de.csv` aus dem Skript erzeugen/aktualisieren |
| `kitan build` | Build nach `dist/` (`--itch` erzeugt ein `.zip` für itch.io) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` zum Prüfen und Packen von `.zip`-Mods |

## Projektstruktur

```
mein-spiel/
  story/*.kitan    Skriptpassagen (auch .md). Einziger Pflichtordner
  data/            Tabellen: csv, yaml, json
  game.js          Werte, Porträts, Bühnenfiguren, NPCs, Szenen, Einstellungen
  layouts/*.html   Eigene HTML-Seitenvorlagen
  assets/          Bilder, Video, Audio
  lang/*.csv       Mit kitan lang generierte Übersetzungstabellen
  vendor/          Klassische .js- / .css-Bibliotheken
  style.css        Eigene Styles mit höherer Priorität als die Engine
  shell.html       Eigene HTML-Hülle und Ladebildschirm
  kitan.json       Titel, ID, Standardsprache, Icon
```

```
:: Kitchen
@scene kitchen
{if $temp < 35}Deine Finger zittern noch.{/if}

@group Actions
+ Eine Schale heiße Suppe trinken
  @cost 5m
  @need $gold >= 10 :: Nicht genug Gold
  @set $temp += 0.7
  @look lächeln
  Sofort breitet sich Wärme bis in deinen Magen aus.

@group Move
+ Zurück in die Halle -> Lobby
```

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
npm run test:browser
npm run parity
```

## Lizenz

Kitan steht unter der [MIT-Lizenz](../../LICENSE). Die React-Bits-Komponenten in `examples/dive/ui/react-bits` und `showcase/kit` stammen von David Haz und unterliegen weiterhin ihrer eigenen [Lizenz (MIT + Commons Clause)](../../showcase/kit/LICENSE.md): Du darfst sie in einem Spiel oder auf einer Website verwenden, die Komponenten selbst aber weder verkaufen noch weiterverbreiten.
