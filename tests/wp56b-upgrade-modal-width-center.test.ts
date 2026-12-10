import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8")
const dialog = read("ui/city/UpgradeDialog.tsx")
const modal = read("ui/city/CityModal.tsx")
const screen = read("ui/city/CityScreen.tsx")
const frame = read("ui/city/skins/parchment/ParchmentUpgradeFrame.tsx")
const qa = readFileSync(new URL("../scripts/visual-qa.mjs", import.meta.url), "utf8")

describe("WP-56B ① 升級彈窗收窄", () => {
  it("共用升級卷宗上限 780（不再 880 隨 HUD 放大）", () => {
    expect(dialog).toContain("Math.round(780 * Math.min(scale, 1))")
    expect(dialog).not.toContain("Math.round(880 * scale)")
  })

  it("羊皮紙升級殼同步收窄至 780 上限", () => {
    expect(frame).toContain("const s = Math.min(scale, 1)")
    expect(frame).toContain("Math.round(780 * s)")
    expect(frame).not.toContain("Math.round(900 * scale)")
    expect(frame).toContain('maxHeight: "100%"')
  })

  it("彈窗內容超高時在內層滾動，不撐破可視區", () => {
    expect(modal).toContain('overflow: "auto"')
    expect(modal).toMatch(/maxHeight: modalMaxH \? `\$\{modalMaxH\}px` : "100%"/)
  })
})

describe("WP-56B ② 置中於主城底圖可視區", () => {
  it("CityModal 支援 frame，居中容器扣除左欄與底欄", () => {
    expect(modal).toContain("frame?: { left: number; bottom: number }")
    expect(modal).toContain("_center")
    expect(modal).toContain("const useFrame = frame ?? autoFrame")
    expect(modal).toContain("left: useFrame ? useFrame.left : 0")
    expect(modal).toContain("bottom: useFrame ? useFrame.bottom : 0")
  })

  it("升級 CityModal 以 cityFrame 的 leftW／barH 作內縮", () => {
    expect(screen).toContain("frame={{ left: leftW, bottom: barH }}")
  })

  it("visual-qa 有彈窗寬度／可視區／中心點斷言", () => {
    expect(qa).toContain("升級彈窗寬度與居中對位")
    expect(qa).toContain("彈窗過寬")
    expect(qa).toContain("彈窗越出主城可視區")
    expect(qa).toContain("彈窗未對齊可視區中心")
  })
})
