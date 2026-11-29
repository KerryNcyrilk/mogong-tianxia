# WP-12 證據：WIRE-CALIBRATOR-POLYGON-TO-WORLD

真瀏覽器（Chromium headless，1512×982，`?dev=1`，本地 preview 4190）逐步紀錄：

1. `1-drawn-new-forest.png` — 校準分頁 → 手繪 → 工具列下拉先選 `森林`（先前失敗原因：預設選區係 `gov`，手繪結果誤寫入 `gov`）→ 於 art 座標 (680,560)-(940,770) 點 4 下 → 完成寫入，提示「已寫入 森林 4 點」。
2. `2-hover-new.png` — 滑到新位置 (810,660)，`#v3-hover-clip` 提亮裁切緊貼新四邊形。
3. `3-click-new.png` — 點新位置出 toast「森林 Lv.1 產出：木材 +40／時（MOCK_示範）」。
4. `4-reload-new.png` — reload 後新位置仍可開彈窗（localStorage 生效）。
5. `5-restored-old.png` — 校準分頁「還原全部」→ reload → 點舊位置 (348,314) 恢復出 toast。

自動斷言（console 監聽、elementFromPoint、`polygon[data-zone-id=forest]` points）：

| 步驟 | 預期 | 實測 |
|---|---|---|
| 改前點舊位 | toast 森林 | 森林 +40／時 ✓ |
| 改後點舊位 | 無反應 | 空 ✓ |
| 改後點新位 | toast 森林 | 森林 +40／時 ✓ |
| reload 新位 | toast 森林 | 森林 +40／時 ✓ |
| reload 舊位 | 無反應 | 空 ✓ |
| 還原後舊位 | toast 森林 | 森林 +40／時 ✓ |

六閘（cwd=repo 根）：vitest 19 files／190 passed、city-check PASS、ui-check 全 PASS、v3-check PASS（15 zones）、build ✓、check-no-syslog PASS（15 js、0 hits）。0 個 4xx、0 個 console error。
