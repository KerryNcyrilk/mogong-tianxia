# WP-20c：戰場精神力／主動技能結算／統帥 ×16／控制台六維注入

- main 基線：`49060855`（WP-20b）
- 分支：`cursor/wp20c-combat-skills`
- 七閘（本地）：`npx tsc -b`／`npx vitest run`（28 files／268 passed）／`city-check`／`ui-check`／`v3-check`（16 zones 2496×1440）／`npm run build`／`no-syslog PASS (15 js)`

## 交付
1. **統帥 ×16 唯一準則**：`src/config/generals2009.ts` 加 `CMD_SCALE=16`；每 4 統＝240 步／80 騎／80 學／40 獸，Lv.1 統 8 → 步兵 480、合計 2,240。`statsOf.troopCap`、`setFormation`、校場 `assignTroops`、左欄 7 行全部讀同一換算；舊 `lead{capBase,capPer}` 只留顯示。
2. **12×8 戰場**：出戰武將頭像／品階色框／系別／六維／精神力條；主動技能真結算並扣精神（奮迅 1.6×、鐵壁 def×1.5 兩回合、陷陣衝鋒 2 格＋1.3×＋擊退、火攻 3×3 智力×1.4、疑兵混亂 2 回合、連環 3 目標 0.7×＋降防 20%）；被動戰魂光環全軍攻 +8%／每回合回 2 精神、墨家謀略精神上限 +15%／計策 +10%；神速參與出手排序（兵種速×4＋神速÷2）。
3. **戰後回寫**：精神力寫回 `RosterState.spirit`（ExpeditionView 結算前 patch）。
4. **控制台注入**：`DevOverrideBag.general`（tier／atk／def／int／spi／spd／cmd／spirit），DevSandbox 新「武將六維注入」面板；只改出征 copy，不動 `data/generals.json`。
5. **卡死修正**：混亂單位計入「本輪完成」，加 `settleSides` 自動轉邊，全員混亂亦唔會停死。

## 測試
- `tests/wp20c-skills.test.ts` 6 條：×16 換算、火攻扣精神＋範圍真傷＋冷卻＋damageLog、精神不足 no-mp、疑兵混亂與轉邊、神速出手序、控制台注入。
- 舊測試按新規格調整（b6 帶兵 2240、b7 出征技能改 2009 表、統帥逐兵種上限 480）並全綠。
