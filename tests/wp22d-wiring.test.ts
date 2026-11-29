import { readFileSync } from "node:fs"
import { describe, expect, test } from "vitest"
import { overlaySprites, uiSpriteSlots } from "../src/art/manifest.ts"

const canvas = readFileSync(new URL("../src/ui/BattleCanvas.tsx", import.meta.url), "utf8")
const view = readFileSync(new URL("../src/ui/BattleView.tsx", import.meta.url), "utf8")

describe("WP-22D：B1 餘料正式接線", () => {
  test("overlay 四件都已登記，且尺寸對齊 CELL", () => {
    const list = Object.values(overlaySprites)
    expect(list).toHaveLength(4)
    for (const entry of list) {
      expect(entry.width).toBe(128)
      expect(entry.height).toBe(128)
    }
  })

  test("uiSpriteSlots 仍為 9（tile 1＋overlay 4＋chrome 4），不污染 allArtSlots", () => {
    expect(uiSpriteSlots()).toHaveLength(9)
  })

  test("BattleCanvas 載入 overlay／chrome 並以 sprite 畫選中格與範圍", () => {
    expect(canvas).toContain("...Object.values(overlaySprites), ...Object.values(chromeSprites)")
    expect(canvas).toContain("overlaySprites.selectAlly")
    expect(canvas).toContain("overlaySprites.selectFoe")
    expect(canvas).toContain("overlaySprites.rangeMove")
    expect(canvas).toContain("overlaySprites.rangeAttack")
    // 舊 Graphics 描框只作 fallback，仍在（材質缺失時唔會白屏）
    expect(canvas).toContain("0x8a6a32")
  })

  test("血條用 chrome webp，唔再退返 SVG 佔位", () => {
    expect(canvas).toContain("chromeSprites.hp")
    expect(canvas).not.toContain("artManifest.chrome.hp")
  })

  test("戰場 HUD 三件換正式 chrome，版面唔再引用舊 chrome slot", () => {
    expect(view).toContain("chromeSprites.initiative")
    expect(view).toContain("chromeSprites.buttons")
    expect(view).toContain("chromeSprites.log")
    expect(view).not.toContain("artManifest.chrome.")
  })

  test("出手瞬間換攻擊姿態（手動與託管兩路都接）", () => {
    expect(view).toContain("const [acting, setActing]")
    expect(view).toContain("flashActing(command.unitId)")
    expect(view).toContain('entry.kind === "attack"')
    expect(view).toContain("acting={acting}")
  })
})
