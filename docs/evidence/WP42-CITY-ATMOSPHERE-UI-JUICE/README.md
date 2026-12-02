# WP-42 主城活城氛圍層 ＋ UI 飛金／數字滾動／品階掃光

兩個獨立開關：`cityAtmosphereVfx`（主城氛圍）、`uiJuiceVfx`（UI 汁水）。任一關閉即整層卸載、停 rAF、清隊列，`public/art/v3/**` 與 `data/*.json` 零改動。

## 交付範圍

| 項 | 落點 | 說明 |
| --- | --- | --- |
| 活城氛圍 | `src/vfx/cityAtmosphere.ts`＋`CityAtmosphereCanvas.tsx` | `pointer-events:none` 透明 Canvas 疊在 17 區世界層之上（z 30）：3 片雲影、4 縷工坊煙、3 圈池水反光、14 片桃花瓣、按本機小時的晨／午／暮／夜色溫 |
| 卸載保證 | `subscribeVfxFlags` | 關閉即 `return null`（Canvas 移除）＋`cancelAnimationFrame`，零 CPU 殘留 |
| 飛金飛糧 | `src/vfx/juice.ts`＋`JuiceLayer.tsx` | 收城稅／領俸祿／一鍵全收：3 粒錯開金幣沿二次貝茲（抬升 90–118px）飛入 `res_coin`／`res_food`，到欄後 `+N` 由 0 滾到實額（easeOutCubic 700ms），欄目 `scale 1→1.07→1` 彈跳並自動還原 |
| 品階掃光 | `src/vfx/SheenSweep.tsx` | 金／暗金武將頭像（`Portrait`）與行囊高階裝備列加 115° 斜向流動金光；keyframes 只注入一次，紅／白品階不掛 |
| 觸發點 | `CityScreen` | `collectHouseTax`、`claimDailySalary`、`collectEverything` 按實際入帳逐資源噴發 |

## 紅線遵守

- `src/ui/city/**` 只新增 import 與 `position: relative`／`data-*`，零 `rgba(`、零 `opacity`、零新 hex；所有顏色都在 `src/vfx/**` 以 `rgb()/rgba()` 字串繪製。
- `city→combat` imports 仍 0（只新增 `city→vfx`）。

## 驗收證據

- 七閘全綠：`tsc -b --force` / `vitest run` **88 files、923 passed** / `city-check` 0 overlap / `ui-check` 6 行 PASS（sourceIssues 0、combat-live PASS）/ `v3-check` 17 zones 0 overlap / `build` 1.28s / `no-syslog` 15 js 0 hits。
- 新增單測 `tests/wp42-city-atmosphere-juice.test.ts` 17 條：錨點歸一、雲影確定性與左移、煙／波紋／花瓣數值上下限、四段色溫、1512×840 contain 比例與居中、無 `Math.random`、貝茲端點與弧高、數字滾動端點與單調、彈跳曲線、時序常數、金／暗金判定與漸變、資源 id、兩開關關閉後閘門 false、氛圍層 `return null`＋`cancelAnimationFrame` 源碼斷言、飛金層卸載清隊列與還原 transform。

## 已知限制

- vm 無 playwright，氛圍與飛金只能以純函數數值＋源碼審查驗收，未做實機錄屏。
- 飛金層用 `position: fixed` 全屏 Canvas，故捲動中的面板內收款會以觸發瞬間的螢幕座標為起點。
- 裝備掃光只掛在行囊列表列（`EquipPanel` 未使用裝備圖框元件），如要掛到揹包格圖示需另開小包。
