import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const synth = vi.hoisted(() => ({
  startSynthBgm: vi.fn(),
  stopSynthBgm: vi.fn(),
  setSynthBgmVolume: vi.fn(),
  synthBgmPlaying: vi.fn(() => null),
}))

vi.mock("../src/audio/synthBgm.ts", () => ({
  startSynthBgm: synth.startSynthBgm,
  stopSynthBgm: synth.stopSynthBgm,
  setSynthBgmVolume: synth.setSynthBgmVolume,
  synthBgmPlaying: synth.synthBgmPlaying,
}))

import {
  FADE_MS,
  bgmPlayVolume,
  currentBgmScene,
  markAudioUnlocked,
  playBgm,
  resetAudioManagerForTest,
  setBgmVolume,
  stopBgm,
} from "../src/audio/audioManager.ts"
import { classifyGeneralSlot } from "../src/ui/city/LeftPanel.tsx"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8")

class FakeAudio {
  static instances: FakeAudio[] = []
  volume = 1
  loop = false
  preload = ""
  paused = true
  currentTime = 0
  src: string
  removedSrc = false
  playCount = 0
  pauseCount = 0
  private resolvePlay: (() => void) | null = null
  private deferPlay: boolean

  constructor(src?: string, deferPlay = false) {
    this.src = src ?? ""
    this.deferPlay = deferPlay
    FakeAudio.instances.push(this)
  }

  play(): Promise<void> {
    this.playCount += 1
    this.paused = false
    if (this.deferPlay) {
      return new Promise<void>((resolve) => {
        this.resolvePlay = resolve
      })
    }
    return Promise.resolve()
  }

  finishPendingPlay(): void {
    this.resolvePlay?.()
    this.resolvePlay = null
  }

  pause(): void {
    this.pauseCount += 1
    this.paused = true
  }

  load(): void {}
  addEventListener(): void {}
  removeAttribute(name: string): void {
    if (name === "src") {
      this.src = ""
      this.removedSrc = true
    }
  }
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

function activeAudios(): FakeAudio[] {
  return FakeAudio.instances.filter((item) => !item.paused)
}

describe("修復 1 & 2：BGM 單軌不重疊與撤退切回主城", () => {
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

  it("主城 → 進戰鬥：主城音軌立即停播並釋放，全生命週期最多一條 active BGM", () => {
    setBgmVolume(0.5)
    playBgm("city")
    markAudioUnlocked()
    vi.advanceTimersByTime(FADE_MS)

    const cityTrack = FakeAudio.instances[0]!
    expect(cityTrack.src).toContain("/audio/bgm/city.mp3")
    expect(cityTrack.paused).toBe(false)
    expect(cityTrack.volume).toBeCloseTo(0.5, 5)
    expect(activeAudios()).toHaveLength(1)

    // 進入戰鬥：主城 BGM 必須立刻停止與釋放，不與 battle BGM 同時播放
    playBgm("battle")
    const battleTrack = FakeAudio.instances[1]!
    expect(cityTrack.paused).toBe(true)
    expect(cityTrack.volume).toBe(0)
    expect(cityTrack.removedSrc).toBe(true)
    expect(battleTrack.src).toContain("/audio/bgm/battle.mp3")
    expect(battleTrack.paused).toBe(false)
    expect(activeAudios()).toEqual([battleTrack])
    expect(currentBgmScene()).toBe("battle")

    vi.advanceTimersByTime(FADE_MS)
    expect(cityTrack.paused).toBe(true)
    expect(cityTrack.volume).toBe(0)
    // 入戰鬥唔可以用主城同一音量：battle 有場景響度補償，實際音量低於設定值。
    expect(battleTrack.volume).toBeCloseTo(bgmPlayVolume(0.5, "battle"), 5)
    expect(battleTrack.volume).toBeLessThan(0.5)
    expect(activeAudios()).toEqual([battleTrack])
  })

  it("戰鬥 → 撤退回主城：戰鬥 BGM 必停並切回主城 BGM，重複呼叫 city 不疊軌", () => {
    setBgmVolume(0.6)
    playBgm("city")
    markAudioUnlocked()
    vi.advanceTimersByTime(FADE_MS)

    playBgm("boss_siege")
    const bossTrack = FakeAudio.instances[1]!
    vi.advanceTimersByTime(FADE_MS)
    expect(activeAudios()).toEqual([bossTrack])

    // 情境 A：按戰鬥內「撤退」按鈕 → 先 stopBgm → 結算 defeat → 返回主城 playBgm("city")
    stopBgm()
    expect(bossTrack.paused).toBe(true)
    expect(bossTrack.volume).toBe(0)
    expect(bossTrack.removedSrc).toBe(true)
    expect(activeAudios()).toHaveLength(0)

    playBgm("defeat")
    const defeatTrack = FakeAudio.instances[2]!
    expect(activeAudios()).toEqual([defeatTrack])

    playBgm("city")
    const restoredCity = FakeAudio.instances[3]!
    expect(defeatTrack.paused).toBe(true)
    expect(defeatTrack.removedSrc).toBe(true)
    expect(restoredCity.src).toContain("/audio/bgm/city.mp3")
    expect(activeAudios()).toEqual([restoredCity])
    expect(currentBgmScene()).toBe("city")

    // 卸載清理與 CityScreen effect 連續呼叫 playBgm("city") 必須冪等不重開第二條
    const countBefore = FakeAudio.instances.length
    playBgm("city")
    expect(FakeAudio.instances.length).toBe(countBefore)
    expect(activeAudios()).toEqual([restoredCity])
  })

  it("快速連續切場景、解鎖事件重複觸發與未解鎖前切換都不會重疊", () => {
    setBgmVolume(0.55)
    playBgm("city")
    playBgm("strategy")
    playBgm("battle")
    // 解鎖前全為暫停，舊音軌已釋放
    expect(activeAudios()).toHaveLength(0)
    expect(FakeAudio.instances[0]!.removedSrc).toBe(true)
    expect(FakeAudio.instances[1]!.removedSrc).toBe(true)

    // 重複觸發解鎖只會啟動當前唯一音軌
    markAudioUnlocked()
    markAudioUnlocked()
    const battleTrack = FakeAudio.instances[2]!
    expect(activeAudios()).toEqual([battleTrack])
    expect(battleTrack.playCount).toBe(1)

    // 淡入中途連續快速切場景
    vi.advanceTimersByTime(100)
    playBgm("boss_siege")
    vi.advanceTimersByTime(60)
    playBgm("city")
    vi.advanceTimersByTime(FADE_MS)
    const finalCity = FakeAudio.instances[FakeAudio.instances.length - 1]!
    expect(activeAudios()).toEqual([finalCity])
    expect(finalCity.volume).toBeCloseTo(0.55, 5)
    for (const old of FakeAudio.instances.slice(0, -1)) {
      expect(old.paused).toBe(true)
      expect(old.volume).toBe(0)
    }
  })

  it("撤退與離場流程接線齊全（ExpeditionView 與 BattleView）", () => {
    const expedition = read("src/ui/expedition/ExpeditionView.tsx")
    const battle = read("src/ui/BattleView.tsx")
    expect(expedition).toContain("const leaveToCity = () => {")
    expect(expedition).toContain('playBgm("city")')
    expect(expedition).toContain("}, [stage.id, stage.level])")
    expect(battle).toContain("stopBgm()")
  })
})

describe("修復 3：戰鬥全螢幕化與底部操作木框瘦身", () => {
  it("進入戰鬥時隱藏主城左側欄與底部欄，戰鬥容器移至全螢幕根層", () => {
    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain("const inBattle = stageId !== null")
    expect(city).toContain("compact || inBattle ? null")
    expect(city).toContain("{inBattle ? null : (")
    expect(city).toContain('data-ui-id="battle_fullscreen_host"')
    expect(city).toContain('position: "absolute", inset: 0, zIndex: 100')
  })

  it("底部指揮木框高度壓低至緊湊條且無巨型 aspectRatio 遮擋，操作列單列收斂", () => {
    const battle = read("src/ui/BattleView.tsx")
    const expedition = read("src/ui/expedition/ExpeditionView.tsx")
    expect(expedition).toContain('data-ui-id="expedition_header"')
    expect(expedition).toContain('flex: "0 0 auto"')
    expect(battle).toContain('data-ui-id="battle_command_podium"')
    expect(battle).toContain("height: 58")
    expect(battle).toContain('maxHeight: "9vh"')
    expect(battle).not.toContain("aspectRatio: `${commandPodium.width} / ${commandPodium.height}`")
    expect(battle).toContain('flexWrap: "nowrap"')
    expect(battle).not.toContain('id="battle_toolbar_attack"')
  })
})

describe("修復 4：主城 HUD 左下角未開啟武將欄位封鎖狀態", () => {
  it("classifyGeneralSlot 正確將未解鎖與 LV.0 欄位歸為 locked", () => {
    expect(
      classifyGeneralSlot({
        id: "locked_1",
        name: "未開啟",
        level: 0,
        pct: 0,
        status: "需聲望 200",
        locked: true,
        needPrestige: 200,
      }),
    ).toBe("locked")
    expect(
      classifyGeneralSlot({
        id: "empty_2",
        name: "空位",
        level: 0,
        pct: 0,
        status: "聲望未解鎖",
      }),
    ).toBe("locked")
    expect(
      classifyGeneralSlot({
        id: "empty_1",
        name: "空位",
        level: 0,
        pct: 0,
        status: "待上陣",
        empty: true,
      }),
    ).toBe("empty")
    expect(classifyGeneralSlot(undefined)).toBe("empty")
    expect(
      classifyGeneralSlot({
        id: "g_mozi",
        name: "墨翟",
        level: 1,
        pct: 20,
        status: "在陣",
      }),
    ).toBe("active")
  })

  it("LeftPanel 封鎖欄位渲染暗化鎖頭與未開啟標籤，不渲染正常武將頭像與 LV.0", () => {
    const left = read("src/ui/city/LeftPanel.tsx")
    const city = read("src/ui/city/CityScreen.tsx")
    expect(left).toContain('data-slot-state="locked"')
    expect(left).toContain("left_slot_lock_")
    expect(left).toContain("未開啟")
    expect(city).toContain("locked: true")
    expect(city).toContain("generalSlotRequirementText")
    expect(city).toContain('message.startsWith("MOCK_槽位鎖:")')
    // 嚴守 ui-check 規範與零 console.*
    for (const rel of ["src/ui/city/LeftPanel.tsx", "src/ui/city/CityScreen.tsx"]) {
      const src = read(rel)
      expect(src.includes("rgba(")).toBe(false)
      expect(src.includes("opacity")).toBe(false)
      expect(src.includes("console.")).toBe(false)
    }
    for (const rel of ["src/audio/audioManager.ts", "src/audio/synthBgm.ts", "src/ui/BattleView.tsx", "src/ui/expedition/ExpeditionView.tsx"]) {
      expect(read(rel).includes("console.")).toBe(false)
    }
  })
})
