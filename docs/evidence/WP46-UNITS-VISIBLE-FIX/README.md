# WP-46 士兵不見了（戰場部隊整批隱形）— 根因與修法

## 現象

入戰後棋盤、地形標籤（高／林／火／拒）、移動範圍黃格全部正常，但**所有部隊棋子完全消失**，
只剩格心幾點小圓點。實機（Kerry 手機／桌面）與 CI（1440×810）一致重現，非裝置問題。

## 根因

`src/ui/BattleCanvas.tsx` 的 ticker 每幀為每支部隊設定縮放支點：

```
layer.pivot.set(pivotX, pivotY)                      // pivot = 腳底，寫入的是「世界座標」
layer.position.set(dx + pivotX * (1 - sx), dy + pivotY * (1 - sy))
```

但部隊容器的子節點（人影 sprite、影子、血條、兵力數字）本身已用世界座標擺位（`cx`／`cy` 直接寫入），
Pixi 的渲染式是 `rendered = position + (child − pivot) × scale`。當 `scale = 1` 時上式給出
`position = 0`，於是 `rendered = child − pivot ≈ 0`——**每一支部隊都被拉到世界原點 (0,0)**，
即畫布左上角、正好被左欄 HUD 蓋住，肉眼所見就是「士兵不見了」。

`pivotX * (1 - sx)` 這個補償式由 WP-26B（PR #63）引入，只在「以面板中心縮放」的寫法下成立；
用在「子節點已經是世界座標」的部隊容器上就一直漏掉 pivot 本身。

## 修法

1. `src/vfx/motion.ts` 新增純函數 `footAnchoredPosition(pivotX, pivotY, dx, dy)` →
   `{ x: pivotX + dx, y: pivotY + dy }`，並寫明推導（scale 為 1 時 `position` 必須等於 `pivot`）。
2. `BattleCanvas` ticker 改用該函數擺位，刪走 `(1 - sx)`／`(1 - sy)` 補償項。
   震動、擊退、三段攻擊前搖、WP-44 逐格行軍的 `dx/dy` 全部照舊疊加，只是基底由 0 改回 pivot。

## 驗證

- 修前：`layer.getBounds()` 對五支部隊全部回 `x ≈ −35`（重疊在原點）。
- 修後：五支部隊各自回到所屬格心，人影、腳底橢圓影、血條、兵力數字齊全（見 `01-battle-units-visible.png`）。
- 行軍：選中刀兵 → 點兩格外格，中途截圖可見棋子離開原格、落腳位置正確；結算後停在目標格。
- 新增 `tests/wp46-unit-anchor.test.ts` 5 條（含「位移為零時不可回傳原點」的回歸斷言）。
- 七閘：`tsc -b --force` PASS；vitest **92 files／954 passed**；city-check 0 overlap；
  ui-check 全行 PASS；v3-check 17 zones 0 overlap；build 1.14s；no-syslog 0。

## 為何 WP-45 的視覺驗收沒抓到

`scripts/visual-qa.mjs` 只斷言 `data-ui-id` 節點存在與零 console 錯誤；Pixi 畫布內部把部隊畫去
原點不會產生任何 DOM 或 console 訊號，所以六張截圖「綠」但畫面其實沒有兵。
後續若要補，應在戰場截圖後做一次畫布像素取樣（棋盤區非地形色像素比例）或讀 `layer.getBounds()`
落到 DOM 的 debug 屬性；本包先記錄，未擴充 CI。
