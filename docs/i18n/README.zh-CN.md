![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>为文字游戏与视觉小说打造的现代 HTML 游戏引擎。</strong><br>
  <em>预编译 <code>.kitan</code> 剧本、Proxy 差量回退、多角色同框舞台、场景热区、原生多语与 <code>.zip</code> 模组修补。</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=zh-Hans"><img src="https://img.shields.io/badge/在线_Playground-立即试玩-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="在线 Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_对标-69%25_%E5%AE%8C%E6%95%B4%EF%BC%8F85%25_%E5%90%AB%E9%83%A8%E5%88%86-a78bfa?style=for-the-badge" alt="SugarCube 2 对标: 69% 完整／85% 含部分"></a>
  <a href="https://github.com/jaymoda88/Kitan/stargazers"><img src="https://img.shields.io/github/stars/jaymoda88/Kitan?style=for-the-badge&color=facc15" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <strong>简体中文</strong> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.it.md">Italiano</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **免安装在线 Showcase 与 Playground（五语系支持）**：直接在浏览器编写 `.kitan` 剧本与 CSS、热切换 6 套版面与 390px 手机预览、体验 React 状态同步 HUD，并一键导出双击可玩的单文件 HTML：**https://jaymoda88.github.io/Kitan/?lang=zh-Hans**

> [!NOTE]
> **从 SugarCube 2 或旧版 Mise 迁移？** 使用 `kitan import 旧游戏.html 新游戏` 可自动转换并输出对照报告；本引擎 0.1.0 前名为 *Mise*，旧 `.mise`、`mise.json`、`{mise: …}`、`mise-engine` 导入与 `mise:` IndexedDB 存档均可无缝兼容与自动迁移。

## 实机画面展示

同一套引擎呈现截然不同的视觉风格——从像素风多角色舞台、海报风 React 仪表到整页手机聊天窗口：

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=zh-Hans"><img src="../assets/shot-playground.jpg" alt="Kitan 在线 Playground"></a><br>
      <strong>在线 Live Playground</strong> — 左右实时编译 <code>.kitan</code>／CSS 并导出单文件游戏
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="雨港旅店 多角色舞台与热区"><br>
      <strong>雨港旅店</strong> — 多角色舞台、可点场景热区、NPC 作息与图层换装立绘
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="下潜 海报风格 React UI"><br>
      <strong>下潜（海报版型＋React）</strong> — 面板常驻挂载 React 组件并与引擎双向同步
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="未读 手机聊天版型"><br>
      <strong>未读（手机聊天）</strong> — 使用自定义 HTML 把整页替换为手机即时消息界面
    </td>
  </tr>
</table>

## 语法与核心优势

```text
:: 厨房
@scene 厨房
@show 林 at=left
@if $体温 < 35
[林 平静] 你的手指还在发抖。
@end

@group 当下
+ 喝一碗热汤
  @cost 5m
  @need $金钱 >= 10 :: 钱不够
  @set $体温 += 0.7
  @look 微笑
  从喉咙一路暖到胃里。

@group 移动
+ 推开木门 -> 大厅
  @click 门
```

- **预编译查错＋60 轮随机漫步测试**：`.kitan` 无需预先声明变量即可运行；`kitan check` 静态检查变量拼写、缺漏素材与断链，并自动随机通关 60 轮。
- **立绘零空转＋多角色舞台**：支持图层差分、染色、遮罩、逐帧动画与眨眼；静止重绘 `0 fps`，图片内存 LRU 上限可控，并原生提供 `@show`／`@hide`／说话高亮与 `@click` 热区。
- **Proxy 差量 Undo 与事务回滚**：每步仅记录变更字段（200 变量约 `0.075 ms`/步）；报错整步回滚，IndexedDB 存档附带最近 10 步撤销历史。
- **四阶界面自由度**：内置 6 套预设版面，支持局部替换、弹出自定义 HTML（`kitan layout`），以及常驻 React、WebGL、GSAP 面板。
- **原生多语＋模组修补**：单份剧本配 CSV 对照表即时换语且存档通用；玩家安装 `.zip` 模组支持多个 `[修补]` 叠加生效。
- **一键打包发布**：`kitan build --itch` 输出单文件 HTML 或可直接上传 itch.io 的 `.zip`。

## 系统架构

```mermaid
flowchart LR
  subgraph Author["1. 创作层"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. CLI 编译与验证"]
    B1["kitan check (静态＋随机漫步测试)"]
    B2["AOT 编译 -> JS 模块"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. 浏览器运行时"]
    C1["Proxy 差量状态 (Undo / 回滚)"]
    C2["多角色舞台、立绘与 @click 热区"]
    C3["常驻面板与 React 挂载"]
    C4["IndexedDB 存档与 .zip 模组修补"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>快速开始与全部 8 个内置示例（macOS / Linux / Windows）</strong></summary>

需要 Node.js 20 及以上版本。

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

| 示例 | 看点 | 启动指令 |
|---|---|---|
| `examples/harbor-inn` | 雨港旅店：多角色舞台、`@click` 热区、NPC 作息与换装立绘 | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 下潜：四套界面实时切换与共享 [React 组件](../plugins.md#react) | `npm run demo` |
| `examples/hold-the-line` | 别挂：台风夜总机悬疑＋WebGL 粒子声波 | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | 未读：整页手机聊天窗口与定时消息 | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | 山与港：表格数据驱动商品买卖与事件 | `node tools/cli.js dev examples/market` |
| `examples/duel` | 第十三声钟：标题与战斗切版＋二周目分支 | `node tools/cli.js dev examples/duel` |
| `examples/letter` | 退潮：零 JS 纯文本小说，中英日三语＋模组示例 | `node tools/cli.js dev examples/letter` |
| `examples/libs` | 第三方库展示间（PixiJS、Chart.js、anime.js、jQuery） | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

创建自己的项目：`node tools/cli.js new ../my-game && node tools/cli.js dev ../my-game`

</details>

<details>
<summary>🛠️ <strong>CLI 指令与项目结构</strong></summary>

| 指令 | 用途 |
|---|---|
| `kitan dev` | 开发服务器（`` ` `` 打开调试面板，`/map` 查看段落地图，`--start 段落名`） |
| `kitan import 旧游戏.html 新游戏` | [将 SugarCube 游戏转换为 Kitan 项目](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | 静态检查断链、变量拼写、素材与数据表，并随机通关 60 轮。[检查范围](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | 复制内置布局到 `layouts/` 自由定制 |
| `kitan lang en` | 提取剧本可翻译文本生成/更新 `lang/en.csv` |
| `kitan build` | 打包到 `dist/`（12 MB 内单文件 HTML）；加 `--itch` 生成 itch.io `.zip` |
| `kitan mod` | `kitan mod check` 干跑 `[修补]`；`kitan mod pack` 打包 `.zip` 模组 |

</details>

## 技术栈

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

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
npm test              # 511 项自动化单元与压力测试
npm run parity        # SugarCube 2 功能覆盖率统计
npm run test:browser  # Chromium 浏览器全套测试
```

## 贡献者

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## 授权

引擎本身按 [MIT License](../../LICENSE) 授权。`examples/dive/ui/react-bits` 和 `showcase/kit` 中来自 React Bits 的动画组件由 David Haz 制作，保留其原有的 [MIT + Commons Clause](../../showcase/kit/LICENSE.md) 授权：可用于游戏或网站项目，但不得将组件本身单独转售或再分发。
