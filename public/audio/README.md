# 音訊素材對照表（WP-31 建立，WP-31B 落真檔）

`public/audio/` 係音訊系統嘅素材落點。**放檔即生效，唔需要改任何程式碼**：
`src/audio/audioManager.ts` 按下面檔名去 `import.meta.env.BASE_URL + "audio/…"` 取檔，
檔案唔存在或解碼失敗時自動退回 Web Audio 合成（BGM 走 `src/audio/synthBgm.ts`，
SFX 走 `src/audio/richBattleSfx.ts` 多層次擬音引擎），唔會拋錯、唔會刷 console。

## BGM（7 場景，`.mp3`，44.1kHz 立體聲，128kbps，循環曲 ≤ 1MB）

檔名對齊 `BGM_FILES`，**沒有** `bgm_` 前綴。Safari / iOS 不支援 Vorbis，故改用 MP3。
轉檔一律 `-vn`，音軌不含視訊。

| 場景 id | 檔名 | 曲目 | 聽感 | 授權 |
| --- | --- | --- | --- | --- |
| `city` | `bgm/city.mp3` | Kevin MacLeod《Ishikari Lore》 | 古箏與竹笛氣質的柔和東亞民謠，主城長駐 | CC BY 4.0 |
| `strategy` | `bgm/strategy.mp3` | Kevin MacLeod《Eastminster》 | 沉穩古典管弦，內政 | CC BY 4.0 |
| `worldmap` | `bgm/worldmap.mp3` | Kevin MacLeod《Crusade》 | 89 BPM 穩步史詩進行，天下圖 | CC BY 4.0 |
| `battle` | `bgm/battle.mp3` | Kevin MacLeod《Clash Defiant》 | 戰號、銅管、合唱與戰鼓 | CC BY 4.0 |
| `boss_siege` | `bgm/boss_siege.mp3` | Kevin MacLeod《The Descent》 | 更低、更重的攻城壓迫 | CC BY 4.0 |
| `victory` | `bgm/victory.mp3` | Kevin MacLeod《Call to Adventure》開頭號角 | 短凱旋，單次 | CC BY 4.0 |
| `defeat` | `bgm/defeat.mp3` | Kevin MacLeod《Anguish》 | 低沉哀鳴後收束，單次 | CC BY 4.0 |

`city` 取 incompetech《Ishikari Lore》（專輯 Far East，箏與笛）68 秒起的 48 秒，避開 66 秒的低頻重擊；1.2 秒淡入、1.5 秒淡出（淡出起點 46.5 秒）。
`strategy` 沿用先前已淡入淡出的 48 秒剪輯，只改封裝為 MP3。
`worldmap`／`battle`／`boss_siege` 由 incompetech 原檔截 48 秒，1.2 秒淡入、1.5 秒淡出，避免循環硬切。
`victory` 取《Call to Adventure》開頭 14 秒號角；`defeat` 取《Anguish》16 秒起的 18 秒，尾端 3 秒淡出。
《Cartoon Battle》與帶 Theora 視訊軌的舊 `.ogg` 已移除。

## SFX（23 掛點，建議 `.ogg`，每檔 ≤ 40KB）

戰鬥 14：`battle_start` `battle_select` `unit_move_foot` `atk_blade` `atk_archer`
`hit_shield` `atk_cavalry` `skill_cast` `atk_beast` `hit_normal` `hit_crit`
`skill_buff_heal` `unit_down` `loot_drop`

主城 9：`ui_click` `ui_close` `ui_denied` `city_build` `city_coin` `city_recruit`
`equip_toggle` `forge_hit` `quest_complete`

檔名 = 掛點 id，例如 `sfx/atk_blade.ogg`。

### 兵種專屬打擊聲（WP-31B 新增，優先級高於上面 14 個通用掛點）

`sfx/strike/<role>_<phase>.ogg`，`role` ∈ `blade` `spear` `archer` `shield` `cavalry`
`scholar` `beast`，`phase` ∈ `atk` `hit`。共 14 個檔。

例：`sfx/strike/blade_atk.ogg`、`sfx/strike/shield_hit.ogg`、`sfx/strike/beast_atk.ogg`。
缺檔即落 `src/audio/richBattleSfx.ts` 對應合成音色，唔會靜音。

## 合成兜底（`src/audio/richBattleSfx.ts`）

| 兵種 | 出擊 | 受擊 |
| --- | --- | --- |
| 刀 `blade` | 帶通噪聲破空 1400→3400Hz ＋ 2800Hz 金屬高頻交擊 | 3200Hz 高通擦擊 ＋ 2200Hz 方波 |
| 戟 `spear` | 900→2100Hz 帶通（Q2.2）＋ 木桿低頻 260Hz ＋ 金屬短鳴 | 820Hz 低通 ＋ 1700→900Hz |
| 弓 `archer` | 430Hz 弦震 ＋ 2000→4200Hz 箭風 | 620Hz 低通 ＋ 340Hz 木聲 |
| 盾 `shield` | 92Hz 厚實前撞 ＋ 430Hz 低通 | 68Hz 正弦 ＋ 380Hz 低通 ＋ 240→150Hz |
| 騎 `cavalry` | 四連踏蹄（280Hz 低通 ×4，間隔 56ms）＋ 88Hz 重撞 | 320→150Hz 鋸齒馬嘶 ＋ 520Hz 撞擊 |
| 學者 `scholar` | 180→1400Hz 掃頻蓄力 ＋ 1800Hz 雷火 ＋ 880/1320Hz 鐘鳴 | 900→300Hz 濾波下沉 |
| 神獸 `beast` | 62→38Hz 鋸齒咆哮 ＋ 190Hz 低通重震 | 52Hz 重鼓 0.7s ＋ 160Hz 低通 |
| 暴擊 `hit_crit` | — | 5200Hz 鈸響 ＋ 55Hz 重鼓 ＋ 880Hz |
| 進場 `battle_start` | — | 雙連 62Hz 大鼓（間隔 240ms） |

## 授權署名（CC BY 4.0 必需）

七首 BGM 皆為 Kevin MacLeod（incompetech.com）作品，授權 Creative Commons Attribution 4.0。
本專案有做截段、淡入淡出與 MP3 轉檔。

> Ishikari Lore Kevin MacLeod (incompetech.com)
> Licensed under Creative Commons: By Attribution 4.0
> http://creativecommons.org/licenses/by/4.0/
>
> 《Ishikari Lore》《Eastminster》《Crusade》《Clash Defiant》《The Descent》《Call to Adventure》《Anguish》
>
> 其餘六首同樣為 Kevin MacLeod (incompetech.com)，Licensed under Creative Commons: By Attribution 4.0。

署名在主城右上音量浮卡（`data-ui-id="audio_credit"`），曲名由 `BGM_CREDITS` 列出。
Kenney（CC0）仍是音效素材的預定來源；目前音效缺檔時走合成兜底。

## 轉檔

```bash
# 循環 BGM：截段＋淡入淡出＋mp3（-vn 去掉任何視訊軌）
ffmpeg -ss 20 -t 48 -i in.mp3 -map 0:a:0 -vn \
  -af "afade=t=in:st=0:d=1.2,afade=t=out:st=46.5:d=1.5" \
  -ac 2 -ar 44100 -c:a libmp3lame -b:a 128k out.mp3
# 短音效
ffmpeg -i in.wav -c:a libvorbis -q:a 4 -ar 44100 out.ogg
```
