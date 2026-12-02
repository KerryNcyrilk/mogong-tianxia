# WP-43 實機試玩四項回報（2026-12-02 夜）

來源：Kerry 於 2560×1440 桌面實機截圖（`?dev=1`），四條口述問題。
本包只修四項，未動美術與數值表。

## ① 戰鬥倒數後入唔到畫面

**根因**：`InvasionCurtain` 的 effect 依賴 `[totalMs, onDone]`，而 `ExpeditionView` 的
`onDone={() => setCurtain(false)}` 每次父層重繪都是新函數；主城有 250ms `setNow` 心跳，
於是黑幕每 250ms 被 clearTimeout／重開，`startedAt` 亦一併歸零 → 1000ms 永遠到不了，
畫面卡在「整軍出征」黑幕，棋盤即使已預載都被蓋住。

**修法**：`onDone` 改由 `doneRef` 承載，effect 只依賴 `totalMs`；另加整層可點擊跳過
（`pointerEvents: auto` + `onClick` 直接收幕），任何時鐘異常都不會再卡死入場。

## ② 徵兵只能單一徵

**根因**：WP-37B 的七兵種建築鎖（戟 2／弓 3／盾 4／騎 5＋馬廄 3／學 6＋書院 3／獸 10＋工坊 6），
開局（徵兵營 Lv.1）只有刀兵一行可落單，其餘全部「鎖：…」，觀感即「只能單一徵」。

**修法**：`UNIT_UNLOCK` 七兵種全部改 `barrack: 1`（即無建築鎖），只要有資源、未達兵種獨立上限
即可逐行落單；`unitUnlockState` 介面與鎖頭路徑保留，日後要恢復門檻只改該表。
徵兵面板文案改為「七兵種全開 · 各自獨立上限」。

## ③ 對話欄拉高後左邊 HUD 不對齊

**根因**：底欄（WP-39A）由 70 拉高到 160 後，左 HUD 的兵力區仍按舊節奏排在武將卡右欄內，
其頂線與聊天欄頂線各自浮動，兩條水平線對不上。

**修法**：新增純函數 `troopBandTopOf(barH, scale)`（= 720 − barH/scale，夾 360–640），
主城把換算值傳入 `LeftPanel`；兵力牌匾＋2×4 網格搬出武將卡，獨立成
`left_troop_panel` 絕對定位帶，`top = troopBandTop`、`height = 720 − troopBandTop`，
頂邊一條金色細線做接縫——聊天欄幾高，兵力帶就由同一水平線開始。

## ④ 底圖左右留邊未填滿

**根因**：v3 底圖 2496×1440（1.733）在 16:9 視窗走 contain，左右各留帶；
原本只以垂直漸變色墊底，觀感就是兩條未填滿的邊。

**修法**：世界層最底加 `v3_world_bleed`——同一張底圖 `cover` ＋ `blur(22px)` ＋
`brightness(0.78)` ＋ `scale(1.12)`，左右（及上下）留帶由畫面自身的延續色補滿，
前方 contain 構圖完全不裁，`shrine`（x 8–98）等邊緣熱區照舊完整。

## 閘門

`tsc -b --force` PASS｜vitest **89 files / 934 passed**（+11）｜city-check 0 overlap｜
ui-check 源碼色規 0 問題＋全行 PASS｜v3-check 17 zones 0 overlap｜build 1.18s｜no-syslog 0。

## 已知限制

雲主機無瀏覽器，四項只以純函數數值＋源碼斷言驗收，未做實機逐幀截圖；黑幕入場與
底圖補邊的實際觀感需 Kerry 再開一次確認。
