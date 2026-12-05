import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { CURTAIN_MS, curtainPhaseAt, curtainTotal } from "../src/ui/battle/InvasionCurtain.tsx"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (relative: string) => readFileSync(join(ROOT, relative), "utf8")

const VIEW = read("src/ui/BattleView.tsx")
const CANVAS = read("src/ui/BattleCanvas.tsx")
const EXPEDITION = read("src/ui/expedition/ExpeditionView.tsx")
const CITY = read("src/ui/city/CityScreen.tsx")

/** 遞迴收集 src 下所有 ts／tsx，用於「全檔不得出現」類斷言。 */
function sourceFiles(dir = join(ROOT, "src")): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path))
    else if (/\.(ts|tsx)$/.test(name)) out.push(path)
  }
  return out
}

describe("WP-26 第 0 項：進場 1 秒黑幕過場", () => {
  test("總長 1000ms，四階段時間軸", () => {
    expect(CURTAIN_MS).toBe(1000)
    expect(curtainPhaseAt(-1)).toBe("fade-in")
    expect(curtainPhaseAt(120)).toBe("fade-in")
    expect(curtainPhaseAt(400)).toBe("hold")
    expect(curtainPhaseAt(820)).toBe("fade-out")
    expect(curtainPhaseAt(1000)).toBe("done")
    expect(curtainPhaseAt(1200)).toBe("done")
  })

  test("?dev=1 快轉至 160ms，正常入口仍 1000ms", () => {
    expect(curtainTotal("?dev=1")).toBe(160)
    expect(curtainTotal("?fastCurtain=1")).toBe(160)
    expect(curtainTotal("?foo=bar")).toBe(CURTAIN_MS)
    expect(curtainTotal("")).toBe(CURTAIN_MS)
  })

  test("出征頁有黑幕圖層與「整軍出征」字樣", () => {
    expect(EXPEDITION).toContain("InvasionCurtain")
    const curtain = read("src/ui/battle/InvasionCurtain.tsx")
    expect(curtain).toContain("battle_curtain")
    expect(curtain).toContain("整軍出征")
    expect(curtain).toContain("battle_curtain_bar")
  })
})

describe("WP-26 第 1／5／9 項：全屏、大底圖、隱藏舊標題", () => {
  test("出征視圖壓在主城 HUD 之上（z-Index 100 > left_toggle 60 > 底欄）", () => {
    expect(EXPEDITION).toContain('data-battle-fullscreen="1"')
    expect(EXPEDITION).toMatch(/zIndex:\s*100/)
    // 主城入口掣 z60、DevConsole z80：100 必須大於兩者
    expect(CITY).toContain("zIndex: 60")
    expect(EXPEDITION).not.toMatch(/zIndex:\s*8,/)
  })

  test("全屏鋪該關大底圖（cover），棋盤容器透明不留白", () => {
    expect(EXPEDITION).toContain("fieldSprites[FIELD_OF_STAGE[stage.id]")
    expect(EXPEDITION).toMatch(/backgroundSize:\s*"cover"/)
    expect(EXPEDITION).toMatch(/background:\s*"transparent"/)
    // 舊米色棋盤底必須消失
    expect(EXPEDITION).not.toContain('background: "#F3EADB"')
  })

  test("棋盤以 min(96vw, 88vh×1.4384) 等比放大，外框收窄至 1px 實線", () => {
    expect(VIEW).toContain("min(96vw, calc(88vh * 1.4384))")
    expect(CANVAS).toContain("border border-[#3A2A1C] bg-transparent")
    expect(CANVAS).not.toContain("border-dashed")
  })

  test("全 src 不再出現「十二乘八 · 手動」字樣", () => {
    for (const file of sourceFiles()) {
      const text = readFileSync(file, "utf8")
      expect(text.includes("十二乘八 · 手動"), file).toBe(false)
    }
  })
})

describe("WP-26 第 2／3 項：兵力數字＋精簡血條、不遮腳", () => {
  test("血條與兵力數字固定在腳下外側（barY = feetY + 3）", () => {
    expect(CANVAS).toMatch(/const barY = feetY \+ 3/)
    expect(CANVAS).not.toMatch(/feetY - 18/)
  })

  test("以 formatDamage(squad.count) 繪存活兵數，帶深色描邊", () => {
    expect(CANVAS).toMatch(/text: formatDamage\(squad\.count\)/)
    expect(CANVAS).not.toMatch(/text: formatDamage\(squad\.hp\)/)
    expect(CANVAS).toMatch(/stroke: \{ color: 0x1b1712, width: 3 \}/)
    // 條身收窄至 6px
    expect(CANVAS).toMatch(/barW \* ratio, 6\)/)
  })
})

describe("WP-26 第 4 項：底部技能／指令欄", () => {
  test("只在我方回合且選中我方部隊時出現", () => {
    expect(VIEW).toContain("battle_action_bar")
    expect(VIEW).toMatch(/const barOpen = Boolean\(mine\) && allyTurn/)
    expect(VIEW).toContain("battle_action_owner")
    expect(VIEW).toContain("battle_wait")
  })

  test("技能鈕帶精神消耗與冷卻提示", () => {
    expect(VIEW).toMatch(/冷卻 \$\{shown\?\.cd\[skill\.id\]\}/)
    expect(VIEW).toMatch(/精神不足/)
    expect(VIEW).toMatch(/· \$\{skill\.mp \?\? 0\}精/)
  })
})

describe("WP-26 第 6 項：教學彈窗與書面語", () => {
  const coach = VIEW.slice(VIEW.indexOf("function BattleCoach"), VIEW.indexOf("function ManualBoard"))

  test("改為 Modal：《戰場兵法指南》＋ aria-modal", () => {
    expect(coach).toContain("battle_coach_modal")
    expect(coach).toContain("aria-modal")
    expect(coach).toContain("《戰場兵法指南》")
    expect(coach).toContain("battle_coach_close")
  })

  test("內文無粵語口語字（唔／嘅／揀／咗／郁／睇／佢／冇／啲／嘢）", () => {
    const banned = ["唔", "嘅", "揀", "咗", "郁", "睇", "佢", "冇", "啲", "嘢", "畀", "嗰"]
    for (const word of banned) expect(coach.includes(word), word).toBe(false)
    // 常駐舊說明句已移除（不再在棋盤下方佔位）
    expect(VIEW).not.toContain("點自己一支部隊（青藍光圈）")
  })
})

describe("WP-26 第 7／8 項：右上工具列與右下角卡", () => {
  test("右上工具列四鈕：託管／待機／教學／撤退", () => {
    expect(VIEW).toContain('data-ui-id="battle_toolbar"')
    for (const id of ["battle_toggle_auto", "battle_end_turn", "battle_coach_open", "board-retreat"]) {
      expect(VIEW).toContain(`id="${id}"`)
    }
    // ToolButton 統一渲染成 data-ui-id，四鈕共用同一組尺寸／間距
    expect(VIEW).toContain("data-ui-id={id}")
    expect(VIEW).toMatch(/right: 10,\s*top: 10/)
  })

  test("右下角卡：回合／雙方編制／可收合戰報抽屜", () => {
    expect(VIEW).toContain('data-ui-id="battle_info_card"')
    expect(VIEW).toContain('data-ui-id="battle_info_turn"')
    expect(VIEW).toContain('data-ui-id="battle_info_counts"')
    expect(VIEW).toContain('data-ui-id="battle_log_toggle"')
    expect(VIEW).toMatch(/const \[logOpen, setLogOpen\] = useState\(false\)/)
    expect(VIEW).toMatch(/right: 10,\s*bottom: 10/)
  })
})
