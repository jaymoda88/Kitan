![Kitan 綺譚](../assets/banner.jpg)

# Kitan 綺譚

[English](../../README.md) | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | **Français** | [Español](README.es.md) | [Italiano](README.it.md) | [Deutsch](README.de.md) | [Português (BR)](README.pt-BR.md)

Un moteur de jeu HTML centré sur le texte, avec animations de scène intégrées, règles de statistiques, portraits multi-couches et mise en page entièrement personnalisable.

> **Vitrine UI/UX en 5 langues & Playground en ligne sans installation** : <https://jaymoda88.github.io/Kitan/?lang=en>

- Les scripts s'écrivent en texte brut `.kitan` et sont compilés en JavaScript au build. Un seul fichier `.kitan` suffit pour jouer, sans déclaration préalable des variables.
- Boutons, champs de saisie, minuteurs et composants personnalisés s'écrivent directement dans le script, sans JavaScript.
- Les portraits supportent calques composables, expressions, teintes, masques, animation image par image et clignement des yeux.
- Scène multi-personnages native (`@show` / `@hide` / mise en avant du locuteur) et zones cliquables sur décor (`@click`).
- Les PNJ suivent automatiquement leur emploi du temps : déplacements, actions et repos.
- Déclarez une statistique une seule fois : barre latérale, bornes (`min`/`max`), coûts des choix et sauvegardes sont gérés automatiquement.
- Barres latérales, menus, inventaires, en-têtes/pieds de page, fenêtres modales et infobulles s'écrivent en `.kitan` sans JS.
- Six mises en page intégrées (`Minimal`, `Trois colonnes`, `Barre latérale`, `Visual Novel`, `Mobile`, `Page de livre`), personnalisables par blocs, éjectables en HTML ou remplaçables en entier.
- Polices, tailles, couleurs, arrondis et vitesses sont exposés via des variables CSS ; choix HTML personnalisés, texte vertical et changement de thème à chaud sont inclus.
- Les bibliothèques d'animation comme GSAP ou anime.js se branchent sur les transitions et le moteur attend la fin des animations.
- Les préférences joueur tiennent en une ligne. L'interface intégrée gère anglais, chinois traditionnel/simplifié, japonais et coréen, avec personnalisation de chaque chaîne.
- Un seul script + des tables CSV multilingues permettent de changer de langue en pleine partie tout en conservant la même sauvegarde.
- Système de mods `.zip` natif : plusieurs mods modifiant des endroits différents d'un même passage coexistent sans conflit.
- Images, vidéos, SVG et tableaux s'intègrent au texte et persistent après sauvegarde et chargement.
- Objets et événements en CSV, YAML ou JSON ; les chaînes issues des données peuvent aussi exécuter du script Kitan.
- Musiques, ambiances et listes de lecture gèrent les fondues et reprennent exactement après un chargement.
- Mémoire inter-parties (`@remember`), bouton continuer, codes de sauvegarde et export/import complet inclus.
- Intégrez n'importe quelle bibliothèque JS/CSS (React, WebGL, Chart.js...) dans des panneaux persistants jamais détruits au changement de page.
- Empaquetez votre jeu en un seul fichier HTML ouvrable par double-clic ou en archive `.zip` prête pour itch.io (`kitan build --itch`).
- Migrez vos jeux SugarCube 2 automatiquement avec un rapport détaillant fichiers, lignes et éléments à adapter.

## Démarrage rapide

Nécessite Node.js 20 ou plus récent.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

Ouvrez <http://localhost:4173> pour découvrir **Dive**, une démo présentant le même scénario dans quatre interfaces visuellement très différentes avec des [composants React](../plugins.md#react) partagés.

| Exemple | Aperçu |
|---|---|
| `examples/hold-the-line` | Nuit de typhon sans électricité, trois lignes téléphoniques, une batterie et des particules WebGL |
| `examples/harbor-inn` | Auberge du port : décors animés, PNJ planifiés, scène multi-personnages et zones cliquables |
| `examples/phone-chat` | Messagerie mobile remplaçant toute la page par un smartphone interactif |
| `examples/market` | Marché portuaire piloté par des tableaux de données |
| `examples/duel` | Écran titre et combat tactique avec changement de disposition en jeu et embranchement New Game+ |
| `examples/letter` | Fiction textuelle pure sans `game.js`, en 3 langues, avec un mod exemple dans `examples/mods` |

```bash
node tools/cli.js dev examples/duel
```

Créer et lancer votre projet :

```bash
node tools/cli.js new ../mon-jeu
node tools/cli.js dev ../mon-jeu
```

| Commande | Utilité |
|---|---|
| `kitan dev` | Serveur de développement (` `` ` pour le panneau de débogage, `/map` pour la carte des passages) |
| `kitan import ancien.html nouveau-jeu` | [Convertir un jeu SugarCube vers Kitan](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Vérification statique (liens, variables, médias, données) + 60 parties aléatoires. [Détails](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | Copier une mise en page intégrée dans `layouts/` pour la modifier |
| `kitan lang fr` | Générer/mettre à jour `lang/fr.csv` à partir du script |
| `kitan build` | Compiler dans `dist/` (`--itch` génère un `.zip` prêt pour itch.io) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` pour valider et empaqueter des mods `.zip` |

## Structure du projet

```
mon-jeu/
  story/*.kitan    Scénario (.md accepté). Seul dossier indispensable
  data/            Tables csv, yaml, json
  game.js          Statistiques, portraits, acteurs, PNJ, scènes, paramètres
  layouts/*.html   Squelettes HTML personnalisés
  assets/          Images, vidéos, audio
  lang/*.csv       Traductions générées avec kitan lang
  vendor/          Bibliothèques .js / .css classiques
  style.css        Styles personnalisés prioritaires sur le moteur
  shell.html       Coquille HTML et écran de chargement
  kitan.json       Titre, identifiant, langue par défaut, icône
```

```
:: Kitchen
@scene kitchen
{if $temp < 35}Vos doigts tremblent encore.{/if}

@group Actions
+ Boire un bol de soupe chaude
  @cost 5m
  @need $gold >= 10 :: Pas assez d'or
  @set $temp += 0.7
  @look sourire
  La chaleur se répand aussitôt dans votre estomac.

@group Move
+ Retourner au hall -> Lobby
```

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
npm test
npm run test:browser
npm run parity
```

## Licence

Kitan est publié sous [licence MIT](../../LICENSE). Les composants React Bits de `examples/dive/ui/react-bits` et `showcase/kit` sont de David Haz et gardent leur propre [licence MIT + Commons Clause](../../showcase/kit/LICENSE.md) : vous pouvez les utiliser dans un jeu ou un site, mais pas revendre ni redistribuer les composants eux-mêmes.
