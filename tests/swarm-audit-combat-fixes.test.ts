import { readFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Texture, Rectangle } from "pixi.js"
import {
  applyCommand,
  autoCommands,
  createBoard,
  effectiveRange,
  hasAttackTarget,
  previewStrike,
  settleSides,
} from "../src/combat/board.ts"
import { MogongSquadSprite } from "../src/combat/spriteRig/MogongSquadSprite.ts"
import type { SquadAnimState, UnitSpriteSet } from "../src/combat/spriteRig/unitSpriteManifest.ts"
import type { General, Side, Squad, UnitType } from "../src/combat/types.ts"
import { STAGE_MODIFIERS } from "../src/config/stageModifiers.ts"
import { VFX_FLAGS, DEFAULT_VFX_FLAGS, resetVfxFlagsForTest, setVfxFlag, vfxOn } from "../src/config/vfxFlags.ts"
import {
  markAudioUnlocked,
  playBattleStrike,
  playSfx,
  registerAvailableSfxFile,
  resetAudioManagerForTest,
} from "../src/audio/audioManager.ts"
import { attachSfxMemory, setMuted, sfxBell } from "../src/ui/city/sfx.ts"

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8")

function makeSquad(overrides: Partial<Squad> & { id: string; side: Side; type: UnitType; x: number; y: number }): Squad {
  const count = overrides.count ?? 100
  const hpPer = overrides.hpPer ?? 10
  return {
    atk: 120,
    def: 40,
    count,
    hp: overrides.hp ?? count * hpPer,
    maxHp: overrides.maxHp ?? count * hpPer,
    hpPer,
    range: overrides.type === "bow" ? 4 : overrides.type === "scholar" ? 3 : 1,
    move: overrides.type === "cavalry" ? 4 : 2,
    seq: overrides.side === "attacker" ? 0 : 1,
    general: null,
    ...overrides,
  }
}

function makeFakeTexture(w = 64, h = 96): Texture {
  return new Texture({ source: Texture.EMPTY.source, frame: new Rectangle(0, 0, w, h) })
}

function makeSpriteSet(): UnitSpriteSet {
  const states: SquadAnimState[] = ["idle", "move", "attack", "hit", "die"]
  const frames = Object.fromEntries(
    states.map((state) => [state, Array.from({ length: 4 }, () => makeFakeTexture())]),
  ) as Record<SquadAnimState, Texture[]>
  return {
    code: "enemy_blade",
    cell: { width: 64, height: 96 },
    frames,
  }
}

describe("Swarm audit combat/vfx/audio fixes", () => {
  afterEach(() => {
    resetAudioManagerForTest()
    resetVfxFlagsForTest()
    attachSfxMemory(null)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("1) MogongSquadSprite 鏡像符號穩定，跨幀切換不閃爍", () => {
    const enemy = new MogongSquadSprite({ set: makeSpriteSet(), side: "defender", displayHeight: 96 })
    const ally = new MogongSquadSprite({ set: makeSpriteSet(), side: "attacker", displayHeight: 96 })
    const getScaleX = (rig: MogongSquadSprite) =>
      ((rig as unknown as { sprite: { scale: { x: number } } }).sprite).scale.x

    expect(getScaleX(enemy)).toBeLessThan(0)
    expect(getScaleX(ally)).toBeGreaterThan(0)
    enemy.play("attack")
    for (let i = 0; i < 12; i += 1) {
      enemy.update(120)
      ally.update(120)
      expect(getScaleX(enemy)).toBeLessThan(0)
      expect(getScaleX(ally)).toBeGreaterThan(0)
    }
    enemy.destroy()
    ally.destroy()
  })

  it("2) computeStrike 與 previewStrike 讀 defenseNow(target)，defBuff/defDebuff 生效且同源（不重複計 generalDef）", () => {
    const base = createBoard([
      makeSquad({ id: "a", side: "attacker", type: "blade", x: 1, y: 1, atk: 120, def: 40 }),
      makeSquad({
        id: "d",
        side: "defender",
        type: "blade",
        x: 2,
        y: 1,
        atk: 120,
        def: 60,
        count: 1000,
        hpPer: 10,
        general: { id: "g_d", name: "守將", atk: 0, def: 40, level: 1, skills: [] },
      }),
    ])
    const buffed = {
      ...base,
      units: base.units.map((u) => (u.id === "d" ? { ...u, defBuff: 2 } : u)),
    }
    const debuffed = {
      ...base,
      units: base.units.map((u) => (u.id === "d" ? { ...u, defDebuff: 2 } : u)),
    }
    const pBase = previewStrike(base, "a", "d")!
    const pBuff = previewStrike(buffed, "a", "d")!
    const pDebuff = previewStrike(debuffed, "a", "d")!
    expect(pBuff.loss).toBeLessThan(pBase.loss)
    expect(pDebuff.loss).toBeGreaterThan(pBase.loss)
    // 100 × 120 × 20 / (20 + 60 × 1.2) = 240000 / 92 ≈ 2609；普攻再乘 ±15% 浮動。
    expect(pBase.loss).toBeGreaterThanOrEqual(Math.round(2609 * 0.85))
    expect(pBase.loss).toBeLessThanOrEqual(Math.round(2609 * 1.15))

    expect(applyCommand(buffed, { type: "attack", unitId: "a", targetId: "d" }).state.log.at(-1)?.damage).toBe(pBuff.loss)
    expect(applyCommand(debuffed, { type: "attack", unitId: "a", targetId: "d" }).state.log.at(-1)?.damage).toBe(pDebuff.loss)
  })

  it("3) jianai 治療同時同步 ally.count（不超過 initial）", () => {
    const general: General = {
      id: "g75_01",
      name: "墨翟",
      atk: 80,
      def: 40,
      level: 20,
      spirit: 200,
      skills: [{ id: "dg_jianai", name: "兼愛非攻", kind: "active", mp: 60, effect: "jianai", range: 0, power: 0, cooldown: 4 }],
    }
    const board = createBoard([
      makeSquad({ id: "mo", side: "attacker", type: "blade", x: 1, y: 1, count: 100, hpPer: 10, general }),
      makeSquad({ id: "foe", side: "defender", type: "blade", x: 8, y: 1, count: 100, hpPer: 10 }),
    ])
    // 模擬戰損至 50 兵（500 / 1000 hp）
    const damaged = {
      ...board,
      units: board.units.map((u) => (u.id === "mo" ? { ...u, hp: 500, count: 50 } : u)),
    }
    const res = applyCommand(damaged, { type: "skill", unitId: "mo", skillId: "dg_jianai", targetId: "mo" })
    expect(res.ok).toBe(true)
    const mo = res.state.units.find((u) => u.id === "mo")!
    expect(mo.hp).toBe(750)
    expect(mo.count).toBe(75)
    expect(mo.initial).toBe(100)
  })

  it("4) shashen 走物理公式（atk，非 int）、套用 2.8× 與單次必暴 1.5×（無雙重暴擊）", () => {
    const mk = (atk: number, int: number, crit: number) => {
      const general: General = {
        id: "g75_02",
        name: "白起",
        atk: 40,
        def: 20,
        int,
        level: 20,
        spirit: 200,
        skills: [
          { id: "dg_shashen", name: "殺神降臨", kind: "active", mp: 55, effect: "shashen", range: 1, power: 2.8, cooldown: 3 },
          { id: "sk_ref", name: "對照", kind: "active", mp: 10, effect: "fenxun", range: 1, power: 2.8, cooldown: 1 },
        ],
      }
      return createBoard([
        makeSquad({ id: "mo", side: "attacker", type: "blade", x: 1, y: 1, atk, crit, general }),
        makeSquad({ id: "foe", side: "defender", type: "blade", x: 2, y: 1, count: 5000, hpPer: 10, def: 40 }),
      ])
    }
    const lowInt = applyCommand(mk(120, 10, 0), { type: "skill", unitId: "mo", skillId: "dg_shashen", targetId: "foe" })
    const highInt = applyCommand(mk(120, 300, 0), { type: "skill", unitId: "mo", skillId: "dg_shashen", targetId: "foe" })
    const highAtk = applyCommand(mk(240, 10, 0), { type: "skill", unitId: "mo", skillId: "dg_shashen", targetId: "foe" })
    const dLowInt = lowInt.state.log.find((l) => l.skillId === "dg_shashen")!.damage!
    const dHighInt = highInt.state.log.find((l) => l.skillId === "dg_shashen")!.damage!
    const dHighAtk = highAtk.state.log.find((l) => l.skillId === "dg_shashen")!.damage!
    expect(dLowInt).toBe(dHighInt)
    expect(dHighAtk).toBeGreaterThan(dLowInt)

    // crit=0 與 crit=1 同傷害（不會 1.5×1.5 雙重暴擊）
    const dCrit1 = applyCommand(mk(120, 10, 1), { type: "skill", unitId: "mo", skillId: "dg_shashen", targetId: "foe" }).state.log.find(
      (l) => l.skillId === "dg_shashen",
    )!.damage!
    expect(dCrit1).toBe(dLowInt)

    // 相較無暴擊同倍率物理技（fenxun 2.8x），約為 1.5x
    const dRef = applyCommand(mk(120, 10, 0), { type: "skill", unitId: "mo", skillId: "sk_ref", targetId: "foe" }).state.log.find(
      (l) => l.skillId === "sk_ref",
    )!.damage!
    expect(dLowInt).toBe(Math.round(dRef * 1.5))
  })

  it("5) spawnAmbush 依 template.hpPer 建兵，不因模板減員膨脹血量", () => {
    const board = createBoard(
      [
        makeSquad({ id: "a", side: "attacker", type: "blade", x: 2, y: 4, count: 100, hpPer: 10 }),
        makeSquad({ id: "d", side: "defender", type: "blade", x: 8, y: 4, count: 100, hpPer: 10 }),
      ],
      "s_queu",
    )
    const hurtTemplate = {
      ...board,
      units: board.units.map((u) => (u.id === "d" ? { ...u, hp: 100, count: 10 } : u)),
    }
    let next = applyCommand(hurtTemplate, { type: "wait", unitId: "a" }).state
    next = applyCommand(next, { type: "wait", unitId: "d" }).state
    const ambush = next.units.find((u) => u.id === "d-ambush")!
    expect(ambush).toBeTruthy()
    expect(ambush.hpPer).toBe(10)
    expect(ambush.maxHp).toBe(200)
    expect(ambush.count).toBe(20)
  })

  it("6) hasAttackTarget 只認普攻射程內敵軍：帶技能主將唔會被技能誤留住 ACT 相", () => {
    const general: General = {
      id: "g_wu",
      name: "吳起",
      atk: 60,
      def: 40,
      level: 20,
      spirit: 100,
      skills: [{ id: "dg_weiwuzu", name: "魏武卒陣", kind: "active", mp: 45, effect: "xianzhen", range: 3, power: 1.3, cooldown: 3 }],
    }
    // 刀兵普攻射程 1；敵軍 3 格外只有技能可及 → 依玩家規格「攻擊範圍冇敵人」即自動跳過。
    const board = createBoard([
      makeSquad({ id: "mo", side: "attacker", type: "blade", x: 1, y: 1, general }),
      makeSquad({ id: "foe", side: "defender", type: "blade", x: 4, y: 1 }),
    ])
    expect(hasAttackTarget(board, "mo")).toBe(false)

    // 冷卻中 / 精神不足唔影響普攻判定；真正貼到普攻射程（1 格）先算有後續。
    const onCd = { ...board, units: board.units.map((u) => (u.id === "mo" ? { ...u, cd: { dg_weiwuzu: 2 } } : u)) }
    expect(hasAttackTarget(onCd, "mo")).toBe(false)
    const noMp = {
      ...board,
      units: board.units.map((u) => (u.id === "mo" && u.general ? { ...u, general: { ...u.general, spirit: 10 } } : u)),
    }
    expect(hasAttackTarget(noMp, "mo")).toBe(false)
    const close = createBoard([
      makeSquad({ id: "mo", side: "attacker", type: "blade", x: 1, y: 1, general }),
      makeSquad({ id: "foe", side: "defender", type: "blade", x: 2, y: 1 }),
    ])
    expect(hasAttackTarget(close, "mo")).toBe(true)
  })

  it("7) autoCommands 使用 effectiveRange；settleSides 換回合後即查 outcomeOf", () => {
    // 高地弓兵 (5,2) 距敵 (10,2) = 5，基礎射程 4、高地 effectiveRange 5 → autoCommands 應直接攻擊
    const highGround = createBoard(
      [
        makeSquad({ id: "a", side: "attacker", type: "bow", x: 5, y: 2 }),
        makeSquad({ id: "d", side: "defender", type: "blade", x: 10, y: 2 }),
      ],
      "s_yecun",
    )
    expect(effectiveRange(highGround, highGround.units[0]!)).toBe(5)
    expect(autoCommands(highGround)[0]?.type).toBe("charge")
    highGround.units[0]!.charged = true
    expect(autoCommands(highGround)[0]?.type).toBe("attack")

    // 堅守第 6 回合：雙方全員混亂，settleSides 推進至第 7 回合後應立即判勝
    const hold = createBoard(
      [
        makeSquad({ id: "a", side: "attacker", type: "shield", x: 2, y: 4 }),
        makeSquad({ id: "d", side: "defender", type: "blade", x: 10, y: 0 }),
      ],
      "s_moshou",
    )
    const turn6Confused = {
      ...hold,
      turn: 6,
      units: hold.units.map((u) => ({ ...u, confused: 2 })),
    }
    const settled = settleSides(turn6Confused)
    expect(settled.turn).toBe(7)
    expect(settled.over).toBe("attacker")
  })

  it("8) S5/S6 stageModifiers 描述對齊 data/*.json", () => {
    expect(STAGE_MODIFIERS.s_xianyang.victory.note).toContain("盾兵")
    expect(STAGE_MODIFIERS.s_xianyang.victory.note).not.toContain("神獸")
    expect(STAGE_MODIFIERS.s_xianyang.recommend).not.toContain("神獸")
    expect(STAGE_MODIFIERS.s_linzi.victory.note).toContain("戟兵")
    expect(STAGE_MODIFIERS.s_linzi.victory.note).not.toContain("學者")
  })

  it("9) RealtimeSiegeView / BattleCanvas / BattleView 生命週期契約", () => {
    const siegeSrc = read("src/ui/battle/RealtimeSiegeView.tsx")
    expect(siegeSrc).not.toContain("Math.max(0.016")
    expect(siegeSrc).toContain("Math.min(0.05, Math.max(0,")
    expect(siegeSrc).toContain("FIXED_DT = 1 / 60")
    expect(siegeSrc).toContain("COMMIT_MS = 50")
    expect(siegeSrc).toMatch(/useEffect\(\(\) => \{\s*playBgm\("boss_siege"\)\s*return \(\) => \{\s*playBgm\("city"\)/)

    const canvasSrc = read("src/ui/BattleCanvas.tsx")
    expect(canvasSrc).toContain("child.destroy({ children: true, texture: false, textureSource: false })")
    expect(canvasSrc).toContain("clearRangeWaveTextureCache()")
    expect(canvasSrc).toContain("rigMapRef.current.clear()")
    expect(canvasSrc).toContain("rigDeadSpritesRef.current.clear()")

    const viewSrc = read("src/ui/BattleView.tsx")
    expect(viewSrc).toContain("effectiveRange(board, mine)")
    expect(viewSrc).toContain("runRef.current({ type: \"undoMove\"")
    expect(viewSrc).toContain("frontlinePendingId(released.state)")
    expect(viewSrc).toContain("window.clearTimeout(actingTimer.current)")
    expect(viewSrc).toMatch(/useEffect\(\(\) => \{\s*if \(!active \|\| actionStep < 3\) return/)
  })

  it("10) audioManager 預設直走合成無 404，暫時 play() 拒絕不寫入 failedFiles；sfx 靜音清計時器", async () => {
    const audioInstances: { url: string; listeners: Record<string, (() => void)[]>; error: unknown }[] = []
    let nextReject: Error | null = new DOMException("aborted", "AbortError")
    class FakeAudio {
      src: string
      volume = 1
      error: unknown = null
      listeners: Record<string, (() => void)[]> = {}
      constructor(url: string) {
        this.src = url
        audioInstances.push(this as never)
      }
      addEventListener(name: string, fn: () => void) {
        ;(this.listeners[name] ??= []).push(fn)
      }
      play() {
        if (nextReject) return Promise.reject(nextReject)
        return Promise.resolve()
      }
      pause() {}
      removeAttribute() {}
      load() {}
    }
    vi.stubGlobal("window", { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) })
    vi.stubGlobal("document", { addEventListener: vi.fn(), removeEventListener: vi.fn() })
    vi.stubGlobal("Audio", FakeAudio as never)

    resetAudioManagerForTest()
    markAudioUnlocked()

    // 未註冊任何 SFX 檔：不應 new Audio()，避免 404 風暴
    playSfx("ui_click")
    playBattleStrike("blade", "atk")
    expect(audioInstances).toHaveLength(0)

    // 註冊後遇到暫時性 AbortError（el.error 為 null）：不應永久寫入 failedFiles
    registerAvailableSfxFile("sfx/ui_click.ogg")
    playSfx("ui_click")
    await Promise.resolve()
    expect(audioInstances).toHaveLength(1)
    nextReject = null
    playSfx("ui_click")
    expect(audioInstances).toHaveLength(2)

    // 真實 media error 事件後會寫入 failedFiles，不再重試
    for (const fn of audioInstances[1]!.listeners.error ?? []) fn()
    playSfx("ui_click")
    expect(audioInstances).toHaveLength(2)

    // sfx.ts 靜音清除待播 setTimeout
    const clearSpy = vi.spyOn(globalThis, "clearTimeout")
    vi.stubGlobal("window", { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: clearSpy })
    attachSfxMemory({ muted: false, volume: 1 })
    sfxBell()
    setMuted(true)
    expect(clearSpy).toHaveBeenCalled()
  })

  it("11) tutorialFocusVfx 納入 VFX_FLAGS 且預設開啟，TutorialFocus 訂閱該旗標", () => {
    expect(VFX_FLAGS).toContain("tutorialFocusVfx")
    expect(DEFAULT_VFX_FLAGS.tutorialFocusVfx).toBe(true)
    expect(vfxOn("tutorialFocusVfx")).toBe(true)
    setVfxFlag("tutorialFocusVfx", false)
    expect(vfxOn("tutorialFocusVfx")).toBe(false)

    const tutorialSrc = read("src/vfx/TutorialFocus.tsx")
    expect(tutorialSrc).toContain('vfxOn("tutorialFocusVfx")')
    expect(tutorialSrc).toContain("subscribeVfxFlags")
  })

  it("12) TutorialFocus 右緣夾限＋capture scroll 監聽；HeroineCombatTutorial 窄屏精簡佈局", () => {
    const tutorialSrc = read("src/vfx/TutorialFocus.tsx")
    expect(tutorialSrc).toContain('window.addEventListener("scroll", measure, true)')
    expect(tutorialSrc).toContain('window.removeEventListener("scroll", measure, true)')
    expect(tutorialSrc).toContain("Math.min(Math.max(6, left + box.w / 2 - 80), Math.max(6, window.innerWidth - 166))")

    const viewSrc = read("src/ui/BattleView.tsx")
    expect(viewSrc).toContain("window.innerWidth <= 480")
    expect(viewSrc).toContain('width: 64, flex: "0 0 64px"')
    expect(viewSrc).toContain('width: "clamp(104px, 9vw, 148px)"')
    expect(viewSrc).toContain('maxWidth: "calc(100vw - 16px)"')
  })
})
