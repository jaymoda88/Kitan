# Mise

[English](../../README.md) | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | **Español** | [Italiano](README.it.md) | [Deutsch](README.de.md) | [Português (BR)](README.pt-BR.md)

Un motor de juegos HTML centrado en el texto, con animaciones de escena integradas, reglas de estadísticas, retratos por capas y diseño totalmente personalizable.

> **Vitrina UI/UX en 5 idiomas y Playground sin instalación**: <https://jaymoda88.github.io/Mise/?lang=en>

- Los guiones se escriben en archivos de texto `.mise` y se compilan a JavaScript antes de ejecutarse. Basta un único `.mise` para jugar, sin declarar variables previamente.
- Botones, campos de texto, temporizadores y componentes propios viven en el guion, sin necesidad de JavaScript.
- Los retratos admiten capas combinables, expresiones, teñido, máscaras, animación cuadro a cuadro y parpadeo.
- Escenario multipersonaje nativo (`@show` / `@hide` / resaltado de quien habla) y zonas interactivas sobre escenarios (`@click`).
- Los PNJ siguen rutinas diarias de forma autónoma: se mueven entre salas, actúan y descansan.
- Declara una estadística una sola vez y Mise gestiona barra lateral, límites (`min`/`max`), validación de costos y guardado.
- Barras laterales, menús, inventarios, cabeceras/pies, diálogos modales y descripciones emergentes se escriben sin JavaScript.
- Seis diseños predefinidos (`Minimalista`, `Tres columnas`, `Barra lateral`, `Novela visual`, `Móvil`, `Página de libro`) personalizables por partes o por completo en HTML.
- Tipografías, tamaños, colores, bordes y velocidades expuestos como variables CSS; soporta HTML propio en opciones, texto vertical y cambio de diseño en caliente.
- Bibliotecas como GSAP y anime.js se enganchan en transiciones de pasaje o diseño y el motor espera a que terminen.
- Los ajustes del jugador se configuran en una línea. Interfaz integrada en inglés, chino tradicional/simplificado, japonés y coreano.
- Un solo guion con tablas CSV multilingües permite cambiar de idioma en mitad de la partida manteniendo las mismas partidas guardadas.
- Sistema nativo de mods en `.zip`: múltiples mods que parchan partes distintas del mismo pasaje funcionan juntos sin conflictos.
- Imágenes, vídeo, SVG y tablas se incrustan en el guion y permanecen intactos tras guardar y cargar.
- Objetos y eventos en CSV, YAML o JSON; los textos dentro de datos también pueden ejecutarse como guion Mise.
- Música de fondo, sonido ambiental y listas de reproducción con fundidos y reanudación al cargar partida.
- Memoria entre partidas (`@remember`), continuar partida, códigos de guardado y exportación/importación completa.
- Inserta cualquier librería JS/CSS (React, WebGL, Chart.js...) en paneles persistentes que no se destruyen al pasar de página.
- Empaqueta todo el juego en un solo HTML ejecutable con doble clic o en un `.zip` listo para itch.io (`mise build --itch`).
- Convierte proyectos de SugarCube 2 automáticamente con un informe detallado de archivos, líneas y fragmentos a revisar.

## Primeros pasos

Requiere Node.js 20 o superior.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

Abre <http://localhost:4173> para probar **Dive**, una demostración con cuatro interfaces distintas compartiendo [componentes React](../plugins.md#react).

| Ejemplo | Qué muestra |
|---|---|
| `examples/hold-the-line` | Noche de tifón sin luz, tres líneas telefónicas, una batería y partículas WebGL |
| `examples/harbor-inn` | Posada del puerto: fondos animados, PNJ con horarios, escenario multipersonaje y zonas clicables |
| `examples/phone-chat` | Chat móvil que sustituye toda la interfaz por un teléfono interactivo |
| `examples/market` | Mercado portuario controlado por hojas de cálculo |
| `examples/duel` | Pantalla de título y combate por turnos cambiando diseño en partida + ruta New Game+ |
| `examples/letter` | Ficción pura sin `game.js`, en 3 idiomas y con mod de ejemplo en `examples/mods` |

```bash
node tools/cli.js dev examples/duel
```

Crea y ejecuta tu propio juego:

```bash
node tools/cli.js new ../mi-juego
node tools/cli.js dev ../mi-juego
```

| Comando | Uso |
|---|---|
| `mise dev` | Servidor de desarrollo (` `` ` abre el panel de depuración, `/map` muestra el mapa de pasajes) |
| `mise import viejo.html nuevo` | [Convertir un juego de SugarCube a Mise](../sugarcube.md#把現有的遊戲搬過來) |
| `mise check` | Validación estática (enlaces, variables, recursos, datos) + 60 recorridos aleatorios. [Qué detecta](../game.md#mise-check-會抓什麼) |
| `mise layout 側欄` | Copia una plantilla integrada a `layouts/` para editar el HTML |
| `mise lang es` | Genera o actualiza `lang/es.csv` desde el guion |
| `mise build` | Compila en `dist/` (`--itch` genera un `.zip` listo para itch.io) |
| `mise mod` | `mise mod check` / `mise mod pack` para validar y empaquetar mods `.zip` |

## Estructura del proyecto

```
mi-juego/
  story/*.mise     Guiones (también admite .md). Única carpeta obligatoria
  data/            Tablas csv, yaml, json
  game.js          Estadísticas, retratos, actores, PNJ, escenas, ajustes
  layouts/*.html   Diseños HTML personalizados
  assets/          Imágenes, vídeo, audio
  lang/*.csv       Traducciones generadas con mise lang
  vendor/          Librerías .js / .css tradicionales
  style.css        Estilos propios con prioridad sobre el motor
  shell.html       Carcasa HTML y pantalla de carga
  mise.json        Título, id, idioma predeterminado e icono
```

```
:: Kitchen
@scene kitchen
{if $temp < 35}Aún te tiemblan los dedos.{/if}

@group Actions
+ Tomar un tazón de sopa caliente
  @cost 5m
  @need $gold >= 10 :: No tienes suficiente oro
  @set $temp += 0.7
  @look sonrisa
  El calor te recorre desde la garganta hasta el estómago.

@group Move
+ Volver al vestíbulo -> Lobby
```

## Documentación

> Los manuales detallados se mantienen actualmente en chino tradicional:

- [Sintaxis del guion](../story.md)
- [Recetas frecuentes](../recipes.md): tienda en vivo, elecciones con tiempo, historial, galería CG y finales
- [Diseños y estilos](../layout.md)
- [Referencia de `game.js`](../game.md)
- [Referencia de API](../api.md)
- [Plugins, mods y librerías externas](../plugins.md)
- [Mise frente a SugarCube 2](../sugarcube.md)
- [Hoja de ruta](../roadmap.md)
- [Extensión de VS Code](../../editors/vscode/README.md); [Showcase y Playground en línea](https://jaymoda88.github.io/Mise/?lang=en)

## Pruebas

```bash
npm test
npm run test:browser
npm run parity
```

## Licencia

Mise se publica bajo la [licencia MIT](../../LICENSE). Los componentes de React Bits en `examples/dive/ui/react-bits` y `showcase/kit` son de David Haz y conservan su propia [licencia MIT + Commons Clause](../../showcase/kit/LICENSE.md): puedes usarlos en un juego o sitio web, pero no revender ni redistribuir los componentes en sí.
