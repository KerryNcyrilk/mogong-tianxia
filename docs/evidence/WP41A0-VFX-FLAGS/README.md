# WP-41A-0 雙層回退防護 ①：五個演出開關底座

WP-41A 要求「本包先行建立」即時熱開關。本 PR 只落地底座（`src/config/vfxFlags.ts` ＋ 開發控制台頁），不含任何特效繪製——後續 WP-41A 主體、WP-41B、WP-42 全部掛在這五個 flag 下，任何一包出問題可單獨關掉回到原版。

## 開關

| flag | 用途 | 預設 |
| --- | --- | --- |
| `battleMotionVfx` | 士兵步態與三段攻擊 | true |
| `battleProjectileVfx` | 彈道／刀光／地面痕跡 | true |
| `battleCinemaVfx` | 大招切屏與微運鏡 | true |
| `cityAtmosphereVfx` | 主城氣氛 | true |
| `uiJuiceVfx` | 介面回彈與飛字 | true |

- 持久化：`localStorage["mogong.vfx.v1"]`，只寫布林；壞 JSON／缺欄／非布林一律回預設 `true`，永不拋錯。
- 程序內狀態：`hydrateVfxFlags()` 首次讀盤，之後 `getVfxFlags()`／`vfxOn(flag)` 讀記憶體，切換即時生效（Canvas 每幀可安全呼叫）。
- 訂閱：`subscribeVfxFlags()`，React 用 `useSyncExternalStore`。
- 一鍵：`toggleAllVfx()`（純函數）／`setAllVfx()`／`toggleAllVfxLive()`；`isAllVfxOn`／`isAllVfxOff`。

## UI

`?dev=1` 開發控制台新增「演出特效」頁：`dev_tab_vfx`、`vfx_master_toggle`（華麗／經典原版）＋ 5 個 `vfx_flag_<flag>` 勾選。

## 閘門

`tsc -b --force` PASS；`vitest` **84 files／841 passed**（+8 條）；city-check PASS；ui-check 6 行 PASS；v3-check 17 zones；build 1.38s；no-syslog 0 hits。紅線零改動。

## 邊界

本 PR **不改任何既有渲染路徑**：五個 flag 目前只有開關本體與控制台頁，沒有呼叫點，所以線上畫面與合併前完全一致。特效接入從 WP-41A 主體開始。
