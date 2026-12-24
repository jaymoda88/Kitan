![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>Um motor HTML moderno focado em texto para ficção interativa e visual novels.</strong><br>
  <em>Roteiros <code>.kitan</code> pré-compilados, Undo diferencial via Proxy, palco multipersonagem, áreas clicáveis, i18n nativa e mods <code>.zip</code>.</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="https://img.shields.io/badge/Live_Playground-Testar_Online-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="Live Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_Parity-69%25_completo_%C2%B7_85%25_com_parcial-a78bfa?style=for-the-badge" alt="SugarCube 2 Parity: 69% completo · 85% com parcial"></a>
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
  <a href="README.de.md">Deutsch</a> ·
  <strong>Português (BR)</strong>
</p>

> [!TIP]
> **Vitrine UI/UX em 5 idiomas & Playground sem instalação**: edite `.kitan` e CSS ao vivo no navegador, alterne entre 6 layouts e preview mobile 390px e exporte um HTML jogável independente → **https://jaymoda88.github.io/Kitan/?lang=en**

> [!NOTE]
> **Migrando do SugarCube 2 ou do antigo *Mise*?** `kitan import antigo.html novo` converte seu jogo com relatório linha por linha. Arquivos legados *Mise* (`.mise`, `mise.json`, `{mise: …}`, `mise-engine` e saves `mise:`) continuam compatíveis e migram automaticamente.

## Capturas de tela reais

O mesmo motor criando mundos visuais totalmente diferentes:

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=en"><img src="../assets/shot-playground.jpg" alt="Kitan Live Playground"></a><br>
      <strong>Playground online</strong> — Edite <code>.kitan</code> + CSS ao vivo e exporte HTML único
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="Estalagem do Porto"><br>
      <strong>Harbor Inn</strong> — Palco multipersonagem, áreas <code>@click</code>, NPCs e retratos em camadas
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="Dive React UI"><br>
      <strong>Dive (Pôster + React)</strong> — Painéis React persistentes sincronizados ao estado
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="Chat no celular"><br>
      <strong>Unread (Chat móvel)</strong> — Shell HTML próprio substituindo toda a página
    </td>
  </tr>
</table>

## Exemplo & destaques

```text
:: Kitchen
@scene kitchen
@show lin at=left
@if $temp < 35
[lin calm] Seus dedos ainda estão tremendo.
@end

@group Actions
+ Tomar uma tigela de sopa quente
  @cost 5m
  @need $gold >= 10 :: Ouro insuficiente
  @set $temp += 0.7
  @look smile
  O calor desce direto da garganta até o estômago.

@group Move
+ Abrir a porta de carvalho -> Lobby
  @click door
```

- **Pré-compilado + `kitan check`**: sem pré-declaração de variáveis; checagem estática + 60 execuções aleatórias automáticas.
- **`0 fps` parado & palco nativo**: camadas, piscar, tintura, `@show`/`@hide`, destaque de quem fala e polígonos `@click`.
- **Undo diferencial por Proxy**: ~`0,075 ms`/turno, rollback em falhas e 10 passos de histórico salvos no IndexedDB.
- **4 níveis de liberdade visual**: 6 presets prontos, troca de blocos, HTML editável (`kitan layout`) e painéis React/WebGL/GSAP.
- **CSV multilíngue & mods `.zip`**: troque o idioma durante o jogo com saves compartilhados e combine `[patch]`.
- **Empacotamento em um comando**: `kitan build --itch` gera HTML único e `.zip` pronto para o itch.io.

## Arquitetura

```mermaid
flowchart LR
  subgraph Author["1. Criação"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. CLI & QA"]
    B1["kitan check (Estático + 60 testes)"]
    B2["Compilador AOT -> Módulos JS"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. Runtime no Navegador"]
    C1["Store Proxy diferencial (Undo)"]
    C2["Palco, camadas & @click"]
    C3["Painéis persistentes & React"]
    C4["Saves IndexedDB & mods .zip"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>Primeiros passos e os 8 exemplos incluídos</strong></summary>

Requer Node.js 20+.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

| Exemplo | Destaque | Comando |
|---|---|---|
| `examples/harbor-inn` | Palco multipersonagem, `@click`, NPCs, retratos | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 4 visuais diferentes + [componentes React](../plugins.md#react) | `npm run demo` |
| `examples/hold-the-line` | Suspense telefônico + partículas WebGL | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | Interface de chat no celular em tela inteira | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | Mercado portuário por CSV/YAML | `node tools/cli.js dev examples/market` |
| `examples/duel` | Tela inicial + combate & rota New Game+ | `node tools/cli.js dev examples/duel` |
| `examples/letter` | Ficção sem `game.js` em 3 idiomas + mod `.zip` | `node tools/cli.js dev examples/letter` |
| `examples/libs` | Integração PixiJS, Chart.js, anime.js, jQuery | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

</details>

<details>
<summary>🛠️ <strong>Comandos CLI e estrutura</strong></summary>

| Comando | Uso |
|---|---|
| `kitan dev` | Servidor dev (`` ` `` depurador, `/map` grafo de passagens) |
| `kitan import antigo.html novo` | [Converter jogo SugarCube para Kitan](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Checagem estática + 60 execuções aleatórias ([O que verifica](../game.md#kitan-check-會抓什麼)) |
| `kitan layout 側欄` | Extrair layout para `layouts/` |
| `kitan lang pt-BR` | Gerar ou atualizar `lang/pt-BR.csv` |
| `kitan build` | Compilar em `dist/` (`--itch` gera `.zip`) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` |

</details>

## Stack tecnológica

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

## Documentação

> Os manuais detalhados abaixo são mantidos atualmente em chinês tradicional:

- [Sintaxe do roteiro](../story.md)
- [Receitas comuns](../recipes.md): loja em tempo real, escolhas cronometradas, histórico, galeria de CG e finais
- [Layouts e estilos](../layout.md)
- [Referência do `game.js`](../game.md)
- [Referência da API](../api.md)
- [Plugins, mods e bibliotecas externas](../plugins.md)
- [Kitan vs. SugarCube 2](../sugarcube.md)
- [Roteiro de versões](../roadmap.md)
- [Extensão do VS Code](../../editors/vscode/README.md); [Showcase & Playground online](https://jaymoda88.github.io/Kitan/?lang=en)

## Testes

```bash
npm test
npm run parity
npm run test:browser
```

## Contribuidores

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## Licença

O motor Kitan é distribuído sob a [Licença MIT](../../LICENSE). Os componentes do React Bits em `examples/dive/ui/react-bits` e `showcase/kit` são de David Haz e permanecem sob sua própria [licença MIT + Commons Clause](../../showcase/kit/LICENSE.md): você pode usá-los em jogos ou sites, mas não pode revender ou redistribuir os componentes isoladamente.
