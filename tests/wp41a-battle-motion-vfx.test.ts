import { beforeEach, describe, expect, it } from "vitest"
import {
  ATTACK_TIMING,
  ATTACK_TOTAL_MS,
  GAIT_BY_TYPE,
  attackPose,
  gaitPose,
  idleBreath,
  phaseOf,
} from "../src/vfx/motion.ts"
import {
  PROJECTILE_BY_TYPE,
  arcPoint,
  arrayPose,
  cubicPoint,
  inkDrops,
  quakeRings,
  shockRadius,
  slashCurve,
} from "../src/vfx/projectile.ts"
import { DECAL_LIFE_TURNS, decalAlpha, decalFor, pushDecal, type Decal } from "../src/vfx/decals.ts"
import { TIER_STYLE, damageTierOf, tierText } from "../src/vfx/damageTier.ts"
import { FLAG_TIMING, flagAlive, flagPose } from "../src/vfx/flag.ts"
import { queueFromLog } from "../src/ui/battle/vfx.ts"
import { resetVfxFlagsForTest, setVfxFlag, vfxOn } from "../src/config/vfxFlags.ts"
import type { BoardLog } from "../src/combat/board.ts"

const CELL_OF: Record<string, { x: number; y: number }> = {
  a: { x: 1, y: 1 },
  b: { x: 1, y: 3 },
}
const TYPE_OF: Record<string, "blade" | "bow" | "halberd" | "scholar"> = { a: "blade", b: "halberd" }

function options(overrides: Partial<Parameters<typeof queueFromLog>[2]> = {}) {
  return {
    id: 1,
    bornMs: 0,
    cellOf: (id: string) => CELL_OF[id] ?? null,
    isAlly: () => true,
    typeOf: (id: string) => TYPE_OF[id] ?? null,
    ...overrides,
  }
}

describe("WP-41A ① 步態與三段攻擊（純數學）", () => {
  it("三段時長合計 430ms（120＋90＋60＋160）", () => {
    expect(ATTACK_TIMING).toEqual({ windupMs: 120, strikeMs: 90, hitStopMs: 60, recoverMs: 160, ghosts: 2 })
    expect(ATTACK_TOTAL_MS).toBe(430)
  })

  it("超出總時長回 idle，無位移無殘影", () => {
    const pose = attackPose(ATTACK_TOTAL_MS)
    expect(pose.phase).toBe("idle")
    expect(pose.advanceX).toBe(0)
    expect(pose.ghostCount).toBe(0)
    expect(pose.flash).toBe(0)
  })

  it("前搖後撤壓低、武器漸亮", () => {
    const pose = attackPose(60, 1)
    expect(pose.phase).toBe("windup")
    expect(pose.advanceX).toBeLessThan(0)
    expect(pose.tiltDeg).toBeLessThan(0)
    expect(pose.flash).toBeGreaterThan(0)
    expect(pose.ghostCount).toBe(0)
  })

  it("猛撲階段突進並開兩層殘影", () => {
    const pose = attackPose(ATTACK_TIMING.windupMs + ATTACK_TIMING.strikeMs * 0.6, 1)
    expect(pose.phase).toBe("strike")
    expect(pose.advanceX).toBeGreaterThan(0)
    expect(pose.ghostCount).toBe(ATTACK_TIMING.ghosts)
    expect(pose.ghostAlpha).toBeGreaterThan(0)
    expect(pose.flash).toBe(1)
  })

  it("頓幀保持前傾最大值，回位階段歸零", () => {
    const stop = attackPose(120 + 90 + 20, 1)
    expect(stop.phase).toBe("hitstop")
    expect(stop.advanceX).toBe(10)
    expect(stop.ghostCount).toBe(2)
    const late = attackPose(ATTACK_TOTAL_MS - 1, 1)
    expect(late.phase).toBe("recover")
    expect(late.advanceX).toBeLessThan(1)
  })

  it("防守方（direction -1）突進方向相反", () => {
    expect(attackPose(170, -1).advanceX).toBeLessThan(0)
    expect(attackPose(170, 1).advanceX).toBeGreaterThan(0)
  })

  it("步態彈跳向上、幅度不超過兵種上限", () => {
    for (const ms of [0, 60, 120, 180, 240]) {
      const pose = gaitPose("u1", ms, "cavalry", 1)
      expect(pose.bounceY).toBeLessThanOrEqual(0)
      expect(Math.abs(pose.bounceY)).toBeLessThanOrEqual(GAIT_BY_TYPE.cavalry.bounce + 0.001)
      expect(pose.tiltDeg).toBeGreaterThanOrEqual(0)
      expect(pose.shadowAlpha).toBeLessThanOrEqual(0.45)
    }
  })

  it("步態 power=0 即完全靜止（降級回退）", () => {
    const pose = gaitPose("u1", 123, "cavalry", 0)
    expect(pose.bounceY).toBeCloseTo(0)
    expect(pose.tiltDeg).toBeCloseTo(0)
    expect(pose.dust).toBeCloseTo(0)
  })

  it("騎兵彈得比學者高、煙塵更長", () => {
    expect(GAIT_BY_TYPE.cavalry.bounce).toBeGreaterThan(GAIT_BY_TYPE.scholar.bounce)
    expect(GAIT_BY_TYPE.cavalry.dust).toBeGreaterThan(GAIT_BY_TYPE.scholar.dust)
  })

  it("相位由 id 確定性派生，不同 id 不同相", () => {
    expect(phaseOf("u1")).toBe(phaseOf("u1"))
    expect(phaseOf("u1")).not.toBe(phaseOf("u2"))
  })

  it("待機呼吸落在 0.985–1.015", () => {
    for (const ms of [0, 300, 900, 1800]) {
      const scale = idleBreath("u3", ms)
      expect(scale).toBeGreaterThanOrEqual(0.985)
      expect(scale).toBeLessThanOrEqual(1.015)
    }
  })
})

describe("WP-41A ② 七兵種彈道與刀光幾何", () => {
  it("七兵種齊備且形態各異", () => {
    const types = Object.keys(PROJECTILE_BY_TYPE)
    expect(types).toHaveLength(7)
    expect(PROJECTILE_BY_TYPE.bow.kind).toBe("arrowRain")
    expect(PROJECTILE_BY_TYPE.cavalry.kind).toBe("shockwave")
    expect(PROJECTILE_BY_TYPE.blade.kind).toBe("slash")
    expect(PROJECTILE_BY_TYPE.halberd.kind).toBe("slash")
    expect(PROJECTILE_BY_TYPE.scholar.kind).toBe("array")
    expect(PROJECTILE_BY_TYPE.beast.kind).toBe("quake")
    expect(PROJECTILE_BY_TYPE.shield.kind).toBe("blunt")
  })

  it("刀（金）與戟（赤）用不同主色", () => {
    expect(PROJECTILE_BY_TYPE.blade.color).not.toBe(PROJECTILE_BY_TYPE.halberd.color)
  })

  it("箭雨走拋物線：中段高於兩端連線", () => {
    const from = { x: 0, y: 0 }
    const to = { x: 100, y: 0 }
    expect(arcPoint(from, to, 0, 40)).toEqual(from)
    expect(arcPoint(from, to, 1, 40)).toEqual(to)
    expect(arcPoint(from, to, 0.5, 40).y).toBeLessThan(-19)
  })

  it("刀光貝茲曲線起終點正確且中段外撇", () => {
    const curve = slashCurve({ x: 0, y: 0 }, { x: 60, y: 0 })
    expect(cubicPoint(curve, 0)).toEqual({ x: 0, y: 0 })
    expect(cubicPoint(curve, 1)).toEqual({ x: 60, y: 0 })
    expect(Math.abs(cubicPoint(curve, 0.5).y)).toBeGreaterThan(1)
  })

  it("墨滴確定性且數量可控", () => {
    const a = inkDrops(7, 4)
    const b = inkDrops(7, 4)
    expect(a).toHaveLength(4)
    expect(a).toEqual(b)
    expect(a[0].r).toBeGreaterThan(0)
  })

  it("衝擊波半徑由 0 單調擴至上限", () => {
    expect(shockRadius(0, 1.3)).toBe(0)
    expect(shockRadius(1, 1.3)).toBeCloseTo(1.3)
    expect(shockRadius(0.5, 1.3)).toBeGreaterThan(shockRadius(0.3, 1.3))
  })

  it("八卦金陣半徑張開、內環旋轉半圈", () => {
    expect(arrayPose(0).radius).toBeCloseTo(0.55)
    expect(arrayPose(1).radius).toBeCloseTo(1)
    expect(arrayPose(1).rotation).toBeCloseTo(Math.PI)
  })

  it("神獸震波三圈且後兩圈延遲出現", () => {
    const rings = quakeRings(0.1)
    expect(rings).toHaveLength(3)
    expect(rings[0].alpha).toBeGreaterThan(0)
    expect(rings[2].alpha).toBe(0)
    expect(quakeRings(1).every((ring) => ring.alpha === 0)).toBe(true)
  })
})

describe("WP-41A ② 焦痕／傷害分級／折旗", () => {
  it("焦痕存活 3 回合並逐回合淡出", () => {
    const decal: Decal = { id: 1, kind: "scorch", cell: { x: 0, y: 0 }, bornTurn: 1 }
    expect(DECAL_LIFE_TURNS).toBe(3)
    expect(decalAlpha(decal, 1)).toBeCloseTo(0.9)
    expect(decalAlpha(decal, 2)).toBeCloseTo(0.6)
    expect(decalAlpha(decal, 3)).toBeCloseTo(0.3)
    expect(decalAlpha(decal, 4)).toBe(0)
  })

  it("pushDecal 順手清走過期痕跡", () => {
    const old: Decal = { id: 1, kind: "crack", cell: { x: 0, y: 0 }, bornTurn: 1 }
    const next = pushDecal([old], { id: 2, kind: "arrow", cell: { x: 1, y: 1 }, bornTurn: 4 }, 4)
    expect(next.map((item) => item.id)).toEqual([2])
  })

  it("痕跡種類按兵種與傷害判定", () => {
    expect(decalFor({ kind: "attack", byType: "bow", damage: 30, maxHp: 200 })).toBe("arrow")
    expect(decalFor({ kind: "skill", skillId: "huogong", damage: 30, maxHp: 200 })).toBe("scorch")
    expect(decalFor({ kind: "skill", byType: "scholar", damage: 20, maxHp: 200 })).toBe("scorch")
    expect(decalFor({ kind: "attack", byType: "blade", damage: 60, maxHp: 200 })).toBe("crack")
    expect(decalFor({ kind: "attack", byType: "blade", damage: 5, maxHp: 200 })).toBeNull()
    expect(decalFor({ kind: "attack", byType: "blade", damage: 0, maxHp: 200 })).toBeNull()
  })

  it("傷害分級優先次序：治療＞會心＞克制＞普通", () => {
    expect(damageTierOf({ heal: 5, crit: true, counter: true })).toBe("heal")
    expect(damageTierOf({ crit: true, counter: true })).toBe("crit")
    expect(damageTierOf({ counter: true })).toBe("counter")
    expect(damageTierOf({})).toBe("normal")
  })

  it("會心一擊字體最大、帶紅金描邊與印章字", () => {
    expect(TIER_STYLE.crit.label).toBe("會心一擊")
    expect(TIER_STYLE.crit.fontSize).toBeGreaterThan(TIER_STYLE.normal.fontSize)
    expect(TIER_STYLE.crit.stroke).toBe(0xa5342a)
    expect(TIER_STYLE.counter.label).toBe("克制")
    expect(TIER_STYLE.heal.fill).toBe(0x8fbf6a)
    expect(tierText("crit", "88")).toBe("會心一擊 -88")
    expect(tierText("counter", "20")).toBe("克制 -20")
    expect(tierText("heal", "12")).toBe("+12")
  })

  it("折旗：先倒下 620ms，再化煙 760ms，合共 1380ms", () => {
    expect(FLAG_TIMING).toEqual({ fallMs: 620, smokeMs: 760, totalMs: 1380 })
    const mid = flagPose(310, 1)
    expect(mid.angleDeg).toBeGreaterThan(0)
    expect(mid.angleDeg).toBeLessThan(78)
    expect(mid.smokeAlpha).toBe(0)
    const puffed = flagPose(1000, 1)
    expect(puffed.alpha).toBeLessThan(1)
    expect(puffed.smokeRadius).toBeGreaterThan(0.25)
    expect(flagAlive(0)).toBe(true)
    expect(flagAlive(1379)).toBe(true)
    expect(flagAlive(1380)).toBe(false)
  })
})

describe("WP-41A 開關降級（battleMotionVfx／battleProjectileVfx）", () => {
  beforeEach(() => resetVfxFlagsForTest())

  it("關閉彈道開關後 vfxOn 回 false，Damage 事件仍生成（純資料不受影響）", () => {
    expect(vfxOn("battleProjectileVfx")).toBe(true)
    setVfxFlag("battleProjectileVfx", false)
    expect(vfxOn("battleProjectileVfx")).toBe(false)
    const log: BoardLog[] = [{ turn: 1, side: "attacker", unitId: "a", kind: "attack", targetId: "b", damage: 40 }]
    const result = queueFromLog(log, 0, options())
    expect(result.events).toHaveLength(1)
  })

  it("克制判定：刀剋戟 → 金色「克制」印章", () => {
    const log: BoardLog[] = [{ turn: 1, side: "attacker", unitId: "a", kind: "attack", targetId: "b", damage: 40 }]
    const event = queueFromLog(log, 0, options()).events[0]
    expect(event.tier).toBe("counter")
    expect(event.text).toContain("克制")
    expect(event.fromCell).toEqual({ x: 1, y: 1 })
  })

  it("會心一擊蓋過克制並放大字級", () => {
    const log: BoardLog[] = [
      { turn: 1, side: "attacker", unitId: "a", kind: "attack", targetId: "b", damage: 80, crit: true },
    ]
    const event = queueFromLog(log, 0, options()).events[0]
    expect(event.tier).toBe("crit")
    expect(event.color).toBe("gold")
    expect(event.text).toContain("會心一擊")
  })

  it("治療事件分級為 heal，玩家也會顯示加號", () => {
    const log: BoardLog[] = [{ turn: 1, side: "attacker", unitId: "a", kind: "skill", targetId: "b", damage: 0, heal: 30 }]
    const event = queueFromLog(log, 0, options()).events[0]
    expect(event.tier).toBe("heal")
    expect(event.text.startsWith("+")).toBe(true)
  })

  it("缺少 typeOf 的舊呼叫端不會爆，只是沒有彈道與分級", () => {
    const log: BoardLog[] = [{ turn: 1, side: "attacker", unitId: "a", kind: "attack", targetId: "b", damage: 40 }]
    const event = queueFromLog(log, 0, options({ typeOf: undefined })).events[0]
    expect(event.byType).toBeUndefined()
    expect(event.fromCell).toBeUndefined()
    expect(event.tier).toBe("normal")
  })
})
