![Kitan 綺譚](../assets/banner.jpg)

# Kitan 绮谭

[English](../../README.md) | [繁體中文](README.zh-TW.md) | **简体中文** | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Italiano](README.it.md) | [Deutsch](README.de.md) | [Português (BR)](README.pt-BR.md)

以文字为主的 HTML 游戏引擎。内置场景动画、数值、主角立绘，画面怎么排由你决定。

> **在线五语系 UI/UX 演示与免安装 Playground**：<https://jaymoda88.github.io/Kitan/?lang=zh-Hans>

- 剧本用 `.kitan` 纯文本编写，打包时先编译成 JavaScript 再执行。只有一个 `.kitan` 也能玩，变量无需预先声明。
- 按钮、输入框、计时器、自定义组件都写在剧本里，无需手写 JavaScript。
- 立绘由图层组成，支持差分、染色、遮罩、逐帧动画与眨眼。
- 内置多角色同框舞台（`@show`／`@hide`／说话高亮）与可点击场景热区（`@click`）。
- NPC 依据作息表自动移动、做事与待机。
- 数值声明一次，左侧面板、上下限、代价检查与存档都会自动处理。
- 侧栏、菜单、背包、页眉页脚、弹窗、提示框都用剧本书写，同样不用 JavaScript。
- 提供六种现成布局：简洁、三栏、侧栏、视觉小说、手机、书页。每一种都能只替换其中几块、弹出成自定义 HTML，或整页手写 HTML。
- 字体、字号、颜色、圆角、动画速度全部暴露为 CSS 变量；选项支持自定义 HTML 与竖排文本；游玩途中也能整套切换版面。
- GSAP、anime.js 等动画库可直接接入换段与换版面时机，引擎会自动等待动画播完。
- 玩家设置写一行即可启用。内置繁体中文、简体中文、英文、日文、韩文界面，每一句皆可覆盖。
- 单一剧本搭配多语言 CSV 对照表即可在游玩途中即时切换语言，且存档通用。
- 原生支持玩家安装 `.zip` 模组；多个模组修补同一段落的不同位置时全部都能生效。
- 图片、视频、SVG、表格直接写在剧本里，存档读档都不会丢失。
- 商品、事件可用 CSV、YAML、JSON 编写，数据文件里的文字也能作为剧本执行。
- 背景音乐、环境音、播放列表支持淡入淡出，读档后自动衔接恢复。
- 跨周目记忆（`@remember`）、继续游戏、存档码、整包导出导入一应俱全。
- 面板内可挂载任意 JS／CSS 库（React、WebGL 等），翻页时常驻不销毁。
- 整款游戏可打包成单个 HTML 双击即玩，也支持 `kitan build --itch` 直接输出上传包。
- 现有的 SugarCube 2 游戏可自动转换迁移，无法直转处会列出文件名、行号与原因。

## 快速开始

需要 Node.js 20 及以上版本。

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

打开 <http://localhost:4173> 体验示例游戏《下潜》。同一份剧本附带四套截然不同的界面，可在页面顶部即时切换，展示字体、排版、色彩与 [React 组件](../plugins.md#react) 接入效果。

| 示例 | 看点 |
|---|---|
| `examples/hold-the-line` | 《别挂》—— 停电台风夜，三条外线、一颗电池，用 WebGL 粒子拼出电话那头的线索 |
| `examples/harbor-inn` | 《雨港旅店》—— 场景动画、作息 NPC、可换装立绘与多角色舞台热区 |
| `examples/phone-chat` | 《手机聊天》—— 整页替换成手机聊天界面，消息逐条弹出 |
| `examples/market` | 《港口买卖》—— 货物与事件全部来自表格数据 |
| `examples/duel` | 《决斗》—— 标题画面与战斗界面游玩途中切换版面，含二周目分支 |
| `examples/letter` | 《信》—— 纯文本小说，无 `game.js`、零代码，自带中／英／日三语与 `examples/mods` 模组示例 |

```bash
node tools/cli.js dev examples/duel
```

初次运行《别挂》或第三方库示例 `examples/libs` 前请先安装其依赖：

```bash
npm install --prefix examples/hold-the-line
node tools/cli.js dev examples/hold-the-line

npm install --prefix examples/libs
node tools/cli.js dev examples/libs
```

创建自己的游戏项目：

```bash
node tools/cli.js new ../my-game
node tools/cli.js dev ../my-game
```

| 指令 | 用途 |
|---|---|
| `kitan dev` | 开发服务器。按 `` ` `` 打开调试抽屉，访问 `/map` 查看段落关系图，`--start 段落名` 直达指定段落 |
| `kitan import 旧游戏.html 新游戏` | [将 SugarCube 游戏转换为 Kitan 项目](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | 静态检查断链、变量拼写、缺失素材、`game.js`/数据表错误，并自动随机通关 60 轮。[检查范围](../game.md#kitan-check-會抓什麼) |
| `kitan layout 侧栏` | 将内置布局复制到 `layouts/` 供自由修改 |
| `kitan lang en` | 提取剧本文本生成或更新 `lang/en.csv` |
| `kitan build` | 打包到 `dist/`（12 MB 内打成单文件 HTML，否则分目录存放）；加 `--itch` 生成 itch.io 上传包 `.zip` |
| `kitan mod` | `kitan mod check <模组> [游戏]` 验证模组并干跑 `[修补]`；`kitan mod pack <目录>` 打包为 `.zip` |

未全局安装时，将 `kitan` 替换为 `node tools/cli.js`。

## 项目结构

```
my-game/
  story/*.kitan    剧本（亦支持 .md）。唯一必需的目录
  data/            商品、敌人等数据表：csv、yaml、json
  game.js          数值条、立绘、NPC、场景、玩家设置
  layouts/*.html   整页布局模板，省略则使用内置预设
  assets/          图片、视频、音频
  lang/*.csv       由 kitan lang 生成的多语言对照表
  vendor/          传统 .js / .css 库，放入即自动加载
  style.css        自定义样式，优先级高于引擎内置样式
  shell.html       自定义外框 HTML 与加载画面
  kitan.json       游戏名称、默认语言、图标：{ "title": "我的游戏", "id": "my-game", "lang": "zh-Hans" }
```

```
:: 厨房
@scene 厨房
{if $体温 < 35}你的手指还在发抖。{/if}

@group 当下
+ 喝一碗热汤
  @cost 5m
  @need $金钱 >= 10 :: 钱不够
  @set $体温 += 0.7
  @look 微笑
  从喉咙一路暖到胃里。

@group 移动
+ 回大厅 -> 大厅
```

## 调试

`kitan dev` 运行时按 `` ` `` 打开调试面板：

- 搜索、固定并实时修改任意状态变量。
- 回看历史步骤列表，可随时前后跳转，并查看单步变量差异。
- 出错或未定义的行旁会显示标记，点击可定位原文与行号。

访问 <http://localhost:4173/map> 查看段落地圖，断链、死路、孤立节点一目了然，点击节点即可在游戏中跳转。

## 文档

> 以下详细参考文档目前以繁体中文维护：

- [剧本语法](../story.md)
- [常见做法](../recipes.md)：原地更新商店、倒计时选择、回看记录、CG 画廊与结局收集
- [版面与样式](../layout.md)
- [game.js：数值、立绘、NPC、场景、面板](../game.md)
- [API：面板与插件开发](../api.md)
- [插件、模组与第三方库](../plugins.md)
- [与 SugarCube 对比](../sugarcube.md)
- [开发路线图](../roadmap.md)
- [VS Code 扩展](../../editors/vscode/README.md)（`.kitan` 语法高亮、大纲、跳转定义与保存自动检查）；[在线五语系 Showcase 与 Playground](https://jaymoda88.github.io/Kitan/?lang=zh-Hans)

## 测试

```bash
npm test
npm run test:browser
npm run parity
```

## 许可证

Kitan 采用 [MIT 许可证](../../LICENSE)。`examples/dive/ui/react-bits` 和 `showcase/kit` 里的 React Bits 组件是 David Haz 的作品，遵循它们自己的 [MIT + Commons Clause 许可证](../../showcase/kit/LICENSE.md)：可以用在游戏或网站里，不能把组件本身拿去出售或分发。
