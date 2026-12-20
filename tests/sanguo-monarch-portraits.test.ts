import fs from "node:fs"
import path from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it } from "vitest"
import { portraitOf } from "../src/art/portraits.ts"
import { LeftPanel } from "../src/ui/city/LeftPanel.tsx"
import { UI_1280 } from "../src/ui/city/tokens.ts"
import {
  SANGUO_MONARCH_PORTRAITS,
  SANGUO_MONARCH_PORTRAIT_IDS,
  monarchPortraitOf,
} from "../src/ui/city/skins/monarchs/monarchPortraits.ts"

const ROOT = path.resolve(__dirname, "..")
const ASSETS_DIR = path.join(ROOT, "src/ui/city/skins/monarchs/assets")

const EXPECTED_MONARCHS = [
  { id: "g75_01", name: "墨翟", system: "commander", file: "monarch_g75_01_mozi.webp" },
  { id: "g75_02", name: "禽滑釐", system: "commander", file: "monarch_g75_02_qinhuali.webp" },
  { id: "g75_03", name: "公輸般", system: "strategist", file: "monarch_g75_03_gongshuban.webp" },
] as const

const originalWindow = globalThis.window

function mockWindowSearch(search: string): void {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: { location: { search } },
  })
}

/** 由 WebP 檔頭（VP8 / VP8L / VP8X）解析真實像素寬高，不依賴外部套件。 */
function readWebpDimensions(buf: Buffer): { width: number; height: number } {
  expect(buf.toString("ascii", 0, 4)).toBe("RIFF")
  expect(buf.toString("ascii", 8, 12)).toBe("WEBP")
  const chunk = buf.toString("ascii", 12, 16)
  if (chunk === "VP8 ") {
    // 簡易有損 VP8 frame header（10 bytes 起為 start code 9D 01 2A，後接 2B 寬與 2B 高）
    const width = buf.readUInt16LE(26) & 0x3fff
    const height = buf.readUInt16LE(28) & 0x3fff
    return { width, height }
  }
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21)
    const width = (bits & 0x3fff) + 1
    const height = ((bits >> 14) & 0x3fff) + 1
    return { width, height }
  }
  if (chunk === "VP8X") {
    const width = 1 + buf.readUIntLE(24, 3)
    const height = 1 + buf.readUIntLE(27, 3)
    return { width, height }
  }
  throw new Error(`Unsupported WebP chunk: ${chunk}`)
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

describe("開局三位主公獨立頭像 monarchPortraitOf（方案 B 零紅線）", () => {
  it("3 張 512×512 WebP 主公頭像落盤於 src/ui/city/skins/monarchs/assets/ 並以 Vite 靜態匯入", () => {
    expect([...SANGUO_MONARCH_PORTRAIT_IDS]).toEqual(["g75_01", "g75_02", "g75_03"])
    expect(Object.keys(SANGUO_MONARCH_PORTRAITS).sort()).toEqual(["g75_01", "g75_02", "g75_03"])

    for (const item of EXPECTED_MONARCHS) {
      const fullPath = path.join(ASSETS_DIR, item.file)
      expect(fs.existsSync(fullPath), item.file).toBe(true)
      const buf = fs.readFileSync(fullPath)
      const dims = readWebpDimensions(buf)
      expect(dims, item.file).toEqual({ width: 512, height: 512 })
      expect(buf.length).toBeGreaterThan(15_000)
      expect(buf.length).toBeLessThan(200 * 1024)
      expect(SANGUO_MONARCH_PORTRAITS[item.id]).toContain(item.file)
    }
  })

  it("三國水墨模式下 g75_01／g75_02／g75_03 各自回傳獨立主公 WebP，且 ?skin=classic 與 classic:true 回退經典原圖", () => {
    for (const item of EXPECTED_MONARCHS) {
      mockWindowSearch("")
      expect(monarchPortraitOf(item.id, item.system)).toContain(item.file)
      expect(monarchPortraitOf(item.id, item.system, true)).toContain(item.file)
      expect(monarchPortraitOf(item.id, item.system, { classic: false })).toContain(item.file)

      // 顯式 classic 選項
      const classicByOpt = monarchPortraitOf(item.id, item.system, { classic: true })
      expect(classicByOpt).toContain(`/art/portraits/named_${item.id}.webp`)
      expect(classicByOpt).not.toContain(item.file)
      expect(classicByOpt).not.toContain("portrait-sanguo-")

      // 顯式布林 false
      expect(monarchPortraitOf(item.id, item.system, false)).toContain(`/art/portraits/named_${item.id}.webp`)

      // 網址 ?skin=classic 回退
      mockWindowSearch("?skin=classic")
      const classicByQuery = monarchPortraitOf(item.id, item.system)
      expect(classicByQuery).toContain(`/art/portraits/named_${item.id}.webp`)
      expect(classicByQuery).not.toContain(item.file)
      expect(classicByQuery).not.toContain("portrait-sanguo-")
    }
  })

  it("舊存檔主公 g75_04–g75_06 與未知 ID 安全回退經典原圖／原型圖，不拋錯亦不誤觸武將新版覆寫", () => {
    mockWindowSearch("")
    expect(monarchPortraitOf("g75_04", "strategist")).toContain("/art/portraits/named_g75_04.webp")
    expect(monarchPortraitOf("g75_05", "commander")).toContain("/art/portraits/named_g75_05.webp")
    expect(monarchPortraitOf("g75_06", "strategist")).toContain("/art/portraits/named_g75_06.webp")
    // 即使誤傳 g75_07（武將池吳起覆寫）亦只走經典圖，不串用武將新版
    expect(monarchPortraitOf("g75_07", "strategist")).toContain("/art/portraits/named_g75_07.webp")
    expect(monarchPortraitOf("g75_07", "strategist")).not.toContain("portrait-sanguo-wuqi")
    // 未知 ID 穩定走原型圖且不拋錯
    expect(monarchPortraitOf("unknown_monarch_99", "strategist")).toContain("/art/portraits/proto_strategist_")
    expect(monarchPortraitOf("", "commander")).toContain("/art/portraits/proto_brawler_")
  })

  it("隔離驗證：主公 g75_02 禽滑釐／g75_03 公輸般與武將池 g75_02 白起／g75_03 李牧完全獨立互不覆蓋", () => {
    mockWindowSearch("")
    const qinhualiMonarch = monarchPortraitOf("g75_02", "commander")
    const baiqiGeneral = portraitOf("g75_02", "brawler")
    expect(qinhualiMonarch).toContain("monarch_g75_02_qinhuali.webp")
    expect(baiqiGeneral).toContain("portrait-sanguo-baiqi.webp")
    expect(qinhualiMonarch).not.toBe(baiqiGeneral)

    const gongshubanMonarch = monarchPortraitOf("g75_03", "strategist")
    const limuGeneral = portraitOf("g75_03", "brawler")
    expect(gongshubanMonarch).toContain("monarch_g75_03_gongshuban.webp")
    expect(limuGeneral).toContain("portrait-sanguo-limu.webp")
    expect(gongshubanMonarch).not.toBe(limuGeneral)

    // 同屏渲染 LeftPanel：主公為禽滑釐（g75_02）、武將槽 0 為白起（g75_02）、武將槽 1 為李牧（g75_03）
    const html = renderToStaticMarkup(
      createElement(LeftPanel, {
        profile: UI_1280,
        log: "墨城安寧",
        onAction: () => {},
        prestige: 1280,
        morale: 70,
        monarch: { name: "禽滑釐", avatarId: "g75_02", system: "commander" },
        generals: [
          { id: "g75_02", name: "白起", level: 10, pct: 50, status: "在陣", archetype: "brawler", tier: "darkgold" },
          { id: "g75_03", name: "李牧", level: 10, pct: 20, status: "在陣", archetype: "brawler", tier: "darkgold" },
        ],
        activeId: "g75_02",
        sanguoHud: true,
      }),
    )
    const monarchStart = html.indexOf('data-ui-id="monarch_avatar"')
    const slotsStart = html.indexOf('data-ui-id="left_general_slots"')
    expect(monarchStart).toBeGreaterThan(-1)
    expect(slotsStart).toBeGreaterThan(monarchStart)

    const monarchSegment = html.slice(monarchStart, slotsStart)
    const slotsSegment = html.slice(slotsStart)
    expect(monarchSegment).toContain("monarch_g75_02_qinhuali.webp")
    expect(monarchSegment).not.toContain("portrait-sanguo-baiqi.webp")
    expect(slotsSegment).toContain("portrait-sanguo-baiqi.webp")
    expect(slotsSegment).toContain("portrait-sanguo-limu.webp")
    expect(slotsSegment).not.toContain("monarch_g75_02_qinhuali.webp")

    // 經典模式回退：LeftPanel 主公頭像退回經典原圖
    const classicHtml = renderToStaticMarkup(
      createElement(LeftPanel, {
        profile: UI_1280,
        log: "墨城安寧",
        onAction: () => {},
        monarch: { name: "公輸般", avatarId: "g75_03", system: "strategist" },
        generals: [],
        sanguoHud: false,
      }),
    )
    expect(classicHtml).toContain("/art/portraits/named_g75_03.webp")
    expect(classicHtml).not.toContain("monarch_g75_03_gongshuban.webp")
  })
})
