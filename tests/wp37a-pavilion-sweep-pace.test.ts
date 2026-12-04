/**
 * WP-37A：亭院按圖重設 ＋ 已通關一鍵掃蕩 ＋ 自動戰鬥放慢（2026-12-02）
 *
 * 亭院：木框山水橫幅（亭院牌／名士雅集 Lv.）＋宣紙捲軸＋6 名士頁籤＋二選一。
 * 掃蕩：已首通關卡免入 12×8 棋盤，headless 跑完同一套引擎後交 finish 結算。
 * 節奏：1× 託管 1100／敵 950；2× 550／480（pacing.ts 單一真相）。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { assignTroops } from "../src/general/camp.ts"
import { createState } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { createBoard, autoTurn } from "../src/combat/board.ts"
import { settleBattle } from "../src/demo/settle.ts"
import { PAVILION_EVENTS } from "../src/config/scenic.ts"
import { autoStepMs, foeStepMs } from "../src/combat/pacing.ts"
import { isStageCleared, markStageCleared } from "../src/city/prestigeTrack.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"

const T0 = 1700000000000
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const scenicPanel = read("../src/ui/city/ScenicPanel.tsx")
const stageMap = read("../src/ui/expedition/StageMap.tsx")
const expedition = read("../src/ui/expedition/ExpeditionView.tsx")
const cityScreen = read("../src/ui/city/CityScreen.tsx")

describe("WP-37A-1 亭院按圖重設", () => {
  it("頂部橫幅：亭院黑底金框牌＋名士雅集 Lv.＋升級／關閉並排", () => {
    expect(scenicPanel).toContain("pavilion_plaque")
    expect(scenicPanel).toContain("名士雅集 Lv.")
    expect(scenicPanel).toContain("pavilion_upgrade")
    expect(scenicPanel).toContain("pavilion_close")
    expect(scenicPanel).toContain("PANEL.silkHeader")
  })

  it("官府未解鎖只可預覽；未到訪顯示倒數", () => {
    expect(scenicPanel).toContain("官府未解鎖，只可預覽")
    expect(scenicPanel).toContain("距下次名士來訪")
    expect(scenicPanel).toContain("門外有名士候見")
  })

  it("宣紙捲軸主卡：名士標題＋敘述＋兩枚二選一（未解鎖／未到訪不可撳）", () => {
    expect(scenicPanel).toContain("pavilion_event_title")
    expect(scenicPanel).toContain("pavilion_event_desc")
    expect(scenicPanel).toContain("actionable")
    expect(scenicPanel).toMatch(/disabled=\{!actionable\}/)
    expect(scenicPanel).toContain("pavilion_option_")
  })

  it("6 名士頁籤齊全且可切換預覽", () => {
    expect(PAVILION_EVENTS.map((event) => event.title)).toEqual([
      "墨者論劍",
      "遊方匠師",
      "縱橫策士",
      "隱世醫者",
      "雲遊樂師",
      "散財豪商",
    ])
    expect(scenicPanel).toContain("pavilion_tab_")
    expect(scenicPanel).toContain("setPavilionTab")
    expect(scenicPanel).toContain("pavilion_foot")
    expect(scenicPanel).toContain("名士每隔六小時來訪，每次二選一。")
    expect(scenicPanel).toContain("PANEL.silkHeader")
    expect(scenicPanel).toContain("woodFrameStyle")
    expect(scenicPanel).not.toContain("觸發奇遇")
    expect(scenicPanel).not.toContain("被動：校場修煉經驗")
  })
})

describe("WP-37A-2 已通關一鍵掃蕩", () => {
  it("只對已首通關卡顯示掃蕩鈕（不會偷首通聲望）", () => {
    expect(stageMap).toContain("isStageCleared")
    expect(stageMap).toContain("stage_sweep_")
    expect(stageMap).toMatch(/\{cleared \? \(/)
    expect(stageMap).toContain("onSweep")
    // 首通未通前不得出現掃蕩路徑
    expect(isStageCleared(createRoster(GENERAL_CONFIG, T0), "s_yecun")).toBe(false)
  })

  it("掃蕩用同一套棋盤引擎 headless 跑完，不進 12×8 畫面", () => {
    expect(expedition).toContain("autoResolve")
    expect(expedition).toContain("autoTurn(")
    expect(expedition).toMatch(/for \(let step = 0; step < 240 && !board\.over/)
    expect(expedition).toContain("over: \"defender\"")
    // 掃蕩不播入場黑幕
    expect(expedition).toContain("useState(() => !autoResolve)")
  })

  it("實跑：300 刀兵掃蕩野村，headless 收束且結算為勝", () => {
    const base = createRoster(GENERAL_CONFIG, T0)
    const generalId = base.generals[0]!.id
    const roster = assignTroops(base, GENERAL_CONFIG, generalId, "blade", 300, 0).state
    const stage = STAGE_FILE.stages[0]!
    const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
    expect(built.ok).toBe(true)
    let board = createBoard(built.squads)
    for (let step = 0; step < 240 && !board.over; step += 1) {
      const next = autoTurn(board)
      if (next.commands.length === 0 && !next.state.over) break
      board = next.state
    }
    expect(board.over).toBe("attacker")

    const internal = createState(INTERNAL_CONFIG, T0)
    const settled = settleBattle({
      board,
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    expect(settled.report.outcome).toBe("win")
    // 掃蕩仍會結算真實戰損（保留殘兵），不是零成本
    const marked = markStageCleared(roster, stage.id)
    expect(marked.first).toBe(true)
    expect(isStageCleared(marked.roster, stage.id)).toBe(true)
  })

  it("CityScreen 掃蕩與出征走同一關卡視圖，但以 sweep 標記分流", () => {
    expect(cityScreen).toContain("stageSweep")
    expect(cityScreen).toContain("onSweep={")
    expect(cityScreen).toContain("autoResolve={stageSweep}")
    expect(cityScreen).toContain("\"sweep\" : \"play\"")
  })
})

describe("WP-37A-3 自動戰鬥節奏放慢", () => {
  it("1× 託管 1100／敵 950；2× 550／480", () => {
    expect(autoStepMs(1)).toBe(1100)
    expect(autoStepMs(2)).toBe(550)
    expect(foeStepMs(1)).toBe(950)
    expect(foeStepMs(2)).toBe(480)
  })

  it("BattleView 兩條節奏都走 pacing，不散落魔術數", () => {
    const source = read("../src/ui/BattleView.tsx")
    expect(source).toContain("autoStepMs(speed)")
    expect(source).toContain("foeStepMs(speed)")
    expect(source).not.toMatch(/Math\.round\(600 \/ speed\)/)
    expect(source).not.toMatch(/Math\.round\(480 \/ speed\)/)
  })
})
