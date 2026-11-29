# WP-26B-GAME-FEEL：戰鬥打擊感六大機制

## 1. Hit Stop（頓幀）
`vfx.hitStopActive(events, now)`：最近一次 hit／crit／skill 事件起 45ms（暴擊 85ms）內回 true；`BattleCanvas` ticker 開頭即 return，全畫面凝住，打擊有重量。

## 2. Screen Shake（棋盤容器微震）
`BattleView` 監聽新 vfx 事件（以 `event.id` 去重），命中即對棋盤外層 `boardWrapRef` 呼叫 `element.animate`：普攻 ±3px／暴擊 ±6px，260ms `ease-out` 衰減歸零（不改邏輯座標）。

## 3. Knockback（純視覺擊退）
`vfx.knockOffset(event, now)`：受擊方 260ms 內被推 10px（暴擊 14px）再彈回，我方向左、敵軍向右，附 -0.25 倍向上位移；`BattleCanvas` 以腳底為支點補償 `layer.position`。

## 4. Squash & Stretch
`vfx.squashScale(event, now)`：受擊 220ms 内横向拉闊 9%（暴擊 14%）、纵向壓低，`easeOutBack` 回彈；出擊（`acting` 集合）另加 0.96×／1.06× 拉長，兩者相乘。

## 5. Easing
`vfx.easeOutCubic`／`easeOutBack` 純函數，擊退、壓扁、火花半徑共用。

## 6. Sparks＋打擊音效
- 火花：`VFX_TIMING.sparkCount = 8`，命中／暴擊向 8 方向散開（半徑 4→30px，300ms 淡出，暴擊金黃、普攻米白）。
- 音效：新增 `sfxCrit`（高頻金屬交擊＋第二擊），由 vfx 事件觸發；普攻沿用 `sfxClash`。

## 驗證
- `npx tsc -b` 0 error
- `vitest` 47 files／449 passed（新增 `tests/wp26b-gamefeel.test.ts` 6 條；舊 `wp26b-battle-vfx` 一條斷言同步 `layer.position.set`）
- city-check 31 區 0 overlap｜ui-check 6 項｜v3-check 16 區｜build 1.12s｜no-syslog 0 hits
