# WP-31B 史詩 BGM 落真檔 ＋ 多層次戰鬥音效

## 派單

`queue/20261130-2217-from-gemini-TASK-WP31B-EPIC-AUDIO.md`：
Kerry 實測反映「BGM 唔好聽、戰鬥音效太簡單」，主城要宏偉史詩感。

## (a) 真實管弦 BGM — **成功抓到真 `.ogg`**

雲主機可直連 `incompetech.com`（經代理 200/206）。四首全部由原始 MP3 截段轉檔落盤：

| 落點 | 曲目（Kevin MacLeod，CC BY 4.0） | 檔案 | 時長 | 位元率 |
| --- | --- | --- | --- | --- |
| `public/audio/bgm/bgm_city.ogg` | **Heroic Age**（USUAN1100848） | 526KB | 48s | 100kbps |
| `public/audio/bgm/bgm_battle.ogg` | **Cartoon Battle**（USUAN1100300） | 515KB | 48s | 96kbps |
| `public/audio/bgm/bgm_boss_siege.ogg` | **Asian Drums**（USUAN1100396） | 441KB | 48s | 86kbps |
| `public/audio/bgm/bgm_strategy.ogg` | **Eastminster**（USUAN1100719） | 492KB | 48s | 98kbps |

轉檔指令（每首）：`ffmpeg -ss 15 / -ss 10 -t 48 -i <mp3> -af "afade=t=in:st=0:d=1.2,afade=t=out:st=46.5:d=1.5" -ac 2 -ar 44100 -c:a libvorbis -b:a 104k`

- 全部 ≤ 1.8MB（最大 526KB）；
- 加淡入 1.2s／淡出 1.5s，循環接縫唔會硬切；
- `ffprobe` 覆核四首皆 `48.000000s`，`dist/audio/bgm/` 同步 2.0MB。

`bgm_worldmap` / `bgm_victory` / `bgm_defeat` 暫仍走合成兜底（派單未指定曲目）。

署名：`public/audio/README.md` 已補完整 CC BY 4.0 署名段落；音量浮卡 `data-ui-id="audio_credit"` 既有署名行保留。

## (b) 多層次擬音引擎 `src/audio/richBattleSfx.ts`（新檔）

零外部素材、全 Web Audio 即時合成，三層堆疊（噪聲層／音調層／低頻鼓 body），每層獨立 `try/catch`，**保證零拋錯、零 console**。

七兵種 × 出擊／受擊 + 暴擊 + 戰鼓，參數見 `public/audio/README.md` 對照表。摘要：

- 刀：帶通 1400→3400Hz 破空 ＋ 2800Hz 金屬交擊
- 戟：900→2100Hz（Q2.2）＋ 木桿 260Hz ＋ 金屬短鳴
- 弓：430Hz 弦震 ＋ 2000→4200Hz 箭風
- 盾：68Hz 正弦 ＋ 380Hz 低通 ＋ 240→150Hz（最厚悶）
- 騎：四連踏蹄 280Hz ×4（間隔 56ms）＋ 88Hz 重撞
- 學者：180→1400Hz 掃頻蓄力 ＋ 1800Hz 雷火 ＋ 880/1320Hz 鐘鳴
- 神獸：62→38Hz 鋸齒咆哮 ＋ 190Hz 低通重震
- 暴擊：5200Hz 鈸 ＋ 55Hz 重鼓 ＋ 880Hz
- 進場：雙連 62Hz 大鼓（間隔 240ms）

API：`playStrike(role, phase)`（未知兵種回 `false`）、`roleOfType()`（`UnitType` 映射：`halberd→spear`、`bow→archer`）、`roleOf()`（中英混合名）、`RICH_BATTLE_SFX`（14 個戰鬥掛點兜底表）。

`src/ui/city/sfx.ts` 加兩個 export：`sfxContext()`／`sfxPeak()`，令新引擎共用同一個 AudioContext 與靜音／音量閘門（不會出現兩套音量）。

## (c) 接線

- `audioManager.SFX_SYNTH`：14 個戰鬥掛點全部改指 `RICH_BATTLE_SFX.*`，主城 9 個保留原五聲；
- `audioManager.playBattleStrike(role, phase)`：先試 `sfx/strike/<role>_<phase>.ogg` 真音檔，缺檔即落合成；
- `BattleView`：
  - 玩家出手 → `playBattleStrike(board.units.find(...)?.type, "atk")`
  - 敵方自動回合 → `playBattleStrike(actor?.type, "atk")`
  - 受擊 VFX → 暴擊仍 `playSfx("hit_crit")`，其餘 `playBattleStrike(target?.type, "hit")`
  - 入場 `battle_start`、倒下 `unit_down` 保留
  - **已無任何 `playSfx("atk_blade")` 硬編碼**

## 真音效檔（SFX）

嘗試 `commons.wikimedia.org` API（空回應／被阻）與 GitHub CC0 搜尋（0 結果），未取得可用冷兵器 WAV；
故 14 個兵種音效以合成引擎交付（派單允許），並預留 `public/audio/sfx/strike/` 目錄，日後放檔即生效。

## 驗證

| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | PASS |
| `npx vitest run` | **57 files / 539 passed**（含新增 `wp31b-rich-battle-sfx.test.ts` 11 條） |
| `node scripts/city-check.mjs` | PASS |
| `node scripts/ui-check.mjs` | 7/7 PASS |
| `node scripts/v3-check.mjs` | 16 zones PASS |
| `npm run build` | 846ms |
| `node scripts/check-no-syslog.mjs dist` | 15 js／0 hits |

## 測試調整

- `tests/wp31-audio-manager.test.ts`：`playSfx("atk_blade")` 契約 → `playBattleStrike(actor?.type`（BattleView 已改按兵種發聲）。
- 新增 `tests/wp31b-rich-battle-sfx.test.ts`（11 條）：七兵種 atk/hit 全覆蓋、未知兵種回 false 零拋錯、`UnitType` 映射、中文兵種識別、14 鍵覆蓋率、暴擊／戰鼓為獨立函數、`strikeFile` 路徑、`playBattleStrike` 在靜音／未解鎖／未知兵種下零拋錯、`BattleView` 無 `atk_blade` 硬編碼、全檔零 `console.`。

## 紅線

`data/*.json`、`public/art/v3/**`、`public/art/ui/**` 零改動。
