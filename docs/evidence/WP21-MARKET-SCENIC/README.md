# WP-21 動態市集 2:1 ＋ 30 條古風行情 ＋ 三大景觀玩法

任務單：`queue/20261129-1743-from-gemini-TASK-WP21-MARKET-SCENIC.md`
分支：`cursor/wp21-market-scenic`（基於 `main@f4ae53e5`）

## 一、市集動態 2:1（#5）

| 項目 | 實作 |
|---|---|
| 基準匯率 | 2:1（`MARKET_BASE_RATE`）；未上榜資源照此再減折耗 |
| 行情庫 | **30 條**，糧／木／鐵／石／刀幣各 6 條（3 賤 3 貴），倍率 1.55–2.45 |
| 輪換 | 每 15 分鐘（`marketTick`）出 1–2 條，同資源不重複，決定性可回放 |
| 折耗 | 市集每級 −2.5%，Lv.15 封頂 65%（`discountFactor`） |
| 有效匯率 | 行情倍率 × 折耗，取 2 位；Lv.1 遇「關中豐登」＝1.55，Lv.15 ＝1.01 |
| 兌換 | 付出來源資源，得 `floor(付出 / 有效匯率)` 目標；最低 10 單位 |
| 聲望 | 每筆 `2 + floor(付出/1000)`，封頂 6（`addPrestige`） |

30 條行情（`src/config/market.ts`）：

- 糧：關中豐登 1.55↓、魏國開倉 1.65↓、江南漕運 1.75↓、北疆旱蝗 2.25↑、大軍糧道 2.35↑、寒霜早臨 2.45↑
- 木：巴蜀浮木 1.55↓、墨門節用 1.80↓、隴西堆木 1.70↓、趕造攻城車 2.20↑、連營紮寨 2.35↑、山陵大木 2.45↑
- 鐵：韓地新爐 1.60↓、宛城鐵市 1.70↓、舊器回爐 1.85↓、甲兵急徵 2.25↑、邯鄲缺鐵 2.35↑、秦楚交兵 2.45↑
- 石：太行開山 1.55↓、渭水採石 1.70↓、殘垣取石 1.80↓、諸侯築關 2.20↑、宮室大興 2.35↑、諸侯會盟 2.45↑
- 刀幣：市中錢賤 1.60↓、齊刀鑄新 1.75↓、楚金入境 1.80↓、秦錢緊缺 2.25↑、歲末清帳 2.35↑、軍中犒賞 2.45↑

UI：點「市集」zone（其 action 仍係 `MOCK_升級:market`，**紅線 JSON 未改**）→ 市集面板（`market_panel`）：
行情快報（綠↓／紅↑）、付出來源＋收到目標＋對調、100/500/1000/5000/全部快捷、
`market_rate` 即時顯示匯率／可得量／聲望、`market_confirm` 兌換。
官府未到 Lv.2 時交易鈕停用並提示「需官府 Lv.2 解鎖市集」（仍可預覽行情）。

## 二、三大景觀（#6）

### 池塘（水韻聚福）
- 被動：農田糧產 +2.5%/級（Lv.1 為基線，Lv.15 +35%），已接入 `tick()` 產出與左欄 `/時` 顯示。
- 每日垂釣 1 次（`mogong.pond.v1` 記日），五檔獎池：

| 檔 | 權重 | 內容（按池塘 Lv 縮放） |
|---|---|---|
| 錦鯉躍水 | 15% | 玉 +(5+Lv)、聲望 +25 |
| 沉箱古錢 | 30% | 刀幣 +(600+Lv×200) |
| 浮木良材 | 25% | 木 +(300+Lv×120)、糧 +(300+Lv×120) |
| 墨家殘簡 | 20% | 在建工程即時縮短 180 秒（無在建則提示暫無處施） |
| 靜心清泉 | 10% | 全員精神力回滿、聲望 +15 |

### 亭院（名士雅集）
- 被動：校場修煉經驗 +4%/級（Lv.1 基線，Lv.15 ×1.56），已接入 `trainCollect`（與校場加成相乘）。
- 每 6 小時 1 次名士來訪，六篇奇遇各二選一（`PAVILION_EVENTS`）：
墨者論劍（論劍 exp120／聲望30 ↔ 登壇 exp80／士氣6）、
遊方匠師（修械 鐵300 石200 ↔ 授藝 營造 −240 秒）、
縱橫策士（合縱 聲望55 ↔ 連橫 刀幣1500）、
隱世醫者（調理 全員精神+40 ↔ 備藥 糧800 聲望25）、
雲遊樂師（雅樂 士氣10 聲望30 ↔ 擂鼓 exp150）、
散財豪商（捐資 刀幣2500 ↔ 贈糧 糧1200 木600）。

### 寶塔（墨家鎮城塔）
- 被動全軍光環：暴擊 +0.8%/級、防禦 +1.5%/級（Lv.15 ＝ +12%／+22.5%）。
- 出征（`ExpeditionView`）與登塔都經 `buildSquads(..., towerAura)`：我方 `def × (1+光環)`、`crit` 交棋盤擲骰。
- 暴擊：`critRoll` 用「回合＋攻守 id＋雙方現血」確定性 hash，命中 ×1.5，`BoardLog.crit` 入戰報（顯示「· 暴擊」）。
- 登塔 1–15 層，每層 1 隊敵軍（6 層起 2 隊、11 層起 3 隊），用現有校場三格**真打**（headless `createBoard`＋`autoTurn`，上限 80 回合）。
- 首通聲望 60（1 層）→ 600（15 層）線性，另送玉／鐵；試煉用幻影兵制，**敗陣不損真實兵馬**；重複通關只給少量鐵玉、無聲望。

## 三、dev 測試鈕（`?dev=1`）

- `market_refresh`：立即重擲行情（推進 `mogong.market.v1` nonce，同格可重擲，不改系統時鐘）
- `pond_reset`：重置今日垂釣
- `pavilion_force`：跳過 6 小時冷卻，強制觸發一次名士來訪
- 寶塔：樓層下拉可任選 1–15 層（仍受「已通+1」上限）

## 四、閘門（本地七閘全綠）

```
tsc -b                     PASS
vitest run                 30 files / 286 passed（新增 18 條 wp21）
city-check                 PASS（31 區，overlap 0，drill-clear PASS）
ui-check                   8 項全 PASS（delivery/areas/style/scale/safe/camera/typography/combat-live）
v3-check                   PASS（16 zones, 2496×1440, overlaps 0, art ok）
npm run build              ✓（chunk >500kB 只 warning）
check-no-syslog dist       PASS（15 js，0 hits）
```

新增測試 `tests/wp21-market-scenic.test.ts`（18 條）：
30 條行情分類與漲跌、折耗與封頂、有效匯率（含 Lv.15 = 1.01／基準 1.3）、
輪換穩定性與同資源去重、兌換取整與聲望上限、
垂釣五檔邊界與等級縮放、每日一次、清泉回滿精神、殘簡縮短工程、
六篇奇遇選項與聲望區間、修煉加成、6 小時冷卻與強制觸發、豪商贈糧入賬、
塔 15 層敵人編制與聲望曲線、光環數值、真打首通＋重複＋解鎖＋空編、
crit＝1 必暴且 log 帶 `crit`。

## 五、紅線與範圍

- 零改：`data/units.json`、`data/stages.json`、`data/cityLayout.json`、`data/cityLayoutV3.json`（市集 action 仍係 `MOCK_升級:market`，改在 UI 層攔截）、`data/cityHotspots.json`、`public/art/v3/**`、`public/art/ui/**`。
- `src/ui/city/**` 未寫 `rgba(`／`opacity`／非白名單 hex（ui-check style 項 PASS）。
- 新玩法全部可回溯到 `src/config/market.ts` / `src/config/scenic.ts` 純函數；狀態寫入獨立 localStorage key（`mogong.pond.v1`／`mogong.pavilion.v1`／`mogong.tower.v1`／`mogong.market.v1`）。

## 六、已知缺口

- 雲主機無 playwright，本包**無實機截圖**，只有七閘與 headless 真打證據。
- 酒館「4 小時免費刷新／花刀幣即刷」仍係 WP-20b 已知打折項，未在本包處理。
