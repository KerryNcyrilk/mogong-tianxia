import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { ALTAR, ALTAR_HOTSPOT, altarLockNotice, altarUnlocked } from "../src/config/altar.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, enqueue } from "../src/internal/engine.ts"
import { WIDE_WORLD, V3_ART_SIZE } from "../src/ui/city/rects.ts"

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8")
}

const world = read("../src/ui/city/V3WorldLayer.tsx")
const calibrator = read("../src/ui/dev/v2b/CalibratorView.tsx")
const devConsole = read("../src/ui/dev/DevConsole.tsx")

function rich(gov: number) {
  const base = createState(INTERNAL_CONFIG)
  return {
    ...base,
    levels: { ...base.levels, gov },
    resources: { ...base.resources, coin: 999_999, wood: 99_999, stone: 99_999, iron: 99_999, food: 0, pop: 100 },
  }
}

describe("WP-59A ① 起神壇顯示與官府 Lv.6 解鎖", () => {
  it("官府 Lv.6 才解鎖，Lv.5 仍鎖並提示官府等級", () => {
    expect(ALTAR.unlockGov).toBe(6)
    expect(altarUnlocked({ govLevel: 6, tutorialCompleted: true }, 6)).toBe(true)
    expect(altarUnlocked({ govLevel: 5, tutorialCompleted: true }, 5)).toBe(false)
    expect(altarLockNotice({ govLevel: 5, tutorialCompleted: true }, 5)).toContain("官府 Lv.6")
  })

  it("測試全開（?dev=1 右上角）時官府 Lv.3 都亮出神壇並可入隊", () => {
    const p = { govLevel: 3, tutorialCompleted: true, testUnlockAll: true }
    expect(altarUnlocked(p, 3)).toBe(true)
    // 未完成引導但開全開亦要亮出（驗收截圖場景）。
    expect(altarUnlocked({ govLevel: 3, tutorialCompleted: false, testUnlockAll: true }, 3)).toBe(true)
    const queued = enqueue(rich(3), INTERNAL_CONFIG, "altar", p)
    expect(queued.ok).toBe(true)
  })

  it("解鎖判斷有接入城市熱區與引擎兩處", () => {
    const city = read("../src/ui/city/CityScreen.tsx")
    expect(city).toContain("visible: altarUnlocked(progression")
    const engine = read("../src/internal/engine.ts")
    expect(engine).toContain("altarUnlocked(progression, gov)")
  })
})

describe("WP-59A ② 寬幅 4096×2000 hover 不再被核心框切半", () => {
  it("hover 提亮圖在寬世界模式用同一張 pano，並以 -margin／-padTop 對位", () => {
    expect(WIDE_WORLD.w).toBe(4096)
    expect(WIDE_WORLD.h).toBe(2000)
    expect(V3_ART_SIZE.w).toBe(2496)
    expect(world).toContain("href={asset(wide ? WIDE_WORLD.src : art.src)}")
    expect(world).toContain("x={wide ? -ox : 0}")
    expect(world).toContain("y={wide ? -oy : 0}")
    expect(world).toContain("width={wide ? W : art.w}")
    expect(world).toContain("height={wide ? H : art.h}")
    // 舊寫法（貼核心圖於 0,0）不得回歸。
    expect(world).not.toContain("href={asset(art.src)}\n            x={0}\n            y={0}")
  })

  it("SVG viewBox 覆蓋整個寬世界，clipPath 用同一座標系", () => {
    expect(world).toContain("viewBox={`${-ox} ${-oy} ${W} ${H}`}")
    expect(world).toContain("clipPath=\"url(#v3-hover-clip)\"")
  })

  it("神壇熱區仍在核心 2496×1440 之內，不越界", () => {
    expect(ALTAR_HOTSPOT.x).toBeGreaterThanOrEqual(0)
    expect(ALTAR_HOTSPOT.y).toBeGreaterThanOrEqual(0)
    expect(ALTAR_HOTSPOT.x + ALTAR_HOTSPOT.w).toBeLessThanOrEqual(V3_ART_SIZE.w)
    expect(ALTAR_HOTSPOT.y + ALTAR_HOTSPOT.h).toBeLessThanOrEqual(V3_ART_SIZE.h)
  })
})

describe("WP-59A ③ 校準器殘點與重繪清點", () => {
  it("手繪時唔再畫 17 區殘留控制點；非手繪時只畫選中區", () => {
    expect(calibrator).toContain("{!draw\n          ? snap.zones\n              .filter((zone) => zone.id === selected)")
    expect(calibrator).toContain("r={18}")
  })

  it("開始重繪／切換目標會自動清空該建築舊點", () => {
    expect(calibrator).toContain("function startRedraw(id: string")
    expect(calibrator).toContain("clearDraft(id)")
    expect(calibrator).toContain("function switchTarget(nextId: string)")
    expect(calibrator).toContain("if (draw && selectedId && selectedId !== nextId) clearDraft(selectedId)")
    expect(calibrator).toContain("if (!draw) startRedraw(selectedId)")
  })
})

describe("WP-59A ④ 開發控制台補回玉石", () => {
  it("LIVE 資源列含玉石與石頭，且有 +100／+1,000 玉石快捷鍵", () => {
    expect(devConsole).toMatch(/key: "jade", label: "玉石"/)
    expect(devConsole).toMatch(/key: "stone", label: "石頭"/)
    expect(devConsole).toContain('data-ui-id="dev_jade_quick"')
    expect(devConsole).toContain('bridge?.addResource("jade", 100)')
    expect(devConsole).toContain('bridge?.addResource("jade", 1000)')
  })
})
