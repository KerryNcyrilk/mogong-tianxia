import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = resolve(__dirname, "..")
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

describe("開場動畫與序章全視口滿版防回歸測試", () => {
  it("MochengChuliCutscene 全視口鋪滿且無 13vh 上下黑邊", () => {
    const src = read("src/ui/city/MochengChuliCutscene.tsx")
    const css = read("src/ui/city/mochengPrologue.css")
    expect(src).toContain('position: "fixed"')
    expect(src).toContain('inset: 0')
    expect(src).toContain('width: "100vw"')
    expect(src).toContain('height: "100dvh"')
    expect(src).toContain('backgroundSize: "cover"')
    expect(src).toContain('backgroundImage: `url(${backdrop})`')
    expect(src).not.toContain("mocheng_prologue_bar_top")
    expect(src).not.toContain("mocheng_prologue_bar_bottom")
    expect(src).not.toContain("13vh")
    expect(src).toContain("跳過劇情")
    expect(src).not.toContain("rgba(")
    expect(src).not.toMatch(/\bopacity:/)
    expect(css).toContain("height: 100dvh;")
    expect(css).not.toContain("mc-letterbox-open")
    expect(css).not.toContain("13vh")
  })

  it("LordIntroBurnOverlay 使用全視口 quad 與真 cover UV 裁切，不再縮成 letterbox", () => {
    const src = read("src/ui/city/LordIntroBurnOverlay.tsx")
    expect(src).toContain('position: "fixed"')
    expect(src).toContain('width: "100vw"')
    expect(src).toContain('height: "100dvh"')
    expect(src).toContain('overflow: "hidden"')
    expect(src).toContain("gl_Position = vec4(aPos, 0.0, 1.0);")
    expect(src).not.toContain("aPos * uCover")
    expect(src).toContain("vec2 texUv = (vec2(vUv.x, 1.0 - vUv.y) - 0.5) * uCover + 0.5;")
    expect(src).toContain("texture2D(uTex, texUv).rgb")
    expect(src).toContain("orientationchange")
    expect(src).not.toContain("rgba(")
    expect(src).not.toMatch(/\bopacity:/)
  })

  it("GameStartPanel 與 gameStartCinematic.css 皆為 fixed 100vw×100dvh 且無模糊邊緣暗縫／硬陰影接縫", () => {
    const panel = read("src/ui/city/GameStartPanel.tsx")
    const css = read("src/gameStartCinematic.css")
    expect(panel).toContain('../../gameStartCinematic.css')
    expect(panel).toContain('position: "fixed"')
    expect(panel).toContain('width: "100vw"')
    expect(panel).toContain('height: "100dvh"')
    expect(panel).toContain("calc(100dvh * 1.5)")
    expect(panel).not.toContain("calc(100vh * 1.5)")
    expect(panel).not.toContain("boxShadow: `0 0 ${Math.round(20)}px 0 ${STYLE.border}`")
    expect(panel).toContain("STAGE_LORDS")
    expect(panel).not.toContain("rgba(")
    expect(panel).not.toMatch(/\bopacity:/)

    expect(css).toMatch(/\.mg-cine\s*\{[\s\S]*position:\s*fixed;[\s\S]*width:\s*100vw;[\s\S]*height:\s*100dvh;/)
    expect(css).toMatch(/\.mg-start-panel\s*\{[\s\S]*position:\s*fixed;[\s\S]*width:\s*100vw;[\s\S]*height:\s*100dvh;/)
    expect(css).toMatch(/\.mg-start-backdrop-art\s*\{[\s\S]*inset:\s*-40px;[\s\S]*background-size:\s*cover;/)
    expect(css).toMatch(/\.mg-start-stage\s*\{[\s\S]*mask-image:/)
  })

  it("CityScreen 新手引導點擊攔截放行 lord_intro_，確保「跳過動畫」可點擊", () => {
    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain('"lord_intro_",')
  })
})
