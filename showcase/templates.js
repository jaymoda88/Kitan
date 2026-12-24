const svg = (body, w = 220, h = 300) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;

// Language-neutral vector sprites & background for the live stage playground
export const STAGE_ASSETS = {
  'room.svg': svg(`
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#17202b"/><stop offset="100%" stop-color="#0d131a"/></linearGradient>
      <linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2b4560"/><stop offset="100%" stop-color="#16283a"/></linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#bg)"/>
    <rect x="28" y="22" width="84" height="72" rx="4" fill="url(#win)" stroke="#5b7894" stroke-width="2"/>
    <line x1="70" y1="22" x2="70" y2="94" stroke="#5b7894" stroke-width="2"/>
    <line x1="28" y1="58" x2="112" y2="58" stroke="#5b7894" stroke-width="2"/>
    <circle cx="52" cy="40" r="9" fill="#f3d27a" opacity="0.75"/>
    <rect x="214" y="34" width="62" height="118" rx="3" fill="#2c221b" stroke="#6d5642" stroke-width="2"/>
    <circle cx="226" cy="96" r="3" fill="#e8a85c"/>
    <rect x="0" y="152" width="320" height="28" fill="#1b1815"/>
  `, 320, 180),
  'lin-calm.svg': svg(`
    <path d="M55,295 C55,200 72,172 110,172 C148,172 165,200 165,295 Z" fill="#2d4259"/>
    <path d="M90,172 L110,206 L130,172 Z" fill="#e8e2d5"/>
    <circle cx="110" cy="108" r="44" fill="#f1d3bd"/>
    <path d="M62,110 C60,55 160,55 158,110 C150,78 70,78 62,110 Z" fill="#262936"/>
    <circle cx="94" cy="108" r="4" fill="#1e222d"/><circle cx="126" cy="108" r="4" fill="#1e222d"/>
    <path d="M98,128 Q110,134 122,128" fill="none" stroke="#9d6452" stroke-width="3" stroke-linecap="round"/>
  `),
  'lin-smile.svg': svg(`
    <path d="M55,295 C55,200 72,172 110,172 C148,172 165,200 165,295 Z" fill="#2d4259"/>
    <path d="M90,172 L110,206 L130,172 Z" fill="#e8e2d5"/>
    <circle cx="110" cy="108" r="44" fill="#f1d3bd"/>
    <path d="M62,110 C60,55 160,55 158,110 C150,78 70,78 62,110 Z" fill="#262936"/>
    <path d="M88,108 Q94,101 100,108" fill="none" stroke="#1e222d" stroke-width="3" stroke-linecap="round"/>
    <path d="M120,108 Q126,101 132,108" fill="none" stroke="#1e222d" stroke-width="3" stroke-linecap="round"/>
    <path d="M95,126 Q110,140 125,126" fill="none" stroke="#9d6452" stroke-width="3" stroke-linecap="round"/>
  `),
  'shen-calm.svg': svg(`
    <path d="M50,295 C52,195 74,168 110,168 C146,168 168,195 170,295 Z" fill="#5e3a33"/>
    <rect x="92" y="168" width="36" height="18" rx="6" fill="#d99b52"/>
    <circle cx="110" cy="106" r="44" fill="#f4d8c4"/>
    <path d="M64,106 C64,48 156,48 156,106 C158,142 150,165 142,175 L138,136 C125,85 95,85 82,136 L78,175 C70,165 62,142 64,106 Z" fill="#3a2824"/>
    <circle cx="94" cy="108" r="4" fill="#1e222d"/><circle cx="126" cy="108" r="4" fill="#1e222d"/>
    <path d="M100,128 Q110,132 120,128" fill="none" stroke="#9d6452" stroke-width="3" stroke-linecap="round"/>
  `),
  'shen-warn.svg': svg(`
    <path d="M50,295 C52,195 74,168 110,168 C146,168 168,195 170,295 Z" fill="#5e3a33"/>
    <rect x="92" y="168" width="36" height="18" rx="6" fill="#d99b52"/>
    <circle cx="110" cy="106" r="44" fill="#f4d8c4"/>
    <path d="M64,106 C64,48 156,48 156,106 C158,142 150,165 142,175 L138,136 C125,85 95,85 82,136 L78,175 C70,165 62,142 64,106 Z" fill="#3a2824"/>
    <line x1="86" y1="95" x2="102" y2="100" stroke="#1e222d" stroke-width="3" stroke-linecap="round"/>
    <line x1="134" y1="95" x2="118" y2="100" stroke="#1e222d" stroke-width="3" stroke-linecap="round"/>
    <circle cx="94" cy="109" r="4" fill="#1e222d"/><circle cx="126" cy="109" r="4" fill="#1e222d"/>
    <path d="M100,132 Q110,126 120,132" fill="none" stroke="#9d6452" stroke-width="3" stroke-linecap="round"/>
  `),
};

export const PLAYGROUND_TEMPLATES_BY_LANG = {
  'zh-Hant': {
    stage: {
      label: '多角色舞台＋場景點擊',
      preset: '視覺小說',
      story: `:: 開場 [初始]
@set $發現線索 = false

:: 房間
@scene 旅店房
@show 林 at=左
@show 沈 at=右
[林 平靜] 渡輪還有二十分鐘進港，你可以先點左邊的窗戶或右邊的木門看看。
[沈 嚴肅] 別拖太久，潮水快漫過防波堤了。

+ 檢查窗外潮位
  @click 窗
  @set $發現線索 = true
  [林 微笑] 燈塔還亮著，訊號沒有斷！
+ 推開木門 -> 走廊
  @click 門
  @need $發現線索 :: 先看看窗外確認潮位

:: 走廊
@hide 林
[沈 平靜] 走廊比想像中安靜，準備出發吧。
+ 回到房間 -> 房間`,
      css: `/* 試著改背景色或字距，右邊會立刻生效 */
:root {
  --m-accent: #e8a85c;
  --m-leading: 1.85;
}`,
      config: {
        title: '雨夜旅店（Playground）',
        clock: { start: '21:40' },
        actors: {
          林: {
            name: '林站長',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { 平靜: { mood: 'calm' }, 微笑: { mood: 'smile' } },
            layers: [{ src: 'lin-{mood}.svg' }],
          },
          沈: {
            name: '沈大副',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { 平靜: { mood: 'calm' }, 嚴肅: { mood: 'warn' } },
            layers: [{ src: 'shen-{mood}.svg' }],
          },
        },
        scenes: {
          旅店房: {
            name: '三號客房',
            size: [320, 180],
            layers: [{ src: 'room.svg' }],
            areas: { 窗: [28, 22, 84, 72], 門: [214, 34, 62, 118] },
          },
        },
      },
    },
    shop: {
      label: '原地更新商店＋數值規則',
      preset: '簡潔',
      story: `:: 開店 [初始]
@set $包包 = []
@set $貨架 = [{ 名: '熱湯', 價: 12, 量: 3 }, { 名: '提燈', 價: 25, 量: 1 }, { 名: '繩索', 價: 15, 量: 2 }]

:: 港口雜貨
老闆擦著櫃檯。你身上有 {live: $金錢} 元、體力 {live: $體力}。

@live
目前貨架：
@for _貨 of $貨架
- **{_貨.名}**　{_貨.價} 元（剩 {_貨.量}）
@end
包包：{$包包.length ? $包包.join('、') : '空的'}
@end

@group 購買
@for _貨 of $貨架
@if _貨.量 > 0
+ 買{_貨.名}
  @quiet
  @cost $金錢 -_貨.價
  @js _貨.量 -= 1; $包包.push(_貨.名)
@end
@end

@group 行動
+ 去碼頭吹風 -> 碼頭
  @cost 20m

:: 碼頭
海風很冷。
+ 回雜貨店 -> 港口雜貨`,
      css: `:root {
  --m-accent: #5ec2d8;
}`,
      config: {
        title: '港口雜貨（Playground）',
        clock: { start: '18:30' },
        stats: {
          金錢: { min: 0, max: 200, start: 40, format: (v) => `${v} 元` },
          體力: { min: 0, max: 100, start: 85, perHour: -8, warn: 25 },
        },
      },
    },
    suspense: {
      label: '打字機＋計時抉擇＋視窗',
      preset: '手機',
      story: `:: 起始 [初始]
@set $電量 = 3

:: 總機室
{fx type speed=32ms}話筒裡傳來斷續的電流聲，外線只剩最後一格電。{/fx}

+ 接通燈塔分機 -> 燈塔通話
+ 查閱値班表
  @dialog 値班表 title=値班紀錄
+ 先撐四秒看看
  @timer 4s
    -> 訊號中斷
  @end

:: 値班表
今晚值班的是 04 號林站長。
+ 記住編號
  @remember 看過值班表 = true
  記下來了。

:: 燈塔通話
[燈塔] 收到訊號了，謝謝你守著總機。
+ 再試一次 -> 總機室

:: 訊號中斷
電流聲嘎然而止。按上方的「回上一步」就能回到抉擇前。
+ 重回總機室 -> 總機室`,
      css: `:root {
  --m-bg: #0c0e14;
  --m-accent: #e8a85c;
}`,
      config: {
        title: '別掛斷（Playground）',
        clock: { start: '02:20' },
      },
    },
  },

  en: {
    stage: {
      label: 'Multi-Actor Stage + Hotspots',
      preset: '視覺小說',
      story: `:: setup [init]
@set $found_clue = false

:: room
@scene harbor_room
@show lin at=left
@show shen at=right
[lin calm] The ferry docks in twenty minutes. Click the window on the left or the wooden door on the right.
[shen warn] Do not wait too long—the tide is nearly over the seawall.

+ Check the tide outside
  @click window
  @set $found_clue = true
  [lin smile] The lighthouse beacon is still lit—our signal is intact!
+ Open the wooden door -> hallway
  @click door
  @need $found_clue :: Check the window outside first

:: hallway
@hide lin
[shen calm] The corridor is quieter than expected. Ready to head out.
+ Return to room -> room`,
      css: `/* Edit accent or line-height—live preview updates right away */
:root {
  --m-accent: #e8a85c;
  --m-leading: 1.75;
}`,
      config: {
        title: 'Harbor Inn (Playground)',
        clock: { start: '21:40' },
        actors: {
          lin: {
            name: 'Chief Lin',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { calm: { mood: 'calm' }, smile: { mood: 'smile' } },
            layers: [{ src: 'lin-{mood}.svg' }],
          },
          shen: {
            name: 'Mate Shen',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { calm: { mood: 'calm' }, warn: { mood: 'warn' } },
            layers: [{ src: 'shen-{mood}.svg' }],
          },
        },
        scenes: {
          harbor_room: {
            name: 'Room 03',
            size: [320, 180],
            layers: [{ src: 'room.svg' }],
            areas: { window: [28, 22, 84, 72], door: [214, 34, 62, 118] },
          },
        },
      },
    },
    shop: {
      label: 'Live Shop + Stat Rules',
      preset: '簡潔',
      story: `:: init_shop [init]
@set $bag = []
@set $shelves = [{ name: 'Hot Soup', price: 12, qty: 3 }, { name: 'Lantern', price: 25, qty: 1 }, { name: 'Rope', price: 15, qty: 2 }]

:: port_store
The shopkeeper wipes the counter. You have {live: $gold}G and {live: $stamina} stamina.

@live
On the shelves:
@for _item of $shelves
- **{_item.name}** — {_item.price}G ({_item.qty} left)
@end
Bag: {$bag.length ? $bag.join(', ') : 'Empty'}
@end

@group Buy
@for _item of $shelves
@if _item.qty > 0
+ Buy {_item.name}
  @quiet
  @cost $gold -_item.price
  @js _item.qty -= 1; $bag.push(_item.name)
@end
@end

@group Move
+ Step out to the pier -> pier
  @cost 20m

:: pier
The sea wind bites sharply.
+ Back to the store -> port_store`,
      css: `:root {
  --m-accent: #5ec2d8;
}`,
      config: {
        title: 'Harbor Store (Playground)',
        clock: { start: '18:30' },
        stats: {
          gold: { min: 0, max: 200, start: 40, format: (v) => `${v}G` },
          stamina: { min: 0, max: 100, start: 85, perHour: -8, warn: 25 },
        },
      },
    },
    suspense: {
      label: 'Typewriter + Timer + Dialog',
      preset: '手機',
      story: `:: boot_phone [init]
@set $battery = 3

:: switchboard
{fx type speed=32ms}Broken static crackles through the receiver—only one bar left on the outer line.{/fx}

+ Patch through to lighthouse -> lighthouse
+ Check duty roster
  @dialog duty_roster title=Duty Log
+ Hold for 4 seconds
  @timer 4s
    -> line_dead
  @end

:: duty_roster
Officer 04 (Chief Lin) is on tonight's watch.
+ Note the badge number
  @remember checked_roster = true
  Logged to cross-run memory.

:: lighthouse
[Lighthouse] Signal received. Thank you for holding the switchboard.
+ Call again -> switchboard

:: line_dead
The static cuts out abruptly. Click Undo above to jump back before the timeout.
+ Return to switchboard -> switchboard`,
      css: `:root {
  --m-bg: #0c0e14;
  --m-accent: #e8a85c;
}`,
      config: {
        title: 'Hold the Line (Playground)',
        clock: { start: '02:20' },
      },
    },
  },

  'zh-Hans': {
    stage: {
      label: '多角色舞台＋场景点击',
      preset: '視覺小說',
      story: `:: 开场 [初始]
@set $发现线索 = false

:: 房间
@scene 旅店房
@show 林 at=左
@show 沈 at=右
[林 平静] 渡轮还有二十分钟进港，你可以先点左边的窗户或右边的木门看看。
[沈 严肃] 别拖太久，潮水快漫过防波堤了。

+ 检查窗外潮位
  @click 窗
  @set $发现线索 = true
  [林 微笑] 灯塔还亮着，信号没有断！
+ 推开木门 -> 走廊
  @click 门
  @need $发现线索 :: 先看看窗外确认潮位

:: 走廊
@hide 林
[沈 平静] 走廊比想象中安静，准备出发吧。
+ 回到房间 -> 房间`,
      css: `/* 试着改背景色或字距，右边会立刻生效 */
:root {
  --m-accent: #e8a85c;
  --m-leading: 1.85;
}`,
      config: {
        title: '雨夜旅店（Playground）',
        clock: { start: '21:40' },
        actors: {
          林: {
            name: '林站长',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { 平静: { mood: 'calm' }, 微笑: { mood: 'smile' } },
            layers: [{ src: 'lin-{mood}.svg' }],
          },
          沈: {
            name: '沈大副',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { 平静: { mood: 'calm' }, 严肃: { mood: 'warn' } },
            layers: [{ src: 'shen-{mood}.svg' }],
          },
        },
        scenes: {
          旅店房: {
            name: '三号客房',
            size: [320, 180],
            layers: [{ src: 'room.svg' }],
            areas: { 窗: [28, 22, 84, 72], 门: [214, 34, 62, 118] },
          },
        },
      },
    },
    shop: {
      label: '原地更新商店＋数值规则',
      preset: '簡潔',
      story: `:: 开店 [初始]
@set $背包 = []
@set $货架 = [{ 名: '热汤', 价: 12, 量: 3 }, { 名: '提灯', 价: 25, 量: 1 }, { 名: '绳索', 价: 15, 量: 2 }]

:: 港口杂货
老板擦着柜台。你身上有 {live: $金钱} 元、体力 {live: $体力}。

@live
目前货架：
@for _货 of $货架
- **{_货.名}**　{_货.价} 元（剩 {_货.量}）
@end
背包：{$背包.length ? $背包.join('、') : '空的'}
@end

@group 购买
@for _货 of $货架
@if _货.量 > 0
+ 买{_货.名}
  @quiet
  @cost $金钱 -_货.价
  @js _货.量 -= 1; $背包.push(_货.名)
@end
@end

@group 行动
+ 去码头吹风 -> 码头
  @cost 20m

:: 码头
海风很冷。
+ 回杂货店 -> 港口杂货`,
      css: `:root {
  --m-accent: #5ec2d8;
}`,
      config: {
        title: '港口杂货（Playground）',
        clock: { start: '18:30' },
        stats: {
          金钱: { min: 0, max: 200, start: 40, format: (v) => `${v} 元` },
          体力: { min: 0, max: 100, start: 85, perHour: -8, warn: 25 },
        },
      },
    },
    suspense: {
      label: '打字机＋计时抉择＋弹窗',
      preset: '手機',
      story: `:: 起始 [初始]
@set $电量 = 3

:: 总机室
{fx type speed=32ms}话筒里传来断续的电流声，外线只剩最后一格电。{/fx}

+ 接通灯塔分机 -> 灯塔通话
+ 查阅值班表
  @dialog 值班表 title=值班记录
+ 先撑四秒看看
  @timer 4s
    -> 信号中断
  @end

:: 值班表
今晚值班的是 04 号林站长。
+ 记住编号
  @remember 看过值班表 = true
  记下来了。

:: 灯塔通话
[灯塔] 收到信号了，谢谢你守着总机。
+ 再试一次 -> 总机室

:: 信号中断
电流声嘎然而止。按上方的「回上一步」就能回到抉择前。
+ 重回总机室 -> 总机室`,
      css: `:root {
  --m-bg: #0c0e14;
  --m-accent: #e8a85c;
}`,
      config: {
        title: '别挂断（Playground）',
        clock: { start: '02:20' },
      },
    },
  },

  ja: {
    stage: {
      label: 'マルチキャラ舞台＋背景クリック',
      preset: '視覺小說',
      story: `:: 開始前 [init]
@set $手がかり = false

:: 客室
@scene 宿の部屋
@show lin at=left
@show shen at=right
[lin 平静] フェリー入港まであと20分です。左の窓か右の木戸をクリックしてみてください。
[shen 厳格] 急ぎましょう。潮が防波堤を越えそうです。

+ 窓の外の潮位を確かめる
  @click 窓
  @set $手がかり = true
  [lin 笑顔] 灯台の光は消えていません。信号は無事です！
+ 木戸を開ける -> 廊下
  @click 戸
  @need $手がかり :: 先に窓の外を確認してください

:: 廊下
@hide lin
[shen 平静] 廊下は思ったより静かですね。出発しましょう。
+ 客室へ戻る -> 客室`,
      css: `/* 色や行間を変えると右のプレビューに即反映されます */
:root {
  --m-accent: #e8a85c;
  --m-leading: 1.85;
}`,
      config: {
        title: '雨夜の港宿（Playground）',
        clock: { start: '21:40' },
        actors: {
          lin: {
            name: '林駅長',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { 平静: { mood: 'calm' }, 笑顔: { mood: 'smile' } },
            layers: [{ src: 'lin-{mood}.svg' }],
          },
          shen: {
            name: '沈航海士',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { 平静: { mood: 'calm' }, 厳格: { mood: 'warn' } },
            layers: [{ src: 'shen-{mood}.svg' }],
          },
        },
        scenes: {
          宿の部屋: {
            name: '三号客室',
            size: [320, 180],
            layers: [{ src: 'room.svg' }],
            areas: { 窓: [28, 22, 84, 72], 戸: [214, 34, 62, 118] },
          },
        },
      },
    },
    shop: {
      label: '動的ショップ＋ステータス規則',
      preset: '簡潔',
      story: `:: 開店 [init]
@set $バッグ = []
@set $棚 = [{ 名: '熱いスープ', 価格: 12, 在庫: 3 }, { 名: 'ランタン', 価格: 25, 在庫: 1 }, { 名: 'ロープ', 価格: 15, 在庫: 2 }]

:: 港の雑貨店
店主がカウンターを拭いています。所持金 {live: $所持金}G、体力 {live: $体力}。

@live
現在の商品：
@for _品 of $棚
- **{_品.名}**　{_品.価格}G（残り {_品.在庫}）
@end
持ち物：{$バッグ.length ? $バッグ.join('、') : '空'}
@end

@group 購入
@for _品 of $棚
@if _品.在庫 > 0
+ {_品.名}を買う
  @quiet
  @cost $所持金 -_品.価格
  @js _品.在庫 -= 1; $バッグ.push(_品.名)
@end
@end

@group 移動
+ 桟橋へ出てみる -> 桟橋
  @cost 20m

:: 桟橋
冷たい海風が吹いています。
+ 雑貨店へ戻る -> 港の雑貨店`,
      css: `:root {
  --m-accent: #5ec2d8;
}`,
      config: {
        title: '港の雑貨店（Playground）',
        clock: { start: '18:30' },
        stats: {
          所持金: { min: 0, max: 200, start: 40, format: (v) => `${v}G` },
          体力: { min: 0, max: 100, start: 85, perHour: -8, warn: 25 },
        },
      },
    },
    suspense: {
      label: 'タイプライター＋時限選択＋モーダル',
      preset: '手機',
      story: `:: 起動 [init]
@set $電池 = 3

:: 交換室
{fx type speed=32ms}受話器から途切れ途切れのノイズが聞こえます。外線の残りはあと一メモリだけです。{/fx}

+ 灯台の内線へつなぐ -> 灯台通話
+ 当直表を確認する
  @dialog 当直表 title=当直記録
+ 4秒様子を見る
  @timer 4s
    -> 回線切断
  @end

:: 当直表
今夜の当直は 04 番の林駅長です。
+ 番号を控える
  @remember 当直表を確認 = true
  周回メモリに記録しました。

:: 灯台通話
[灯台] 信号を受信しました。交換室を守ってくれてありがとうございます。
+ もう一度試す -> 交換室

:: 回線切断
ノイズがぷつりと途絶えました。上の「一つ戻る」で選択前に戻れます。
+ 交換室へ戻る -> 交換室`,
      css: `:root {
  --m-bg: #0c0e14;
  --m-accent: #e8a85c;
}`,
      config: {
        title: '回線を切るな（Playground）',
        clock: { start: '02:20' },
      },
    },
  },

  ko: {
    stage: {
      label: '다중 캐릭터 무대 + 배경 클릭',
      preset: '視覺小說',
      story: `:: 초기화 [init]
@set $단서_발견 = false

:: 객실
@scene 여관방
@show lin at=left
@show shen at=right
[lin 평온] 페리 입항까지 20분 남았습니다. 왼쪽 창문이나 오른쪽 나무 문을 눌러 보세요.
[shen 엄숙] 서두르세요. 밀물이 방파제를 넘기 직전입니다.

+ 창밖 조위 확인하기
  @click 창문
  @set $단서_발견 = true
  [lin 미소] 등대 불빛이 아직 켜져 있어요. 신호는 끊기지 않았습니다!
+ 나무 문 열기 -> 복도
  @click 문
  @need $단서_발견 :: 먼저 창밖 조위를 확인하세요

:: 복도
@hide lin
[shen 평온] 복도가 생각보다 조용하군요. 출발할 준비가 됐습니다.
+ 객실로 돌아가기 -> 객실`,
      css: `/* 강조색이나 줄 간격을 바꾸면 오른쪽에 즉시 반영됩니다 */
:root {
  --m-accent: #e8a85c;
  --m-leading: 1.8;
}`,
      config: {
        title: '비 오는 항구 여관 (Playground)',
        clock: { start: '21:40' },
        actors: {
          lin: {
            name: '임 역장',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { 평온: { mood: 'calm' }, 미소: { mood: 'smile' } },
            layers: [{ src: 'lin-{mood}.svg' }],
          },
          shen: {
            name: '심 일등항해사',
            size: [220, 300],
            vars: () => ({ mood: 'calm' }),
            looks: { 평온: { mood: 'calm' }, 엄숙: { mood: 'warn' } },
            layers: [{ src: 'shen-{mood}.svg' }],
          },
        },
        scenes: {
          여관방: {
            name: '3호 객실',
            size: [320, 180],
            layers: [{ src: 'room.svg' }],
            areas: { 창문: [28, 22, 84, 72], 문: [214, 34, 62, 118] },
          },
        },
      },
    },
    shop: {
      label: '실시간 상점 + 스탯 규칙',
      preset: '簡潔',
      story: `:: 상점초기화 [init]
@set $가방 = []
@set $진열대 = [{ 명: '따뜻한 수프', 가격: 12, 수량: 3 }, { 명: '랜턴', 가격: 25, 수량: 1 }, { 명: '밧줄', 가격: 15, 수량: 2 }]

:: 항구잡화점
주인이 카운터를 닦고 있습니다. 소지금 {live: $소지금}G, 체력 {live: $체력}.

@live
진열 상품:
@for _물건 of $진열대
- **{_물건.명}** — {_물건.가격}G (남은 수량 {_물건.수량})
@end
가방: {$가방.length ? $가방.join(', ') : '비어 있음'}
@end

@group 구매
@for _물건 of $진열대
@if _물건.수량 > 0
+ {_물건.명} 사기
  @quiet
  @cost $소지금 -_물건.가격
  @js _물건.수량 -= 1; $가방.push(_물건.명)
@end
@end

@group 이동
+ 부두로 나가기 -> 부두
  @cost 20m

:: 부두
바닷바람이 차갑습니다.
+ 잡화점으로 돌아가기 -> 항구잡화점`,
      css: `:root {
  --m-accent: #5ec2d8;
}`,
      config: {
        title: '항구 잡화점 (Playground)',
        clock: { start: '18:30' },
        stats: {
          소지금: { min: 0, max: 200, start: 40, format: (v) => `${v}G` },
          체력: { min: 0, max: 100, start: 85, perHour: -8, warn: 25 },
        },
      },
    },
    suspense: {
      label: '타자기 + 타이머 + 모달',
      preset: '手機',
      story: `:: 시작초기화 [init]
@set $배터리 = 3

:: 교환실
{fx type speed=32ms}수화기 너머로 끊기는 전류 소리가 들립니다. 외선 전력이 한 칸만 남았습니다.{/fx}

+ 등대 내선 연결 -> 등대통화
+ 당직표 확인하기
  @dialog 당직표 title=당직 기록
+ 4초간 버텨 보기
  @timer 4s
    -> 신호끊김
  @end

:: 당직표
오늘 밤 당직자는 04번 임 역장입니다.
+ 번호 기억하기
  @remember 당직표_확인 = true
  다회차 메모리에 기록했습니다.

:: 등대통화
[등대] 신호를 수신했습니다. 교환실을 지켜 줘서 고맙습니다.
+ 다시 시도하기 -> 교환실

:: 신호끊김
전류 소리가 뚝 끊겼습니다. 상단의 「한 단계 뒤로」를 누르면 선택 전으로 돌아갑니다.
+ 교환실로 돌아가기 -> 교환실`,
      css: `:root {
  --m-bg: #0c0e14;
  --m-accent: #e8a85c;
}`,
      config: {
        title: '끊지 마세요 (Playground)',
        clock: { start: '02:20' },
      },
    },
  },
};

const INTERACTIVE_COMMON_DEF = {
  id: 'kitan-react-showcase',
  start: 'reactor',
  clock: { start: '03:15' },
  state: { alarm: false },
  stats: {
    power: { min: 0, max: 100, start: 68, warn: 25 },
    temp: { min: 20, max: 45, start: 34.2 },
  },
};

export const INTERACTIVE_BY_LANG = {
  'zh-Hant': {
    story: `:: reactor
@set $alarm = false
反應倉正在運作。目前電力 {$power}%、核心溫度 {$temp}°C。

+ 啟動降溫泵（穩定推進）
  @cost 15m
  @set $power -= 15
  @set $temp -= 1.4
  @set $alarm = false
  冷卻液流過管線，面板的跳動安靜下來。
+ 超頻掃描深海（消耗大量電力）
  @cost 30m
  @need $power >= 35 :: 電力不足 35%
  @set $power -= 35
  @set $temp += 2.2
  @set $alarm = true
  聲納把前方海溝掃了一遍，警告燈閃了起來。
+ 切換備用電池（回充）
  @cost 10m
  @set $power += 40
  @set $temp -= 0.4
  @set $alarm = false
  備用電池接上匯流排，液位重新回升。
`,
    def: { ...INTERACTIVE_COMMON_DEF },
  },
  en: {
    story: `:: reactor
@set $alarm = false
The reactor bay is humming. Power sits at {$power}% and core temp is {$temp}°C.

+ Engage coolant pump (steady run)
  @cost 15m
  @set $power -= 15
  @set $temp -= 1.4
  @set $alarm = false
  Coolant surges through the manifold and the gauges settle down.
+ Overclock deep-sea sonar (heavy draw)
  @cost 30m
  @need $power >= 35 :: Requires 35% power
  @set $power -= 35
  @set $temp += 2.2
  @set $alarm = true
  Sonar sweeps the trench ahead; warning lights begin flashing.
+ Switch to backup cell (recharge)
  @cost 10m
  @set $power += 40
  @set $temp -= 0.4
  @set $alarm = false
  Backup bus kicks in and the reserve tank level climbs back.
`,
    def: { ...INTERACTIVE_COMMON_DEF },
  },
  'zh-Hans': {
    story: `:: reactor
@set $alarm = false
反应仓正在运行。当前电力 {$power}%、核心温度 {$temp}°C。

+ 启动降温泵（稳定推进）
  @cost 15m
  @set $power -= 15
  @set $temp -= 1.4
  @set $alarm = false
  冷却液流过管线，面板的跳动安静下来。
+ 超频扫描深海（消耗大量电力）
  @cost 30m
  @need $power >= 35 :: 电力不足 35%
  @set $power -= 35
  @set $temp += 2.2
  @set $alarm = true
  声呐把前方海沟扫了一遍，警告灯闪了起来。
+ 切换备用电池（回充）
  @cost 10m
  @set $power += 40
  @set $temp -= 0.4
  @set $alarm = false
  备用电池接上汇流排，液位重新回升。
`,
    def: { ...INTERACTIVE_COMMON_DEF },
  },
  ja: {
    story: `:: reactor
@set $alarm = false
リアクター区画は稼働中です。現在の電力は {$power}%、炉心温度は {$temp}°C です。

+ 冷却ポンプを起動（安定運転）
  @cost 15m
  @set $power -= 15
  @set $temp -= 1.4
  @set $alarm = false
  冷却液が配管を流れ、メーターの揺れが落ち着きました。
+ 深海ソナーを過負荷走査（大電力消費）
  @cost 30m
  @need $power >= 35 :: 電力が 35% 未満です
  @set $power -= 35
  @set $temp += 2.2
  @set $alarm = true
  前方の海溝を走査し終えると同時に警告灯が点滅しました。
+ 予備バッテリーへ切替（充電）
  @cost 10m
  @set $power += 40
  @set $temp -= 0.4
  @set $alarm = false
  予備セルが接続され、液面が再び上昇します。
`,
    def: { ...INTERACTIVE_COMMON_DEF },
  },
  ko: {
    story: `:: reactor
@set $alarm = false
원자로실이 가동 중입니다. 현재 전력은 {$power}%, 코어 온도는 {$temp}°C입니다.

+ 냉각 펌프 가동 (안정 운항)
  @cost 15m
  @set $power -= 15
  @set $temp -= 1.4
  @set $alarm = false
  냉각수가 배관을 따라 흐르며 계기판 진동이 잦아듭니다.
+ 심해 소나 오버클럭 스캔 (전력 대량 소모)
  @cost 30m
  @need $power >= 35 :: 전력이 35% 이상 필요합니다
  @set $power -= 35
  @set $temp += 2.2
  @set $alarm = true
  소나가 해구를 훑고 지나가자 경고등이 깜빡이기 시작합니다.
+ 예비 배터리 전환 (재충전)
  @cost 10m
  @set $power += 40
  @set $temp -= 0.4
  @set $alarm = false
  예비 전지가 연결되며 액체 수위가 다시 차오릅니다.
`,
    def: { ...INTERACTIVE_COMMON_DEF },
  },
};
