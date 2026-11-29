import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import tavernSource from "../src/ui/city/TavernPanel.tsx?raw"
import upgradeSource from "../src/ui/city/UpgradeDialog.tsx?raw"
import {
  NAMED_PORTRAIT_IDS,
  TIER_FRAME,
  portraitOf,
  protoPortraitOf,
  sysKeyOf,
  tierFrameOf,
} from "../src/art/portraits.ts"
import { BUILDING_ART_IDS, LOADING_ART, buildingArt } from "../src/art/buildings.ts"

const ROOT = path.resolve(__dirname, "..")
const exists = (rel: string) => fs.existsSync(path.join(ROOT, rel))

describe("WP-27B B3 素材批次", () => {
  it("四品階框在位", () => {
    for (const tier of ["white", "red", "gold", "darkgold"]) {
      expect(exists(`public/art/portraits/tier_${tier}.webp`)).toBe(true)
      expect(tierFrameOf(tier)).toContain(`tier_${tier}.webp`)
    }
    expect(tierFrameOf("red2")).toContain("tier_red.webp")
    expect(tierFrameOf("unknown")).toBeNull()
  })

  it("8 套原型＋2 系別角標在位", () => {
    for (const sys of ["brawler", "strategist"]) {
      for (const arm of ["a", "b", "c", "d"]) {
        expect(exists(`public/art/portraits/proto_${sys}_${arm}.webp`)).toBe(true)
      }
      expect(TIER_FRAME).toBeTruthy()
    }
    expect(exists("public/art/portraits/sys_brawler.webp")).toBe(true)
    expect(exists("public/art/portraits/sys_strategist.webp")).toBe(true)
  })

  it("15 名主力專屬立繪在位，且 portraitOf 走專屬", () => {
    expect(NAMED_PORTRAIT_IDS).toHaveLength(15)
    for (const id of NAMED_PORTRAIT_IDS) {
      expect(exists(`public/art/portraits/named_${id}.webp`)).toBe(true)
      expect(portraitOf(id, "brawler")).toContain(`named_${id}.webp`)
    }
  })

  it("非主力按系別×原型穩定分配（同 id 永不跳臉）", () => {
    const id = "g75_30"
    expect(portraitOf(id, "brawler")).toBe(portraitOf(id, "brawler"))
    expect(sysKeyOf("commander")).toBe("brawler")
    expect(sysKeyOf("strategist")).toBe("strategist")
    expect(protoPortraitOf(id, "strategist")).toContain("proto_strategist_")
    const arms = new Set(
      Array.from({ length: 40 }, (_, i) => protoPortraitOf(`g75_${20 + i}`, "brawler")),
    )
    expect(arms.size).toBe(4)
  })

  it("16 區建築插畫＋載入剪影在位", () => {
    expect(BUILDING_ART_IDS).toHaveLength(16)
    for (const id of BUILDING_ART_IDS) {
      expect(exists(`public/art/buildings/${id}.webp`)).toBe(true)
    }
    expect(exists("public/art/buildings/loading.webp")).toBe(true)
    expect(LOADING_ART).toContain("loading.webp")
    expect(buildingArt("gov")).toContain("gov.webp")
    expect(buildingArt("nope")).toBeNull()
  })

  it("UI 接線：酒館頭像、升級面板插畫", () => {
    expect(tavernSource).toContain('from "./Portrait.tsx"')
    expect(tavernSource).toMatch(/<Portrait id=\{id\}/)
    expect(tavernSource).toMatch(/<Portrait id=\{item\.id\}/)
    expect(upgradeSource).toMatch(/buildingArt\(building\.kind\)/)
    expect(upgradeSource).toContain('data-ui-id="upgrade_art"')
  })

  it("素材為 WebP 且體積受控（每檔 <200KB）", () => {
    const dirs = ["public/art/portraits", "public/art/buildings"]
    let bytes = 0
    let count = 0
    for (const dir of dirs) {
      for (const f of fs.readdirSync(path.join(ROOT, dir))) {
        const size = fs.statSync(path.join(ROOT, dir, f)).size
        expect(f.endsWith(".webp")).toBe(true)
        expect(size).toBeLessThan(200 * 1024)
        bytes += size
        count += 1
      }
    }
    expect(count).toBeGreaterThanOrEqual(45)
    expect(bytes / 1024 / 1024).toBeLessThan(4)
  })
})
