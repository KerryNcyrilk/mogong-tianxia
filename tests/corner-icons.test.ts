/**
 * 主城右上四粒圓鈕：內嵌 SVG、圓下兩字、出城／回城與靜音切換。
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createElement, type ComponentProps } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { CornerButtons } from "../src/ui/city/CornerButtons.tsx"

const root = resolve(__dirname, "..")

function markup(overrides: Partial<ComponentProps<typeof CornerButtons>> = {}) {
  return renderToStaticMarkup(
    createElement(CornerButtons, {
      scale: 1,
      outside: false,
      onToggleExit: () => {},
      onExplore: () => {},
      onIntel: () => {},
      muted: false,
      onToggleMute: () => {},
      bgm: 0.6,
      sfx: 0.6,
      onBgmVolume: () => {},
      onSfxVolume: () => {},
      ...overrides,
    }),
  )
}

function buttonInner(html: string, id: string) {
  const token = `data-ui-id="${id}"`
  const start = html.indexOf(token)
  expect(start, id).toBeGreaterThanOrEqual(0)
  const open = html.indexOf(">", start)
  const close = html.indexOf("</button>", open)
  return html.slice(open + 1, close)
}

function labelText(html: string, id: string) {
  const token = `data-ui-id="${id}_label"`
  const start = html.indexOf(token)
  expect(start, id).toBeGreaterThanOrEqual(0)
  const open = html.indexOf(">", start)
  const close = html.indexOf("</span>", open)
  return html.slice(open + 1, close).trim()
}

describe("主城右上圓鈕 SVG", () => {
  it("四粒圓鈕各自渲染不同的 svg，可見兩字為出城、探險、情報、音效", () => {
    const html = markup()
    const icons = ["exit", "explore", "intel", "sound"]
    const ids = ["ring_exit", "ring_explore", "ring_intel", "ring_sound"]
    expect(html.split("<svg").length - 1).toBe(4)
    ids.forEach((id, index) => {
      const inner = buttonInner(html, id)
      expect(inner).toContain("<svg")
      expect(inner).toContain(`data-icon="${icons[index]}"`)
      expect(inner).not.toContain("<img")
    })
    expect(new Set(icons.map((name) => buttonInner(html, ids[icons.indexOf(name)]))).size).toBe(4)
    expect(labelText(html, "ring_exit")).toBe("出城")
    expect(labelText(html, "ring_explore")).toBe("探險")
    expect(labelText(html, "ring_intel")).toBe("情報")
    expect(labelText(html, "ring_sound")).toBe("音效")
    expect(buttonInner(html, "ring_exit")).not.toContain("出城")
    expect(html).not.toContain("回城")
    expect(buttonInner(html, "ring_exit")).toContain('data-arrow="out"')
    expect(buttonInner(html, "ring_exit")).toContain("29.2,16.4")
    expect(buttonInner(html, "ring_sound")).toContain('data-part="wave"')
    expect(buttonInner(html, "ring_sound")).not.toContain('data-part="slash"')
  })

  it("出城／回城：兩字與箭頭方向一起變", () => {
    const home = markup({ outside: true })
    expect(labelText(home, "ring_exit")).toBe("回城")
    const icon = buttonInner(home, "ring_exit")
    expect(icon).toContain('data-arrow="in"')
    expect(icon).toContain("18.4,16.4")
    expect(icon).not.toContain("29.2,16.4")
    expect(home).not.toContain("出城")
  })

  it("靜音切換：斜線出現、聲波消失、標籤改靜音；取消後相反", () => {
    const quiet = markup({ muted: true })
    const sound = buttonInner(quiet, "ring_sound")
    expect(labelText(quiet, "ring_sound")).toBe("靜音")
    expect(sound).toContain('data-part="slash"')
    expect(sound).not.toContain('data-part="wave"')
    const loud = markup({ muted: false })
    const horn = buttonInner(loud, "ring_sound")
    expect(labelText(loud, "ring_sound")).toBe("音效")
    expect(horn).toContain('data-part="wave"')
    expect(horn).not.toContain('data-part="slash"')
  })

  it("圓鈕元件與圖示檔不含半透明寫法，且浮卡頂距圓框底 4px", () => {
    const files = ["src/ui/city/CornerButtons.tsx", "src/ui/city/cornerIcons.tsx"]
    for (const file of files) {
      const text = readFileSync(resolve(root, file), "utf8")
      expect(text.includes("rgba("), file).toBe(false)
      expect(text.includes("opacity"), file).toBe(false)
      expect(text.includes("hsla("), file).toBe(false)
      expect(text.includes("currentColor"), file).toBe(false)
    }
    const corner = readFileSync(resolve(root, "src/ui/city/CornerButtons.tsx"), "utf8")
    expect(corner).toContain("HUD.topRing")
    expect(corner).toContain("top: size + Math.round(4 * scale)")
    expect(corner).toContain("right: size + Math.round(6 * scale)")
    expect(corner).not.toContain("ring_checkin")
    expect(corner).not.toContain("<img")
  })
})
