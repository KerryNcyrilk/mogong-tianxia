# WP-31 音訊系統（BGM ＋ SFX）

派單：`queue/20261130-0825-from-gemini-TASK-WP31-AUDIO-SYSTEM.md`（Gemini → 豆包）
分支：`wp31-audio`　基線：`4075827`（WP-30）

## 做咗乜

1. **`src/audio/audioManager.ts`**（新）
   - 7 大 BGM 場景：`city` / `strategy` / `worldmap` / `battle` / `boss_siege` / `victory` / `defeat`，
     路徑全部 `import.meta.env.BASE_URL + "audio/…"`，GitHub Pages 子路徑唔會走錯。
   - 23 個 SFX 掛點：14 戰鬥（`battle_start` `battle_select` `unit_move_foot` `atk_blade` `atk_archer`
     `hit_shield` `atk_cavalry` `skill_cast` `atk_beast` `hit_normal` `hit_crit` `skill_buff_heal`
     `unit_down` `loot_drop`）＋ 9 主城（`ui_click` `ui_close` `ui_denied` `city_build` `city_coin`
     `city_recruit` `equip_toggle` `forge_hit` `quest_complete`）。
   - 500ms 交叉淡入淡出；`victory` / `defeat` 為一次性短樂（`loop=false`，播完回 null）。
   - 首次 `pointerdown` / `keydown` 自動解鎖，未解鎖前所有播放請求吞掉，唔會出瀏覽器警告。
   - 音量／靜音持久化 `localStorage["mogong.audio.v1"]`，並同步舊 `mogong.sfx.*` 鍵，
     令合成兜底同新音檔用同一條音量。
   - 缺檔／解碼失敗：`failedFiles` 快取 + 自動退回合成，唔 throw、唔寫任何除錯訊息。

2. **`src/audio/synthBgm.ts`**（新，BGM 合成兜底）
   - 五聲音階（宮商角徵羽）＋低音 drone，7 場景各有基音／BPM／旋律型；
   - 冇放 `.ogg` 都聽得到 BGM，放檔後自動改用真檔。

3. **SFX 合成兜底**：沿用 `src/ui/city/sfx.ts` 五聲（`sfxClick` / `sfxBell` / `sfxHorn` /
   `sfxClash` / `sfxDrum` / `sfxCrit`），23 個 id 全部有對應映射。

4. **UI**：`CornerButtons.tsx` 音效鈕改開「音量浮卡」（`audio_card`）
   - `audio_mute` 一鍵靜音／恢復；
   - `audio_bgm_slider`、`audio_sfx_slider` 獨立滑桿（0–100%）；
   - `audio_credit` 一行開源署名（Kenney CC0／Kevin MacLeod CC BY 4.0）；
   - 全部用 11 色白名單，無 rgba／半透明，ui-check 通過。

5. **場景接線**
   - `CityScreen`：主城 `city`；開酒館／校場／書院／工坊／兵營／市集／武將面板／升級彈窗 → `strategy`；
     開天下圖 tab → `worldmap`；`stageId !== null` 時交棒 `ExpeditionView`（避免互相覆蓋）。
   - `ExpeditionView`：入場 `battle`（`stage.level >= 9` 轉 `boss_siege`），結算 `win` → `victory`，
     其餘 → `defeat`；離場 `cleanup` 回 `city`（修白屏後路徑亦唔會殘留戰鬥曲）。
   - `BattleView`：`battle_start` 入場一次（唔跟回合重播）；攻擊 `atk_blade`、暴擊 `hit_crit`、
     全滅 `unit_down`。
   - `CityScreen` 內 20 處舊 `sfxBell/sfxClick/sfxHorn` 全數改走 `playSfx(...)`，對應
     `city_build` / `city_coin` / `city_recruit` / `forge_hit` / `quest_complete` / `ui_click` / `ui_denied`。

6. **素材落點**：`public/audio/bgm/`、`public/audio/sfx/`（各留 `.gitkeep`）＋
   `public/audio/README.md` 檔名對照表、建議 CC0／CC BY 來源、ffmpeg 轉檔指令。

## 驗證（`4075827` 基線 → 本包）

| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | PASS |
| `npx vitest run` | 55 檔／518 條 全 PASS（新增 `wp31-audio-manager.test.ts` 14 條） |
| `node scripts/city-check.mjs` | 31 區／overlap 0 |
| `node scripts/ui-check.mjs` | 7 項 PASS |
| `node scripts/v3-check.mjs` | 16 zones／2496×1440／overlaps 0 |
| `npm run build` | PASS |
| `node scripts/check-no-syslog.mjs dist` | 15 js／0 hits |

## 已知限制

- **未內嵌任何第三方音檔**：雲主機對 Kenney（403）等站點冇穩定直連，故本包只備目錄＋對照表＋合成兜底。
  放 `.ogg` 入 `public/audio/` 即生效，唔需要改碼。
- 合成 BGM 係程式化五聲音階，聽感樸素，屬兜底而非成品配樂。
- 音量浮卡只喺主城頂欄；戰場畫面內暫無獨立音量入口（可用 Esc／回城主城調）。
- 未做「BGM 與 SFX 各自淡出時長」差異化，統一 500ms。
