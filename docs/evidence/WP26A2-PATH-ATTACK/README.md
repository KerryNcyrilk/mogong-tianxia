# WP-26A2：移動路徑預覽＋常亮「攻擊」按鈕

## 1. 移動路徑預覽
- `src/combat/board.ts` 新增 `pathTo(state, unitId, to)`：以 `reachable` 同一障礙規則（敵我單位皆阻擋）重建 BFS 最短路，回傳起點→終點的逐格座標；原地／不可達回 `null`。
- `src/ui/BattleCanvas.tsx`：
  - 新增 props `previewPath`／`onCellHover`／`attackHint`；
  - 12×8 格層每格加 `onPointerEnter/Leave`，父層據此出／收預覽；
  - 格層上加 `battle_path_preview` SVG（`viewBox 0 0 12 8`、`vector-effect: non-scaling-stroke`），金色虛線折線＋終點白圈，`pointer-events: none` 唔阻點擊。
- `src/ui/BattleView.tsx`：`hoverCell` state＋`previewPath` useMemo（只在 `moveCells` 命中格出線）；移動／攻擊後自動清空。

## 2. 常亮「攻擊」按鈕
- 底部 `battle_action_bar` 左側新增 `battle_btn_attack`（toolbar 另有一枚 `battle_toolbar_attack`，同一 state）。
- 按下開「攻擊模式」：`attackHint=true` → 射程內敵格紅框＋紅底（`rgba(165,52,42,0.30)`），提示「已選攻擊：請點射程內閃紅框的敵軍。」
- 直接點敵軍攻擊不變；點非敵格仍走移動，攻擊模式於 `run()` 後自動關閉。

## 驗證
- `npx tsc -b` 0 error
- `npx vitest run` 46 files／443 passed（新增 `tests/wp26a2-path-attack.test.ts` 7 條：直線路徑、敵格阻擋、原地／超步、L 形繞路、畫布／按鈕接線）
- city-check 31 區 0 overlap｜ui-check 6 項｜v3-check 16 區｜build 1.06s｜no-syslog 0 hits
