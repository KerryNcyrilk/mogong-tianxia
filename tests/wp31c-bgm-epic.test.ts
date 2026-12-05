import fs from "node:fs"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const synth = vi.hoisted(() => ({
  startSynthBgm: vi.fn(),
  stopSynthBgm: vi.fn(),
  setSynthBgmVolume: vi.fn(),
}))

vi.mock("../src/audio/synthBgm.ts", () => ({
  startSynthBgm: synth.startSynthBgm,
  stopSynthBgm: synth.stopSynthBgm,
  setSynthBgmVolume: synth.setSynthBgmVolume,
}))

import {
  BGM_CREDITS,
  BGM_FILES,
  BGM_SCENES,
  DEFAULT_AUDIO,
  FADE_MS,
  bgmPlayVolume,
  currentBgmScene,
  markAudioUnlocked,
  playBgm,
  resetAudioManagerForTest,
  setAudioMuted,
  setBgmVolume,
} from "../src/audio/audioManager.ts"

class FakeAudio {
  static instances: FakeAudio[] = []
  volume = 1
  loop = false
  preload = ""
  paused = true
  currentTime = 0
  src: string
  playCount = 0
  constructor(src?: string) {
    this.src = src ?? ""
    FakeAudio.instances.push(this)
  }
  play(): Promise<void> {
    this.playCount += 1
    this.paused = false
    return Promise.resolve()
  }
  pause(): void {
    this.paused = true
  }
  load(): void {}
  addEventListener(): void {}
  removeAttribute(): void {}
}

function installBrowser(): void {
  FakeAudio.instances = []
  vi.stubGlobal("Audio", FakeAudio)
  vi.stubGlobal("window", globalThis)
  vi.stubGlobal("document", {
    addEventListener(): void {},
    removeEventListener(): void {},
  })
}

describe("WP-31C 真 BGM 檔與播放狀態機", () => {
  const audioDir = path.join(process.cwd(), "public", "audio")

  it("每個場景的 public/audio 檔都在磁碟上，而且不是空檔", () => {
    const names = fs.readdirSync(path.join(audioDir, "bgm")).filter((name) => !name.startsWith(".")).sort()
    expect(names.some((name) => name.startsWith("bgm_") || name.endsWith(".ogg"))).toBe(false)
    expect(names).toEqual(BGM_SCENES.map((scene) => path.posix.basename(BGM_FILES[scene])).sort())
    for (const scene of BGM_SCENES) {
      const relative = BGM_FILES[scene]
      expect(relative.endsWith(".mp3")).toBe(true)
      expect(relative.includes("bgm_")).toBe(false)
      const file = path.join(audioDir, relative)
      const stat = fs.statSync(file)
      expect(stat.isFile()).toBe(true)
      expect(stat.size).toBeGreaterThan(0)
      const header = fs.readFileSync(file).subarray(0, 3).toString("latin1")
      expect(header === "ID3" || header.charCodeAt(0) === 0xff).toBe(true)
      expect(BGM_CREDITS[scene].artist.length).toBeGreaterThan(0)
      expect(BGM_CREDITS[scene].title.length).toBeGreaterThan(0)
      expect(BGM_CREDITS[scene].license.length).toBeGreaterThan(0)
    }
  })

  it("主城署名鎖《Ishikari Lore》與 CC BY 4.0，其他場景曲名不變", () => {
    expect(BGM_CREDITS.city).toEqual({
      title: "Ishikari Lore",
      artist: "Kevin MacLeod",
      license: "CC BY 4.0",
      source: "https://incompetech.com",
    })
    expect(BGM_CREDITS.strategy.title).toBe("Eastminster")
    expect(BGM_CREDITS.worldmap.title).toBe("Crusade")
    expect(BGM_CREDITS.battle.title).toBe("Clash Defiant")
    expect(BGM_CREDITS.boss_siege.title).toBe("The Descent")
    expect(BGM_CREDITS.victory.title).toBe("Call to Adventure")
    expect(BGM_CREDITS.defeat.title).toBe("Anguish")
    for (const scene of BGM_SCENES) {
      if (scene === "city") continue
      expect(BGM_CREDITS[scene].artist).toBe("Kevin MacLeod")
      expect(BGM_CREDITS[scene].license).toBe("CC BY 4.0")
      expect(BGM_CREDITS[scene].source).toBe("https://incompetech.com")
    }
  })

  describe("解鎖與解除靜音", () => {
    beforeEach(() => {
      installBrowser()
      resetAudioManagerForTest()
      synth.startSynthBgm.mockClear()
      synth.stopSynthBgm.mockClear()
      vi.useFakeTimers()
    })

    afterEach(() => {
      resetAudioManagerForTest()
      vi.useRealTimers()
      vi.unstubAllGlobals()
    })

    it("首屏未解鎖不會疊播合成音，解鎖後才淡入目標音量", () => {
      setBgmVolume(0.4)
      playBgm("city")
      const el = FakeAudio.instances[0]
      expect(el).toBeTruthy()
      expect(el.src).toContain("/audio/bgm/city.mp3")
      expect(el.volume).toBe(0)
      expect(el.paused).toBe(true)
      expect(el.playCount).toBe(0)
      expect(synth.startSynthBgm).not.toHaveBeenCalled()

      markAudioUnlocked()
      expect(synth.stopSynthBgm).toHaveBeenCalled()
      expect(synth.startSynthBgm).not.toHaveBeenCalled()
      expect(el.playCount).toBe(1)
      expect(el.paused).toBe(false)
      expect(el.volume).toBe(0)

      vi.advanceTimersByTime(FADE_MS)
      expect(el.volume).toBeCloseTo(0.4, 5)
      expect(synth.startSynthBgm).not.toHaveBeenCalled()
    })

    it("靜音後解除靜音會續播 currentAudio 並恢復目標音量", () => {
      setBgmVolume(0.7)
      playBgm("battle")
      markAudioUnlocked()
      vi.advanceTimersByTime(FADE_MS)
      const el = FakeAudio.instances[0]
      expect(el.volume).toBeCloseTo(bgmPlayVolume(0.7, currentBgmScene()), 5)
      expect(el.paused).toBe(false)

      setAudioMuted(true)
      expect(el.paused).toBe(true)
      expect(el.volume).toBe(0)
      expect(synth.startSynthBgm).not.toHaveBeenCalled()

      const plays = el.playCount
      setAudioMuted(false)
      expect(el.playCount).toBe(plays + 1)
      expect(el.paused).toBe(false)
      expect(el.volume).toBeCloseTo(bgmPlayVolume(0.7, currentBgmScene()), 5)
      expect(synth.startSynthBgm).not.toHaveBeenCalled()
      expect(DEFAULT_AUDIO.bgm).toBeGreaterThan(0)
    })
  })
})
