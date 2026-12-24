![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>Un moteur HTML moderne centré sur le texte pour la fiction interactive et les visual novels.</strong><br>
  <em>Scripts <code>.kitan</code> précompilés, Undo différentiel par Proxy, scène multi-personnages, zones cliquables, i18n native et mods <code>.zip</code>.</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="https://img.shields.io/badge/Live_Playground-Essayer-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="Live Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_Parity-69%25_complet_%C2%B7_85%25_avec_partiel-a78bfa?style=for-the-badge" alt="SugarCube 2 Parity: 69% complet · 85% avec partiel"></a>
  <a href="https://github.com/jaymoda88/Kitan/stargazers"><img src="https://img.shields.io/github/stars/jaymoda88/Kitan?style=for-the-badge&color=facc15" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <strong>Français</strong> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.it.md">Italiano</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **Vitrine UI/UX en 5 langues & Playground sans installation** : éditez `.kitan` et CSS en direct dans le navigateur, testez les 6 mises en page et l'aperçu mobile 390px, puis exportez un jeu HTML autonome → **https://jaymoda88.github.io/Kitan/?lang=en**

> [!NOTE]
> **Migration depuis SugarCube 2 ou l'ancien nom *Mise*** : `kitan import ancien.html nouveau-jeu` convertit vos projets Twine/SugarCube avec rapport détaillé. Les anciens fichiers `.mise`, `mise.json`, `{mise: …}`, `mise-engine` et sauvegardes `mise:` sont automatiquement pris en charge.

## Captures d'écran en conditions réelles

Un seul moteur pour des univers radicalement différents :

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="../assets/shot-playground.jpg" alt="Kitan Live Playground"></a><br>
      <strong>Playground en ligne</strong> — Édition <code>.kitan</code> + CSS côte à côte & export HTML autonome
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="Auberge du port"><br>
      <strong>Harbor Inn</strong> — Scène multi-personnages, zones <code>@click</code>, PNJ planifiés & portraits à calques
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="Dive React UI"><br>
      <strong>Dive (Style affiche + React)</strong> — Panneaux React persistants synchronisés avec l'état
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="Messagerie mobile"><br>
      <strong>Unread (Chat mobile)</strong> — Squelette HTML remplaçant toute la page par un smartphone
    </td>
  </tr>
</table>

## Exemple de script & points forts

```text
:: Kitchen
@scene kitchen
@show lin at=left
@if $temp < 35
[lin calm] Vos doigts tremblent encore.
@end

@group Actions
+ Boire un bol de soupe chaude
  @cost 5m
  @need $gold >= 10 :: Pas assez d'or
  @set $temp += 0.7
  @look smile
  La chaleur se répand aussitôt dans votre estomac.

@group Move
+ Ouvrir la porte en chêne -> Lobby
  @click door
```

- **Précompilation & `kitan check`** : aucune déclaration préalable de variables requise ; validation statique + 60 parties aléatoires automatiques.
- **Rendu au repos `0 fps` & scène native** : calques, clignement, teintes, `@show`/`@hide`, mise en valeur du locuteur et zones polygonales `@click`.
- **Undo différentiel par Proxy** : ~`0,075 ms`/tour, rollback transactionnel en cas d'erreur, historique sur 10 pas conservé dans IndexedDB.
- **4 niveaux de personnalisation UI** : 6 thèmes prêts à l'emploi, remplacement partiel, éjection HTML (`kitan layout`) ou panneaux React/WebGL/GSAP.
- **Multilingue CSV & mods `.zip`** : changement de langue en cours de partie avec sauvegardes partagées et fusion propre des `[patch]`.
- **Export en une commande** : `kitan build --itch` génère un HTML autonome et une archive `.zip` prête pour itch.io.

## Architecture

```mermaid
flowchart LR
  subgraph Author["1. Création"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. Compilateur CLI & QA"]
    B1["kitan check (Statique + 60 tests aléatoires)"]
    B2["Compilateur AOT -> Modules JS"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. Moteur navigateur"]
    C1["Store Proxy différentiel (Undo / Rollback)"]
    C2["Scène multi-acteurs & @click"]
    C3["Panneaux persistants & React"]
    C4["Sauvegardes IndexedDB & mods .zip"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>Démarrage rapide & 8 exemples inclus (macOS / Linux / Windows)</strong></summary>

Nécessite Node.js 20+.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

| Exemple | Aperçu | Lancement |
|---|---|---|
| `examples/harbor-inn` | Scène multi-acteurs, `@click`, PNJ, portraits à calques | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 4 thèmes UI + [composants React](../plugins.md#react) partagés | `npm run demo` |
| `examples/hold-the-line` | Thriller téléphonique + particules WebGL | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | Messagerie smartphone pleine page | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | Marché piloté par CSV/YAML | `node tools/cli.js dev examples/market` |
| `examples/duel` | Écran titre + combat & embranchement New Game+ | `node tools/cli.js dev examples/duel` |
| `examples/letter` | Fiction sans `game.js` en 3 langues + mod `.zip` | `node tools/cli.js dev examples/letter` |
| `examples/libs` | Intégration PixiJS, Chart.js, anime.js, jQuery | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

</details>

<details>
<summary>🛠️ <strong>Commandes CLI & structure</strong></summary>

| Commande | Utilité |
|---|---|
| `kitan dev` | Serveur dev (` `` ` panneau debug, `/map` carte des passages) |
| `kitan import ancien.html nouveau` | [Convertir un jeu SugarCube vers Kitan](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Vérification statique + 60 parties aléatoires ([Détails](../game.md#kitan-check-會抓什麼)) |
| `kitan layout 側欄` | Éjecter un layout dans `layouts/` |
| `kitan lang fr` | Générer `lang/fr.csv` |
| `kitan build` | Compiler dans `dist/` (`--itch` pour archive `.zip`) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` |

</details>

## Stack technique

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

## Documentation

> Les manuels détaillés ci-dessous sont actuellement rédigés en chinois traditionnel :

- [Syntaxe des scripts](../story.md)
- [Recettes courantes](../recipes.md) : boutique dynamique, choix chronométrés, historique, galerie CG & fins
- [Mises en page et styles](../layout.md)
- [Référence `game.js`](../game.md)
- [Référence API](../api.md)
- [Plugins, mods et bibliothèques tierces](../plugins.md)
- [Comparatif avec SugarCube 2](../sugarcube.md)
- [Feuille de route](../roadmap.md)
- [Extension VS Code](../../editors/vscode/README.md) ; [Showcase & Playground en ligne](https://jaymoda88.github.io/Kitan/?lang=en)

## Tests

```bash
npm test              # 511 tests automatisés
npm run parity        # Parité SugarCube 2
npm run test:browser  # Suite Chromium
```

## Contributeurs

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## Licence

Le moteur Kitan est distribué sous [licence MIT](../../LICENSE). Les composants React Bits dans `examples/dive/ui/react-bits` et `showcase/kit` appartiennent à David Haz et restent soumis à leur [licence MIT + Commons Clause](../../showcase/kit/LICENSE.md) : utilisables dans un jeu ou un site, mais non revendables ou redistribuables en tant que composants seuls.
