# Mise Script for VS Code

提供 `.mise` 劇本語言的編輯體驗：

- **語法高亮**：`:: 段落`、`[標籤]`、`@指令`、`+ / * 選項`、`{$變數}`、`[[連結]]`、`=== [修補]` 標記與註解。
- **段落大綱（Outline）**：快速跳轉檔案內所有 `:: 段落`。
- **跳轉定義（Go to Definition）**：從 `-> 段落`、`[[文字->段落]]`、`@include`、`@dialog` 直接跳到目標段落。
- **自動補全**：輸入 `@` 補全內建指令、輸入 `$` 補全專案變數、輸入 `->` 補全段落名稱。
- **存檔即時檢查**：儲存 `.mise` 或 `game.js` 時自動執行 `mise check`，把錯誤與提醒顯示在 Problems 面板與編輯器紅線。

## 安裝方式（開發測試）

把此資料夾連結到 VS Code 的擴充目錄後重開編輯器即可：

```bash
ln -s /Volumes/KinsMacXue/Games/Mise/editors/vscode ~/.vscode/extensions/mise-vscode
```
