# 美術與建築資產交接盤點清單

> 用途：交接給後續全面重構前端視覺的美術人員。本文件只做盤點，不改任何紅線資料檔、現有美術與程式碼。
> 盤點基準：`main` 分支（commit 以合併時為準）；路徑相對於 repo 根目錄。
> 規範前提：寫實古風、水墨／青銅／深漆木語言；**禁 Q 版**；遊戲內文案一律繁體中文；全倉零 `console.log`。

## 0. 總覽

- 美術根目錄：`public/art/`，共 **228 個檔**，合計約 **49.4 MB**。
- 美術映射表（程式唯一入口）：`src/art/manifest.ts`、`src/art/buildings.ts`、`src/art/portraits.ts`、`src/art/items.ts`。
- 紅線檔（未見 `[REDLINE-APPROVED]` 不得改）：`data/cityLayout.json`、`data/cityLayoutV3.json`、`data/units.json`、`data/stages.json`、`data/generals.json`、`public/art/**`、`public/art/ui/**`、`src/ui/city/**` 的 `rgba(`／`opacity`。
- 本盤點分四大塊：① 主城底圖與建築美術；② 前端 UI／圖示／頭像／戰場美術；③ 前端渲染程式碼；④ 重構對位須知。

---

## 1. 主城底圖與建築美術（`public/art/v3/**` 及歷史建築圖檔）

### 1.1 主城整城底圖（`public/art/v3/`）

| 相對路徑 | 尺寸（寬×高） | 大小 | 狀態 |
| --- | --- | --- | --- |
| `public/art/v3/city_full_base_v16_pano_4096x2000.jpg` | 4096×2000 | 2,833,567 B（約 2.70 MB） | **現行啟用中**。`src/ui/city/rects.ts` 的 `WIDE_WORLD.src` 指向此檔；`CityScreen` 世界層以此 pano 鋪滿核心框。 |
| `public/art/v3/city_full_base_v12_pano_4096x2000.jpg` | 4096×2000 | 1,626,392 B（約 1.55 MB） | 歷史版本，留檔追溯；現場已不引用。 |
| `public/art/v3/city_full_base_v11_2496x1440.jpg` | 2496×1440 | 1,326,219 B（約 1.27 MB） | 歷史核心圖。`data/cityLayoutV3.json` 的 `art.src` 仍登記此檔；`V3WorldLayer` hover 裁切提亮層亦讀 `art.src`。 |
| `public/art/v3/city_overview_2496x1440.png` | 2496×1440 | 8,429,027 B（約 8.04 MB） | 預覽／總覽 PNG，留檔追溯；非現場載入底圖。 |

**座標對位關係（現行）**

- 藝術板（artboard）原生尺寸：**2496×1440**（`src/ui/city/rects.ts` `V3_ART_SIZE`；`src/ui/city/tokens.ts` `ARTBOARD`；`src/vfx/cityAtmosphere.ts` `CITY_ART`）。
- 超寬延伸 pano：**4096×2000**；核心 2496×1440 置中，左右各留 **800px** 同場景延伸（`WIDE_WORLD.margin = 800`），上方留 **280px** 天空霧帶、下方留 **280px** 地面延伸（`WIDE_WORLD.padTop = 280`）。
- 核心相對於 pano 的偏移：左 `800px`、上 `280px`（即核心區左上角 `(800, 280)`）。
- 熱區多邊形與名牌座標一律以 **2496×1440 核心藝術板**像素為準；pano 延伸段不對應任何熱區。

### 1.2 十七區建築清單（`data/cityLayoutV3.json`）

共 **17 個 zone**；座標為 2496×1440 原圖像素，順時針多邊形。名牌（`badge`）為核心板上的 [x, y] 錨點。`levelKind` 對應內政等級名牌。

| # | zoneId | 中文建築名 | kind | levelKind | 名牌 badge | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `gov` | 官府 | gov | gov | [1478, 880] | 核心區偏右下 |
| 2 | `drill` | 校場 | drill | drill | [700, 930] | 核心區左中 |
| 3 | `gate_n` | 北門塔 | gate | — | [1005, 400] | 城門出口；引導完成後保持可開 |
| 4 | `market` | 市集 | market | market | [1310, 520] | 核心區右上 |
| 5 | `barrack` | 兵營倉庫 | barrack | barrack | [1605, 400] | 核心區右上 |
| 6 | `workshop` | 工坊 | workshop | workshop | [100, 600] | 核心區最左 |
| 7 | `stable` | 馬廐 | stable | stable | [360, 560] | 左側 |
| 8 | `tavern` | 酒館 | tavern | tavern | [2295, 940] | 核心區最右 |
| 9 | `house` | 民居 | house | house | [2080, 1330] | 核心區最下沿 |
| 10 | `farm` | 農田 | farm | farm | [1450, 196] | 核心區上沿 |
| 11 | `pond` | 池塘 | pond | pond | [2300, 660] | 右側水景 |
| 12 | `pavilion` | 亭院 | pavilion | pavilion | [245, 840] | 左側 |
| 13 | `shrine` | 寶塔 | shrine | shrine | [52, 820] | 核心區最左緣，裁切時最易被剝 |
| 14 | `forest` | 森林 | resource | forest | [348, 314] | 資源區 |
| 15 | `mine` | 礦山 | resource | mine | [1250, 88] | 核心區最上沿 |
| 16 | `quarry` | 石窟 | resource | quarry | [645, 252] | WP-18 新增資源區 |
| 17 | `academy` | 墨家書院 | academy | academy | [330, 1120] | WP-36B 獨立成第 17 區 |

> 對位補充：舊版佔位熱區檔 `data/cityHotspots.json`（schema `cityHotspots.b7.v0.1`，畫布 2496×1440，origin `(1056, 192)`）只含 **8 個舊佔位 hotspot**（`gov`、`drill`、`barrack`、`market`、`gate_s`、`farm`、`storage`、`barracks`），由 `src/demo/hotspots.ts` 與 `HotspotOutline.tsx` 讀取，屬灰盒／熱區顯示層；現行可點建築以 `cityLayoutV3.json` 為準。

### 1.3 建築獨立插畫（`public/art/buildings/`，WebP）

用途：升級面板、載入過場等插畫用途，**不**改底圖與熱區；映射表 `src/art/buildings.ts`（`BUILDING_ART`）。除 `loading` 外皆 **512×512**。

| 相對路徑 | 尺寸 | 大小 | 對應 zoneId |
| --- | --- | --- | --- |
| `public/art/buildings/gov.webp` | 512×512 | 61,582 B | `gov` |
| `public/art/buildings/drill.webp` | 512×512 | 78,294 B | `drill` |
| `public/art/buildings/gate_n.webp` | 512×512 | 80,032 B | `gate_n` |
| `public/art/buildings/market.webp` | 512×512 | 78,244 B | `market` |
| `public/art/buildings/barrack.webp` | 512×512 | 65,886 B | `barrack` |
| `public/art/buildings/workshop.webp` | 512×512 | 70,910 B | `workshop` |
| `public/art/buildings/stable.webp` | 512×512 | 71,474 B | `stable` |
| `public/art/buildings/tavern.webp` | 512×512 | 90,500 B | `tavern` |
| `public/art/buildings/house.webp` | 512×512 | 73,218 B | `house` |
| `public/art/buildings/farm.webp` | 512×512 | 78,344 B | `farm` |
| `public/art/buildings/pond.webp` | 512×512 | 59,202 B | `pond` |
| `public/art/buildings/pavilion.webp` | 512×512 | 96,782 B | `pavilion` |
| `public/art/buildings/shrine.webp` | 512×512 | 64,308 B | `shrine` |
| `public/art/buildings/forest.webp` | 512×512 | 95,596 B | `forest` |
| `public/art/buildings/mine.webp` | 512×512 | 89,876 B | `mine` |
| `public/art/buildings/quarry.webp` | 512×512 | 90,456 B | `quarry` |
| `public/art/buildings/loading.webp` | 1536×952 | 122,964 B | 載入／過場墨色城樓剪影（`LOADING_ART`） |

> 註：`academy`（墨家書院）目前未在 `BUILDING_ART` 登記獨立插畫；重構時若要補，需照 `buildings.ts` 既有 key 規格對齊。

---

## 2. 前端 UI 框體、圖示、頭像與戰場美術檔

### 2.1 HUD 與介面框體（`public/art/ui/**`）

映射表：`src/ui/city/hudAssets.ts`（`HUD`）。

| 分類 | 相對路徑 | 尺寸 | 大小 | 程式欄位 |
| --- | --- | --- | --- | --- |
| 頭像框 | `public/art/ui/hud_avatar_frame.png` | 128×128 | 24,799 B | `HUD.avatarFrame` |
| 左欄背景 | `public/art/ui/hud_left_panel_bg.png` | 276×720 | 301,347 B | `HUD.leftPanelBg` |
| 底欄背景 | `public/art/ui/hud_bottom_bar_bg.png` | 1004×70 | 110,979 B | `HUD.bottomBarBg` |
| 彈窗外框 | `public/art/ui/hud_modal_frame.png` | 256×256 | 65,748 B | `HUD.modalFrame` |
| 彈窗標頭 | `public/art/ui/hud_modal_header.png` | 512×64 | 53,985 B | `HUD.modalHeader` |
| 頂鈕圓環 | `public/art/ui/hud_top_btn_ring.png` | 72×72 | 9,083 B | `HUD.topRing` |
| 主按鈕 | `public/art/ui/hud_btn_primary.png` | 256×56 | 30,922 B | `HUD.btnPrimary` |
| 禁用按鈕 | `public/art/ui/hud_btn_disabled.png` | 256×56 | 28,227 B | `HUD.btnDisabled` |
| 建築名牌底 | `public/art/ui/hud_building_badge.png` | 140×34 | 7,160 B | `HUD.buildingBadge` |
| 關卡橫額 | `public/art/ui/hud_stage_banner.png` | 480×96 | 100,782 B | `HUD.stageBanner` |
| 狀態·施工槌 | `public/art/ui/status_hammer.webp` | 256×256 | 7,600 B | `HUD.status.hammer` |
| 狀態·鎖 | `public/art/ui/status_lock.webp` | 256×256 | 10,842 B | `HUD.status.lock` |
| 資源·人口 | `public/art/ui/hud_res_population.png` | 96×96 | 13,151 B | `HUD.res.res_pop` |
| 資源·玉 | `public/art/ui/hud_res_jade.png` | 96×96 | 17,248 B | `HUD.res.res_jade` |
| 資源·刀幣 | `public/art/ui/hud_res_coin.png` | 96×96 | 8,413 B | `HUD.res.res_coin` |
| 資源·糧 | `public/art/ui/hud_res_food.png` | 96×96 | 13,969 B | `HUD.res.res_food` |
| 資源·木 | `public/art/ui/hud_res_wood.png` | 96×96 | 15,090 B | `HUD.res.res_wood` |
| 資源·鐵 | `public/art/ui/hud_res_iron.png` | 96×96 | 14,527 B | `HUD.res.res_iron` |
| 資源·石 | `public/art/ui/hud_res_stone.png` | 96×96 | 13,273 B | `HUD.res.res_stone` |
| 兵種·神獸 | `public/art/ui/hud_unit_beast.png` | 96×96 | 17,162 B | `HUD.unit.beast` |
| 兵種·刀 | `public/art/ui/hud_unit_blade.png` | 96×96 | 8,958 B | `HUD.unit.blade` |
| 兵種·弓 | `public/art/ui/hud_unit_bow.png` | 96×96 | 8,170 B | `HUD.unit.bow` |
| 兵種·騎 | `public/art/ui/hud_unit_cavalry.png` | 96×96 | 17,277 B | `HUD.unit.cavalry` |
| 兵種·戟 | `public/art/ui/hud_unit_halberd.png` | 96×96 | 6,503 B | `HUD.unit.halberd` |
| 兵種·學者 | `public/art/ui/hud_unit_scholar.png` | 96×96 | 12,946 B | `HUD.unit.scholar` |
| 兵種·盾 | `public/art/ui/hud_unit_shield.png` | 96×96 | 20,690 B | `HUD.unit.shield` |
| 頂鈕·退出 | `public/art/ui/hud_top_exit.png` | 48×48 | 5,326 B | `HUD.top.exit` |
| 頂鈕·探險 | `public/art/ui/hud_top_explore.png` | 48×48 | 5,049 B | `HUD.top.explore` |
| 頂鈕·情報 | `public/art/ui/hud_top_intel.png` | 48×48 | 5,050 B | `HUD.top.intel` |
| 頂鈕·音訊 | `public/art/ui/hud_top_sound.png` | 48×48 | 4,433 B | `HUD.top.sound` |

### 2.2 武將頭像（`public/art/portraits/**`）

映射表：`src/art/portraits.ts`。主力 15 名專屬立繪，其餘按系別 × 四原型共用，再疊四階品階框。

| 分類 | 相對路徑 | 尺寸 | 大小 | 說明 |
| --- | --- | --- | --- | --- |
| 主力立繪 | `public/art/portraits/named_g75_01.webp` … `named_g75_15.webp`（15 檔） | 512×512 | 52,586–79,658 B | 武將池 ids 前 15，專屬臉 |
| 猛將原型 | `public/art/portraits/proto_brawler_a.webp` … `_d.webp`（4 檔） | 512×512 | 70,132–78,958 B | 非 strategist 系別共用 |
| 謀士原型 | `public/art/portraits/proto_strategist_a.webp` … `_d.webp`（4 檔） | 512×512 | 47,418–73,768 B | strategist 系別共用 |
| 系統標記 | `public/art/portraits/sys_brawler.webp` | 64×64 | 2,354 B | 猛將系別標記 |
| 系統標記 | `public/art/portraits/sys_strategist.webp` | 64×64 | 2,906 B | 謀士系別標記 |
| 品階框 | `public/art/portraits/tier_white.webp` | 256×256 | 7,532 B | 白框 |
| 品階框 | `public/art/portraits/tier_red.webp` | 256×256 | 10,460 B | 紅框（含次紅 `red2` 沿用） |
| 品階框 | `public/art/portraits/tier_gold.webp` | 256×256 | 11,126 B | 金框 |
| 品階框 | `public/art/portraits/tier_darkgold.webp` | 256×256 | 10,612 B | 暗金框 |

### 2.3 裝備與道具圖標（`public/art/items/**`，PNG，共 52 檔）

映射表：`src/art/items.ts`。規範：正俯視微 3/4、單件居中約佔畫面 82%、透明底、無文字、左上打光；圖標本身不含稀有度色，稀有度由品質框疊表達。

| 分類 | 檔名前綴／檔名 | 尺寸 | 數量 | 備註 |
| --- | --- | --- | --- | --- |
| 品質框 | `frame_white`／`frame_green`／`frame_red`／`frame_gold`／`frame_darkgold.png` | 128×128 | 5 | 疊在圖標上表達稀有度 |
| 階標角標 | `grade_mark_1` … `grade_mark_5.png` | 64×64 | 5 | 五階獨立角標 |
| 武器 | `weapon_bronze_sword`、`weapon_ring_blade`、`weapon_halberd`、`weapon_spear`、`weapon_bow`、`weapon_crossbow`、`weapon_ge`、`weapon_wuhook.png` | 256×256 | 8 | |
| 護甲 | `armor_leather`、`armor_lamellar`、`armor_fishscale`、`armor_black`、`armor_rhino`、`armor_mojia.png` | 256×256 | 6 | 只出甲身、無頭盔 |
| 兵書 | `book_sunzi`、`book_wuzi`、`book_weiliaozi`、`book_simafa`、`book_liutao`、`book_moshou.png` | 256×256 | 6 | |
| 坐騎 | `mount_hexi`、`mount_mongol`、`mount_chariot`、`mount_elephant`、`mount_wood_ox.png` | 256×256 | 5 | |
| 資源箱 | `box_food`、`box_wood`、`box_iron`、`box_stone`、`box_coin.png` | 256×256 | 5 | |
| 經驗書 | `exp_book_s`、`exp_book_m`、`exp_book_l.png` | 256×256 | 3 | |
| 系統道具／特效 | `tiger_token`、`speedup_5`、`speedup_30`、`recruit_ticket`、`jade_big.png` | 256×256 | 5 | 虎符、加速符、招募令、玉石 |
| 母圖／光柱／底紋 | `peerage_sheet.png`（2048×256）、`drop_glow_gold.png`、`drop_glow_darkgold.png`（256×512）、`codex_tile.png`（256×256） | 各異 | 4 | 聲望徽母圖、掉落光柱、圖鑑格底紋 |

### 2.4 戰場精靈、地形、背景與 Chrome（`public/art/sprites|fields|terrain|overlays|chrome|board|markers|units/**`）

映射表：`src/art/manifest.ts`。

**兵種精靈（`public/art/sprites/`）**

- 我方：`ally_<type>_idle.png`、`ally_<type>_attack.png`，兵種 `blade`／`halberd`／`bow`／`shield`／`cavalry`／`scholar`／`beast`，PNG 槽 **1024×768**，腳底貼畫布底邊；對應 WebP 舊檔 `ally_<type>_*.webp`（512×768）留檔，執行路徑讀 PNG。
- 敵方：`foe_<type>.png`（1024×768）＋舊 WebP `foe_<type>.webp`（512×768）；原圖朝右，繪製時水平翻轉朝左。
- 敵將立繪：`boss_<field>.webp`，**768×1024** 透明 WebP，共 10 檔（`yecun`、`shankou`、`qinying`、`hangu`、`xianyang`、`linzi`、`chuishui`、`queu`、`julu`、`moshou`）。

**戰場背景（`public/art/fields/`）**

- 現場底圖：`sand_field_1536x1024.png`，**1536×1024**，無格線黃土沙場，十關共用；格線由程式疊 `grid_tile.png`（64×64）。
- 舊十張關卡背景 `*_bg.jpg`（`yecun`、`shankou`、`qinying`、`hangu`、`xianyang`、`linzi`、`chuishui`、`queu`、`julu`、`moshou`，皆 1536×1024）留檔，**不作為現場底圖**。
- 地面 tile：`grid_tile.png`，64×64。

**地形（`public/art/terrain/`，2× RGBA PNG）**

| 檔名 | 尺寸 | 地形 |
| --- | --- | --- |
| `terrain_highground_2x.png` | 147×186 | 高地 |
| `terrain_tower_2x.png` | 160×205 | 箭樓 |
| `terrain_barricade_2x.png` | 173×179 | 拒馬 |
| `terrain_river_2x.png` | 198×147 | 河道 |
| `terrain_forest_2x.png` | 166×205 | 密林 |
| `terrain_oil_2x.png` | 154×192 | 火油陣 |

**疊圖（`public/art/overlays/`，128×128）**：`select_ally.png`、`select_foe.png`、`range_move.png`、`range_attack.png`。

**Chrome 指揮台（`public/art/chrome/`）**

| 檔名 | 尺寸 | 說明 |
| --- | --- | --- |
| `command-podium-2x.png` | 1520×373 | 現場 2× 指揮台 |
| `command-podium-1x.png` | 760×186 | 1× 螢幕 image-set 備用 |
| `command-podium-2x-labeled.png` | 1520×373 | 含烘焙樣板字，留檔不當正式 UI |
| `command-podium-1x-labeled.png` | 760×186 | 同上，1× 版 |
| `initiative.webp`／`buttons.webp`／`hp.webp`／`log.webp` | 480×96／480×96／256×32／640×800 | 正式版戰場 chrome；對應同名 `.svg` 為舊佔位 |
| `initiative.svg`／`buttons.svg`／`hp.svg`／`log.svg` | SVG | 舊佔位 slot，key 保留供 anchors 斷言 |

**其餘佔位／圖示**

- `public/art/board/ground.svg`（十二乘八地面）、`public/art/board/city-placeholder.svg`（主城佔位）。
- `public/art/markers/general-aura.svg`（武將光環）。
- `public/art/units/*.svg`（7 兵種舊佔位 SVG：`cavalry`、`blade`、`halberd`、`bow`、`shield`、`scholar`、`beast`）。

---

## 3. 前端建築與介面渲染程式碼清單

### 3.1 美術映射表（`src/art/**`）

| 檔案 | 職責摘要 |
| --- | --- |
| `src/art/manifest.ts` | 戰棋美術總表：舊 SVG 佔位 slot（`unitArt`／`markerArt`／`boardArt`／`chromeArt`）、我方／敵方精靈 `allySprites`／`foeSprites`、關卡底圖 `fieldSprites`、地形 `terrainSprites`、Boss `bossSprites`、疊圖 `overlaySprites`、戰場 chrome `chromeSprites`、指揮台 `commandPodium`／`commandPodium1x`、地面 tile `boardTile`；匯出 `combatSpriteSlots`／`allSpriteSlots`／`uiSpriteSlots` 供預載與測試。 |
| `src/art/buildings.ts` | 16 區建築插畫 `BUILDING_ART`（zoneId → WebP 路徑）、`BUILDING_ART_IDS`、`buildingArt(zoneId)` 查詢、載入剪影 `LOADING_ART`。 |
| `src/art/portraits.ts` | 頭像選臉：15 主力 `NAMED_PORTRAIT_IDS`、品階框 `TIER_FRAME`、系別標記 `SYS_MARK`、原型雜湊 `protoPortraitOf`、出口 `portraitOf`／`tierFrameOf`／`sysKeyOf`。 |
| `src/art/items.ts` | 52 檔道具圖標分組（品質框／階標／武器／護甲／兵書／坐騎／資源箱／經驗書／系統道具），匯出 `allItemSlots`／`equipmentSlots`／`frameOf`。 |

### 3.2 主城渲染（`src/ui/city/**`）

| 檔案 | 職責摘要 |
| --- | --- |
| `src/ui/city/CityScreen.tsx` | 主城主螢幕：組裝左欄／底欄／世界層；計算 `v3frame`（`v3CoverFrame`）、`WIDE_WORLD` 超寬 pano 定位（`worldK`、左右延伸 margin、`padTop`）、世界層與大氣疊層掛載。 |
| `src/ui/city/V3WorldLayer.tsx` | v3 世界層：依 `cityLayoutV3.json` 畫建築 sprite、可點多邊形熱區、hover 裁切提亮、名牌 chip（含等級／鎖定／施工槌／進度條／指引旗）；讀 `HUD.buildingBadge`、`HUD.status.lock`、`HUD.status.hammer`。 |
| `src/ui/city/rects.ts` | 版面幾何：`V3_ART_SIZE`（2496×1440）、`WIDE_WORLD`（4096×2000、margin 800、padTop 280、pano 路徑）、`v3CoverFrame`（contain 居中）、`artboardFrame`／`worldBoxToScreen` 座標換算、`cityFrame` 自適應斷點。 |
| `src/ui/city/tokens.ts` | 設計權杖：`ARTBOARD`（2496×1440）、相機縮放／偏移、`STYLE` 配色字體、1280／1920 兩版 UI 節點。 |
| `src/ui/city/v3ZonesWithCalibration.ts` | 校準器快照疊入：把本地校準覆寫的多邊形／名牌偏移套到 v3 zone 上。 |
| `src/ui/city/zoneName.ts` | 名牌顯示名映射（紅線 `label` 不可改，渲染出口統一轉譯；如「校場 → 點兵校場」）。 |
| `src/ui/city/HotspotOutline.tsx` | 舊熱區顯示層：讀 `cityHotspots.json` 多邊形，依 zoom／resScale 繪外框。 |
| `src/ui/city/WorldHotZones.tsx` | 舊灰盒熱區：讀 `data/cityLayout.json`，經 `zoneToProjectedPolygon` 投影到螢幕框。 |
| `src/ui/city/hudAssets.ts` | HUD 素材登記表（見 2.1），統一經 `asset()` 加 BASE_URL 前綴。 |
| `src/ui/city/UpgradeDialog.tsx` | 建築升級彈窗；經 `buildingArt` 取建築插畫。 |
| `src/ui/city/Portrait.tsx` | 武將頭像出口；讀 `portraitOf`／`tierFrameOf`。 |
| `src/ui/city/ForgePanel.tsx`／`GeneralPanel.tsx` | 工坊／武將面板；分別讀 `items.ts` 的箱子／經驗書／系統道具／品質框。 |
| `src/ui/city/parts.tsx`／`PanelHeader.tsx`／`CornerButtons.tsx`／`BottomBar.tsx`／`LeftPanel.tsx` 等 | 面板外框、標頭、頂鈕、底欄、左欄等介面件，多數經 `HUD` 取框體與資源圖示。 |

### 3.3 戰場渲染（`src/ui/battle/**`、`src/ui/BattleCanvas.tsx`、`src/ui/BattleView.tsx`、`src/ui/expedition/**`）

| 檔案 | 職責摘要 |
| --- | --- |
| `src/ui/BattleCanvas.tsx` | 戰棋 Canvas 實繪：預載 `combatSpriteSlots`＋地形＋tile＋疊圖；依 `fieldSprites` 畫底圖、`terrainSprites` 畫地貌、`allySprites`／`foeSprites` 畫兵種、`overlaySprites` 畫選中／移動／攻擊預覽。 |
| `src/ui/BattleView.tsx` | 戰鬥視圖外框：組裝 Canvas 與 chrome（`chromeSprites`、`commandPodium`／`commandPodium1x`）、Boss 預警條、佔位美術 slot 標記。 |
| `src/ui/battle/RealtimeSiegeView.tsx` | 即時攻城視圖（WP-49 系列），戰場佈局與 BGM 掛載。 |
| `src/ui/battle/CinemaOverlay.tsx` | 過場／演出疊層；讀 `portraitOf` 取敵將／武將立繪。 |
| `src/ui/battle/vfx.ts` | 戰場特效繪製（飄字、斬擊、攻擊回饋等）。 |
| `src/ui/expedition/StageMap.tsx` | 關卡地圖；讀 `bossSprites` 取敵將立繪。 |
| `src/ui/expedition/ExpeditionView.tsx` | 征戰視圖；按關卡讀 `fieldSprites` 取底圖背景。 |

---

## 4. 給外部美術的重構對位須知

### 4.1 替換主城全景底圖的規則

1. **維持 4096×2000 超寬 pano**（現行 `city_full_base_v16_pano_4096x2000.jpg`）；核心 **2496×1440** 置中，核心左上角偏移 **(800, 280)**：左 800px、上 280px，左右各 800px 延伸、上下各 280px 延伸。
2. 若新底圖尺寸或核心偏移改動，**必須同步**更新：
   - `data/cityLayoutV3.json` 的 `art.w`／`art.h`／`art.src` 與 17 區 `polygon`／`badge` 座標；
   - `data/cityHotspots.json` 的 `canvas` 與各 `polygon`（舊熱區層）；
   - `src/ui/city/rects.ts` 的 `V3_ART_SIZE`、`WIDE_WORLD`（`src`／`w`／`h`／`margin`／`padTop`）；
   - 相關大氣疊層歸一化常數（`src/vfx/cityAtmosphere.ts` `CITY_ART`）。
3. 紅線檔未見 `[REDLINE-APPROVED]` 一律不得改；換圖若牽動座標，需先走派工流程取得核准，不可美術端自行改 JSON。
4. 核心板上最易被裁切的是 `shrine`（x 8–98）與 `mine`（上沿 y 30–145）；新圖構圖須保住左右上沿建築不被裁出畫面（`v3CoverFrame` 為 contain 居中，非 cover 裁切，但超寬／窄屏縮放仍需留意邊緣）。

### 4.2 視覺與程式硬規矩

- **禁 Q 版**：全倉寫實古風、水墨／青銅／深漆木語言；頭像、建築、兵種精靈、Boss 立繪皆同此基調。
- **`ui-check` 紅線**：`src/ui/city/**` 不得出現 `rgba(` 與 `opacity`（現行基準為 0 處）；配色只用 `tokens.ts` `STYLE` 與 `ui-check.mjs` 白名單 hex。重構主城介面時不得引入新的 rgba／opacity 寫法。
- **全倉零 `console.log`**；除錯走 `@syslog`，不得在交付美術綁定的程式碼留除錯印。
- **存檔相容**：若重構牽動 localStorage 結構，必須向下相容舊存檔（讀檔時做回壓／遷移，不可令舊玩家進度丟失）。
- **文案語言**：遊戲內一律繁體中文，禁簡體；名牌名以 `cityLayoutV3.json` `label` 為準，顯示轉譯走 `zoneName.ts`。
- **圖標規格**：道具圖標正俯視微 3/4、單件居中約 82%、透明底、無文字、左上打光；稀有度由框疊，不畫進圖標本體。
- **精靈槽規格**：兵種 PNG 槽 1024×768、腳底貼底邊；地形為 2× RGBA；Boss 立繪 768×1024 透明 WebP；關卡底圖 1536×1024 無格線，格線由程式疊，不要出含格線母圖（避免疊兩次）。

### 4.3 驗收閘（合併前必跑）

```
npx tsc --noEmit
npx vitest run
node scripts/city-check.mjs
node scripts/ui-check.mjs
node scripts/v3-check.mjs
npm run build
node scripts/check-no-syslog.mjs dist
```

- `v3-check.mjs`：檢查 polygon 頂點在畫布內、badge 落在 polygon 內、17 區兩兩不重疊、底圖存在且尺寸與 `layout.art` 一致、每區有 `label`／`action`。
- `city-check.mjs`：舊 `cityLayout.json` 區塊 id 與次序錨定（md5 比對）。
- `ui-check.mjs`：主城 UI 節點、座標與配色白名單；`src/ui/city/**` 零 rgba／opacity。
- `check-no-syslog.mjs`：建置產物不得殘留除錯 syslog／console 輸出。

> 盤點日期：2026-12-06（HKT）；本文件為純新增交接文件，未改動任何 data/*.json、public/art/**、src/**。
