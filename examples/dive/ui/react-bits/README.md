# 這個資料夾的元件來自 React Bits

作者 David Haz，<https://reactbits.dev>。授權是 MIT + Commons Clause，全文在 [LICENSE.md](LICENSE.md)。

可以放在自己的遊戲裡，賣錢的遊戲也行。不能把元件本身拿去賣或散佈，單獨、打包、改寫過的都一樣。所以它們只放在這個示範遊戲裡，不放進引擎。

跟原版不同的地方：

- 圖示改用 `圖示.jsx` 自己畫的，不用裝 `@hugeicons`。
- `HoldButton` 多了 `hintText`，`LatticeLoader` 多了 `workingText`、`secondsText`：這幾句是唸給螢幕報讀軟體聽的，原本寫死英文。
