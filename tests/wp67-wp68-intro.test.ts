import { describe, expect, it } from "vitest"
import fs from "node:fs"
import path from "node:path"
import {
  LORD_INTRO,
  burnProgress,
  shadowCrushAt,
  shouldFallback,
  shouldPlayIntro,
  introReplayHref,
  clearIntroParams,
} from "../src/ui/city/lordIntro.ts"
import {
  LORD_LINES,
  PROLOGUE_KEY,
  buildPrologueScenes,
  lordLineFor,
} from "../src/ui/city/mochengPrologue.ts"
import { PROLOGUE_LORD_ART, prologueLordArtFor } from "../src/art/prologueLords.ts"

const root = path.resolve(__dirname, "..")
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8")

describe("WP-67 開場燃燒轉場", () => {
  it("時間軸：2.6 秒起壓黑、4.5 秒起燃燒，easeInCubic", () => {
    expect(LORD_INTRO.shadowCrushStartSec).toBe(2.6)
    expect(LORD_INTRO.burnStartSec).toBe(4.5)
    expect(LORD_INTRO.burnDurationMs).toBe(1150)
    expect(shadowCrushAt(1)).toBe(0)
    expect(shadowCrushAt(2.6)).toBe(0)
    expect(shadowCrushAt(3.1)).toBe(1)
    expect(shadowCrushAt(2.85)).toBeCloseTo(0.5, 5)
    expect(burnProgress(0)).toBe(0)
    expect(burnProgress(575)).toBeCloseTo(0.125, 5)
    expect(burnProgress(2000)).toBe(1)
  })

  it("首次自動播、看過唔再播、?intro=1 可強制重播", () => {
    expect(shouldPlayIntro(false, false)).toBe(true)
    expect(shouldPlayIntro(true, false)).toBe(false)
    expect(shouldPlayIntro(true, true)).toBe(true)
  })

  it("素材缺失／WebGL 失敗／等超過 5 秒都要降級，不得黑屏卡死", () => {
    expect(shouldFallback({ webglOk: true, videoReady: true, failed: false, waitedMs: 0 })).toBe(false)
    expect(shouldFallback({ webglOk: false, videoReady: true, failed: false, waitedMs: 0 })).toBe(true)
    expect(shouldFallback({ webglOk: true, videoReady: false, failed: false, waitedMs: 1200 })).toBe(false)
    expect(shouldFallback({ webglOk: true, videoReady: false, failed: false, waitedMs: 3600 })).toBe(false)
    expect(shouldFallback({ webglOk: true, videoReady: false, failed: false, waitedMs: 5100 })).toBe(true)
    expect(shouldFallback({ webglOk: true, videoReady: true, failed: true, waitedMs: 0 })).toBe(true)
  })

  it("overlay：原生 WebGL1、非預乘 alpha、燒穿用 discard、有跳過鍵", () => {
    const src = read("src/ui/city/LordIntroBurnOverlay.tsx")
    expect(src).toContain('getContext("webgl"')
    expect(src).toContain("premultipliedAlpha: false")
    expect(src).toContain("discard")
    expect(src).toContain("uShadowCrush")
    expect(src).toContain("跳過動畫")
    expect(src).toContain("cancelAnimationFrame")
    expect(read("src/ui/city/lordIntro.ts")).toContain(LORD_INTRO.videoSrc)
  })

  it("GameStartPanel 以燃燒轉場取代舊前奏，並支援 intro 參數", () => {
    const src = read("src/ui/city/GameStartPanel.tsx")
    expect(src).toContain("LordIntroBurnOverlay")
    expect(src).toContain("shouldPlayIntro")
    expect(src).toContain('has("intro")')
    expect(src).not.toContain("<GameStartCinematic")
  })
})

describe("WP-68 序章《墨城初立》", () => {
  it("主公現身回應幕依所選主公分歧：公輸般／墨翟／禽滑釐各有對應台詞、說話者與語音", () => {
    expect(lordLineFor("g75_01", "commander")).toEqual({
      speaker: "墨翟",
      text: "守城者，先守人心。",
      audio: "/assets/audio/intro/06_lord_modi.ogg",
    })
    expect(lordLineFor("g75_02", "commander")).toEqual({
      speaker: "禽滑釐",
      text: "兵不在多，而在敢戰。",
      audio: "/assets/audio/intro/06_lord_qinhuali.ogg",
    })
    expect(lordLineFor("g75_03", "strategist")).toEqual({
      speaker: "公輸般",
      text: "機關之術，可令一城抵禦萬軍。",
      audio: "/assets/audio/intro/06_lord_gongshuban.ogg",
    })
    // 其餘主公按門派回退，不播錯人也不報缺檔
    expect(lordLineFor("g75_04", "strategist")).toEqual(LORD_LINES.g75_03)
    expect(lordLineFor("g75_05", "commander")).toEqual(LORD_LINES.g75_01)
  })

  it("主公立繪對應開局選角三君主，且 MochengChuliCutscene 改走 prologueLordArtFor", () => {
    const modi = prologueLordArtFor("g75_01", "commander")
    const qinhuali = prologueLordArtFor("g75_02", "commander")
    const gongshuban = prologueLordArtFor("g75_03", "strategist")
    expect(modi).toBe(PROLOGUE_LORD_ART.g75_01)
    expect(qinhuali).toBe(PROLOGUE_LORD_ART.g75_02)
    expect(gongshuban).toBe(PROLOGUE_LORD_ART.g75_03)
    expect(new Set([modi, qinhuali, gongshuban]).size).toBe(3)
    expect(prologueLordArtFor("g75_04", "strategist")).toBe(gongshuban)
    expect(prologueLordArtFor("g75_05", "commander")).toBe(modi)
    const cutsceneSrc = read("src/ui/city/MochengChuliCutscene.tsx")
    expect(cutsceneSrc).toContain("prologueLordArtFor")
    expect(cutsceneSrc).not.toContain("portraitOf(")
  })

  it("八幕定稿逐字對齊：旁白→北門→非攻→城中景象→斥候→舉令誓守→主公回應→入城", () => {
    const scenes = buildPrologueScenes("g75_03", "strategist")
    expect(scenes).toHaveLength(8)
    expect(scenes.map((s) => [s.speaker, s.text])).toEqual([
      ["旁白", "戰國之末，列國相攻。墨者散於天下，守城之術，幾乎失傳。"],
      ["青禾", "主公，北門烽火已舉，流民日眾。此城雖殘，地勢可守；百姓雖困，人心未散。"],
      ["青禾", "墨家所倡，在於兼愛非攻。非攻者，非不備戰，乃使敵不敢輕犯。"],
      ["青禾", "城中官署久失修葺，田畝荒蕪，武庫空虛，城垣多有頹壞。"],
      ["青禾", "城外列國相攻，流民相繼而入；北門之外，敵騎斥候屢現。百姓惶惶，唯望主公主持大局。"],
      ["青禾", "自今日始，青禾願隨主公，守此一城。"],
      ["公輸般", "機關之術，可令一城抵禦萬軍。"],
      ["青禾", "請主公隨我入城，一觀此城之貌。"],
    ])
    expect(scenes[5]?.token).toBe(true)
    expect(scenes[6]?.reveal).toBe(true)
    expect(scenes[7]?.enter).toBe(true)

    const prologueData = read("src/ui/city/mochengPrologue.ts")
    for (const file of [
      "01_narrator.ogg",
      "02_qinghe_beimen.ogg",
      "03_qinghe_feigong.ogg",
      "04_qinghe_token.ogg",
      "05_qinghe_scouts.ogg",
      "06_qinghe_pledge.ogg",
      "07_qinghe_enter_city.ogg",
    ]) {
      expect(prologueData).toContain(file)
    }
    // 確保八幕序章與三位主公全數具備實際存在且非空的語音檔
    for (const avatar of ["g75_01", "g75_02", "g75_03"] as const) {
      const full = buildPrologueScenes(avatar, avatar === "g75_03" ? "strategist" : "commander")
      for (const s of full) {
        expect(s.audio).toBeTruthy()
        const rel = s.audio!.replace(/^\/+/, "")
        const diskPath = path.join(root, "public", rel)
        expect(fs.existsSync(diskPath)).toBe(true)
        expect(fs.statSync(diskPath).size).toBeGreaterThan(1000)
      }
    }
    const src = read("src/ui/city/MochengChuliCutscene.tsx")
    expect(src).toContain("mohist_token.png")
    expect(src).toContain("跳過劇情")
    expect(src).toContain("setBgmVolume")
    expect(src).toContain("0.35")
    expect(prologueData).toContain("mogong.prologue.v1")
  })

  it("進度標記只寫一次、選角確認後才播、?prologue=1 可重播", () => {
    expect(PROLOGUE_KEY).toBe("mogong.prologue.v1")
    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain("<MochengChuliCutscene")
    expect(city).toContain("prologueSeen()")
    expect(city).toContain('has("prologue")')
    const src = read("src/ui/city/MochengChuliCutscene.tsx")
    expect(src).toContain("跳過劇情")
    expect(read("src/ui/city/mochengPrologue.ts")).toContain('localStorage.setItem(PROLOGUE_KEY, "seen")')
  })

  it("美術紅線：city 目錄新 tsx 無 rgba(／opacity 屬性", () => {
    for (const file of ["src/ui/city/LordIntroBurnOverlay.tsx", "src/ui/city/MochengChuliCutscene.tsx"]) {
      const src = read(file)
      expect(src).not.toContain("rgba(")
      expect(src).not.toMatch(/\bopacity:/)
    }
  })
})

describe("WP-69 重開新局要重播前奏", () => {
  it("重開局網址帶 ?intro=1，且保留原本其他參數", () => {
    expect(introReplayHref("https://example.com/game/")).toBe("https://example.com/game/?intro=1")
    const withQuery = introReplayHref("https://example.com/game/?v=2")
    expect(withQuery).toContain("intro=1")
    expect(withQuery).toContain("v=2")
    // 已帶過就不再重複疊加
    expect(new URL(introReplayHref(withQuery)).searchParams.getAll("intro")).toEqual(["1"])
  })

  it("立號後清走 intro／prologue，其餘參數保留", () => {
    const cleaned = clearIntroParams("https://example.com/game/?intro=1&prologue=1&v=2#top")
    expect(cleaned).toBe("/game/?v=2#top")
    expect(clearIntroParams("https://example.com/game/")).toBe("/game/")
  })

  it("面板與主城都要接上重播旗標；開發控制台重開局帶 intro", () => {
    const panel = read("src/ui/city/GameStartPanel.tsx")
    expect(panel).toContain("replayIntro")
    expect(panel).toContain("urlIntro || replayIntro")
    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain("setIntroReplay((n) => n + 1)")
    expect(city).toContain("replayIntro={introReplay}")
    expect(city).toContain("forcePrologue || replayIntro")
    expect(city).toContain("clearIntroParams(window.location.href)")
    const dev = read("src/ui/dev/DevConsole.tsx")
    expect(dev).toContain("introReplayHref(window.location.href)")
    expect(dev).toContain("WP-69：重開局要重播開場燃燒轉場")
  })
})

describe("WP-70 施工中不再引導點建築", () => {
  it("聚光燈只在無營造工程時才指向目標建築", () => {
    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain("!anyModalOpen && !tutorialBarShown && !buildInProgress")
    // 施工中仍保留點擊鎖與卡收起，不因取消聚光燈而放行亂點
    expect(city).toContain("const buildInProgress = internal.slots.some")
    expect(city).toContain("!buildInProgress && !tutorialAcked")
    // 世界層「★ 指引」金框亦不得在施工中殘留
    expect(city).toContain("anyModalOpen || buildInProgress ||")
  })
})

describe("WP-71 出城引導要有聚光燈", () => {
  it("第九步『出城』卡在與 armed 小條都指北門，聚光燈不得斷鏈", () => {
    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain('<TutorialSpotlight targetId="gate_n" hint="按此城門出征" />')
    expect(city).toContain("(outboundOpen || outboundArmed)")
    // 出征入口仍是北門熱區：點 gate_n 開地圖，金標沿用 firstFightHint
    expect(city).toContain('focusStage={firstFightHint ? "s_yecun" : undefined}')
  })
})
