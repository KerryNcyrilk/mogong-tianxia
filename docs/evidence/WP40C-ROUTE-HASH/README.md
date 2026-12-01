# WP-40C 修復 GitHub Pages 子路徑下的戰鬥入口 404

## 病症（線上實測）

- 部署在 `https://kerryncyrilk.github.io/mogong-tianxia/`，`base = /mogong-tianxia/`。
- 舊 `App.tsx`：`path === "/battle"` 才入戰鬥。
- 主城「競技」：`window.location.assign("/battle")`。

兩個問題疊加：

1. `assign("/battle")` 跳去網域根 `https://kerryncyrilk.github.io/battle` → 該路徑無檔案（`dist/` 無 `404.html`，Pages 不做 SPA fallback）→ **404**。
2. 即使修成 `/mogong-tianxia/battle`，`pathname` 是 `/mogong-tianxia/battle`，舊判斷 `=== "/battle"` 永遠 false，仍返回主城。

## 修法

- `src/App.tsx`：路由改 **hash 優先**
  - `#battle`、`#/battle` → 戰鬥切片；`#city` → 主城；
  - 無 hash 時保留舊尾段判斷（`/battle`、`/mogong-tianxia/battle` 皆可），向後相容。
  - 導出純函數 `readRoute(pathname, hash)` 供測試。
  - 加 `hashchange`／`popstate` 監聽，切換即時生效，不需整頁 reload。
  - 戰鬥切片「返回主城」`href="/city"` → `href="#city"`。
- `src/ui/city/CityScreen.tsx`：兩處「競技」`window.location.assign("/battle")` → `window.location.assign(`${import.meta.env.BASE_URL}#battle`)`；保留整頁 reload 行為（CityScreen 狀態已落盤），只把目標換成帶 base 的 hash。

## 測試

`tests/wp40c-route-hash.test.ts`（5 條）：hash 優先、`#city` 回主城、舊路徑容錯、CityScreen 零絕對 `/battle`、App 零 `href="/city"`。

## 閘門

`tsc -b --force` PASS；`vitest` **83 files／833 passed**；city-check PASS；ui-check 6 行 PASS；v3-check 17 zones；build 1.26s；no-syslog 0 hits。紅線零改動。
