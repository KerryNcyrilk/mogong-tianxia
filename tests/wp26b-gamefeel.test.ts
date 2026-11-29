import { describe, expect, it } from "vitest"
import canvasSource from "../src/ui/BattleCanvas.tsx?raw"
import battleViewSource from "../src/ui/BattleView.tsx?raw"
import sfxSource from "../src/ui/city/sfx.ts?raw"
import {
  VFX_TIMING,
  easeOutBack,
  easeOutCubic,
  hitStopActive,
  knockOffset,
  moveEvent,
  squashScale,
  type VfxEvent,
} from "../src/ui/battle/vfx.ts"

function hitEvent(id: number, born: number, crit = false, onAlly = false): VfxEvent {
  return {
    id,
    kind: crit ? "crit" : "hit",
    unitId: "d1",
    cell: { x: 3, y: 2 },
    amount: 100,
    text: "-100",
    color: crit ? "gold" : "white",
    onAlly,
    bornMs: born,
    lifeMs: crit ? VFX_TIMING.critLifeMs : VFX_TIMING.lifeMs,
    shakeMs: crit ? VFX_TIMING.critShakeMs : VFX_TIMING.shakeMs,
    shakeAmp: crit ? VFX_TIMING.critShakeAmp : VFX_TIMING.shakeAmp,
    flashMs: VFX_TIMING.flashMs,
  }
}

describe("WP-26B-GAME-FEEL 六大機制", () => {
  it("Easing：easeOutCubic 先快後慢、easeOutBack 有超調", () => {
    expect(easeOutCubic(0)).toBe(0)
    expect(easeOutCubic(1)).toBe(1)
    expect(easeOutCubic(0.3)).toBeGreaterThan(0.3)
    expect(easeOutBack(1)).toBeCloseTo(1, 6)
    const peak = Math.max(...[0.4, 0.5, 0.6, 0.7].map((t) => easeOutBack(t)))
    expect(peak).toBeGreaterThan(1)
  })

  it("Hit Stop：普攻 45ms、暴擊 85ms 內全凍", () => {
    expect(hitStopActive([hitEvent(1, 100)], 120)).toBe(true)
    expect(hitStopActive([hitEvent(1, 100)], 150)).toBe(false)
    expect(hitStopActive([hitEvent(2, 100, true)], 180)).toBe(true)
    expect(hitStopActive([hitEvent(2, 100, true)], 190)).toBe(false)
    expect(hitStopActive([], 100)).toBe(false)
    expect(hitStopActive([moveEvent({ x: 0, y: 0 }, { x: 1, y: 0 }, 3, 100)], 120)).toBe(false)
  })

  it("Knockback：我方受擊向左（-x）、敵方受擊向右（+x），260ms 歸零", () => {
    const ally = hitEvent(1, 0, false, true)
    const foe = hitEvent(2, 0, false, false)
    expect(knockOffset(ally, 60).x).toBeLessThan(0)
    expect(knockOffset(foe, 60).x).toBeGreaterThan(0)
    expect(knockOffset(foe, VFX_TIMING.knockMs)).toEqual({ x: 0, y: 0 })
    expect(Math.abs(knockOffset(hitEvent(3, 0, true), 60).x)).toBeGreaterThan(
      Math.abs(knockOffset(hitEvent(4, 0, false), 60).x),
    )
  })

  it("Squash & Stretch：受擊瞬間拉闊壓低，220ms 回正", () => {
    const event = hitEvent(1, 0)
    const squash = squashScale(event, 10)
    expect(squash.x).toBeGreaterThan(1)
    expect(squash.y).toBeLessThan(1)
    expect(squashScale(event, VFX_TIMING.squashMs)).toEqual({ x: 1, y: 1 })
  })

  it("畫布接線：頓幀／擊退／壓扁／出擊拉伸／火花粒子", () => {
    expect(canvasSource).toMatch(/hitStopActive\(events, now\)/)
    expect(canvasSource).toMatch(/knockOffset\(event, now\)/)
    expect(canvasSource).toMatch(/squashScale\(event, now\)/)
    expect(canvasSource).toMatch(/actingRef\.current\?\.has\(id\)/)
    expect(canvasSource).toMatch(/VFX_TIMING\.sparkCount/)
    expect(canvasSource).toMatch(/layer\.scale\.set\(sx, sy\)/)
  })

    it("棋盤容器 Screen Shake＋暴擊音效", () => {
    expect(battleViewSource).toMatch(/boardWrapRef/)
    expect(battleViewSource).toMatch(/element\.animate/)
    expect(battleViewSource).toMatch(/const amp = hit\.kind === "crit" \? 6 : 3/)
    expect(battleViewSource).toMatch(/sfxCrit/)
    expect(sfxSource).toMatch(/export function sfxCrit/)
  })
})
