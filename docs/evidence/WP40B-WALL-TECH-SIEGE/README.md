# WP-40B 科技「墨守城垣」減傷接入北門烽火守城結算

WP-28C 的北門烽火只用城牆等級 `wallReduction(gate_n)` 算守城戰力，書院科技 `wall`（墨守城垣，+2%/級）的 `aggregateTech().wallReduce` 一直沒被讀，屬「面板有寫、實戰不生效」。

## 改動

`src/ui/city/CityScreen.tsx` 兩處（自動迎擊與卷宗面板顯示）由

```tsx
defendPower(troops, level, wallReduction(level))
```

改為

```tsx
defendPower(troops, level, wallReduction(level) + aggregateTech(tech).wallReduce)
```

`defendPower` 的 `reduce` 本就是「比例相加後乘 (1+reduce)」，兩來源同口徑直接相加即可，不改函數簽名。

## 數值

| 情況 | 減傷 | 戰力（兵力 1000、牆 Lv.4） |
| --- | --- | --- |
| 無科技 | 10% | 2,024 |
| 科技 3 級 | 16% | 2,134 |
| 科技 5 級（滿） | 20% | 2,208 |
| 牆 Lv.20（上限 50%）＋科技滿 | 60% | — |

科技單項受 `TECH_MAX_LEVEL = 5` 封頂（= 10%）；`aggregateTech` 內 `Math.min(0.20, …)` 屬預留上限，目前遊戲內到不了。

## 閘門

`tsc -b --force` PASS；`vitest` **82 files／828 passed**（+5 條）；city-check PASS；ui-check 6 行 PASS；v3-check 17 zones PASS；build 1.20s；no-syslog 0 hits。紅線零改動。

## 備註

典籍光環（`academy` 加成）仍未計入守城結算，待另包處理——典籍目前只有科技樹與書院等級，無獨立「光環」數值可讀。
