import { describe, expect, it } from "vitest"
import citySource from "../src/ui/city/CityScreen.tsx?raw"
import expeditionSource from "../src/ui/expedition/ExpeditionView.tsx?raw"
import { BGM_FILES } from "../src/audio/audioManager.ts"

describe("主城建築與天下圖 BGM 分工", () => {
  it("所有建築／內政彈窗只沿用主 BGM，不再轉 strategy", () => {
    expect(citySource).toContain('const townScene: BgmScene = mapOpen && gateTab === "world" ? "worldmap" : "city"')
    expect(citySource).not.toContain('? "strategy" : "city"')
    expect(citySource).not.toContain('playBgm("strategy")')
  })

  it("只有天下圖分頁切 worldmap，出征選關與北門城牆仍聽主 BGM", () => {
    expect(citySource).toContain('mapOpen && gateTab === "world" ? "worldmap" : "city"')
    expect(citySource).toContain("if (stageId === null && siegeRun === null) playBgm(townScene)")
    expect(BGM_FILES.city).toBe("bgm/city.mp3")
    expect(BGM_FILES.worldmap).toBe("bgm/worldmap.mp3")
  })

  it("由戰鬥直接去整兵亦返回主 BGM，唔再播放內政音軌", () => {
    expect(expeditionSource).toContain("const leaveToDrill = () => {")
    expect(expeditionSource).not.toContain('playBgm("strategy")')
  })
})
