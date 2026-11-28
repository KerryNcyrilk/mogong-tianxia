# WP-09 HUD-MODAL-OUTLINE-FIX 證據包

基準 `main@9e3e4f75`，分支 `cursor/hud-modal-outline-fix`。五項修改逐項對應：

| # | 要求 | 做法 | 驗法 |
|---|---|---|---|
| 1 | 底圖拉大後 HUD 偏差 | `cityFrame()` 橫向版改「按高度等比」（scale = vh/720，夾 0.65–1.9）；CityScreen 內層固定用 1280 檔（之前 vh>950 揀 1920＝1.5 檔，落入 276×720 縮放框變 2.25 倍） | `city-1920x1080.png`、`city-1440x900.png`；`tests/wp09-hud-modal.test.ts` 驗 720×scale = vh、leftW+mapW = vw |
| 2 | 手繪熱區 Outline ＋半透明 | `src/dev/v2b/layoutCalibrator.ts` 新增 `setPolygon`／`setStyle`／`layoutV3Json`／localStorage 持久化；`CalibratorView` 加手繪模式：點底圖加點、拖頂點、撤銷、重繪、完成寫入、填充／描邊半透明滑桿、整份 `cityLayoutV3.json` 匯出、還原 | `dev-outline-draw.png`、`dev-outline-committed.png`；測試驗 <3 點拒收、匯出 15 區、透明度夾 0–1 |
| 3 | 彈窗置中＋點空白收起 | 新增 `src/ui/city/CityModal.tsx`；`GenralPanel`／`RecruitPanel`／`UpgradeDialog` 一律包在同一層：視口正中、backdrop 點擊即收、Esc 收起；CityScreen `closeModals()` 保證同時只開一個 | `modal-upgrade-1440.png`、`modal-recruit-1440.png`；playwright 實測 1440×900 彈窗正中（x=458+w525→720）、點空白後 DOM 消失、開新彈窗自動收舊 |
| 4 | 移除左欄「武將」「兵力」 | tokens 刪 `tab_general`／`tab_troops` 四節點；武將卡 410→376、兵種列 542→510、行高 24→28（7 行到 706） | `city-1920x1080.png` 左欄；`city-390x844.png` 窄屏抽屜 |
| 5 | 「森林 Lv.1」移位 | `data/cityLayoutV3.json` forest 由 (560..840, 20..150) 灰山／雲霧 → (238..456, 226..402) 綠樹林，badge (348,314) | `v3-check` PASS（15 區 0 overlap、badge 在 polygon 內）；截圖見名牌落在綠林 |

## 六閘（本地，2026-11-28）

```
npx vitest run              → 16 files / 179 passed
node scripts/city-check.mjs → bounds/overlap/drill-clear/delivery 全 PASS
node scripts/ui-check.mjs   → areas/style/scale/safe/camera/typography/combat-live 全 PASS
node scripts/v3-check.mjs   → PASS (15 zones, 2496×1440, overlaps 0)
npm run build               → ✓
node scripts/check-no-syslog.mjs dist → PASS (15 js, 0 hits)
```

## 紅線

- `data/cityLayout.json`、`data/units.json`、`data/stages.json`、`public/art/**` 零改動。
- `src/ui/city/**` 零 `rgba(`／零 `opacity` 字樣、只用 11 色白名單。
- 手繪工具放 `src/ui/dev/`，唔觸 ui-check 掃描範圍。

## 截圖來源
本機 `vite preview --base=/mogong-tianxia/` ＋ playwright chromium 1440×900／1920×1080／390×844，監 `response.status>=400` 全部 0 個。
