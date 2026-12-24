![Kitan 綺譚](../assets/banner.jpg)

# Kitan 綺譚

[English](../../README.md) | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Italiano](README.it.md) | [Deutsch](README.de.md) | **Português (BR)**

Um motor de jogos HTML focado em texto, com animações de cena integradas, regras de atributos, retratos em camadas e layout totalmente personalizável.

> **Vitrine UI/UX em 5 idiomas & Playground online sem instalação**: <https://jaymoda88.github.io/Kitan/?lang=en>

- Os roteiros são escritos em texto puro `.kitan` e pré-compilados para JavaScript no build. Apenas um arquivo `.kitan` já funciona, sem pré-declaração de variáveis.
- Botões, campos de entrada, temporizadores e componentes próprios são escritos no roteiro, sem JavaScript.
- Retratos suportam camadas combináveis, expressões, coloração, máscaras, animação quadro a quadro e piscar de olhos.
- Palco multipersonagem nativo (`@show` / `@hide` / destaque de quem fala) e áreas clicáveis no cenário (`@click`).
- NPCs seguem rotinas diárias sozinhos entre salas, ações e pausas.
- Declare um atributo uma única vez e o Kitan cuida da barra lateral, limites (`min`/`max`), verificação de custos e salvamento.
- Barras laterais, menus, inventários, cabeçalhos/rodapés, janelas modais e dicas podem ser feitos sem JavaScript.
- Seis layouts prontos (`Minimal`, `Três colunas`, `Barra lateral`, `Visual Novel`, `Celular`, `Página de livro`), com troca parcial, exportação para HTML ou página inteira personalizada.
- Fontes, tamanhos, cores, bordas e velocidades são variáveis CSS; suporta HTML próprio nas opções, texto vertical e troca de layout durante o jogo.
- Bibliotecas como GSAP e anime.js se conectam às transições e o motor aguarda o término das animações.
- Configurações do jogador em uma linha. Interface integrada em inglês, chinês tradicional/simplificado, japonês e coreano.
- Um único roteiro com tabelas CSV multilíngues permite trocar de idioma durante o jogo com o mesmo save.
- Sistema nativo de mods `.zip`: vários mods alterando partes diferentes do mesmo trecho funcionam juntos.
- Imagens, vídeo, SVG e tabelas permanecem preservados após salvar e carregar.
- Itens e eventos em CSV, YAML ou JSON; textos dentro de dados também rodam como script Kitan.
- Música de fundo, som ambiente e playlists com fade e retomada automática ao carregar o jogo.
- Memória entre partidas (`@remember`), continuar jogo, códigos de save e exportação/importação completa.
- Incorpore qualquer biblioteca JS/CSS (React, WebGL, Chart.js...) em painéis persistentes que não são destruídos ao trocar de página.
- Empacote todo o jogo em um único arquivo HTML executável com duplo clique ou `.zip` pronto para o itch.io (`kitan build --itch`).
- Converta jogos de SugarCube 2 automaticamente com relatório de arquivos, linhas e trechos que exigem ajuste manual.

## Primeiros passos

Requer Node.js 20 ou superior.

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

Abra <http://localhost:4173> para experimentar **Dive**, com quatro interfaces diferentes compartilhando [componentes React](../plugins.md#react).

| Exemplo | Destaques |
|---|---|
| `examples/hold-the-line` | Noite de tufão sem energia, três linhas telefônicas, uma bateria e partículas WebGL |
| `examples/harbor-inn` | Estalagem do porto: cenários animados, NPCs com agenda, palco multipersonagem e hotspots |
| `examples/phone-chat` | Chat móvel substituindo toda a página por um smartphone interativo |
| `examples/market` | Mercado portuário guiado por planilhas de dados |
| `examples/duel` | Tela inicial e combate alternando layouts na partida + rota New Game+ |
| `examples/letter` | Ficção em texto puro sem `game.js`, em 3 idiomas e com mod de exemplo em `examples/mods` |

```bash
node tools/cli.js dev examples/duel
```

Crie e rode seu próprio jogo:

```bash
node tools/cli.js new ../meu-jogo
node tools/cli.js dev ../meu-jogo
```

| Comando | Uso |
|---|---|
| `kitan dev` | Servidor de desenvolvimento (`` ` `` abre o painel de depuração, `/map` exibe o mapa de passagens) |
| `kitan import antigo.html novo` | [Converter um jogo SugarCube em projeto Kitan](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | Verificação estática (links, variáveis, mídia, dados) + 60 execuções aleatórias. [O que verifica](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | Copia um layout pronto para `layouts/` para edição livre |
| `kitan lang pt-BR` | Gera ou atualiza `lang/pt-BR.csv` a partir do roteiro |
| `kitan build` | Compila em `dist/` (`--itch` gera `.zip` pronto para itch.io) |
| `kitan mod` | `kitan mod check` / `kitan mod pack` para validar e empacotar mods `.zip` |

## Estrutura do projeto

```
meu-jogo/
  story/*.kitan    Roteiro (aceita .md). Única pasta obrigatória
  data/            Tabelas csv, yaml, json
  game.js          Atributos, retratos, atores, NPCs, cenas, configurações
  layouts/*.html   Esqueletos HTML personalizados
  assets/          Imagens, vídeo, áudio
  lang/*.csv       Traduções geradas com kitan lang
  vendor/          Bibliotecas .js / .css tradicionais
  style.css        CSS próprio com prioridade sobre o motor
  shell.html       HTML base e tela de carregamento
  kitan.json       Título, id, idioma padrão, ícone
```

```
:: Kitchen
@scene kitchen
{if $temp < 35}Seus dedos ainda estão tremendo.{/if}

@group Actions
+ Tomar uma tigela de sopa quente
  @cost 5m
  @need $gold >= 10 :: Ouro insuficiente
  @set $temp += 0.7
  @look sorriso
  O calor desce direto da garganta até o estômago.

@group Move
+ Voltar ao saguão -> Lobby
```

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
npm run test:browser
npm run parity
```

## Licença

O Kitan é distribuído sob a [licença MIT](../../LICENSE). Os componentes do React Bits em `examples/dive/ui/react-bits` e `showcase/kit` são de David Haz e mantêm a própria [licença MIT + Commons Clause](../../showcase/kit/LICENSE.md): você pode usá-los em um jogo ou site, mas não revender nem redistribuir os componentes em si.
