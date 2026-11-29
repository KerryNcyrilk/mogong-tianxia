# WP-21B 關卡分級掉寶＋30 件五階裝備＋行囊穿戴／分解

**來源**：Gemini `TASK-WP21B-CODE-NOW`（2026-11-29 21:58），美術底沿用 WP-24 已交付的 B2 52 檔。
**原則**：紅線零改動（`data/units.json`、`data/stages.json`、`data/cityLayoutV3.json`、`public/art/v3/**`、`public/art/ui/**`）；`src/art/manifest.ts` 舊 slot 零改動；零 `console.log`。

## 新增檔案

| 檔案 | 內容 |
| --- | --- |
| `src/config/equipment30.ts` | E01–E30 裝備定義：四格（武器／護甲／兵書／坐騎）、五階（白 8／綠 8／紅 6／金 5／暗金 3）、六維加成、可掉落關卡與古塔起始層、分解回收（碎片 0／1／3／8／20）、特殊效果標籤 |
| `src/engine/lootTable.ts` | 權重 `55% / 28% / 12% / 4.2% / 0.8`（按可用池歸一化）、一般掉率 0.65、Boss 必掉 1.0、20 場保底、種子 PRNG（mulberry32）、行囊／穿戴／卸下／一鍵分解、舊存檔 `ensureLoot()` 遷移、`?dev=1&dropRateMult=1–10` |
| `tests/wp21b-loot.test.ts` | 14 條：30 件完整性、圖標落盤與 slot 對位、10,000 次蒙地卡羅（誤差 <2.5pp）、種子可重現、Boss 必掉、20 場保底與歸零、同部位換裝、六維匯入、卸下、一鍵分解保護、舊存檔遷移 |

## 改動檔案

| 檔案 | 改動 |
| --- | --- |
| `src/general/types.ts` | `RosterState` 加 `loot`（items／pity／counter／seq）與 `gear`（武將 id → 四格 eid）；新增 `LootItem`／`LootBag`／`GearRow` |
| `src/general/engine.ts` | `createRoster` 補空行囊與空四格；`deserialize` 尾段 `ensureLoot()` 自動遷移；`battleGeneral` 把四格加成傳入六維 |
| `src/config/generals2009.ts` | `stats2009`／`general2009Of` 加選填 `gear` 加成（舊調用行為不變） |
| `src/ui/expedition/ExpeditionView.tsx` | 勝場結算 roll 掉寶並寫入存檔；結算面板新增「本場掉落（保底 X/20）」，掉落格用 B2 圖標＋五階框疊加 |
| `src/ui/city/GeneralPanel.tsx` | 新增「行囊」頁：四格現裝（卸下）、行囊列表（穿戴／分解回收預覽）、一鍵分解白／綠、保底進度；`general_six` 改為帶裝備六維 |
| `src/ui/city/CityScreen.tsx` | 接 `onWear`／`onTakeOff`／`onSalvage`；分解回收入庫刀幣、生鐵、精鐵碎片 |

## 保底口徑

`pity` ＝ 連續未出金以上的場數，每勝場 +1；抽到金／暗金即歸零。
當 `pity + 1 >= 20`（即第 20 場）→ 強制在「金以上」池抽一件並歸零；若該關未解鎖金階（例如 S1 只有白綠），保底落該關**最高可用階**。

## 驗證

```
npx tsc -b                              # ✓
npx vitest run                          # ✓ 37 files / 353 passed
node scripts/city-check.mjs             # ✓ overlap 0
node scripts/ui-check.mjs               # ✓ 5 項 PASS（行囊頁不含 rgba／opacity／非白名單色）
node scripts/v3-check.mjs               # ✓ 16 zones / 2496×1440
npm run build                           # ✓ ~985ms
node scripts/check-no-syslog.mjs dist   # ✓ 15 js / 0 hits
```

## Kerry 線上手測（5 步）

1. 出征 S1 打贏一場 → 結算面板應見「本場掉落（保底 X / 20）」，有貨時顯示帶框圖標。
2. 武將面板 →「行囊」頁：見到掉落件、四格現裝、保底進度。
3. 點行囊一件的「穿戴」→ 該件上到當前武將，同部位舊件自動回行囊。
4. 武將面板的六維數字（攻／防／智／精／速／統）應即時上升；再出征，戰場數值一併生效。
5. 按「一鍵分解白／綠」→ 行囊白綠清空，刀幣／生鐵／碎片入庫；已穿戴與紅以上不受影響。
