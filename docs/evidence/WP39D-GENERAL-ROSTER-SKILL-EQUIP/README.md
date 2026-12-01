# WP-39D 武將三頁分流：名冊／技能／裝備 ＋ 物品箱 vs 寶庫

承接 WP-39C。把「收藏武將／換將出戰／查技／穿裝」四條動線拆乾淨，並把「物品箱（行囊）」與「寶庫」徹底分家。

## 一、解除招募上限 ＋《麾下武將列表》

| 項目 | 內容 |
| --- | --- |
| 招募 | `TavernPanel` 的招募鈕移除 `room.room <= 0` 阻擋（`tavern_hire_{id}` 常開）；`recruit()` 本身只擋重複與資源不足，故名冊可持續收滿 75 名將 |
| 出戰位 | `src/general/lineup.ts`：`lineupLimit(prestige)` → 0／200／800／2000 對應 1／2／3／4 格；名冊順序即出戰位（零新存檔欄位，舊檔相容） |
| 換將 | `assignToSlot(state, id, slotIndex, prestige)`：把該將移到指定出戰位（原位武將順移）；未解鎖位回 `locked-slot`、同位回 `same-slot` |
| 換下 | `benchFromSlot(state, slotIndex)`：先 `recallGeneral()` 把該將全數殘兵退回兵營池（`troops[unit] += count`，formation 格清空），再把該將移到名冊末尾；最後一人回 `last-general` |
| 解僱 | 沿用 `dismiss()`；`isProtectedGeneral("g_mozi")` 開局墨翟受保護 |
| 面板 | `src/ui/city/RosterPanel.tsx`：`roster_panel` / `roster_lineup` / `roster_slot_{0..3}` / `roster_bench_{i}` / `roster_filter_{all|darkgold|gold|red|white}` / `roster_list` / `roster_row_{id}` / `roster_assign_{id}` / `roster_dismiss_{id}` |
| 入口 | 左下角 `left_btn_roster`「麾下」；酒館 `tavern_to_roster`；技能頁 `skill_to_roster` |

## 二、《武將技能》獨立面板

- `src/ui/city/SkillPanel.tsx`：`skill_panel` / `skill_header` / `skill_picker` / `skill_pick_{id}` / `skill_portrait` / `skill_tier` / `skill_six` / `skill_list` / `skill_row_{skillId}`。
- 內容：立繪、品階、系別、國別、六維（攻防智精速統）、主動／被動標示、耗神／冷卻／射程、技能描述、實戰效果。
- 暗金名將首位技能標「專屬特技」（`darkGoldSkillOf` 已由 `skillsFor` 置首）。
- 新增 `SKILL_EFFECT_TEXT`（`src/config/generals2009.ts`）把 10 個 effect 代號譯成書面語實戰說明。
- 左下角「技能」不再跳名冊或典籍，三個 `MOCK_技能` 入口一律 `setSkillOpen(true)`。

## 三、《武將裝備》穿戴頁 ＋ 物品箱／寶庫分家

- `src/ui/city/EquipPanel.tsx`：`equip_panel` / `equip_picker` / `equip_left`（立繪＋四槽 `equip_slot_{weapon|armor|book|mount}`＋`equip_takeoff_{slot}`＋`equip_bonus` 六維總加成）／`equip_right`（行囊裝備 `equip_item_{uid}`、對比 `equip_cmp_{uid}`、`equip_wear_{uid}`、`equip_salvage_{uid}`）／`equip_go_forge`。
- 對比：與現有同槽裝備逐項算 Δ（正負以金／灰字呈現，不出現狀態色以外色值）。
- 單件分解：`src/engine/lootTable.ts` 新增 `salvageItem(state, uid)`——只分解行囊內、未被任何武將穿戴的同款；回 `coin / iron / shard`，由主城入帳。
- 「前往工坊強化」為次按鈕，才跳 `ForgePanel`；左下角「裝備」不再直接踢去工坊。
- 分家：`TreasuryPanel` 標題改「寶庫（消耗品）」，說明「武將裝備在『武將裝備』頁物品箱」；`EquipPanel` 明示「物品箱（行囊）……消耗品在左上角『寶庫』」。

## 四、基線調整（行為變更所致，非放水）

- `tests/wp29-bottomleft-panel.test.ts`：`leftGenerals` 由 `roster.generals.slice(0,4)` 改為 `Array.from({length:4})`（支援空位／聲望未解鎖），斷言同步。
- `tests/wp37b-hud-economy-stable.test.ts`：酒館仍保留 `byPrestige` 顯示（`hireRoom` 只用於顯示聲望上限，不再攔截招募）。

## 五、新增測試

`tests/wp39d-roster-skill-equip.test.ts`（12 條）：聲望 1–4 格邊界、招募超 4 人入名冊、換將交換不吞人、未解鎖／同位拒絕、換下殘兵 200 全數回池、最後一人／墨翟保護、單件分解回收與已穿戴拒絕、三面板與三入口接線、招募鈕不再受 room 阻擋、寶庫與物品箱文案分家、新面板零 rgba／opacity。

## 六、閘門結果

- `npx tsc -b --force`：PASS
- `npx vitest run`：**80 files / 816 passed**
- `node scripts/city-check.mjs`：PASS（4 段 PASS）
- `node scripts/ui-check.mjs`：areas 4（276+391+455+158=1280）、style alpha 1.00、scale 692、safe、camera、typography、combat-live 全 PASS
- `node scripts/v3-check.mjs`：PASS（17 zones）
- `npm run build`：PASS
- `node scripts/check-no-syslog.mjs dist`：PASS（0 hits）
