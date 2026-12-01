# WP-36B（一）七兵種戰棋特色與移動／射程重平衡

派單：`20261201-2305-from-gemini-TASK-WP36B-V12-POLISH.md` 第 6 項，含 `[REDLINE-APPROVED]`。
本包只做兵種數值與特性（第 6 項），UI 精修五項另開 `WP-36B（二）UI-POLISH`。

## 一、數值落地位置（三處同源）

| 檔 | 作用 |
| --- | --- |
| `data/boardMove.json` | 手動棋盤移動力（`MOVE_BY_TYPE` 唯一真表） |
| `src/sandbox/scenario.ts` `SANDBOX_UNITS` | 出征建隊的射程／移動（`buildSquads` 取此行） |
| `data/units.json` `range` | v4.0 兵種表（紅線檔，已授權） |

| 兵種 | 移動 | 射程 | 落地值 |
| --- | --- | --- | --- |
| 刀兵 | 3 | 1 | move 3／range 1 |
| 戟兵 | 3 | 1–2 | move 3／range 2（曼哈頓制無最小射程，1 格亦可刺） |
| 弓兵 | 2 | 4–5 | move 2／range 5（取上限；怕貼身） |
| 盾兵 | 2 | 1 | move 2／range 1 |
| 騎兵 | 5 | 1 | move 5／range 1 |
| 學者 | 2 | 3 | move 2／range 3 |
| 機關神獸 | 4 | 1–2 | move 4／range 2 |

精銳同步：銳刀 1、長戟衛 2、強弩 5、鐵盾 1、重騎 1。

## 二、特性（新 `src/combat/traits.ts`，接入手動棋盤 attack 分支）

- **戟兵剋騎**：對騎兵額外 `+35%`，乘在既有克制環（1.25）之上，不動 `counters` 12 對，避免破壞 `counter.ts` 的倍率白名單檢查。
- **戟兵隔格刺**：距離 ≥2 標記 `noRetaliation`（手動棋盤現時無反擊系統，旗標供戰報引擎用）。
- **騎兵衝鋒**：以射程 1 為基準，每多 1 格 `+6%`（5 格 +24%）。
- **盾兵擋遠程**：攻擊方射程 >1 或實際距離 >1，所受傷害 `−25%`。
- **學者穿甲**：普攻結算時敵方物理防禦視為 0。
- **神獸**：不受兵種克制（counters 表本無神獸對，`ignoresCounter` 再兜一層）；兵力上限鎖 20（`BEAST_CAP`）。
- `UNIT_TRAIT_CARDS` 七條為 UI／信件共用真話。

## 三、測試

`tests/wp36b-units.test.ts`（11 條）：移動力七兵種與沙盤同源、射程七兵種與 units.json 同源、戟剋騎 1.35、騎兵衝鋒 1／3／5 格、盾減遠傷與貼身不減、學者穿甲、戟隔格無反擊、神獸免克制與上限 20、特性卡七條齊全。

`tests/units-table.test.ts` 依 `[REDLINE-APPROVED]` 更新三處射程期望（弓 4→5、騎 2→1、重騎 2→1）。

## 四、七閘

| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | 過 |
| `npx vitest run` | 70 files／686 passed |
| `node scripts/city-check.mjs` | 全 PASS |
| `node scripts/ui-check.mjs` | 7 行 PASS |
| `node scripts/v3-check.mjs` | 16 zones 2496×1440，overlaps 0 |
| `npm run build` | ✓ 641ms |
| `node scripts/check-no-syslog.mjs dist` | 15 js／0 hits |

## 五、備註與風險

- 弓兵射程由 4 提到 5，配合移動力由 2 不變，實戰壓制力明顯上升；若 Kerry 覺得過強，只需改 `SANDBOX_UNITS.bow.range` 一處回 4（`data/units.json` 同步）。
- 戟兵「1–2」在曼哈頓制等同 range 2，無法表達「貼不到身」；如要真最小射程需另開派單加 `minRange` 欄與棋盤判定。
- 手動棋盤無反擊系統，故「不受近戰反擊」暫不影響實戰結算，僅留旗標；若要實裝反擊，屬新機制，需 Gemini 拍板。
