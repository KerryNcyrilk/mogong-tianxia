import { describe, expect, it, beforeEach } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { SKILLS_2009 } from "../src/config/generals2009.ts"
import { DARKGOLD_SKILLS } from "../src/config/skillsDarkGold.ts"
import {
  COMPACT_ULT_KEY,
  DEFAULT_VFX_FLAGS,
  VFX_FLAGS,
  isCompactUltCutin,
  resetVfxFlagsForTest,
  setCompactUltCutin,
  setVfxFlag,
  subscribeCompactUltCutin,
  vfxOn,
} from "../src/config/vfxFlags.ts"
import {
  BATTLE_BOARD_VIEWBOX,
  SKILL_VFX_ARCHETYPES,
  SKILL_VFX_SPECS,
  ULT_COMPACT_FLASH_MS,
  ULT_CUTIN_FAST_MS,
  ULT_CUTIN_MS,
  boardCellToPx,
  buildActiveSkillVfx,
  resolveSkillVfxTrigger,
  skillCutinDurationMs,
  skillVfxSpecOf,
} from "../src/vfx/skillVfx.ts"

function memStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
  }
}

describe("21 招武將技能視覺特效系統（sanguo-skill-vfx）", () => {
  beforeEach(() => {
    resetVfxFlagsForTest()
  })

  it("涵蓋全部 21 招真實技能（猛將 4／智將 4／暗金專屬 13）且零漂移", () => {
    const realIds = [
      ...SKILLS_2009.brawler.map((s) => s.id),
      ...SKILLS_2009.strategist.map((s) => s.id),
      ...DARKGOLD_SKILLS.map((d) => d.skill.id),
    ]
    expect(realIds).toHaveLength(21)
    expect(SKILL_VFX_SPECS).toHaveLength(21)
    const specIds = new Set(SKILL_VFX_SPECS.map((s) => s.id))
    for (const id of realIds) {
      expect(specIds.has(id)).toBe(true)
    }
    for (const entry of DARKGOLD_SKILLS) {
      const spec = skillVfxSpecOf(entry.skill.id)
      expect(spec).not.toBeNull()
      expect(spec?.isUltimate).toBe(true)
      expect(spec?.generalId).toBe(entry.generalId)
      expect(spec?.name).toBe(entry.skill.name)
    }
  })

  it("7 大水墨特效系全數啟用，6 大頂級暗金代表大招標記精確", () => {
    expect(SKILL_VFX_ARCHETYPES).toHaveLength(7)
    const usedArchetypes = new Set(SKILL_VFX_SPECS.map((s) => s.archetype))
    for (const arch of SKILL_VFX_ARCHETYPES) {
      expect(usedArchetypes.has(arch.id)).toBe(true)
    }
    const top6 = SKILL_VFX_SPECS.filter((s) => s.top6).map((s) => s.id).sort()
    expect(top6).toEqual(
      ["dg_jianbi", "dg_shashen", "dg_weiwuzu", "dg_wuyan", "dg_xuantong", "dg_yuenujian"].sort(),
    )
    expect(SKILL_VFX_SPECS.filter((s) => s.isUltimate)).toHaveLength(13)
    expect(SKILL_VFX_SPECS.filter((s) => !s.isUltimate)).toHaveLength(8)
  })

  it("Cut-in 時長：暗金 700ms、2×／託管自動縮短 350ms、精簡／減動／全關／普通技皆 0ms", () => {
    const baiqi = skillVfxSpecOf("dg_shashen")!
    const huogong = skillVfxSpecOf("sk_huogong")!

    expect(skillCutinDurationMs(baiqi, { speed: 1, auto: false, compactUlt: false, reducedMotion: false, vfxEnabled: true })).toBe(ULT_CUTIN_MS)
    expect(skillCutinDurationMs(baiqi, { speed: 2, auto: false, compactUlt: false, reducedMotion: false, vfxEnabled: true })).toBe(ULT_CUTIN_FAST_MS)
    expect(skillCutinDurationMs(baiqi, { speed: 1, auto: true, compactUlt: false, reducedMotion: false, vfxEnabled: true })).toBe(ULT_CUTIN_FAST_MS)
    expect(skillCutinDurationMs(baiqi, { speed: 1, auto: false, compactUlt: true, reducedMotion: false, vfxEnabled: true })).toBe(0)
    expect(skillCutinDurationMs(baiqi, { speed: 1, auto: false, compactUlt: false, reducedMotion: true, vfxEnabled: true })).toBe(0)
    expect(skillCutinDurationMs(baiqi, { speed: 1, auto: false, compactUlt: false, reducedMotion: false, vfxEnabled: false })).toBe(0)
    expect(skillCutinDurationMs(huogong, { speed: 1, auto: false, compactUlt: false, reducedMotion: false, vfxEnabled: true })).toBe(0)

    const compactBuilt = buildActiveSkillVfx(
      1,
      { spec: baiqi, caster: { x: 2, y: 3 }, targets: [{ x: 5, y: 3 }] },
      { speed: 1, auto: false, compactUlt: true, reducedMotion: false, vfxEnabled: true },
    )
    expect(compactBuilt.cutinMs).toBe(0)
    expect(compactBuilt.compactFlashMs).toBe(ULT_COMPACT_FLASH_MS)
    expect(compactBuilt.effectMs).toBe(baiqi.effectMs)
  })

  it("resolveSkillVfxTrigger：補齊必暴殺神／越女、零傷鐵壁／疑兵，並合併多目標 AoE", () => {
    const units = [
      { id: "a0", x: 2, y: 3 },
      { id: "e0", x: 6, y: 3 },
      { id: "e1", x: 7, y: 3 },
      { id: "e2", x: 6, y: 4 },
    ]
    const shashen = resolveSkillVfxTrigger(
      [{ turn: 1, side: "attacker", unitId: "a0", kind: "skill", targetId: "e0", skillId: "dg_shashen", damage: 900, crit: true }],
      units,
    )
    expect(shashen?.spec.id).toBe("dg_shashen")
    expect(shashen?.targets).toEqual([{ x: 6, y: 3 }])

    const tiebi = resolveSkillVfxTrigger(
      [{ turn: 1, side: "attacker", unitId: "a0", kind: "skill", targetId: "a0", skillId: "sk_tiebi", damage: 0 }],
      units,
    )
    expect(tiebi?.spec.id).toBe("sk_tiebi")

    const aoe = resolveSkillVfxTrigger(
      [
        { turn: 1, side: "attacker", unitId: "a0", kind: "skill", targetId: "e0", skillId: "dg_huoniu", damage: 300 },
        { turn: 1, side: "attacker", unitId: "a0", kind: "skill", targetId: "e1", skillId: "dg_huoniu", damage: 280 },
        { turn: 1, side: "attacker", unitId: "a0", kind: "skill", targetId: "e2", skillId: "dg_huoniu", damage: 260 },
      ],
      units,
    )
    expect(aoe?.spec.id).toBe("dg_huoniu")
    expect(aoe?.targets).toHaveLength(3)

    expect(
      resolveSkillVfxTrigger([{ turn: 1, side: "attacker", unitId: "a0", kind: "skill", skillId: "箭塔齊射", damage: 100 }], units),
    ).toBeNull()
  })

  it("boardCellToPx 對齊 BattleCanvas 基準視窗（CELL=64, PAD=36, 12×8）", () => {
    expect(BATTLE_BOARD_VIEWBOX.width).toBe(840)
    expect(BATTLE_BOARD_VIEWBOX.height).toBe(584)
    expect(boardCellToPx({ x: 0, y: 0 })).toEqual({ x: 68, y: 68 })
    expect(boardCellToPx({ x: 11, y: 7 })).toEqual({ x: 772, y: 516 })
  })

  it("compactUltCutin 獨立持久化且不破壞原有 7 項全開 VFX_FLAGS；global off 生效", () => {
    expect(VFX_FLAGS).toHaveLength(7)
    expect(Object.values(DEFAULT_VFX_FLAGS).every(Boolean)).toBe(true)

    const store = memStorage()
    let notified = 0
    const off = subscribeCompactUltCutin(() => {
      notified += 1
    })
    expect(isCompactUltCutin(store)).toBe(false)
    setCompactUltCutin(true, store)
    expect(store.getItem(COMPACT_ULT_KEY)).toBe("1")
    expect(isCompactUltCutin(store)).toBe(true)
    expect(notified).toBe(1)

    setVfxFlag("battleCinemaVfx", false, store)
    expect(vfxOn("battleCinemaVfx")).toBe(false)
    off()
  })

  it("BattleView 與 SkillVfxOverlay 正確接線真實立繪＋古銅 A 框＋精簡大招開關，零碰觸 HeroineCombatTutorial", () => {
    const overlay = readFileSync(resolve(process.cwd(), "src/ui/battle/SkillVfxOverlay.tsx"), "utf8")
    expect(overlay).toContain("portraitOf(")
    expect(overlay).toContain("sanguo-avatar-frame-a.webp")
    expect(overlay).toContain("battle_skill_cutin")
    expect(overlay).toContain("battle_skill_compact_flash")
    const bv = readFileSync(resolve(process.cwd(), "src/ui/BattleView.tsx"), "utf8")
    expect(bv).toContain("battle_compact_ult")
    expect(bv).toContain("SkillVfxCanvasOverlay")
    expect(bv).toContain("SkillUltCutinOverlay")
    expect(bv).toContain("resolveSkillVfxTrigger")
  })
})
