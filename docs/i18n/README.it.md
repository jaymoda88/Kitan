![Kitan 綺譚](../assets/banner.jpg)

# Kitan 綺譚

[English](../../README.md) | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | **Italiano** | [Deutsch](README.de.md) | [Português (BR)](README.pt-BR.md)

Un motore di gioco HTML orientato al testo, con animazioni di scena integrate, regole per le statistiche, ritratti a livelli e layout completamente personalizzabile.

> **Showcase UI/UX in 5 lingue & Playground online senza installazione**: <https://jaymoda88.github.io/Kitan/?lang=en>

- Gli script sono scritti in file di testo `.kitan` precompilati in JavaScript. Basta un solo file `.kitan` per giocare, senza dichiarare le variabili in anticipo.
- Pulsanti, campi di input, timer e componenti personalizzati si scrivono direttamente nello script senza JavaScript.
- I ritratti supportano livelli componibili, espressioni, tinture, maschere, animazione fotogramma per fotogramma e battito di ciglia.
- Palco multi-personaggio integrato (`@show` / `@hide` / evidenziazione di chi parla) e aree cliccabili sugli sfondi (`@click`).
- I PNG seguono autonomamente la propria routine giornaliera tra stanze, azioni e pause.
- Dichiara una statistica una sola volta: Kitan gestisce barra laterale, limiti (`min`/`max`), verifica dei costi e salvataggio.
- Barre laterali, menu, inventari, intestazioni/piè di pagina, finestre modali e suggerimenti si scrivono senza JS.
- Sei layout predefiniti (`Minimal`, `Tre colonne`, `Barra laterale`, `Visual Novel`, `Mobile`, `Pagina di libro`), personalizzabili a blocchi o interamente in HTML.
- Font, dimensioni, colori, raggi e velocità esposti tramite variabili CSS; supporta HTML personalizzato nelle scelte, testo verticale e cambio di layout in corso di partita.
- Librerie come GSAP e anime.js si agganciano alle transizioni e il motore attende la fine delle animazioni.
- Impostazioni del giocatore configurabili in una riga. Interfaccia integrata in inglese, cinese tradizionale/semplificato, giapponese e coreano.
- Un unico script con tabelle CSV multilingua consente di cambiare lingua in tempo reale condividendo i salvataggi.
- Sistema nativo di mod `.zip`: più mod che modificano punti diversi dello stesso passaggio convivono senza problemi.
- Immagini, video, SVG e tabelle restano intatti dopo salvataggio e caricamento.
- Oggetti ed eventi in CSV, YAML o JSON; anche le stringhe nei file di dati possono essere eseguite come script Kitan.
- Musica di sottofondo, suoni ambientali e playlist con dissolvenza e ripresa al caricamento.
- Memoria cross-run (`@remember`), continua partita, codici di salvataggio ed esportazione/importazione completa inclusi.
- Integra qualsiasi libreria JS/CSS (React, WebGL, Chart.js...) in pannelli persistenti mai distrutti al cambio pagina.
- Impacchetta l'intero gioco in un singolo HTML apribile con doppio clic o in un archivio `.zip` per itch.io (`kitan build --itch`).
- Migra automaticamente progetti SugarCube 2 generando un report con file, righe e parti da adattare.

## Per iniziare

Richiede Node.js 20 o superiore.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

Apri <http://localhost:4173> per provare **Dive**, con quattro interfacce diverse che condividono [componenti React](../plugins.md#react).

| Esempio | Caratteristiche |
|---|---|
| `examples/hold-the-line` | Notte di tifone senza corrente, tre linee telefoniche, una batteria e particelle WebGL |
| `examples/harbor-inn` | Locanda del porto: sfondi animati, PNG con orari, palco multi-personaggio e hotspot cliccabili |
| `examples/phone-chat` | Chat mobile che sostituisce tutta l'interfaccia con uno smartphone interattivo |
| `examples/market` | Mercato portuale guidato da fogli di calcolo |
| `examples/duel` | Schermata titolo e combattimento con cambio layout in partita e percorso New Game+ |
| `examples/letter` | Narrativa pura senza `game.js`, in 3 lingue, con mod di esempio in `examples/mods` |

```bash
node tools/cli.js dev examples/duel
```

Crea e avvia il tuo progetto:

```bash
node tools/cli.js new ../mio-gioco
node tools/cli.js dev ../mio-gioco
```

| Comando | Funzione |
|---|---|
| `kitan dev` | Server di sviluppo (` `` ` apre il debug drawer, `/map` mostra la mappa dei passaggi) |
| `kitan import vecchio.html nuovo` | [Converti un gioco SugarCube in un progetto Kitan](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Controlli statici (link, variabili, asset, dati) + 60 partite casuali automatiche. [Cosa verifica](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | Copia un layout predefinito in `layouts/` per modificarlo liberamente |
| `kitan lang it` | Genera o aggiorna `lang/it.csv` dallo script |
| `kitan build` | Compila in `dist/` (`--itch` genera uno `.zip` pronto per itch.io) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` per validare e impacchettare mod `.zip` |

## Struttura del progetto

```
mio-gioco/
  story/*.kitan    Passaggi (supporta anche .md). Unica cartella obbligatoria
  data/            Tabelle csv, yaml, json
  game.js          Statistiche, ritratti, attori, PNG, scene, impostazioni
  layouts/*.html   Template HTML personalizzati
  assets/          Immagini, video, audio
  lang/*.csv       Traduzioni generate con kitan lang
  vendor/          Librerie classiche .js / .css
  style.css        Stili personalizzati prioritari sul motore
  shell.html       Shell HTML e schermata di caricamento
  kitan.json       Titolo, id, lingua predefinita, icona
```

```
:: Kitchen
@scene kitchen
{if $temp < 35}Le tue dita tremano ancora.{/if}

@group Actions
+ Bevi una ciotola di zuppa calda
  @cost 5m
  @need $gold >= 10 :: Oro insufficiente
  @set $temp += 0.7
  @look sorriso
  Il calore scende subito fino allo stomaco.

@group Move
+ Torna nell'atrio -> Lobby
```

## Documentazione

> I manuali dettagliati sono attualmente mantenuti in cinese tradizionale:

- [Sintassi degli script](../story.md)
- [Ricette comuni](../recipes.md): negozio live, scelte a tempo, cronologia, galleria CG e finali
- [Layout e stili](../layout.md)
- [Riferimento `game.js`](../game.md)
- [Riferimento API](../api.md)
- [Plugin, mod e librerie di terze parti](../plugins.md)
- [Confronto con SugarCube 2](../sugarcube.md)
- [Roadmap](../roadmap.md)
- [Estensione VS Code](../../editors/vscode/README.md); [Showcase & Playground online](https://jaymoda88.github.io/Kitan/?lang=en)

## Test

```bash
npm test
npm run test:browser
npm run parity
```

## Licenza

Kitan è distribuito con [licenza MIT](../../LICENSE). I componenti React Bits in `examples/dive/ui/react-bits` e `showcase/kit` sono di David Haz e mantengono la propria [licenza MIT + Commons Clause](../../showcase/kit/LICENSE.md): puoi usarli in un gioco o in un sito, ma non rivendere né ridistribuire i componenti stessi.
