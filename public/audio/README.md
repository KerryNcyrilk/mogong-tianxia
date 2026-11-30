# 音訊素材對照表（WP-31）

`public/audio/` 係 WP-31 音訊系統嘅素材落點。**放檔即生效，唔需要改任何程式碼**：
`src/audio/audioManager.ts` 按下面檔名去 `import.meta.env.BASE_URL + "audio/…"` 取檔，
檔案唔存在或解碼失敗時自動退回 Web Audio 合成（BGM 走 `src/audio/synthBgm.ts`，
SFX 走 `src/ui/city/sfx.ts` 五聲），唔會拋錯、唔會刷 console。

## BGM（7 場景，建議 `.ogg`，每首 ≤ 1.5MB，44.1kHz 單聲道或立體聲）

| 場景 id | 檔名 | 用途 |
| --- | --- | --- |
| `city` | `bgm/city.ogg` | 主城（默認循環） |
| `strategy` | `bgm/strategy.ogg` | 校場／酒館／書院／工坊等內政彈窗 |
| `worldmap` | `bgm/worldmap.ogg` | 出征選關、40×40 天下圖 |
| `battle` | `bgm/battle.ogg` | 一般戰鬥 S1–S8、古塔 |
| `boss_siege` | `bgm/boss_siege.ogg` | S9–S10、北門烽火 |
| `victory` | `bgm/victory.ogg` | 大捷短樂（單次，唔循環） |
| `defeat` | `bgm/defeat.ogg` | 惜敗短樂（單次，唔循環） |

## SFX（23 掛點，建議 `.ogg`，每檔 ≤ 40KB）

戰鬥 14：`battle_start` `battle_select` `unit_move_foot` `atk_blade` `atk_archer`
`hit_shield` `atk_cavalry` `skill_cast` `atk_beast` `hit_normal` `hit_crit`
`skill_buff_heal` `unit_down` `loot_drop`

主城 9：`ui_click` `ui_close` `ui_denied` `city_build` `city_coin` `city_recruit`
`equip_toggle` `forge_hit` `quest_complete`

檔名 = 掛點 id，例如 `sfx/atk_blade.ogg`。

## 建議開源來源（CC0／CC BY 4.0，可商用）

- Kenney `Music Jingles`（CC0）→ `victory` / `defeat`
- Kenney `RPG Audio`、`Impact Sounds`、`Interface Sounds`（CC0）→ SFX 大部分
- Kevin MacLeod `Shenyang` / `Eastminster` / `Heroic Age` / `Asian Drums`（CC BY 4.0）→ BGM
  （CC BY 需在遊戲內署名，署名行已放在音量浮卡底部）
- BiteMe Games `Chinese Game Music`（免費商用免署名）→ `city` / `battle`

## 轉檔

```bash
ffmpeg -i in.wav -c:a libvorbis -q:a 4 -ar 44100 out.ogg
```

## 授權署名

現時專案未內嵌第三方音檔，全部走合成兜底，故無需署名。
一旦放入 CC BY 4.0 素材，請在音量浮卡署名行補上作者與曲名，並更新本表。
