![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>Un motore HTML moderno incentrato sul testo per narrativa interattiva e visual novel.</strong><br>
  <em>Script <code>.kitan</code> precompilati, Undo differenziale via Proxy, palco multi-personaggio, aree cliccabili, i18n nativa e mod <code>.zip</code>.</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="https://img.shields.io/badge/Live_Playground-Prova_Online-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="Live Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_Parity-69%25_completo_%C2%B7_85%25_con_parziale-a78bfa?style=for-the-badge" alt="SugarCube 2 Parity: 69% completo · 85% con parziale"></a>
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
  <strong>Italiano</strong> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **Showcase UI/UX in 5 lingue & Playground senza installazione**: modifica `.kitan` e CSS dal vivo nel browser, alterna i 6 layout e l'anteprima mobile a 390px ed esporta un HTML autonomo → **https://jaymoda88.github.io/Kitan/?lang=en**

> [!NOTE]
> **Migrazione da SugarCube 2 o dal vecchio *Mise***: `kitan import vecchio.html nuovo` converte i progetti con report riga per riga. I file legacy *Mise* (`.mise`, `mise.json`, `{mise: …}`, `mise-engine` e salvataggi `mise:`) restano compatibili e migrano automaticamente.

## Screenshot reali

Lo stesso motore dietro stili visivi completamente diversi:

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="../assets/shot-playground.jpg" alt="Kitan Live Playground"></a><br>
      <strong>Playground online</strong> — Modifica <code>.kitan</code> + CSS dal vivo ed esporta HTML singolo
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="Harbor Inn"><br>
      <strong>Harbor Inn</strong> — Palco multi-personaggio, hotspot <code>@click</code>, PNG e ritratti a livelli
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="Dive React UI"><br>
      <strong>Dive (Poster + React)</strong> — Pannelli React persistenti sincronizzati con lo stato
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="Chat mobile"><br>
      <strong>Unread (Chat mobile)</strong> — Layout HTML che trasforma l'intera pagina in uno smartphone
    </td>
  </tr>
</table>

## Esempio e punti di forza

```text
:: Kitchen
@scene kitchen
@show lin at=left
@if $temp < 35
[lin calm] Le tue dita tremano ancora.
@end

@group Actions
+ Bevi una ciotola di zuppa calda
  @cost 5m
  @need $gold >= 10 :: Oro insufficiente
  @set $temp += 0.7
  @look smile
  Il calore scende subito fino allo stomaco.

@group Move
+ Apri la porta di quercia -> Lobby
  @click door
```

- **Precompilazione & `kitan check`**: niente dichiarazione preventiva di variabili; controlli statici + 60 partite casuali automatiche.
- **`0 fps` a riposo & palco nativo**: livelli, battito di ciglia, tinture, `@show`/`@hide`, evidenziazione di chi parla e poligoni `@click`.
- **Undo differenziale con Proxy**: ~`0,075 ms`/passo, rollback transazionale su errori e 10 passi di storico salvati in IndexedDB.
- **4 livelli di personalizzazione UI**: 6 preset pronti, override parziali, HTML modificabile (`kitan layout`) e pannelli React/WebGL/GSAP.
- **Multilingua CSV & mod `.zip`**: cambio lingua in partita con salvataggi condivisi e patch `[patch]` componibili.
- **Pacchetto in un comando**: `kitan build --itch` genera HTML singolo e archivio `.zip` per itch.io.

## Architettura

```mermaid
flowchart LR
  subgraph Author["1. Autore"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. CLI & QA"]
    B1["kitan check (Statico + 60 test)"]
    B2["Compilatore AOT -> Moduli JS"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. Runtime Browser"]
    C1["Store Proxy differenziale (Undo)"]
    C2["Palco, livelli & hotspot @click"]
    C3["Pannelli persistenti & React"]
    C4["Salvataggi IndexedDB & mod .zip"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>Avvio rapido e tutti gli 8 esempi inclusi</strong></summary>

Richiede Node.js 20+.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

| Esempio | Contenuto | Comando |
|---|---|---|
| `examples/harbor-inn` | Palco multi-personaggio, `@click`, PNG, ritratti | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 4 skin intercambiabili + [componenti React](../plugins.md#react) | `npm run demo` |
| `examples/hold-the-line` | Thriller telefonico + particelle WebGL | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | Chat smartphone a schermo intero | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | Mercato guidato da tabelle CSV/YAML | `node tools/cli.js dev examples/market` |
| `examples/duel` | Titolo + combattimento & percorso New Game+ | `node tools/cli.js dev examples/duel` |
| `examples/letter` | Narrativa pura in 3 lingue + mod `.zip` | `node tools/cli.js dev examples/letter` |
| `examples/libs` | Integrazione PixiJS, Chart.js, anime.js, jQuery | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

</details>

<details>
<summary>🛠️ <strong>Comandi CLI e struttura</strong></summary>

| Comando | Funzione |
|---|---|
| `kitan dev` | Server dev (`` ` `` debug drawer, `/map` mappa passaggi) |
| `kitan import vecchio.html nuovo` | [Converti un gioco SugarCube in Kitan](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Controlli statici + 60 partite casuali ([Cosa verifica](../game.md#kitan-check-會抓什麼)) |
| `kitan layout 側欄` | Copia un layout in `layouts/` |
| `kitan lang it` | Genera/aggiorna `lang/it.csv` |
| `kitan build` | Compila in `dist/` (`--itch` per `.zip` itch.io) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` |

</details>

## Stack tecnologico

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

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
npm run parity
npm run test:browser
```

## Contributori

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## Licenza

Il motore Kitan è distribuito sotto [licenza MIT](../../LICENSE). I componenti React Bits in `examples/dive/ui/react-bits` e `showcase/kit` sono opera di David Haz e restano soggetti alla loro [licenza MIT + Commons Clause](../../showcase/kit/LICENSE.md): utilizzabili in giochi o siti web, ma non rivendibili né ridistribuibili singolarmente.
