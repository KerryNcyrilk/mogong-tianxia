# MASTER_ART_INVENTORY · 全遊戲美術素材總表（WP-22A）

更新 2026-11-29 by 豆包｜來源：`public/art/` 實檔掃描 ＋ `src/art/manifest.ts` ＋ `src/ui/city/hudAssets.ts` ＋ `data/cityLayoutV3.json`（16 區）＋ `data/stages.json`（3 關）。
用途：一表看清「已有哪些／還缺哪些／先做哪批」。項數以**表行**計，個別行含多檔（兩色 overlay、九階母圖等），已於該行註明。**本文檔純盤點，不含任何代碼與紅線改動。**

## 0. 現況總覽

| 區 | 類別 | 項數 | 已有・可用 | 已有・需重做 | 缺口 |
|---|---|---|---|---|---|
| A | 主城與環境 | 20 | 2 | 0 | 18 |
| B | 2.5D 戰棋角色與戰場 | 36 | 0 | 12（SVG 佔位） | 24 |
| C | 武將頭像池 | 28 | 0 | 0 | 28 |
| D | 裝備與道具圖標 | 50 | 0 | 0 | 50 |
| E | HUD 素材（現有 28 件） | 28 | 16 | 12 | 0 |
| F | 品牌／雜項 | 5 | 0 | 0 | 5 |
| **合計** | | **167** | **18** | **24** | **125** |

現有實體檔 44 個（`public/art/` 全掃）：PNG 28（HUD）＋ PNG 2（v3 底圖）＋ SVG 14（戰棋佔位：7 兵種／1 光環／2 地面與佔位／4 chrome）。
**所有 SVG 一律視為佔位（`manifest.ts` 的 `status: "placeholder"`），唔算正式素材。**

## 1. A 區 · 主城與環境（20 項）

| 編號 | 類別 | 名稱／用途 | 建議路徑 | 尺寸・格式 | 現況 | 批次 |
|---|---|---|---|---|---|---|
| A-01 | 主城底圖 | 全城 16 區寫實古風底圖（現行唯一底） | `public/art/v3/city_full_base_v11_2496x1440.jpg` | 2496×1440 JPG | 已有・可用 | — |
| A-02 | 主城底圖 | 標注用 overview（區塊可視化） | `public/art/v3/city_overview_2496x1440.png` | 2496×1440 PNG | 已有・可用（僅開發用） | — |
| A-03 | 建築插畫 | 官府（城堡群）彈窗頭圖 | `public/art/v3/buildings/gov.png` | 768×432 PNG 透明 | 缺口 | B3 |
| A-04 | 建築插畫 | 民居 | `…/buildings/house.png` | 768×432 | 缺口 | B3 |
| A-05 | 建築插畫 | 農田 | `…/buildings/farm.png` | 768×432 | 缺口 | B3 |
| A-06 | 建築插畫 | 森林 | `…/buildings/forest.png` | 768×432 | 缺口 | B3 |
| A-07 | 建築插畫 | 礦山 | `…/buildings/mine.png` | 768×432 | 缺口 | B3 |
| A-08 | 建築插畫 | 石窟 | `…/buildings/quarry.png` | 768×432 | 缺口 | B3 |
| A-09 | 建築插畫 | 兵營倉庫 | `…/buildings/barrack.png` | 768×432 | 缺口 | B3 |
| A-10 | 建築插畫 | 校場 | `…/buildings/drill.png` | 768×432 | 缺口 | B3 |
| A-11 | 建築插畫 | 北門城牆 | `…/buildings/gate_n.png` | 768×432 | 缺口 | B3 |
| A-12 | 建築插畫 | 市集（WP-21 交易彈窗頭圖） | `…/buildings/market.png` | 768×432 | 缺口 | B3 |
| A-13 | 建築插畫 | 酒館（WP-20b 尋訪彈窗頭圖） | `…/buildings/tavern.png` | 768×432 | 缺口 | B3 |
| A-14 | 建築插畫 | 池塘（WP-21 垂釣彈窗頭圖） | `…/buildings/pond.png` | 768×432 | 缺口 | B3 |
| A-15 | 建築插畫 | 工坊 | `…/buildings/workshop.png` | 768×432 | 缺口 | B3 |
| A-16 | 建築插畫 | 亭院（WP-21 奇遇彈窗頭圖） | `…/buildings/pavilion.png` | 768×432 | 缺口 | B3 |
| A-17 | 建築插畫 | 馬廐 | `…/buildings/stable.png` | 768×432 | 缺口 | B3 |
| A-18 | 建築插畫 | 寶塔（WP-21 爬塔彈窗頭圖） | `…/buildings/shrine.png` | 768×432 | 缺口 | B3 |
| A-19 | 場景變體 | 主城黃昏／夜間濾色版（可後製，非重繪） | `…/v3/city_full_base_v11_dusk.jpg` | 2496×1440 | 缺口（P2 可選） | 後續 |
| A-20 | 過場 | 入城 loading 全屏圖（墨家城門剪影） | `…/v3/loading_city.png` | 1920×1080 | 缺口 | B3 |

> 建築插畫統一構圖：中央建築 3/4 側視、四周留 12% 邊、透明底、無文字；彈窗頂部橫幅顯示（`hud_modal_header` 下面）。

## 2. B 區 · 2.5D 戰棋角色與戰場（36 項）

| 編號 | 類別 | 名稱／用途 | 建議路徑 | 尺寸・格式 | 現況 | 批次 |
|---|---|---|---|---|---|---|
| B-01 | 我方精靈 | 刀兵・待機 | `public/art/sprites/ally_blade_idle.png` | 512×768 PNG 透明 | 缺口（現 `units/blade.svg` 256×256 佔位） | B1 |
| B-02 | 我方精靈 | 戟兵・待機 | `…/ally_halberd_idle.png` | 512×768 | 缺口（SVG 佔位） | B1 |
| B-03 | 我方精靈 | 弓兵・待機 | `…/ally_bow_idle.png` | 512×768 | 缺口（SVG 佔位） | B1 |
| B-04 | 我方精靈 | 盾兵・待機 | `…/ally_shield_idle.png` | 512×768 | 缺口（SVG 佔位） | B1 |
| B-05 | 我方精靈 | 騎兵・待機 | `…/ally_cavalry_idle.png` | 512×768 | 缺口（SVG 佔位） | B1 |
| B-06 | 我方精靈 | 學者・待機 | `…/ally_scholar_idle.png` | 512×768 | 缺口（SVG 佔位） | B1 |
| B-07 | 我方精靈 | 神獸・待機 | `…/ally_beast_idle.png` | 512×768 | 缺口（SVG 佔位） | B1 |
| B-08 | 我方精靈 | 刀兵・攻擊前衝 | `…/ally_blade_attack.png` | 512×768 | 缺口 | B1 |
| B-09 | 我方精靈 | 戟兵・攻擊前衝 | `…/ally_halberd_attack.png` | 512×768 | 缺口 | B1 |
| B-10 | 我方精靈 | 弓兵・拉弓 | `…/ally_bow_attack.png` | 512×768 | 缺口 | B1 |
| B-11 | 我方精靈 | 盾兵・頂盾 | `…/ally_shield_attack.png` | 512×768 | 缺口 | B1 |
| B-12 | 我方精靈 | 騎兵・衝鋒 | `…/ally_cavalry_attack.png` | 512×768 | 缺口 | B1 |
| B-13 | 我方精靈 | 學者・施計 | `…/ally_scholar_attack.png` | 512×768 | 缺口 | B1 |
| B-14 | 我方精靈 | 神獸・撲擊 | `…/ally_beast_attack.png` | 512×768 | 缺口 | B1 |
| B-15 | 敵方精靈 | 刀兵（敵配色：玄甲紅纓） | `…/foe_blade.png` | 512×768 | 缺口 | B1 |
| B-16 | 敵方精靈 | 戟兵 | `…/foe_halberd.png` | 512×768 | 缺口 | B1 |
| B-17 | 敵方精靈 | 弓兵 | `…/foe_bow.png` | 512×768 | 缺口 | B1 |
| B-18 | 敵方精靈 | 盾兵 | `…/foe_shield.png` | 512×768 | 缺口 | B1 |
| B-19 | 敵方精靈 | 騎兵 | `…/foe_cavalry.png` | 512×768 | 缺口 | B1 |
| B-20 | 敵方精靈 | 學者（敵陣軍師） | `…/foe_scholar.png` | 512×768 | 缺口 | B1 |
| B-21 | 敵方精靈 | 神獸（秦軍異獸） | `…/foe_beast.png` | 512×768 | 缺口 | B1 |
| B-22 | 敵將／Boss | 野村守將（第 1 關） | `…/boss_yecun.png` | 768×1024 | 缺口 | B1 |
| B-23 | 敵將／Boss | 山口守將（第 2 關） | `…/boss_shankou.png` | 768×1024 | 缺口 | B1 |
| B-24 | 敵將／Boss | 秦營主帥（第 3 關） | `…/boss_qinying.png` | 768×1024 | 缺口 | B1 |
| B-25 | 敵將／Boss | 函谷關守（S4 預留） | `…/sprites/boss_hangu.webp` | 768×1024 | **已交付**（WP-23，透明 webp，manifest `reserveBossSprites`） | 後續 |
| B-26 | 敵將／Boss | 咸陽宮衛（S5 預留） | `…/sprites/boss_xianyang.webp` | 768×1024 | **已交付**（WP-23，透明 webp） | 後續 |
| B-27 | 戰場地貌 | 野村（田埂＋茅舍，俯視 3/4） | `…/fields/yecun_bg.png` | 1536×1024 | 缺口（現 `board/ground.svg` 佔位） | B1 |
| B-28 | 戰場地貌 | 山口（峽道＋亂石） | `…/fields/shankou_bg.png` | 1536×1024 | 缺口 | B1 |
| B-29 | 戰場地貌 | 秦營（轅門＋營帳） | `…/fields/qinying_bg.png` | 1536×1024 | 缺口 | B1 |
| B-30 | 戰場地貌 | 函谷（關隘＋烽燧，S4 預留） | `…/fields/hangu_bg.jpg` | 1536×1024 | **已交付**（WP-23，manifest `reserveFieldSprites`） | 後續 |
| B-31 | 戰場地貌 | 咸陽（宮牆＋階道，S5 預留） | `…/fields/xianyang_bg.jpg` | 1536×1024 | **已交付**（WP-23） | 後續 |
| B-32 | 棋盤 | 無縫地面 tile（疊在地貌上做格線） | `…/fields/grid_tile.png` | **64×64** tile（＝CELL 64，實作對齊；原訂 128 會每 2 格一線錯位） | 已交付 | B1 |
| B-33 | 疊圖 | 選中格光環（我方藍／敵方硃紅兩色） | `…/overlays/select.png` | 128×128 ×2 | 缺口 | B1 |
| B-34 | 疊圖 | 可移動範圍水紋 | `…/overlays/range_move.png` | 128×128 | 缺口 | B1 |
| B-35 | 疊圖 | 攻擊預覽 | `…/overlays/range_attack.png` | 128×128 | 缺口 | B1 |
| B-36 | 戰場 chrome | 先攻條／兵力條／操作鈕／戰報面板（4 件正式版） | `…/chrome/{initiative,hp,buttons,log}.png` | 480×96／256×32／480×96／640×800 | 缺口（現 4 個 SVG 佔位） | B1 |

> 精靈規範：腳底貼畫布底邊、置中對齊、透明底、無陰影（陰影由代碼畫）；同一兵種兩姿態要同尺寸同 baseline，方便交叉淡入。Boss 另加「受擊紅閃」由代碼做，不另出圖。

## 3. C 區 · 武將頭像池（28 項，對齊 75 將）

| 編號 | 類別 | 名稱／用途 | 建議路徑 | 尺寸・格式 | 現況 | 批次 |
|---|---|---|---|---|---|---|
| C-01 | 品階框 | 白（0.5×） | `public/art/portraits/tier_white.png` | 256×256 PNG 透明 | 缺口 | B3 |
| C-02 | 品階框 | 紅（0.65×） | `…/tier_red.png` | 256×256 | 缺口 | B3 |
| C-03 | 品階框 | 金（0.8×） | `…/tier_gold.png` | 256×256 | 缺口 | B3 |
| C-04 | 品階框 | 暗金（1.0×） | `…/tier_darkgold.png` | 256×256 | 缺口 | B3 |
| C-05 | 共用原型 | 猛將原型・甲士（brawler A） | `…/proto_brawler_a.png` | 512×512 | 缺口 | B3 |
| C-06 | 共用原型 | 猛將原型・力士（brawler B） | `…/proto_brawler_b.png` | 512×512 | 缺口 | B3 |
| C-07 | 共用原型 | 猛將原型・老將（brawler C） | `…/proto_brawler_c.png` | 512×512 | 缺口 | B3 |
| C-08 | 共用原型 | 猛將原型・少年（brawler D） | `…/proto_brawler_d.png` | 512×512 | 缺口 | B3 |
| C-09 | 共用原型 | 智將原型・文士（strategist A） | `…/proto_strategist_a.png` | 512×512 | 缺口 | B3 |
| C-10 | 共用原型 | 智將原型・羽扇（strategist B） | `…/proto_strategist_b.png` | 512×512 | 缺口 | B3 |
| C-11 | 共用原型 | 智將原型・老者（strategist C） | `…/proto_strategist_c.png` | 512×512 | 缺口 | B3 |
| C-12 | 共用原型 | 智將原型・巾幗（strategist D） | `…/proto_strategist_d.png` | 512×512 | 缺口 | B3 |
| C-13～C-27 | 專屬立繪 | 主力 15 將（暗金／金階前 15 名，依 ids 序） | `…/named_<generalId>.png` | 512×512 | 缺口（15 項） | B3 |
| C-28 | 標記 | 系別角標（猛／智 兩枚） | `…/sys_mark.png` | 64×64 ×2 | 缺口 | B3 |

> 策略：**75 將不全出專屬立繪**。15 名主力用 `named_*` 專屬；其餘 60 名按 `sys`（猛／智）× `tierOf` 分配 8 套共用原型 ＋ 四品階框（框色即稀有度，一眼睇得出）。`tavernOdds` 顯示品階機率，正好對應此視覺。
> 命名規則：`named_` 用 general id（英文），唔用中文（避免路徑編碼問題）。

## 4. D 區 · 裝備與 30 件五階裝備／道具（50 項，對齊 WP-21B）

| 編號 | 類別 | 名稱／用途 | 建議路徑 | 尺寸・格式 | 現況 | 批次 |
|---|---|---|---|---|---|---|
| D-01 | 品質框 | 白 | `public/art/items/frame_white.png` | 128×128 PNG 透明 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-02 | 品質框 | 綠 | `…/frame_green.png` | 128×128 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-03 | 品質框 | 紅 | `…/frame_red.png` | 128×128 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-04 | 品質框 | 金 | `…/frame_gold.png` | 128×128 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-05 | 品質框 | 暗金 | `…/frame_darkgold.png` | 128×128 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-06～D-13 | 武器（8） | 青銅劍／環首刀／戟／長矛／弓／弩／戈／吳鉤 | `…/weapon_<name>.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-14～D-19 | 護甲（6） | 皮甲／札甲／魚鱗甲／玄甲／犀甲／墨門機關甲 | `…/armor_<name>.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-20～D-25 | 兵書（6） | 孫子／吳子／尉繚子／司馬法／六韜／墨守 | `…/book_<name>.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-26～D-30 | 坐騎（5） | 河西駿馬／蒙古馬／戰車／白象／墨家木牛 | `…/mount_<name>.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-31～D-35 | 五階標記 | 白／綠／紅／金／暗金角標（獨立出圖，備用） | `…/grade_mark_<n>.png` | 64×64 ×5 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-36～D-40 | 資源箱（5） | 糧箱／木箱／鐵箱／石箱／錢箱 | `…/box_<key>.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-41～D-43 | 經驗書（3） | 小／中／大 | `…/exp_book_{s,m,l}.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-44 | 虎符 | 徵兵令 | `…/tiger_token.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-45 | 加速符 | 營造 5 分／30 分（2 枚） | `…/speedup_{5,30}.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-46 | 招募令 | 酒館刷新券 | `…/recruit_ticket.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-47 | 玉石 | 高階貨幣大圖標（商店用） | `…/jade_big.png` | 256×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-48 | 聲望徽 | 爵位徽章母圖（九階 9 格） | `…/peerage_sheet.png` | 2048×256 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-49 | 掉落光柱 | 稀有掉落聚焦光（金／暗金 2 枚） | `…/drop_glow_{gold,darkgold}.png` | 256×512 | **已交付**（WP-24，`src/art/items.ts`） | B2 |
| D-50 | 圖鑑底紋 | 裝備圖鑑格底（可 tile） | `…/codex_tile.png` | 256×256 tile | **已交付**（WP-24，`src/art/items.ts`） | B2 |

> 30 件「五階裝備」＝ D-06～D-30 共 25 件 ＋ D-31～D-35 五階標記 5 件，對齊 WP-21B 的 30 件掉落行囊；其餘 D-36～D-50 為道具／系統圖標。
> 圖標一律正俯視 3/4、單件居中、佔畫面 82%、透明底、無文字；同批生成共用「左上打光＋墨綠底」提示詞尾。

## 5. E 區 · HUD 現有 28 件：可用 vs 需重切

| 編號 | 檔名 | 尺寸 | 判斷 | 備註 |
|---|---|---|---|---|
| E-01 | `hud_avatar_frame.png` | 128×128 | 可用 | 四角銅環乾淨 |
| E-02～E-08 | `hud_res_*.png`（人口／玉／刀／糧／木／鐵／石） | 96×96 | 可用 | WP-16 已按 alpha bbox 重切 |
| E-09 | `hud_left_panel_bg.png` | 276×720 | 可用 | 木紋接縫對齊 |
| E-10 | `hud_bottom_bar_bg.png` | 1004×70 | 可用 | 邊緣無溢色 |
| E-11 | `hud_top_btn_ring.png` | 72×72 | 需重切 | 銅環內緣有 2px 灰邊，需 alpha 收邊 |
| E-12～E-15 | `hud_top_{exit,explore,intel,sound}.png` | 48×48 | 需重切 | 切自橫排母圖，左右鄰格殘留 1–2px |
| E-16 | `hud_modal_frame.png` | 256×256 | 可用 | 9-slice 64 對齊 |
| E-17 | `hud_modal_header.png` | 512×64 | 可用 | 卷軸兩端完整 |
| E-18 | `hud_btn_primary.png` | 256×56 | 可用 | — |
| E-19 | `hud_btn_disabled.png` | 256×56 | 可用 | — |
| E-20 | `hud_building_badge.png` | 140×34 | 需重切 | 名牌左右端有底圖殘留（V3 熱區牌可見） |
| E-21～E-27 | `hud_unit_*.png`（7 兵符） | 96×96 | 需重切 | 兵符外緣 1px 深色描邊，縮到 24×24 出現鋸齒 |
| E-28 | `hud_stage_banner.png` | 480×96 | 可用 | — |

> 需重切 12 件（E-11～E-15 共 5、E-20、E-21～E-27 共 7）。做法：從母圖重取 alpha bbox、收 4% 邊距、Lanczos 落目標尺寸；**唔重新生成**，避免風格漂移。

## 6. F 區 · 品牌／雜項（5 項）

| 編號 | 類別 | 名稱／用途 | 建議路徑 | 尺寸・格式 | 現況 |
|---|---|---|---|---|---|
| F-01 | 圖示 | favicon（墨家城徽） | `public/favicon.png` | 256×256 | 缺口 |
| F-02 | 圖示 | PWA 192 | `public/icons/icon-192.png` | 192×192 | 缺口 |
| F-03 | 圖示 | PWA 512 | `public/icons/icon-512.png` | 512×512 | 缺口 |
| F-04 | 社交 | 分享預覽卡（標題「墨攻天下」＋城門） | `public/og_cover.png` | 1200×630 | 缺口 |
| F-05 | 過場 | 出城轉場墨染（可 tile 捲動） | `public/art/v3/ink_wipe.png` | 1024×1024 | 缺口 |

## 7. 建議分批與預算

| 批次 | 內容 | 數量 | 建議做法 | 預估生成呼叫 |
|---|---|---|---|---|
| **B1** | 我方 7 兵種 ×2 姿態（14）、敵方 7、Boss 5（3 現關＋2 預留 S4／S5）、地貌 5（3 現關＋2 預留）、tile 1、overlay 4、chrome 4 | 36 行／43 檔（含 12 檔 SVG 佔位替換） | 精靈逐張單體生成（512×768），同兵種兩姿態用同 seed／參考圖保一致；地貌整圖生成後統一降飽和、加霧 | 約 44–50 次（B1 已全數完成，含 WP-23 兩 Boss＋兩地貌） |
| **B2** | 五階框 5 ＋ 25 件裝備／5 個階標 ＋ 15 道具 ＋ 聲望徽母圖＋光柱＋圖鑑 tile | 50 行／**52 檔** | 每件單獨生成再 bbox 收邊；同批共用打光／底提示詞尾 | 約 52–58 次（**已完成，WP-24**） |
| **B3** | 四品階框 4 ＋原型頭像 8 ＋主力專屬 15 ＋系別標 2 ＋ 16 棟建築插畫 ＋ loading | 47 | 頭像用同 seed 參考圖保一致性；建築插畫按 16 區 bbox 構圖，避免與底圖衝突 | 約 50–56 次 |
| **E 批** | HUD 重切 12 件 | 12 | **純後製，不生成**（alpha bbox 重切） | 0 |

合計 125 個新檔（167 行含部分多檔行）、約 138–156 次生成呼叫。建議 **B1 先做**（WP-22 的 2.5D 戰棋要靠它），B2 趕 WP-21B 掉落，B3 最後。

## 8. 交接與門禁

- 本表為唯一素材清單；生成落地後在 `src/art/manifest.ts` 對應 slot 由 `svg` 換 `png`，`status` 由 `placeholder` 轉 `final`（該檔改動屬後續包，本包零改動）。
- 新增目錄：`public/art/sprites|fields|overlays|portraits|items|buildings`；`public/art/v3/**` 紅線照舊（底圖只改像素、不加 sprite、尺寸必須 2496×1440）。
- HUD 重切輸出覆蓋 `public/art/ui/**` 同名檔（WP-16 已授權目錄）。
- 每批完成後跑七閘；`ui-check` 只掃 `src/ui/city`／`src/ui/expedition`，新素材只經 `hudAssets.ts`／`manifest.ts` 接入，不會破色白名單。
