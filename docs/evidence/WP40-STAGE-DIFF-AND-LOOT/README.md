# WP-40 戰棋關卡差異化 ＋ 關卡卡片掉落物展示

`data/stages.json`、`data/stagesS45.json`、`data/stagesS610.json` 與 `public/art/v3/**` 零改動；全部增量落在 `src/config/stageModifiers.ts` 與棋盤／選關兩處 UI。

## 一、選關卡片：首通獎勵 ＋ 常駐掉落 ＋ 戰前情報

每張 S1–S10 卡片新增三塊（`data-ui-id` 便於驗收）：

| 區塊 | id | 內容 |
| --- | --- | --- |
| 情報 | `stage_intel_<stage>` | 勝利條件、地形種類、戰場詞綴、推薦克制兵種 |
| 首通 | `stage_first_<stage>` | 未通關「首通：聲望 +N」；已通關「首通已領 · 再戰只計保底 +30 聲望」 |
| 掉落 | `stage_loot_<stage>` | 常駐基礎資源（糧／木／生鐵／玉石）＋ 定點部位（武器／護甲／謀略飾品／套裝／神兵）＋ 裝備名晶片 |
| 裝備 | `stage_drop_<stage>_<eid>` | 品階色標（白／綠／紅／金／暗金），懸停出屬性、部位、掉率檔位 |

- 裝備預覽 `previewGears(stageId)` 直接讀 `poolFor(stageId)`——與 `rollStageDrops` 同一掉落池，按品階由高到低取前三件，**唔會展示實際唔存在於該關的裝備**。
- 懸停 `gearTitle()`：`名稱（品階·部位）` ＋ 六維加成 ＋ 掉率檔位（常見／少見／稀有／史詩／傳說）＋ 本關品階上限。
- 遠征關首通只有聲望（玉石首通屬古塔 scenic 範疇），故卡片唔虛報玉石；玉石以「常駐掉落資源」呈現。
- 品階色只用城市 11 個 STYLE token，`ui-check` style 行照樣 PASS。

## 二、`src/config/stageModifiers.ts`：十關增量設定

```ts
interface StageModifier {
  terrain: TerrainCell[]        // 每關 4–8 格：highground / tower / barricade / river / forest / oil
  affix: StageAffix             // id / label / note / effect / value
  victory: StageVictory         // rout | decapitate(boss) | hold(rounds)
  recommend: string             // 推薦兵種
  dropFocus: { slots, resources }
}
```

| 關 | 地形 | 詞綴 | 勝利條件 |
| --- | --- | --- | --- |
| S1 野村 | 高／林／火／拒 | 無特殊詞綴 | 全殲 |
| S2 山口 | 拒×2／高／林 | 無特殊詞綴 | 全殲 |
| S3 秦營 | 樓／火／林／河 | 無特殊詞綴 | **斬首：秦營神獸 (8,6)** |
| S4 函谷關 | 樓／拒／高／火／林 | 關隘箭雨（首回合敵遠程射程 +1） | 全殲 |
| S5 咸陽宮 | 高×2／樓／火／林／河 | 宮城重兵 | **斬首：王翦親衛 (11,7)** |
| S6 臨淄書院 | 林×2／火／高／樓 | 書院巷戰 | **斬首：田單 (10,1)** |
| S7 垂沙水寨 | 河×3／林／高／拒 | 泥濘水澤（騎兵移動 -1） | 全殲 |
| S8 閼與奇襲 | 高×2／拒／林／火 | 狹道伏兵（第 2 回合敵增援一小隊） | 全殲（含伏兵） |
| S9 巨鹿堅城 | 拒×2／樓／火／林 | 破釜沉舟（限 12 回合） | 全殲（12 回合內） |
| S10 墨守咸陽 | 高×2／樓／火／林／河 | 王師護盾（親衛未清主將 -30%） | **堅守 6 回合** |

地形／詞綴數值：

- 高地／箭樓：遠程（基礎射程 ≥2）射程 +1、攻擊 ×1.15；
- 拒馬／河道：障礙格，`reachable` 直接跳過，不可進入或穿越；
- 密林：駐守者受擊 ×0.8（普攻與物理技能同一口徑）；
- 火油陣：每回合結算時停駐者失 8% `maxHp`，寫入戰報（`skillId: "火油陣"`）；
- 關隘箭雨：`turn === 1` 且守方遠程，`effectiveRange` +1；
- 開闊平原／泥濘水澤：騎兵 `effectiveMove` ±1（步弓不受限，下限 1）；
- 火牛奇陣：`turn % 3 === 0` 守方傷害 ×1.2；
- 狹道伏兵：第 2 回合於 (10,7)/(9,7)/(10,0)/(9,0) 首個空格生成 20 兵刀兵小隊；
- 破釜沉舟：`turn > 12` 判守方勝（即玩家敗）；
- 王師護盾：主將（(11,5)）在左右親衛（(8,3)／(9,6)）任一存活時受擊 ×0.7。

## 三、棋盤（`src/combat/board.ts`）

- `createBoard(squads, stageId?)`：帶 `stageId` 才啟用新規則；缺省完全等於舊行為（有單測守）。
- 開局把關卡設定的主將格／親衛格解析成單位 id（`bossId`／`guardIds`），避免部隊移動後靠座標誤判。
- `outcomeOf(state)` 抽成純函數（斬首 → 堅守 → 限時 → 全殲），`checkOver` 只負責寫 `over`，方便單測。
- `reachable` 同時食「障礙地形」與「騎兵泥濘減速」；`pathTo` 因共用 BFS 自動一致。
- 傷害鏈：`attackerMul`（高地 +15%／火牛 ×1.2）× `takenMul`（密林 0.8）× `shieldMul`（護盾 0.7），普攻與 `hitDamage` 兩條路徑都接。

## 四、戰場 UI

- `BattleCanvas` 新增 `terrain`：每格半透明底＋同色邊框＋左上角兩字縮寫（高／樓／拒／河／林／火），與地貌圖層分離、不遮部隊。
- 戰場左上常駐戰役橫幅（`battle_objective`）：`勝敗條件：…` ＋ 詞綴說明（`battle_objective_victory`／`battle_objective_affix`）。
- `ExpeditionBoard` / `ManualBoard` 新增 `stageId`，由 `ExpeditionView` 傳入；`#battle` 舊切片不帶 id，行為不變。

## 五、閘門

| 閘 | 結果 |
| --- | --- |
| `npx tsc -b --force` | PASS |
| `npx vitest run` | **85 files／861 passed**（本包新增 20 條） |
| `node scripts/city-check.mjs` | PASS（overlap 0） |
| `node scripts/ui-check.mjs` | 6 行全 PASS（areas／style／scale／safe／camera／typography／combat-live） |
| `node scripts/v3-check.mjs` | PASS（17 zones，0 overlap） |
| `npm run build` | 1.24s |
| `node scripts/check-no-syslog.mjs dist` | PASS（15 js，0 hits） |

紅線：`data/*.json` 零改動、`public/art/v3/**` 零改動、`src/ui/city/**` 零新色值、零 `console.log`、全繁體書面語。

## 六、已知邊界

- 遠程加成只作用於普攻射程；武將技能沿用技能自身 `range`（技能係兵法範圍，非兵種射程）。
- 「開闊平原」詞綴已在引擎實作，但派單指定的十關中暫無關卡採用（留給後續新關卡或平衡調整）。
- 截圖能力：雲主機無 playwright，UI 只做源碼審查＋單測字面斷言，未出實機截圖。
