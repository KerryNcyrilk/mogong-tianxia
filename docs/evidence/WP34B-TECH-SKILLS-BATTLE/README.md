# WP-34B 科技真接線＋十名暗金專屬技＋戰場倍速與即場靜音

## 1. 書院 12 項科技真生效

**資源時產（`src/internal/engine.ts`）**
- 新 `TechYieldMods`／`NEUTRAL_TECH_YIELD`／`techYieldOf(key, tech)`；`tick(state, config, seconds, tech?)` 第 4 參可選，未傳即舊行為（逐資源中性，測試已鎖）。
- 映射：糧食←水利屯田（`farm`）／木材←伐木巧械（`forest`）／生鐵＋石料←鼓風冶礦（`mine`）／刀幣←均輸稅法（`tax`）；水池與士氣乘數維持原序相乘。
- `CityScreen` 在線 tick 與離線結算兩處都改傳 `aggregateTech(rosterRef.current.tech)`。

**統帥帶兵**
- `commandCapByUnit(cmd, techMul = 1)`、`totalCommandCap(cmd, techMul = 1)`；兵法統御 +3%／級直接放大七兵種上限。
- 接線：DrillPanel（校場補兵上限）、GeneralPanel（武將詳情「總帶兵」）、CityScreen（左欄兵力換算）三處均傳 `aggregateTech(tech).command`。

**兵種攻防**
- `buildSquads(..., aura)` 的 `aura` 新增 `tech?: { bowAtk, cavalryAtk, beastAtk, shieldDef }`：
  弓兵攻 ×`bowAtk`、騎兵攻 ×`cavalryAtk`、神獸攻 ×`beastAtk`、盾兵防 ×`shieldDef`；敵方數值不受影響。
- `ExpeditionView` 出征快照時把科技乘數併入 `aura`（與寶塔光環同路徑）。

**顯示**
- `UpgradeDialog` 新增 `upgrade_tech` 行：農田／森林／礦山／石窟／民居／校場・徵兵營・酒館各顯示「科技加成 +X%」。
- 校場 `drill_active_line` 加「統帥 N（科技 +X%）」。

## 2. 十名頂尖暗金專屬主動技

新檔 `src/config/skillsDarkGold.ts`（id／姓名雙口徑查找）＋ `skillsFor()` 先出專屬技再併系別通用技：

| 武將 | 招式 | 效果 |
|---|---|---|
| 墨翟 | 兼愛非攻 | `jianai`：全軍回復 25% 兵力＋自身減傷 1 回合（DefBuff 2），逐兵寫 `BoardLog.heal` → WP-26B 綠字 `+XXX` |
| 白起 | 殺神降臨 | `shashen`：單體 2.8 倍且必定暴擊（log `crit: true`） |
| 李牧 | 堅壁清野 | `tiebi`：防 ×1.5、反擊 +30% |
| 王翦 | 傾國重壓 | `fenxun` power 2.1、距離 2 |
| 廉頗 | 負荊鐵壁 | `tiebi`：防 ×1.5、反擊 +30% |
| 孫臏 | 圍魏救趙 | `yibing`：混亂 2 回合 |
| 吳起 | 魏武卒陣 | `xianzhen`：衝鋒 2 格、1.3 倍＋擊退 |
| 樂毅 | 五國連橫 | `lianhuan`：3 目標降防 |
| 龐涓 | 孤注突襲 | `fenxun` power 2.4、距離 1 |
| 田單 | 火牛破陣 | `huogong`：3×3 智力火傷 |

- `Skill2009` 加 `power?`（倍率）與 `effect` 新增 `jianai`／`shashen`；`board.ts` 施放分支同步（`selfCast` 已納 `jianai`，`fenxun` 讀 `power`）。

## 3. 戰場右上工具列

- `battle_speed_toggle`：`1× ⇄ 2×`，記 `localStorage["mogong.battle.speed"]`；託管節奏 `600/speed`、敵軍代打 `480/speed`，effect 依賴同步加 `speed`。
- `battle_audio_toggle`：即場靜音，`setAudioMuted` 直寫 `mogong.audio.v1`，畫面與 `subscribeAudio` 同步（label「有聲／靜音」）。

## 4. 測試
新增 `tests/wp34-polish-tech-skills.test.ts`（14 條）：資源鍵映射、升科技後五資源同小時增量、無科技與舊行為一致、統帥乘算、十將名稱與專屬技、`skillsFor` 優先序、墨翟真回血（HP 600→850、400→650、DefBuff 2、log heal≥2 條）、白起必暴、倍速節奏與靜音同步、零 console／紅線零引用。

## 5. 七閘
`tsc -b` PASS｜`vitest` **63 files／610 passed**｜`city-check` PASS｜`ui-check` 7 項全 PASS｜`v3-check` 16 區 PASS｜`build` 1.09s｜`no-syslog` 15 js／0 hits。

## 6. 紅線
`data/units.json`、`data/stages.json`、`data/generals.json`、`data/cityLayoutV3.json`、`public/art/v3/**`、`public/art/ui/**` 零改動。

## 7. 未納入本包（誠實標注）
- 城防「墨守城垣」`wallReduce` 已有 `defendPower(..., wallReduce)` 接口，但北門烽火調用鏈未在本包改動（避免同時改 siege 結算風險），下一包接。
- 建築本身產出（農田／森林／礦山）仍由設施等級公式計；科技乘數現作用於 `internal.tick` 的資源流轉，與設施產出在結算上同屬 `tick`，已可疊加。
- 兵種暴擊率、箭塔等未受科技影響（規格只列攻防／守城減傷）。
