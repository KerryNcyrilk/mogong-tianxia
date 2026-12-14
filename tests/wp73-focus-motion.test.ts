import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const vfx = readFileSync("src/vfx/TutorialFocus.tsx", "utf8")
const css = readFileSync("src/index.css", "utf8")

describe("WP-73 引導聚光金框要有動態", () => {
  it("金框掛上呼吸動畫 class，並有外擴漣漪與掃光兩層", () => {
    expect(vfx).toContain('className="mg-focus-frame"')
    expect(vfx).toContain('className="mg-focus-ripple"')
    expect(vfx).toContain('className="mg-focus-sweep"')
  })

  it("三支 keyframes 齊全且被掛上 animation", () => {
    for (const name of ["mg-focus-breathe", "mg-focus-ripple", "mg-focus-sweep"]) {
      expect(css).toContain(`@keyframes ${name}`)
    }
    expect(css).toMatch(/\.mg-focus-frame\s*{[^}]*animation: mg-focus-breathe/)
    expect(css).toMatch(/\.mg-focus-ripple\s*{[^}]*animation: mg-focus-ripple/)
    expect(css).toMatch(/\.mg-focus-sweep\s*{[^}]*animation: mg-focus-sweep/)
  })

  it("prefers-reduced-motion 時三層動態一併收掉", () => {
    const rm = css.slice(css.indexOf("prefers-reduced-motion"))
    for (const cls of [".mg-focus-frame", ".mg-focus-ripple", ".mg-focus-sweep"]) {
      expect(rm).toContain(cls)
    }
  })
})
