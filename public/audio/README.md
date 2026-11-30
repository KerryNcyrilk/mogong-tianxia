# 音訊素材對照表（WP-31 建立，WP-31B 落真檔）

`public/audio/` 係音訊系統嘅素材落點。**放檔即生效，唔需要改任何程式碼**：
`src/audio/audioManager.ts` 按下面檔名去 `import.meta.env.BASE_URL + "audio/…"` 取檔，
檔案唔存在或解碼失敗時自動退回 Web Audio 合成（BGM 走 `src/audio/synthBgm.ts`，
SFX 走 `src/audio/richBattleSfx.ts` 多層次擬音引擎），唔會拋錯、唔會刷 console。

## BGM（7 場景，`.ogg`，每首 ≤ 1.5MB，44.1kHz 立體聲）

| 場景 id | 檔名 | 現狀 | 來源 |
| --- | --- | --- | --- |
| `city` | `bgm/city.ogg` | **已落真檔** 526KB／48s | Kevin MacLeod《Heroic Age》CC BY 4.0 |
| `strategy` | `bgm/strategy.ogg` | **已落真檔** 492KB／48s | Kevin MacLeod《Eastminster》CC BY 4.0 |
| `worldmap` | `bgm/worldmap.ogg` | 合成兜底 | 待補（暫共用 strategy 質感） |
| `battle` | `bgm/battle.ogg` | **已落真檔** 515KB／48s | Kevin MacLeod《Cartoon Battle》CC BY 4.0 |
| `boss_siege` | `bgm/boss_siege.ogg` | **已落真檔** 441KB／48s | Kevin MacLeod《Asian Drums》CC BY 4.0 |
| `victory` | `bgm/victory.ogg` | 合成兜底（單次） | 待補 |
| `defeat` | `bgm/defeat.ogg` | 合成兜底（單次） | 待補 |

四首真檔皆以 `ffmpeg` 由 incompetech.com 原始 MP3 截 48 秒、加 1.2s 淡入／1.5s 淡出
（循環接縫自然），轉 `libvorbis` 104kbps 立體聲。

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

本專案已內嵌四首 Kevin MacLeod 曲目，依 CC BY 4.0 需署名：

> Music by Kevin MacLeod (incompetech.com)
> Licensed under Creative Commons: By Attribution 4.0 License
> http://creativecommons.org/licenses/by/4.0/
>
> 《Heroic Age》《Eastminster》《Cartoon Battle》《Asian Drums》

署名行已放在主城右上音量浮卡（`data-ui-id="audio_credit"`）。任何新增 CC BY 素材都要同步更新本表與署名行。

## 轉檔

```bash
# 一般 BGM：截段＋淡入淡出＋ogg
ffmpeg -ss 15 -t 48 -i in.mp3 -af "afade=t=in:st=0:d=1.2,afade=t=out:st=46.5:d=1.5" \
  -ac 2 -ar 44100 -c:a libvorbis -b:a 104k out.ogg
# 短音效
ffmpeg -i in.wav -c:a libvorbis -q:a 4 -ar 44100 out.ogg
```
