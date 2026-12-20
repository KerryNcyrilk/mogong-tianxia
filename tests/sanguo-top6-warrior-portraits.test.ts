import fs from "node:fs"
import path from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it } from "vitest"
import {
  ALL_NAMED_PORTRAIT_IDS,
  hasNamedPortrait,
  portraitOf,
  portraitPathFor,
} from "../src/art/portraits.ts"
import {
  SANGUO_NEW_GENERAL_PORTRAITS,
  SANGUO_PORTRAIT_OVERRIDES,
  resolveSanguoPortrait,
} from "../src/ui/city/skins/portraits/sanguoPortraitAssets.ts"
import { Portrait } from "../src/ui/city/Portrait.tsx"
import { GENERALS75, general75Of, tierCounts75 } from "../src/config/generals75.ts"
import { DARKGOLD_SKILLS, darkGoldSkillOf } from "../src/config/skillsDarkGold.ts"
import { general2009Of, skillsFor, type Skill2009 } from "../src/config/generals2009.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { makeGeneral75 } from "../src/general/tavern75.ts"
import { applyCommand, createBoard } from "../src/combat/board.ts"
import type { General, SkillRef, Squad } from "../src/combat/types.ts"

const ROOT = path.resolve(__dirname, "..")
const ASSETS_DIR = path.join(ROOT, "src/ui/city/skins/portraits/assets")

const EXPECTED_FILES = [
  "portrait-sanguo-baiqi.webp",
  "portrait-sanguo-limu.webp",
  "portrait-sanguo-wuqi.webp",
  "portrait-sanguo-aqing.webp",
  "portrait-sanguo-fuhao.webp",
  "portrait-sanguo-zhonglichun.webp",
] as const

const originalWindow = globalThis.window

function mockWindowSearch(search: string): void {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: { location: { search } },
  })
}

afterEach(() => {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, "window")
  } else {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: originalWindow,
    })
  }
})

function refOf(skill: Skill2009): SkillRef {
  return {
    id: skill.id,
    name: skill.name,
    range: skill.range ?? 0,
    power: skill.power ?? 0,
    cooldown: skill.cooldown ?? 1,
    kind: skill.kind,
    mp: skill.mp,
    effect: skill.effect,
    desc: skill.desc,
  }
}

function makeSquad(partial: Partial<Squad> & { id: string; side: "attacker" | "defender"; x: number; y: number }): Squad {
  return {
    type: "blade",
    atk: 120,
    def: 40,
    count: 100,
    hp: 1000,
    maxHp: 1000,
    hpPer: 10,
    range: 1,
    move: 2,
    seq: 1,
    general: null,
    ...partial,
  }
}

describe("Item 34：頂尖暗金 3 男 3 女高顏值武將頭像（方案 B 零紅線）", () => {
  it("6 張 512×512 WebP 資產落盤於 src/ui/city/skins/portraits/assets/ 並透過 Vite 靜態匯入", () => {
    for (const filename of EXPECTED_FILES) {
      const fullPath = path.join(ASSETS_DIR, filename)
      expect(fs.existsSync(fullPath), filename).toBe(true)
      const buf = fs.readFileSync(fullPath)
      expect(buf.toString("ascii", 0, 4)).toBe("RIFF")
      expect(buf.toString("ascii", 8, 12)).toBe("WEBP")
      expect(buf.length).toBeGreaterThan(10_000)
      expect(buf.length).toBeLessThan(200 * 1024)
    }

    expect(Object.keys(SANGUO_PORTRAIT_OVERRIDES).sort()).toEqual(["g75_02", "g75_03", "g75_07"])
    expect(Object.keys(SANGUO_NEW_GENERAL_PORTRAITS).sort()).toEqual(["g75_76", "g75_77", "g75_78"])
    expect(SANGUO_PORTRAIT_OVERRIDES.g75_02).toContain("portrait-sanguo-baiqi.webp")
    expect(SANGUO_PORTRAIT_OVERRIDES.g75_03).toContain("portrait-sanguo-limu.webp")
    expect(SANGUO_PORTRAIT_OVERRIDES.g75_07).toContain("portrait-sanguo-wuqi.webp")
    expect(SANGUO_NEW_GENERAL_PORTRAITS.g75_76).toContain("portrait-sanguo-aqing.webp")
    expect(SANGUO_NEW_GENERAL_PORTRAITS.g75_77).toContain("portrait-sanguo-fuhao.webp")
    expect(SANGUO_NEW_GENERAL_PORTRAITS.g75_78).toContain("portrait-sanguo-zhonglichun.webp")
  })

  it("白起／李牧／吳起預設走新版三國 WebP，掛 ?skin=classic 自動回退經典 /art/portraits/named_g75_*.webp", () => {
    const cases = [
      { id: "g75_02", system: "brawler", sanguoFile: "portrait-sanguo-baiqi.webp" },
      { id: "g75_03", system: "brawler", sanguoFile: "portrait-sanguo-limu.webp" },
      { id: "g75_07", system: "strategist", sanguoFile: "portrait-sanguo-wuqi.webp" },
    ] as const

    for (const item of cases) {
      mockWindowSearch("")
      expect(resolveSanguoPortrait(item.id, true)).toContain(item.sanguoFile)
      expect(portraitOf(item.id, item.system)).toContain(item.sanguoFile)
      expect(portraitPathFor(item.id, item.system)).toContain(item.sanguoFile)

      const sanguoHtml = renderToStaticMarkup(
        createElement(Portrait, { id: item.id, system: item.system, tier: "darkgold", size: 52 }),
      )
      expect(sanguoHtml).toContain(item.sanguoFile)
      expect(sanguoHtml).toContain("object-position:center 18%")

      mockWindowSearch("?skin=classic")
      expect(resolveSanguoPortrait(item.id, false)).toBeNull()
      expect(portraitOf(item.id, item.system)).toContain(`/art/portraits/named_${item.id}.webp`)
      expect(portraitPathFor(item.id, item.system)).toContain(`/art/portraits/named_${item.id}.webp`)

      const classicHtml = renderToStaticMarkup(
        createElement(Portrait, { id: item.id, system: item.system, tier: "darkgold", size: 52 }),
      )
      expect(classicHtml).toContain(`/art/portraits/named_${item.id}.webp`)
    }
  })

  it("新增越女·阿青／婦好／鍾離春為頂尖暗金名將（Lv.10／growth 1.00），具專屬技且雙皮膚皆不破圖", () => {
    const added = [
      { id: "g75_76", name: "越女·阿青", state: "越", title: "竹林劍姬", skillId: "dg_yuenujian", skillName: "越女劍訣", file: "portrait-sanguo-aqing.webp" },
      { id: "g75_77", name: "婦好", state: "商", title: "青銅重甲女帥", skillId: "dg_xuantong", skillName: "玄銅破陣", file: "portrait-sanguo-fuhao.webp" },
      { id: "g75_78", name: "鍾離春", state: "齊", title: "無鹽女帥", skillId: "dg_wuyan", skillName: "無鹽鐵壁", file: "portrait-sanguo-zhonglichun.webp" },
    ] as const

    expect(tierCounts75().darkgold).toBe(13)
    expect(ALL_NAMED_PORTRAIT_IDS).toHaveLength(18)

    for (const item of added) {
      const entry = general75Of(item.id)
      expect(entry).toEqual({
        id: item.id,
        name: item.name,
        tier: "darkgold",
        system: "brawler",
        growth: 1.0,
        tavernLevel: 10,
        state: item.state,
        title: item.title,
      })

      expect(hasNamedPortrait(item.id)).toBe(true)

      // 雙皮膚（三國新版 & ?skin=classic）皆穩定解析至打包 WebP，不退回 proto 或缺失圖
      mockWindowSearch("")
      expect(portraitOf(item.id, "brawler")).toContain(item.file)
      mockWindowSearch("?skin=classic")
      expect(portraitOf(item.id, "brawler")).toContain(item.file)
      expect(portraitOf(item.id, "brawler")).not.toContain("proto_")
      expect(portraitOf(item.id, "brawler")).not.toContain(`named_${item.id}.webp`)

      // 專屬技已入 DARKGOLD_SKILLS 並流入 skillsFor() 與 general2009Of()
      const exclusive = darkGoldSkillOf({ id: item.id })
      expect(exclusive?.id).toBe(item.skillId)
      expect(exclusive?.name).toBe(item.skillName)
      expect(DARKGOLD_SKILLS.some((row) => row.generalId === item.id && row.skill.id === item.skillId)).toBe(true)

      const record = makeGeneral75(item.id)!
      expect(record.tier75).toBe("darkgold")
      expect(record.growth).toBe(1.0)
      expect(skillsFor(record)[0]?.id).toBe(item.skillId)
      const full = general2009Of(record, GENERAL_CONFIG)
      expect(full.tier.id).toBe("darkgold")
      expect(full.skills[0]?.id).toBe(item.skillId)
    }
  })

  it("新增三女將專屬暗金技可於戰鬥棋盤正常結算", () => {
    for (const id of ["g75_76", "g75_77", "g75_78"] as const) {
      const entry = general75Of(id)!
      const skill = darkGoldSkillOf({ id })!
      const general: General = {
        id: entry.id,
        name: entry.name,
        atk: 120,
        def: 45,
        spirit: 300,
        level: 20,
        skills: [refOf(skill)],
      }
      const targetX = skill.effect === "xianzhen" ? 4 : 2
      const board = createBoard([
        makeSquad({ id: "mo-0-blade", side: "attacker", x: 1, y: 1, general }),
        makeSquad({ id: "qin-0-blade", side: "defender", x: targetX, y: 1 }),
      ])
      const result = applyCommand(board, {
        type: "skill",
        unitId: "mo-0-blade",
        skillId: skill.id,
        targetId: "qin-0-blade",
      })
      expect(result.ok, skill.id).toBe(true)
      expect(result.state.units.find((u) => u.id === "qin-0-blade")!.hp).toBeLessThan(1000)
    }
  })

  it("紅線守衛：不改動墨翟（g75_01）頭像，且絕不將引導員青禾／墨青禾納入可招募名冊", () => {
    mockWindowSearch("")
    expect(resolveSanguoPortrait("g75_01", true)).toBeNull()
    expect(portraitOf("g75_01", "strategist")).toContain("/art/portraits/named_g75_01.webp")

    mockWindowSearch("?skin=classic")
    expect(portraitOf("g75_01", "strategist")).toContain("/art/portraits/named_g75_01.webp")

    expect(GENERALS75.some((entry) => entry.name.includes("青禾"))).toBe(false)
    expect(DARKGOLD_SKILLS.some((entry) => entry.generalName.includes("青禾"))).toBe(false)
  })
})
