import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

/**
 * WP-88：玩家揀中建築嘅「微高亮」。
 * 1) hover 或面板開緊（selectedId）時，該棟以軟邊高斯羽化遮罩提亮（唔再露出多邊形硬直線）。
 * 2) 提亮程度由 1.28 調低至 1.16＝微高亮，仍然零位移／零放大（唔浮起）。
 * 3) 面板關閉 → selectedZoneId 變 null → 微高亮即熄。
 */
const world = readFileSync("src/ui/city/V3WorldLayer.tsx", "utf8")
const city = readFileSync("src/ui/city/CityScreen.tsx", "utf8")

describe("WP-88 選中建築微高亮", () => {
  it("世界層接受 selectedId，activeId 次序：hover > 選中 > focus", () => {
    expect(world).toContain("selectedId?: string | null")
    expect(world).toContain("const activeId = hoverId ?? selectedId ?? focusId")
  })

  it("提亮遮罩用高斯羽化軟邊（clipPath 內 polygon 掛 filter）", () => {
    expect(world).toContain('id="v3-hover-soft"')
    expect(world).toContain('feGaussianBlur stdDeviation="9"')
    expect(world).toContain('filter="url(#v3-hover-soft)"')
    expect(world).toContain('clipPath="url(#v3-hover-clip)"')
  })

  it("提亮程度係微高亮 1.16，唔再係 1.28，且無位移／放大", () => {
    expect(world).toContain("brightness(1.16) drop-shadow(0 0 8px ${STYLE.gold})")
    expect(world).not.toContain("brightness(1.28)")
    expect(world).not.toContain("HOVER_ZOOM")
    // 空地貼片維持極輕微提亮唔移位
    expect(world).toContain("brightness(1.06)")
  })

  it("主城把面板對應嘅建築 id 傳入世界層；面板關閉即變 null", () => {
    expect(city).toContain("const selectedZoneId: string | null =")
    expect(city).toContain("selectedId={selectedZoneId}")
    for (const pair of ['barrackOpen\n      ? "barrack"', 'drillOpen\n        ? "drill"', 'marketOpen\n          ? "market"', 'altarOpen\n            ? "altar"', 'techOpen\n              ? "academy"', 'tavernOpen\n                ? "tavern"', 'stableOpen\n                  ? "stable"', 'forgeOpen\n                    ? "workshop"']) {
      expect(city).toContain(pair)
    }
    expect(city).toContain("upgradeKind ??")
    expect(city).toContain(": scenicKind)")
  })
})