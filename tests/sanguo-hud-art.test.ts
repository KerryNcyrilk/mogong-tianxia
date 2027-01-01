import { existsSync, readFileSync, statSync } from "node:fs"
import { execSync } from "node:child_process"
import { resolve } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { LeftPanel } from "../src/ui/city/LeftPanel.tsx"
import { BottomBar } from "../src/ui/city/BottomBar.tsx"
import { SeasonBadge } from "../src/ui/city/SeasonBadge.tsx"
import { CornerButtons } from "../src/ui/city/CornerButtons.tsx"
import { UI_1280 } from "../src/ui/city/tokens.ts"
import { MOCK_QUEUE, type MockQueueSlot, type RecruitCard } from "../src/ui/city/mock.ts"
import { isClassicSkinSearch, isSanguoHudActive } from "../src/config/uiSkinFlags.ts"
import { SANGUO_HUD_ASSETS } from "../src/ui/city/skins/hud/hudSkinAssets.ts"

const ROOT = resolve(__dirname, "..")
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

function makeJob(index: number, name: string, from: number, level: number, seconds: number, fraction: number): MockQueueSlot {
  return {
    id: `slot_${index}`,
    slotId: `slot_${index}`,
    kind: `bldg_${index}`,
    name,
    from,
    level,
    seconds,
    total: 600,
    fraction,
    status: "building",
  }
}

function makeRecruit(index: number, unit: string, label: string, men: number, seconds: number, fraction: number): RecruitCard {
  return {
    id: `rq_${index}`,
    unit,
    label,
    men,
    seconds,
    total: 600,
    fraction,
  }
}

function renderBottom(overrides: Partial<Parameters<typeof BottomBar>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(BottomBar, {
      scale: 1,
      chatTab: "chat_all",
      messages: ["農田升級工程已排入營造佇列", "春耕天時生效"],
      draft: "",
      queueSlots: MOCK_QUEUE,
      jobs: [],
      recruits: [],
      onChatTab: () => {},
      onDraft: () => {},
      onSend: () => {},
      onAction: () => {},
      onRush: () => {},
      rushCount: 2,
      jade: 200,
      onJadeRush: () => {},
      onJadeRushRecruit: () => {},
      onCancelRecruit: () => {},
      queueCap: 1,
      onUnlockQueue: () => {},
      sanguoHud: true,
      ...overrides,
    }),
  )
}

function renderLeft(sanguoHud: boolean) {
  return renderToStaticMarkup(
    createElement(LeftPanel, {
      profile: UI_1280,
      log: "墨城安寧",
      onAction: () => {},
      prestige: 1280,
      morale: 70,
      monarch: { name: "墨翟", avatarId: "g75_01", system: "strategist" },
      generals: [
        { id: "g75_01", name: "墨翟", level: 1, pct: 34, status: "在陣·民心70", archetype: "strategist" },
        { id: "lock_2", name: "", level: 0, pct: 0, status: "", locked: true, needPrestige: 200 },
        { id: "lock_3", name: "", level: 0, pct: 0, status: "", locked: true, needPrestige: 800 },
        { id: "lock_4", name: "", level: 0, pct: 0, status: "", locked: true, needPrestige: 2000 },
      ],
      activeId: "g75_01",
      sanguoHud,
    }),
  )
}

describe("主城 HUD 三國寫實水墨美術升級（Item 31）", () => {
  it("Frame A 透空資產落盤於 src/ui/city/skins/hud/assets/ 並透過靜態 import 掛載", () => {
    const framePath = resolve(ROOT, "src/ui/city/skins/hud/assets/sanguo-avatar-frame-a.webp")
    const darkScrollPath = resolve(ROOT, "src/ui/city/skins/hud/assets/sanguo-ink-scroll-dark.webp")
    const dragonBtnPath = resolve(ROOT, "src/ui/city/skins/hud/assets/sanguo-btn-dragon-gold.png")
    for (const file of [framePath, darkScrollPath, dragonBtnPath]) {
      expect(existsSync(file), file).toBe(true)
      expect(statSync(file).size, file).toBeGreaterThan(1000)
    }
    expect(SANGUO_HUD_ASSETS.avatarFrameA).toBeTruthy()
    expect(SANGUO_HUD_ASSETS.inkScrollDark).toBeTruthy()
    expect(SANGUO_HUD_ASSETS.btnDragonGold).toBeTruthy()
    expect(SANGUO_HUD_ASSETS.brushStroke).toBeTruthy()

    const html = renderLeft(true)
    expect(html).toContain('data-skin="sanguo-ink"')
    expect(html).toContain('data-ui-id="monarch_avatar_frame_a"')
    expect(html).toContain('data-ui-id="left_slot_frame_a_0"')
    expect(html).toContain("sg-hud-frame-a-overlay")
  })

  it("左下《武將＋兵力》鎖定原結構：僅留技能｜裝備雙鈕、無麾下或補充鈕", () => {
    const html = renderLeft(true)
    expect(html).toContain('data-ui-id="left_general_slots"')
    expect(html).toContain('data-ui-id="left_general_name"')
    expect(html).toContain('data-ui-id="left_general_exp"')
    expect(html).toContain('data-ui-id="left_general_status"')
    expect(html).toContain('data-ui-id="left_btn_skill"')
    expect(html).toContain('data-ui-id="left_btn_equip"')
    expect(html).toContain('data-ui-id="left_troop_title"')
    expect(html).toContain('data-ui-id="left_troop_matrix"')
    expect(html).not.toContain("left_btn_roster")
    expect(html).not.toContain("麾下")
    expect(html).not.toContain("left_troop_refill")
    expect(html).not.toContain("補充")
    // 技能與裝備維持在經驗狀態之後、兵力之前
    expect(html.indexOf('data-ui-id="left_btn_skill"')).toBeGreaterThan(html.indexOf('data-ui-id="left_general_status"'))
    expect(html.indexOf('data-ui-id="left_troop_title"')).toBeGreaterThan(html.indexOf('data-ui-id="left_btn_equip"'))
  })

  it("BottomBar 三國 HUD：無工部令台亦無一鍵全收鈕，0 / 1 / 2 / 3+ 項營造與徵兵皆自適應", () => {
    // 0 項（未開第 2 佇列 → 顯示 + 100玉 擴列）
    const html0 = renderBottom({ jobs: [], recruits: [], queueCap: 1 })
    expect(html0).toContain('data-skin="sanguo-ink"')
    expect(html0).toContain('data-ui-id="works_pane_build"')
    expect(html0).toContain('data-ui-id="works_pane_recruit"')
    expect(html0).toContain('data-ui-id="works_build_empty"')
    expect(html0).toContain('data-ui-id="works_recruit_empty"')
    expect(html0).toContain('data-ui-id="works_queue_unlock"')
    expect(html0).toContain("+ 100玉 擴列")
    expect(html0).toContain("急築 ×2")
    expect(html0).not.toContain("工部令台")
    expect(html0).not.toContain("一鍵全收")
    expect(html0).not.toContain("works_collect_all")
    expect(html0).not.toContain("queue_live")

    // 0 項（已開第 2 佇列 → 顯示 佇列 2：空閒待命）
    const html0Unlocked = renderBottom({ jobs: [], recruits: [], queueCap: 2 })
    expect(html0Unlocked).toContain("佇列 2：空閒待命")
    expect(html0Unlocked).not.toContain("works_queue_unlock")

    // 1 項營造 + 1 批徵兵（寬舒展進度卡）
    const html1 = renderBottom({
      jobs: [makeJob(0, "農田", 2, 3, 88, 0.62)],
      recruits: [makeRecruit(0, "blade", "刀兵", 120, 134, 0.45)],
      queueCap: 2,
    })
    expect(html1).toContain("sg-w-card")
    expect(html1).toContain("農田 2 → 3")
    expect(html1).toContain("刀兵 ×120")
    expect(html1).toContain("1/2")
    expect(html1).toContain("1 批")
    expect(html1).toContain("玉 2 速成")
    expect(html1).toContain("取消")
    expect(html1).not.toContain("一鍵全收")
    expect(html1).not.toContain("works_collect_all")

    // 2 項營造 + 2 批徵兵（等高緊湊雙列）
    const html2 = renderBottom({
      jobs: [
        makeJob(0, "農田", 2, 3, 88, 0.62),
        makeJob(1, "民居", 1, 2, 290, 0.28),
      ],
      recruits: [
        makeRecruit(0, "blade", "刀兵", 120, 134, 0.45),
        makeRecruit(1, "bow", "弓兵", 200, 340, 0.18),
      ],
      queueCap: 2,
    })
    expect(html2).toContain("sg-wt-row-compact")
    expect(html2).toContain("2/2 滿")
    expect(html2).toContain("雙佇列同步營造中")
    expect(html2).toContain("2 批並行")
    expect(html2).not.toContain("works_build_scroll_peek")
    expect(html2).not.toContain("works_recruit_scroll_peek")

    // 3+ 項營造 + 3+ 批徵兵（內捲清單 ＋ 底部捲動預告條）
    const html3 = renderBottom({
      jobs: [
        makeJob(0, "農田", 2, 3, 88, 0.62),
        makeJob(1, "民居", 1, 2, 290, 0.28),
        makeJob(2, "林場", 1, 2, 410, 0.12),
      ],
      recruits: [
        makeRecruit(0, "blade", "刀兵", 120, 134, 0.45),
        makeRecruit(1, "bow", "弓兵", 200, 340, 0.18),
        makeRecruit(2, "cavalry", "騎兵", 50, 190, 0.10),
      ],
      queueCap: 2,
    })
    expect(html3).toContain("sg-wt-compact-list is-scrollable")
    expect(html3).toContain('data-ui-id="works_build_scroll_peek"')
    expect(html3).toContain("↕ 共 3 列可捲動")
    expect(html3).toContain('data-ui-id="works_recruit_scroll_peek"')
    expect(html3).toContain("騎兵 ×50")
    expect(html3).toContain("↕ 共 3 批可捲動")
    expect(html3).not.toContain("一鍵全收")
    expect(html3).not.toContain("works_collect_all")
  })

  it("經典皮膚回退（?skin=classic 與 sanguoHud=false）完整保留原版 HUD", () => {
    expect(isClassicSkinSearch("?skin=classic")).toBe(true)
    expect(isClassicSkinSearch("?dev=1&skin=classic")).toBe(true)
    expect(isClassicSkinSearch("?dev=1")).toBe(false)
    expect(isSanguoHudActive({ parchmentUpgradeUi: true }, "?skin=classic")).toBe(false)
    expect(isSanguoHudActive({ parchmentUpgradeUi: false }, "")).toBe(false)
    expect(isSanguoHudActive({ parchmentUpgradeUi: true }, "")).toBe(true)

    const classicBottom = renderBottom({ sanguoHud: false })
    expect(classicBottom).not.toContain("works_collect_all")
    expect(classicBottom).not.toContain("一鍵全收")
    expect(classicBottom).toContain('data-ui-id="queue_live"')
    expect(classicBottom).not.toContain("works_pane_build")

    const classicLeft = renderLeft(false)
    expect(classicLeft).not.toContain("monarch_avatar_frame_a")
    expect(classicLeft).not.toContain("sg-hud-left")
  })

  it("浮動 HUD（節氣牌與右上圓鈕）正確套用三國水墨樣式並支援經典回退", () => {
    const seasonSanguo = renderToStaticMarkup(
      createElement(SeasonBadge, { season: "spring", nowMs: 1000, scale: 1, altarBuilt: true, sanguoHud: true }),
    )
    expect(seasonSanguo).toContain("sg-season-plaque")
    expect(seasonSanguo).toContain("sg-season-glyph is-spring")

    const seasonClassic = renderToStaticMarkup(
      createElement(SeasonBadge, { season: "spring", nowMs: 1000, scale: 1, altarBuilt: true, sanguoHud: false }),
    )
    expect(seasonClassic).not.toContain("sg-season-plaque")

    const cornerSanguo = renderToStaticMarkup(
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
        stageTitle: "階段一・立基",
        sanguoHud: true,
      }),
    )
    expect(cornerSanguo).toContain("sg-stage-badge")
    expect(cornerSanguo).toContain("sg-ring-btn")
    expect(cornerSanguo).toContain("sg-ring-caption")
  })

  it("樣式表掛載與紅線檔案（public/art/**、data/*.json）零改動", () => {
    expect(read("src/index.css")).toContain('@import "./sanguoHud.css";')
    expect(read("src/sanguoHud.css")).toContain(".sg-hud-bottom")
    expect(read("src/sanguoHud.css")).toContain(".sg-hud-frame-a-overlay")

    // 確認所有改動之 city UI TS/TSX 零 rgba( 與 opacity
    for (const rel of [
      "src/ui/city/LeftPanel.tsx",
      "src/ui/city/BottomBar.tsx",
      "src/ui/city/SeasonBadge.tsx",
      "src/ui/city/CornerButtons.tsx",
      "src/ui/city/V3WorldLayer.tsx",
      "src/ui/city/skins/hud/hudSkinAssets.ts",
    ]) {
      const src = read(rel)
      expect(src.includes("rgba("), rel).toBe(false)
      expect(src.includes("opacity"), rel).toBe(false)
    }

    // 紅線檢查：既有 public/art/** 與 data/*.json 不得被修改（WP-61B 起允許新增圖集目錄；
    // public/art/city_plots/ 係 WP-86 空地貼片管線產出資產，同樣允許重建）
    const diff = execSync("git status --porcelain -- public/art data", { cwd: ROOT, encoding: "utf8" })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .filter((line) => !line.startsWith("??"))
      .filter((line) => !/public\/art\/units\/spritesheets\//.test(line))
      .filter((line) => !/public\/art\/city_plots\//.test(line))
      // 2026-12-30 玄漆錯金主鈕改版：兩張共用按鈕底圖刻意更換（primary／disabled），放行
      .filter((line) => !/public\/art\/ui\/hud_btn_(primary|disabled)\.png/.test(line))
    expect(diff).toEqual([])
  })
})
