import { describe, expect, it } from "vitest"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import cornerSource from "../src/ui/city/CornerButtons.tsx?raw"
import bottomSource from "../src/ui/city/BottomBar.tsx?raw"
import stageSource from "../src/ui/expedition/StageMap.tsx?raw"
import { underDevOf, underDevText, messageLabel } from "../src/ui/city/actions.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"
import { WIN_EXP_PER_ENEMY_BY_STAGE } from "../src/balance/wp13.ts"

/** WP-15：出城→出征選關彈窗、零死掣「開發中」提示、移除玩家端存檔。 */
describe("WP-15 出城入口", () => {
  it("出城／北門熱區開置中「出征選關」CityModal", () => {
    expect(screenSource).toMatch(/label="expedition"/)
    expect(screenSource).toMatch(/StageMap/)
    expect(screenSource).toMatch(/MOCK_出城/)
  })

  it("選關彈窗列 S1–S3，帶建議等級、獎勵經驗與「立即出戰」", () => {
    expect(stageSource).toMatch(/出征選關/)
    expect(stageSource).toMatch(/大地圖 40×40/)
    expect(stageSource).toMatch(/stage_go_/)
    expect(stageSource).toMatch(/立即出戰/)
    expect(stageSource).toMatch(/建議 Lv\./)
    expect(stageSource).toMatch(/WIN_EXP_PER_ENEMY_BY_STAGE/)
    expect(stageSource).toMatch(/data-stage-id/)
  })

  it("十關齊全，且每關都有獎勵倍率（S1–S3 4／敵、S4 5、S5 6、S6–S10 4–5）", () => {
    expect(STAGE_FILE.stages.length).toBe(10)
    expect(WIN_EXP_PER_ENEMY_BY_STAGE.s_yecun).toBe(4)
    expect(WIN_EXP_PER_ENEMY_BY_STAGE.s_hangu).toBe(5)
    for (const id of ["s_linzi", "s_chuishui", "s_queu", "s_julu", "s_moshou"]) {
      expect(WIN_EXP_PER_ENEMY_BY_STAGE[id]).toBeGreaterThanOrEqual(4)
    }
    expect(WIN_EXP_PER_ENEMY_BY_STAGE.s_xianyang).toBe(6)
    for (const stage of STAGE_FILE.stages) {
      expect(WIN_EXP_PER_ENEMY_BY_STAGE[stage.id] ?? 0, stage.id).toBeGreaterThan(0)
    }
  })
})

describe("WP-15 零死掣", () => {
  it("統一文案＝【功能名稱】開發中，敬請期待", () => {
    expect(underDevText("任務")).toBe("【任務】開發中，敬請期待")
    for (const message of [
      "MOCK_任務",
      "MOCK_聯盟",
      "MOCK_組隊",
      "MOCK_論壇",
      "MOCK_幫助",
      "MOCK_充值",
      "MOCK_商城",
      "MOCK_待建",
      "MOCK_工坊",
      "MOCK_馬廐",
      "MOCK_池塘",
      "MOCK_亭院",
      "MOCK_寶塔",
      "MOCK_探險",
      "MOCK_情報",
    ]) {
      const text = underDevOf(message)
      expect(text.startsWith("【"), message).toBe(true)
      expect(text.endsWith("】開發中，敬請期待"), message).toBe(true)
      expect(text).not.toContain("MOCK_")
    }
  })

  it("未知入口都有人話標籤（唔會露 MOCK_）", () => {
    expect(messageLabel("MOCK_排行")).toBe("排行")
    expect(underDevOf("MOCK_科技")).toBe("【科技】開發中，敬請期待")
  })

  it("左欄／底欄／情報走開發中；探險改接編隊導引（HOTFIX-FORMATION-EXPEDITION）", () => {
    expect(screenSource).toMatch(/notify\(underDevOf\(message\)\)/)
    expect(screenSource).toMatch(/underDevText\("情報"\)/)
    expect(bottomSource).toMatch(/MOCK_待建/)
    // 「探險」唔再係死掣：未編隊送校場、已編隊開出征選關
    expect(screenSource).not.toMatch(/underDevText\("探險"\)/)
    expect(screenSource).toMatch(/formationBlocker\(roster, GENERAL_CONFIG\)/)
    expect(screenSource).toContain("onExplore={() =>")
  })

  it("聊天分頁有回應（保留切頁，同時提示頻道開發中）", () => {
    expect(screenSource).toMatch(/underDevText\(`聊天-/)
  })
})

describe("WP-15 移除玩家端存檔", () => {
  it("右上圓鈕只剩出城／探險／情報／音效", () => {
    expect(cornerSource).not.toMatch(/ring_save/)
    expect(cornerSource).not.toMatch(/ring_checkin/)
    expect(cornerSource).not.toMatch(/>\s*存檔\s*</)
    for (const id of ["ring_exit", "ring_explore", "ring_intel", "ring_sound"]) {
      expect(cornerSource).toContain(id)
    }
  })

  it("主城不再掛 SavePanel；背景自動保存照舊（persist.save 仍在）", () => {
    expect(screenSource).not.toMatch(/SavePanel/)
    expect(screenSource).not.toMatch(/saveOpen/)
    expect(screenSource).toMatch(/from ".\/persist.ts"/)
  })
})
