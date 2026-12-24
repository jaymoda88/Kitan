![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>Un motor HTML moderno centrado en texto para ficción interactiva y novelas visuales.</strong><br>
  <em>Guiones <code>.kitan</code> precompilados, Undo diferencial con Proxy, escenario multipersonaje, zonas clicables, i18n nativa y mods <code>.zip</code>.</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="https://img.shields.io/badge/Live_Playground-Probar_Online-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="Live Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_Parity-69%25_completo_%C2%B7_85%25_con_parcial-a78bfa?style=for-the-badge" alt="SugarCube 2 Parity: 69% completo · 85% con parcial"></a>
  <a href="https://github.com/jaymoda88/Kitan/stargazers"><img src="https://img.shields.io/github/stars/jaymoda88/Kitan?style=for-the-badge&color=facc15" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.fr.md">Français</a> ·
  <strong>Español</strong> ·
  <a href="README.it.md">Italiano</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **Vitrina UI/UX en 5 idiomas y Playground sin instalación**: edita `.kitan` y CSS en vivo desde el navegador, prueba los 6 diseños y la vista móvil de 390px y exporta un HTML jugable independiente → **https://jaymoda88.github.io/Kitan/?lang=en**

> [!NOTE]
> **¿Migras desde SugarCube 2 o el antiguo *Mise*?** `kitan import viejo.html nuevo` convierte tu proyecto con informe línea por línea. Los proyectos legacy de *Mise* (`.mise`, `mise.json`, `{mise: …}`, `mise-engine` y guardados `mise:` en IndexedDB) siguen funcionando y migran automáticamente.

## Capturas en vivo

El mismo motor impulsando estéticas completamente distintas:

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="../assets/shot-playground.jpg" alt="Kitan Live Playground"></a><br>
      <strong>Playground en línea</strong> — Edita <code>.kitan</code> + CSS en vivo y exporta HTML autónomo
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="Posada del puerto"><br>
      <strong>Harbor Inn</strong> — Escenario multipersonaje, zonas <code>@click</code>, PNJ con horarios y capas
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="Dive React UI"><br>
      <strong>Dive (Póster + React)</strong> — Paneles React persistentes sincronizados en tiempo real
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="Chat móvil"><br>
      <strong>Unread (Chat móvil)</strong> — Plantilla HTML que reemplaza toda la UI por un teléfono
    </td>
  </tr>
</table>

## Ejemplo y ventajas clave

```text
:: Kitchen
@scene kitchen
@show lin at=left
@if $temp < 35
[lin calm] Aún te tiemblan los dedos.
@end

@group Actions
+ Tomar un tazón de sopa caliente
  @cost 5m
  @need $gold >= 10 :: Oro insuficiente
  @set $temp += 0.7
  @look smile
  El calor te recorre desde la garganta hasta el estómago.

@group Move
+ Abrir la puerta de roble -> Lobby
  @click door
```

- **Precompilado + `kitan check`**: escribe `.kitan` sin declarar variables y detecta errores + 60 partidas aleatorias automáticas.
- **`0 fps` en reposo y escenario nativo**: capas, parpadeo, tinte, `@show`/`@hide`, foco en quien habla y polígonos `@click`.
- **Undo diferencial con Proxy**: ~`0,075 ms`/paso, reversión completa ante errores e historial de 10 pasos en IndexedDB.
- **4 niveles de diseño UI**: 6 plantillas listas, reemplazo por bloques, HTML editable (`kitan layout`) y paneles React/WebGL/GSAP.
- **Multilingüe CSV y mods `.zip`**: cambia de idioma al vuelo compartiendo partidas y combina parches `[patch]`.
- **Empaquetado directo**: `kitan build --itch` genera HTML único y archivo `.zip` para itch.io.

## Arquitectura

```mermaid
flowchart LR
  subgraph Author["1. Creación"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. Compilador CLI y QA"]
    B1["kitan check (Estático + 60 pruebas)"]
    B2["Compilador AOT -> Módulos JS"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. Runtime en navegador"]
    C1["Store Proxy diferencial (Undo)"]
    C2["Escenario, capas y @click"]
    C3["Paneles persistentes y React"]
    C4["IndexedDB y mods .zip"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>Primeros pasos y los 8 ejemplos incluidos</strong></summary>

Requiere Node.js 20+.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

| Ejemplo | Descripción | Comando |
|---|---|---|
| `examples/harbor-inn` | Escenario multipersonaje, `@click`, PNJ, retratos | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 4 estilos UI + [componentes React](../plugins.md#react) | `npm run demo` |
| `examples/hold-the-line` | Thriller telefónico + partículas WebGL | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | Interfaz de teléfono completa | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | Mercado portuario controlado por CSV/YAML | `node tools/cli.js dev examples/market` |
| `examples/duel` | Título + combate y ruta New Game+ | `node tools/cli.js dev examples/duel` |
| `examples/letter` | Ficción sin `game.js` en 3 idiomas + mod `.zip` | `node tools/cli.js dev examples/letter` |
| `examples/libs` | Librerías externas (`PixiJS`, `Chart.js`, `anime.js`, `jQuery`) | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

</details>

<details>
<summary>🛠️ <strong>Comandos CLI y estructura</strong></summary>

| Comando | Uso |
|---|---|
| `kitan dev` | Servidor dev (`` ` `` depurador, `/map` grafo de pasajes) |
| `kitan import viejo.html nuevo` | [Convertir un juego de SugarCube a Kitan](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Validación estática + 60 recorridos aleatorios ([Qué detecta](../game.md#kitan-check-會抓什麼)) |
| `kitan layout 側欄` | Extraer plantilla a `layouts/` |
| `kitan lang es` | Generar o actualizar `lang/es.csv` |
| `kitan build` | Compilar en `dist/` (`--itch` genera `.zip`) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` |

</details>

## Stack tecnológico

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

## Documentación

> Los manuales detallados se mantienen actualmente en chino tradicional:

- [Sintaxis del guion](../story.md)
- [Recetas frecuentes](../recipes.md): tienda en vivo, elecciones con tiempo, historial, galería CG y finales
- [Diseños y estilos](../layout.md)
- [Referencia de `game.js`](../game.md)
- [Referencia de API](../api.md)
- [Plugins, mods y librerías externas](../plugins.md)
- [Kitan frente a SugarCube 2](../sugarcube.md)
- [Hoja de ruta](../roadmap.md)
- [Extensión de VS Code](../../editors/vscode/README.md); [Showcase y Playground en línea](https://jaymoda88.github.io/Kitan/?lang=en)

## Pruebas

```bash
npm test
npm run parity
npm run test:browser
```

## Contribuidores

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## Licencia

El motor Kitan se distribuye bajo la [licencia MIT](../../LICENSE). Los componentes de React Bits incluidos en `examples/dive/ui/react-bits` y `showcase/kit` son obra de David Haz y mantienen su propia [licencia MIT + Commons Clause](../../showcase/kit/LICENSE.md): pueden usarse en juegos o sitios web, pero no revenderse ni redistribuirse por separado.
