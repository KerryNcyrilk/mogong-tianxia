import { describe, expect, it } from "vitest"
import audioSource from "../src/audio/audioManager.ts?raw"
import synthSource from "../src/audio/synthBgm.ts?raw"
import cornerSource from "../src/ui/city/CornerButtons.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import battleSource from "../src/ui/BattleView.tsx?raw"
import expeditionSource from "../src/ui/expedition/ExpeditionView.tsx?raw"
import {
  AUDIO_KEY,
  BGM_FILES,
  BGM_SCENES,
  BGM_SCENE_GAIN,
  DEFAULT_AUDIO,
  FADE_MS,
  ONE_SHOT_SCENES,
  SFX_FILES,
  SFX_IDS,
  SFX_SYNTH,
  audioUrl,
  bgmPlayVolume,
  clamp01,
  decodeAudioSettings,
  encodeAudioSettings,
  normalizeAudioSettings,
} from "../src/audio/audioManager.ts"
import { playStrike, roleOfType } from "../src/audio/richBattleSfx.ts"

describe("WP-31 音訊系統：BGM 7 場景與 23 SFX", () => {
  it("7 大 BGM 場景齊備，檔名一律 .mp3 且落在 bgm/", () => {
    expect(BGM_SCENES.length).toBe(7)
    expect([...BGM_SCENES]).toEqual(["city", "strategy", "worldmap", "battle", "boss_siege", "victory", "defeat"])
    for (const scene of BGM_SCENES) {
      const file = BGM_FILES[scene]
      expect(file.startsWith("bgm/")).toBe(true)
      expect(file.endsWith(".mp3")).toBe(true)
      expect(file.includes("bgm_")).toBe(false)
    }
    expect(ONE_SHOT_SCENES).toEqual(["victory", "defeat"])
  })

  it("23 個 SFX 掛點＝14 戰鬥＋9 主城，檔名＝id.ogg", () => {
    expect(SFX_IDS.length).toBe(23)
    const battle = SFX_IDS.slice(0, 14)
    const town = SFX_IDS.slice(14)
    expect(battle).toEqual([
      "battle_start",
      "battle_select",
      "unit_move_foot",
      "atk_blade",
      "atk_archer",
      "hit_shield",
      "atk_cavalry",
      "skill_cast",
      "atk_beast",
      "hit_normal",
      "hit_crit",
      "skill_buff_heal",
      "unit_down",
      "loot_drop",
    ])
    expect(town).toEqual([
      "ui_click",
      "ui_close",
      "ui_denied",
      "city_build",
      "city_coin",
      "city_recruit",
      "equip_toggle",
      "forge_hit",
      "quest_complete",
    ])
    for (const id of SFX_IDS) {
      expect(SFX_FILES[id]).toBe(`sfx/${id}.ogg`)
    }
  })

  it("每個 SFX 都有合成兜底，缺檔不會靜默成錯誤", () => {
    for (const id of SFX_IDS) {
      expect(typeof SFX_SYNTH[id]).toBe("function")
    }
  })
})

describe("WP-31 音量設定持久化", () => {
  it("壞 JSON／空值一律回預設，不 throw", () => {
    expect(decodeAudioSettings(null)).toEqual(DEFAULT_AUDIO)
    expect(decodeAudioSettings("not json")).toEqual(DEFAULT_AUDIO)
    expect(decodeAudioSettings("{}")).toEqual(DEFAULT_AUDIO)
  })

  it("數值越界夾回 0–1，muted 只認 true", () => {
    expect(clamp01(-3)).toBe(0)
    expect(clamp01(2)).toBe(1)
    expect(clamp01(Number.NaN)).toBe(0)
    const fixed = normalizeAudioSettings({ muted: "1", bgm: 3, sfx: -1 })
    expect(fixed).toEqual({ muted: false, bgm: 1, sfx: 0 })
  })

  it("encode／decode 往返一致，鍵名為 mogong.audio.v1", () => {
    const value = { muted: true, bgm: 0.4, sfx: 0.9 }
    expect(decodeAudioSettings(encodeAudioSettings(value))).toEqual(value)
    expect(AUDIO_KEY).toBe("mogong.audio.v1")
    expect(audioSource).toContain("mogong.audio.v1")
  })
})

describe("WP-31 路徑與播放行為契約", () => {
  it("用 import.meta.env.BASE_URL 拼路徑（GitHub Pages 子路徑不會 404）", () => {
    expect(audioSource).toContain("import.meta.env.BASE_URL")
    const url = audioUrl(BGM_FILES.city)
    expect(url).toContain("/audio/bgm/city.mp3")
    expect(url.includes("//audio")).toBe(false)
    expect(FADE_MS).toBe(500)
  })

  it("首次手勢解鎖＋切場景淡出舊曲＋靜音即刻停", () => {
    expect(audioSource).toContain("markAudioUnlocked")
    expect(audioSource).toContain('"pointerdown"')
    expect(audioSource).toContain('"keydown"')
    expect(audioSource).toContain("quietStop(previous")
    expect(audioSource).toContain("stopSynthBgm()")
    expect(audioSource).toContain("el.volume = 0")
  })

  it("缺檔／解碼失敗退回合成兜底（BGM 走 synthBgm、SFX 走 sfx.ts）", () => {
    expect(audioSource).toContain("failedFiles")
    expect(audioSource).toContain("synthFallback")
    expect(audioSource).toContain("startSynthBgm")
    expect(audioSource).toContain('addEventListener("error"')
    expect(audioSource).toContain("SFX_SYNTH[id]")
    // 合成 BGM 為五聲音階，唔靠外部檔案
    expect(synthSource).toContain("SCALE")
    expect(synthSource).toContain("SCENE_MUSIC")
    for (const scene of BGM_SCENES) expect(synthSource).toContain(`${scene}:`)
  })

  it("零 console.log／console.error（no-syslog 閘不受影響）", () => {
    expect(audioSource.includes("console.")).toBe(false)
    expect(synthSource.includes("console.")).toBe(false)
  })
})

describe("WP-31 UI 與場景接線", () => {
  it("頂欄音效鈕開浮卡：一鍵靜音＋BGM/SFX 兩條滑桿＋署名", () => {
    expect(cornerSource).toContain('data-ui-id="audio_card"')
    expect(cornerSource).toContain('data-ui-id="audio_mute"')
    expect(cornerSource).toContain('data-ui-id="audio_bgm_slider"')
    expect(cornerSource).toContain('data-ui-id="audio_sfx_slider"')
    expect(cornerSource).toContain('data-ui-id="audio_credit"')
    expect(cornerSource).toContain("CC BY 4.0")
    expect(cornerSource).toContain("CC0")
    // 色票只用 11 色白名單，無 rgba／半透明
    expect(cornerSource.includes("rgba(")).toBe(false)
  })

  it("主城與建築彈窗共用 city，只有天下圖切 worldmap，戰場交給 ExpeditionView", () => {
    expect(screenSource).toContain('import { getAudioSettings, playBgm, playSfx, setAudioMuted, setBgmVolume, setSfxVolume, subscribeAudio')
    expect(screenSource).toContain('const townScene: BgmScene = mapOpen && gateTab === "world" ? "worldmap" : "city"')
    expect(screenSource).not.toContain('? "strategy" : "city"')
    expect(screenSource).toContain("if (stageId === null && siegeRun === null) playBgm(townScene)")
    expect(screenSource).toContain("[townScene, stageId, siegeRun]")
  })

  it("戰鬥／S9 以上／勝敗短樂各自掛對場景與打擊聲", () => {
    expect(expeditionSource).toContain('stage.id === "s_julu" || stage.id === "s_moshou" || stage.level >= 16 ? "boss_siege" : "battle"')
    expect(expeditionSource).toContain('playBgm("city")')
    expect(expeditionSource).toContain('settled.report.outcome === "win" ? "victory" : "defeat"')
    expect(battleSource).toContain("playBattleStrike(actor?.type")
    expect(battleSource).toContain('playSfx("hit_crit")')
    expect(battleSource).toContain('playSfx("unit_down")')
    expect(battleSource).toContain('playSfx("battle_start")')
  })

  it("素材目錄與對照表已備妥，放檔即生效", () => {
    expect(audioSource).toContain('bgm/city.mp3')
    expect(audioSource).toContain("sfx/${id}.ogg")
  })
})

describe("WP-31D 逐場景響度補償", () => {
  it("battle 響度補償低於主城，避免入戰鬥突然響 13dB", () => {
    expect(BGM_SCENE_GAIN.city).toBe(1)
    expect(BGM_SCENE_GAIN.battle).toBeLessThan(0.5)
    expect(BGM_SCENE_GAIN.boss_siege).toBeLessThan(BGM_SCENE_GAIN.city)
    expect(BGM_SCENE_GAIN.worldmap).toBeLessThan(1)
    expect(bgmPlayVolume(1, "battle")).toBe(BGM_SCENE_GAIN.battle)
    expect(bgmPlayVolume(1, "city")).toBe(1)
    expect(bgmPlayVolume(0.5, null)).toBe(0.5)
  })

  it("音量設定變更與解鎖淡入都經同一支換算", () => {
    expect(audioSource).toContain("bgmPlayVolume(settings.bgm, currentScene)")
    expect(audioSource).toContain("bgmPlayVolume(next.bgm, currentScene)")
    expect(audioSource).toContain("fade(0, bgmPlayVolume(settings.bgm, scene), el)")
  })
})

describe("Item 64 修復：playBattleStrike 支援 bow 與 halberd", () => {
  it("playBattleStrike 改用 roleOfType，bow 與 halberd 皆能解析並播放擬音", () => {
    expect(audioSource).toContain("const resolved = roleOfType(role)")
    expect(roleOfType("bow")).toBe("archer")
    expect(roleOfType("halberd")).toBe("spear")
    expect(roleOfType("blade")).toBe("blade")
    expect(roleOfType("shield")).toBe("shield")
    expect(roleOfType("cavalry")).toBe("cavalry")
    expect(roleOfType("scholar")).toBe("scholar")
    expect(roleOfType("beast")).toBe("beast")
    expect(playStrike(roleOfType("bow")!, "atk")).toBe(true)
    expect(playStrike(roleOfType("bow")!, "hit")).toBe(true)
    expect(playStrike(roleOfType("halberd")!, "atk")).toBe(true)
    expect(playStrike(roleOfType("halberd")!, "hit")).toBe(true)
  })
})
