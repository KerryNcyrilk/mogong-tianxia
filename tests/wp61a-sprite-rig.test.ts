import { describe, expect, it, vi } from "vitest"
import {
  SPRITE_GRID,
  SQUAD_ANIM,
  SQUAD_ANIM_ROWS,
  SquadAnimator,
  frameDurationMs,
  getSpriteRigEnabled,
  getUnitSpriteSet,
  hydrateSpriteRig,
  moveFpsFor,
  parseSpriteRigFlag,
  parseSpriteRigQuery,
  resetSpriteRigForTest,
  setSpriteRigEnabled,
  stateDurationMs,
  subscribeSpriteRig,
  toggleSpriteRig,
  unitCodeForType,
  unitSpritesheetPaths,
} from "../src/combat/spriteRig/index.ts"
import { NEW_GAME_KEEP_KEYS, NEW_GAME_RESET_KEYS } from "../src/ui/city/newGameReset.ts"
import { SPRITE_RIG_KEY, SPRITE_RIG_QUERY } from "../src/combat/spriteRig/spriteRigFlags.ts"

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
  }
}

describe("WP-61A spriteRigFlags", () => {
  it("URL 參數解析：0/1 與文字值", () => {
    expect(parseSpriteRigQuery("?spriteRig=0")).toBe(false)
    expect(parseSpriteRigQuery("?spriteRig=1")).toBe(true)
    expect(parseSpriteRigQuery("?spriteRig=off")).toBe(false)
    expect(parseSpriteRigQuery("?spriteRig=on")).toBe(true)
    expect(parseSpriteRigQuery("?other=1")).toBe(null)
    expect(parseSpriteRigQuery("")).toBe(null)
    expect(parseSpriteRigQuery(null)).toBe(null)
    expect(parseSpriteRigQuery(`?${SPRITE_RIG_QUERY}=bogus`)).toBe(null)
  })

  it("持久值解析：壞值回預設", () => {
    expect(parseSpriteRigFlag("0")).toBe(false)
    expect(parseSpriteRigFlag("1")).toBe(true)
    expect(parseSpriteRigFlag("false")).toBe(false)
    expect(parseSpriteRigFlag("亂值")).toBe(true)
    expect(parseSpriteRigFlag(null)).toBe(true)
  })

  it("URL 優先於 localStorage", () => {
    resetSpriteRigForTest()
    const storage = memoryStorage({ [SPRITE_RIG_KEY]: "1" })
    expect(hydrateSpriteRig(storage, "?spriteRig=0")).toBe(false)
    resetSpriteRigForTest()
    expect(hydrateSpriteRig(storage, "?spriteRig=1")).toBe(true)
    resetSpriteRigForTest()
    expect(hydrateSpriteRig(storage, "")).toBe(true)
  })

  it("切換即時通知並持久化，toggle 來回", () => {
    resetSpriteRigForTest()
    const storage = memoryStorage()
    hydrateSpriteRig(storage, "")
    const seen: boolean[] = []
    const off = subscribeSpriteRig(() => seen.push(getSpriteRigEnabled()))
    expect(setSpriteRigEnabled(false, storage)).toBe(false)
    expect(getSpriteRigEnabled()).toBe(false)
    expect(storage.getItem(SPRITE_RIG_KEY)).toBe("0")
    expect(toggleSpriteRig(storage)).toBe(true)
    expect(seen).toEqual([false, true])
    off()
    setSpriteRigEnabled(false, storage)
    expect(seen).toEqual([false, true])
    resetSpriteRigForTest()
  })

  it("新局重建保留序列幀開關（純設定）", () => {
    expect(NEW_GAME_KEEP_KEYS).toContain(SPRITE_RIG_KEY)
    expect(NEW_GAME_RESET_KEYS).not.toContain(SPRITE_RIG_KEY)
  })
})

describe("WP-61A 圖集規範與降級", () => {
  it("網格軸向：6 幀 × 5 動作，對得上 2048×1536", () => {
    expect(SPRITE_GRID.cols).toBe(6)
    expect(SPRITE_GRID.rows).toBe(5)
    expect(SPRITE_GRID.cols * SPRITE_GRID.cellWidth).toBe(2046)
    expect(SPRITE_GRID.rows * SPRITE_GRID.cellHeight).toBe(1535)
  })

  it("五個動作的幀數與列序與規格書一致", () => {
    expect(SQUAD_ANIM.idle.frames).toBe(4)
    expect(SQUAD_ANIM.move.frames).toBe(6)
    expect(SQUAD_ANIM.attack.frames).toBe(6)
    expect(SQUAD_ANIM.hit.frames).toBe(2)
    expect(SQUAD_ANIM.die.frames).toBe(4)
    expect(SQUAD_ANIM.attack.impactFrame).toBe(2)
    expect(SQUAD_ANIM.die.clamp).toBe(true)
    expect(SQUAD_ANIM_ROWS).toEqual({ idle: 0, move: 1, attack: 2, hit: 3, die: 4 })
  })

  it("兵種代碼映射與敵方回退", () => {
    expect(unitCodeForType("blade", "attacker")).toBe("ally_blade")
    expect(unitCodeForType("bow", "attacker")).toBe("ally_archer")
    expect(unitCodeForType("beast", "defender")).toBe("enemy_beast")
  })

  it("路徑落在約定目錄", () => {
    const paths = unitSpritesheetPaths("ally_blade")
    expect(paths.png).toContain("/art/units/spritesheets/ally_blade.png")
    expect(paths.json).toContain("/art/units/spritesheets/ally_blade.json")
  })

  it("未載入即回 null（缺檔降級，不拋錯）", () => {
    expect(getUnitSpriteSet("ally_blade")).toBe(null)
    expect(getUnitSpriteSet("enemy_blade")).toBe(null)
  })

  it("時間換算：move 步頻鎖定 10–12 fps", () => {
    expect(moveFpsFor(300)).toBe(12)
    expect(moveFpsFor(600)).toBe(10)
    expect(moveFpsFor(0)).toBe(12)
    expect(frameDurationMs("idle")).toBeCloseTo(1000 / 7.2, 5)
    expect(stateDurationMs("die")).toBeCloseTo((1000 / 8.4) * 4, 5)
  })
})

describe("WP-61A 狀態機", () => {
  it("idle 循環 4 幀並回到第 0 幀", () => {
    const animator = new SquadAnimator("idle")
    const frameMs = frameDurationMs("idle")
    const frames: number[] = []
    for (let index = 0; index < 5; index += 1) frames.push(animator.update(frameMs).frame)
    expect(frames).toEqual([1, 2, 3, 0, 1])
    expect(animator.currentState).toBe("idle")
  })

  it("attack 第 3 幀（index 2）觸發一次 onImpact，播畢回 idle", () => {
    const animator = new SquadAnimator("idle")
    animator.play("attack", { restart: true })
    const frameMs = frameDurationMs("attack")
    const impacts: number[] = []
    const frames: number[] = []
    for (let index = 0; index < 8; index += 1) {
      const step = animator.update(frameMs)
      frames.push(step.frame)
      if (step.impact) impacts.push(index)
    }
    expect(impacts).toHaveLength(1)
    // 第 3 幀（index 2）在第二次 update 就到達，impact 亦在該步觸發。
    expect(frames.indexOf(2)).toBe(1)
    expect(animator.currentState).toBe("idle")
  })

  it("hit 2 幀播畢回 idle", () => {
    const animator = new SquadAnimator("idle")
    animator.play("hit", { restart: true })
    animator.update(frameDurationMs("hit"))
    expect(animator.currentFrame).toBe(1)
    animator.update(frameDurationMs("hit"))
    expect(animator.currentState).toBe("idle")
  })

  it("die 鎖定末幀且不可轉出", () => {
    const animator = new SquadAnimator("idle")
    animator.play("die")
    const frameMs = frameDurationMs("die")
    for (let index = 0; index < 6; index += 1) animator.update(frameMs)
    expect(animator.currentState).toBe("die")
    expect(animator.currentFrame).toBe(SQUAD_ANIM.die.frames - 1)
    expect(animator.isFinished).toBe(true)
    expect(animator.play("idle")).toBe(false)
    expect(animator.currentState).toBe("die")
  })

  it("move 保持循環直到切回 idle；同態重播只限一次性動作", () => {
    const animator = new SquadAnimator("idle")
    animator.play("move", { moveMs: 300 })
    animator.update(200)
    expect(animator.currentState).toBe("move")
    expect(animator.play("move")).toBe(false)
    expect(animator.play("idle")).toBe(true)
    expect(animator.play("idle")).toBe(false)
    animator.play("attack", { restart: true })
    animator.update(frameDurationMs("attack") * 6)
    expect(animator.play("attack", { restart: true })).toBe(true)
  })

  it("reset 回到指定狀態", () => {
    const animator = new SquadAnimator("die")
    animator.reset("idle")
    expect(animator.currentState).toBe("idle")
    expect(animator.currentFrame).toBe(0)
    expect(animator.isFinished).toBe(false)
  })
})

describe("WP-61A 缺檔降級不觸發請求副作用", () => {
  it("fetch 失敗時 ensure 回 null 且狀態標記為 missing", async () => {
    const originalFetch = globalThis.fetch
    const spy = vi.fn(async () => new Response("not found", { status: 404 }))
    globalThis.fetch = spy as unknown as typeof fetch
    try {
      const { ensureUnitSpriteSet, getUnitSpriteStatus, resetUnitSpriteCacheForTest } = await import(
        "../src/combat/spriteRig/unitSpriteManifest.ts"
      )
      resetUnitSpriteCacheForTest()
      const result = await ensureUnitSpriteSet("ally_blade")
      expect(result).toBe(null)
      expect(getUnitSpriteStatus("ally_blade")).toBe("missing")
      expect(spy).toHaveBeenCalledTimes(1)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
