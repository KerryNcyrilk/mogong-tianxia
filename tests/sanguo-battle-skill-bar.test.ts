import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { createBoard, RAGE_MAX, type BoardState, type BoardUnit } from "../src/combat/board.ts"
import type { General, SkillRef, Squad } from "../src/combat/types.ts"
import { isSanguoBattleBarActive } from "../src/config/uiSkinFlags.ts"
import { sortSkillsByUnlockLevel } from "../src/config/skillUnlock.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import type { GeneralRecord, RosterState } from "../src/general/types.ts"
import {
  formatBattleLogLine,
  SanguoBattleActionBar,
  SanguoBattleBottomHud,
  SanguoBattleInfoCard,
} from "../src/ui/battle/SanguoBattleActionBar.tsx"
import { GeneralPanel } from "../src/ui/city/GeneralPanel.tsx"
import { SkillPanel } from "../src/ui/city/SkillPanel.tsx"

const ROOT = resolve(__dirname, "..")
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

const SKILLS: SkillRef[] = [
  { id: "sk_fenxun", name: "奮迅強擊", kind: "active", mp: 20, effect: "fenxun", range: 1, cooldown: 2, power: 1.6, desc: "猛攻一擊" },
  { id: "sk_tiebi", name: "鐵壁固守", kind: "active", mp: 15, effect: "tiebi", range: 0, cooldown: 2, power: 1, desc: "提升防禦" },
  { id: "sk_xianzhen", name: "陷陣衝鋒", kind: "active", mp: 45, effect: "xianzhen", range: 3, cooldown: 3, power: 1.3, desc: "直線衝鋒" },
  { id: "dg_shashen", name: "殺神降臨", kind: "active", mp: 55, effect: "shashen", range: 1, cooldown: 3, power: 2.8, desc: "暗金必暴斬" },
]

function makeGeneral(overrides: Partial<General> = {}): General {
  return {
    id: "g75_02",
    name: "白起",
    atk: 65,
    def: 45,
    int: 30,
    spi: 28,
    spd: 22,
    cmd: 20,
    sys: "brawler",
    tier: "darkgold",
    tierLabel: "暗金",
    tierColor: "#d4ae5e",
    level: 12,
    spirit: 85,
    spiritMax: 100,
    skills: SKILLS,
    ...overrides,
  }
}

function makeSquad(id: string, side: "attacker" | "defender", general: General | null, x: number, y: number): Squad {
  return {
    id,
    side,
    type: "blade",
    atk: 50,
    def: 30,
    count: 500,
    hp: 4800,
    maxHp: 5000,
    hpPer: 10,
    range: 1,
    move: 2,
    x,
    y,
    seq: side === "attacker" ? 0 : 1,
    general,
  }
}

function makeSampleBoard(generalOverride?: General | null, unitPatch?: Partial<BoardUnit>): { board: BoardState; unit: BoardUnit } {
  const gen = generalOverride === undefined ? makeGeneral() : generalOverride
  const base = createBoard([
    makeSquad("mo-0", "attacker", gen, 2, 3),
    makeSquad("qin-0", "defender", null, 5, 3),
  ])
  const board: BoardState = unitPatch
    ? {
        ...base,
        units: base.units.map((u) => (u.id === "mo-0" ? { ...u, ...unitPatch } : u)),
      }
    : base
  const unit = board.units.find((u) => u.id === "mo-0")!
  return { board, unit }
}

function renderHud(overrides: Partial<Parameters<typeof SanguoBattleBottomHud>[0]> = {}) {
  const { board, unit } = makeSampleBoard()
  const spirit = unit.general?.spirit ?? 0
  const spiritMax = unit.general?.spiritMax ?? 100
  const spiritPct = Math.round((spirit / Math.max(1, spiritMax)) * 100)
  return renderToStaticMarkup(
    createElement(SanguoBattleBottomHud, {
      barOpen: true,
      board,
      shown: unit,
      mine: unit,
      spirit,
      spiritMax,
      spiritPct,
      pendingOwn: null,
      pendingStayed: false,
      skillMode: null,
      ultimateMode: false,
      attackHint: false,
      notice: "",
      onUndoMove: () => {},
      onUltimateClick: () => {},
      onSkillClick: () => {},
      onAttackClick: () => {},
      onWaitClick: () => {},
      aliveAlly: 3,
      aliveFoe: 4,
      pendingAlly: 2,
      logOpen: false,
      onToggleLog: () => {},
      ...overrides,
    }),
  )
}

describe("Item 41：戰鬥技能欄三國寫實水墨重製（方案 A · 玄檀雕銅戰鼓臺）", () => {
  it("預設啟用三國方案 A，?skin=classic 或關閉旗標時完整回退原版", () => {
    expect(isSanguoBattleBarActive({ parchmentUpgradeUi: true }, "")).toBe(true)
    expect(isSanguoBattleBarActive({ parchmentUpgradeUi: true }, "?skin=sanguo")).toBe(true)
    expect(isSanguoBattleBarActive({ parchmentUpgradeUi: true }, "?skin=classic")).toBe(false)
    expect(isSanguoBattleBarActive({ parchmentUpgradeUi: false }, "")).toBe(false)

    const battleView = read("src/ui/BattleView.tsx")
    expect(battleView).toContain("useSanguoBattleBarActive")
    expect(battleView).toContain("SanguoBattleBottomHud")
    // 確認經典回退支線仍在 BattleView.tsx
    expect(battleView).toContain('data-ui-id="battle_command_podium"')
    expect(battleView).toContain('data-ui-id="battle_action_bar"')
    expect(read("src/index.css")).toContain('@import "./sanguoBattleBar.css";')
  })

  it("完整保留全部 data-ui-id 契約（含操作列、怒氣、技能、提示與右下角回合卡）", () => {
    const { board, unit } = makeSampleBoard(makeGeneral({ level: 12 }), { rage: RAGE_MAX })
    const html = renderHud({
      board: { ...board, pendingMove: { unitId: "mo-other", x: 1, y: 1 } },
      shown: unit,
      mine: unit,
      pendingOwn: null,
      notice: "奮迅強擊（精神 20）：點射程 1 內的敵軍；再按一次取消",
      logOpen: true,
    })

    for (const id of [
      "battle_action_bar",
      "battle_action_owner",
      "battle_spirit_label",
      "battle_spirit_value",
      "battle_phase_chip",
      "battle_pending_hint",
      "battle_rage_ultimate",
      "skill_sk_fenxun",
      "skill_sk_tiebi",
      "skill_sk_xianzhen",
      "skill_dg_shashen",
      "battle_btn_attack",
      "battle_wait",
      "battle_notice",
      "battle_info_card",
      "battle_info_turn",
      "battle_log_toggle",
      "battle_info_counts",
      "battle_log",
    ]) {
      expect(html, `missing data-ui-id="${id}"`).toContain(`data-ui-id="${id}"`)
    }
    expect(html).toContain('data-skin="sanguo-battle-a"')
    expect(html).toContain("白起")
    expect(html).toContain("Lv.12")
    expect(html).toContain("刀 480/500")
    expect(html).toContain("85／100")
    expect(html).toContain("上一支待出手")
    expect(html).toContain("尚未交手。")
  })

  it("四態技能符牌正確渲染：就緒／瞄準中／冷卻中／精神不足／未解鎖", () => {
    // 主將 Lv.12：奮迅(aiming)、鐵壁(ready)、陷陣(cooling 2回)、殺神降臨(Lv.20 locked)
    const { board, unit } = makeSampleBoard(makeGeneral({ level: 12, spirit: 85 }), {
      cd: { sk_xianzhen: 2 },
    })
    const html = renderHud({
      board,
      shown: unit,
      mine: unit,
      skillMode: "sk_fenxun",
    })

    // ① 就緒（sk_tiebi）
    expect(html).toContain('data-ui-id="skill_sk_tiebi"')
    expect(html).toContain('data-skill-state="ready"')
    expect(html).toContain("15 精")

    // ② 選中瞄準中（sk_fenxun）
    expect(html).toContain('data-ui-id="skill_sk_fenxun"')
    expect(html).toContain('data-skill-state="aiming"')
    expect(html).toContain("瞄準中")

    // ③ 冷卻中（sk_xianzhen）：右上朱砂回合印「2回」＋底標「冷卻中 / 餘 2 回」
    expect(html).toContain('data-ui-id="skill_sk_xianzhen"')
    expect(html).toContain('data-skill-state="cooling"')
    expect(html).toContain("sg-battle-cd-badge")
    expect(html).toContain("2回")
    expect(html).toContain("冷卻中")

    // ④ 未解鎖（dg_shashen Lv.20）：data-skill-locked="true" + data-unlock-level="20" + Lv.20 解鎖
    expect(html).toContain('data-ui-id="skill_dg_shashen"')
    expect(html).toContain('data-skill-locked="true"')
    expect(html).toContain('data-unlock-level="20"')
    expect(html).toContain('data-skill-state="locked"')
    expect(html).toContain("Lv.20 解鎖")

    // 精神不足（spirit=10 < 20）
    const lowSp = makeSampleBoard(makeGeneral({ level: 12, spirit: 10 }))
    const htmlNoMp = renderHud({
      board: lowSp.board,
      shown: lowSp.unit,
      mine: lowSp.unit,
      spirit: 10,
      spiritPct: 10,
    })
    expect(htmlNoMp).toContain('data-skill-state="nomp"')
    expect(htmlNoMp).toContain("精神不足")
  })

  it("怒氣圓印依 rage / RAGE_MAX 顯示充能進度環、滿怒態與選中瞄準態", () => {
    // 充能中：1 / RAGE_MAX
    const charging = makeSampleBoard(makeGeneral({ level: 12 }), { rage: 1 })
    const htmlCharging = renderHud({
      board: charging.board,
      shown: charging.unit,
      mine: charging.unit,
    })
    expect(htmlCharging).toContain('data-ui-id="battle_rage_ultimate"')
    expect(htmlCharging).toContain('data-rage-ready="false"')
    expect(htmlCharging).toContain("is-charging")
    expect(htmlCharging).toContain("conic-gradient")
    expect(htmlCharging).toContain(`怒氣 1/${RAGE_MAX}`)
    expect(htmlCharging).not.toContain("sg-battle-rage-pill")

    // 滿怒就緒：100 / 100
    const full = makeSampleBoard(makeGeneral({ level: 12 }), { rage: RAGE_MAX })
    const htmlFull = renderHud({
      board: full.board,
      shown: full.unit,
      mine: full.unit,
    })
    expect(htmlFull).toContain('data-rage-ready="true"')
    expect(htmlFull).toContain("is-ready")
    expect(htmlFull).toContain("滿怒")
    expect(htmlFull).toContain("怒氣絕技")

    // 選中絕技瞄準中
    const htmlAim = renderHud({
      board: full.board,
      shown: full.unit,
      mine: full.unit,
      ultimateMode: true,
    })
    expect(htmlAim).toContain("is-aiming")
    expect(htmlAim).toContain("點選目標")
  })

  it("行動階段、復原移動與懸浮提示細幅行為一致", () => {
    // 已移動待出手：顯示「已移動 · 請出手」與「↶ 復原移動」
    const htmlMoved = renderHud({
      pendingOwn: { unitId: "mo-0" },
      pendingStayed: false,
      attackHint: true,
      notice: "已選攻擊：請點射程內閃紅框的敵軍。",
    })
    expect(htmlMoved).toContain("已移動 · 請出手")
    expect(htmlMoved).toContain('data-ui-id="battle_undo_move"')
    expect(htmlMoved).toContain("復原移動")
    expect(htmlMoved).toContain("sg-battle-cmd-atk is-active")
    expect(htmlMoved).not.toContain("sg-battle-notice-banner is-empty")

    // 原地待出手
    const htmlStayed = renderHud({
      pendingOwn: { unitId: "mo-0" },
      pendingStayed: true,
      notice: "",
    })
    expect(htmlStayed).toContain("原地 · 請出手")
    expect(htmlStayed).toContain("sg-battle-notice-banner is-empty")
  })

  it("無主將部隊改顯古銅兵種徽章，絕不破圖", () => {
    const noGen = makeSampleBoard(null)
    const html = renderToStaticMarkup(
      createElement(SanguoBattleActionBar, {
        board: noGen.board,
        shown: noGen.unit,
        mine: noGen.unit,
        spirit: 0,
        spiritMax: 1,
        spiritPct: 0,
        pendingOwn: null,
        pendingStayed: false,
        skillMode: null,
        ultimateMode: false,
        attackHint: false,
        notice: "",
        onUndoMove: () => {},
        onUltimateClick: () => {},
        onSkillClick: () => {},
        onAttackClick: () => {},
        onWaitClick: () => {},
      }),
    )
    expect(html).toContain("sg-battle-avatar-troop")
    expect(html).toContain("hud_unit_blade.png")
    expect(html).toContain("mo-0")
    expect(html).not.toContain('src=""')
  })

  it("右下角回合卡與戰報開合正常格式化戰報條目", () => {
    const { board } = makeSampleBoard()
    const withLogs: BoardState = {
      ...board,
      turn: 3,
      log: [
        { turn: 2, side: "attacker", unitId: "mo-0", kind: "move", to: { x: 3, y: 3 } },
        { turn: 2, side: "attacker", unitId: "mo-0", kind: "attack", targetId: "qin-0", damage: 320, loss: 32, crit: true },
        { turn: 3, side: "attacker", unitId: "mo-0", kind: "skill", skillId: "奮迅強擊", targetId: "qin-0", damage: 500, loss: 50 },
      ],
    }

    const closed = renderToStaticMarkup(
      createElement(SanguoBattleInfoCard, {
        board: withLogs,
        aliveAlly: 3,
        aliveFoe: 2,
        pendingAlly: 1,
        logOpen: false,
        onToggleLog: () => {},
      }),
    )
    expect(closed).toContain("第 3 回合 · 墨方")
    expect(closed).toContain("戰報 ▸")
    expect(closed).not.toContain('data-ui-id="battle_log"')

    const opened = renderToStaticMarkup(
      createElement(SanguoBattleInfoCard, {
        board: withLogs,
        aliveAlly: 3,
        aliveFoe: 2,
        pendingAlly: 1,
        logOpen: true,
        onToggleLog: () => {},
      }),
    )
    expect(opened).toContain("戰報 ▾")
    expect(opened).toContain('data-ui-id="battle_log"')
    expect(opened).toContain("2回 mo-0 移至 3,3")
    expect(opened).toContain("暴擊")
    expect(opened).toContain("3回 mo-0 施 奮迅強擊 於 qin-0（-50 兵）")
    expect(formatBattleLogLine(withLogs.log[1]!)).toContain("-32 兵")
  })

  it("新增戰鬥 UI 檔案零 console.* 殘留", () => {
    for (const file of [
      "src/ui/battle/SanguoBattleActionBar.tsx",
      "src/ui/battle/battleSkillIcons.tsx",
    ]) {
      expect(read(file).includes("console."), file).toBe(false)
    }
  })
})

describe("戰鬥與主城技能列按解鎖等級（Lv）由左至右嚴格排序", () => {
  const SCRAMBLED_ALL_5: SkillRef[] = [
    { id: "dg_shashen", name: "殺神降臨", kind: "active", mp: 55, effect: "shashen", range: 1, cooldown: 3, power: 2.8, desc: "暗金必暴斬" },
    { id: "sk_xianzhen", name: "陷陣衝鋒", kind: "active", mp: 45, effect: "xianzhen", range: 3, cooldown: 3, power: 1.3, desc: "直線衝鋒" },
    { id: "sk_tiebi", name: "鐵壁固守", kind: "active", mp: 15, effect: "tiebi", range: 0, cooldown: 2, power: 1, desc: "提升防禦" },
    { id: "sk_zhanhun", name: "戰魂光環", kind: "active", mp: 30, effect: "zhanhun", range: 0, cooldown: 2, power: 1, desc: "戰魂測試技" },
    { id: "sk_fenxun", name: "奮迅強擊", kind: "active", mp: 20, effect: "fenxun", range: 1, cooldown: 2, power: 1.6, desc: "猛攻一擊" },
  ]

  function extractOrderedSkillAttrs(html: string): Array<{ id: string; unlockLv: number }> {
    const matches = [...html.matchAll(/data-ui-id="(?:skill_row|skill)_([^"]+)"[^>]*data-unlock-level="(\d+)"/g)]
    return matches.map((m) => ({ id: m[1]!, unlockLv: Number(m[2]) }))
  }

  it("sortSkillsByUnlockLevel 嚴格依 Lv升序 → 主動先於被動 → 冷卻短優先 → 原序/id 穩定排序（不修改原陣列）", () => {
    const snapshot = SCRAMBLED_ALL_5.map((s) => s.id)
    const sorted = sortSkillsByUnlockLevel(SCRAMBLED_ALL_5)
    expect(sorted.map((s) => s.id)).toEqual([
      "sk_fenxun",
      "sk_tiebi",
      "sk_xianzhen",
      "sk_zhanhun",
      "dg_shashen",
    ])
    // 原陣列未被就地修改
    expect(SCRAMBLED_ALL_5.map((s) => s.id)).toEqual(snapshot)

    // 同級優先序：主動先於被動 → 冷卻短優先 → 同條件保留原序
    const tied: SkillRef[] = [
      { id: "sk_passive_a", name: "被動甲", kind: "passive", mp: 0, range: 0, cooldown: 0, power: 1 },
      { id: "dg_jianai", name: "兼愛", kind: "active", mp: 60, range: 0, cooldown: 4, power: 1 },
      { id: "sk_custom_slow", name: "長冷", kind: "active", mp: 10, range: 1, cooldown: 5, power: 1 },
      { id: "sk_custom_fast_b", name: "快乙", kind: "active", mp: 10, range: 1, cooldown: 1, power: 1 },
      { id: "sk_custom_fast_a", name: "快甲", kind: "active", mp: 10, range: 1, cooldown: 1, power: 1 },
      { id: "dg_shashen", name: "殺神", kind: "active", mp: 55, range: 1, cooldown: 3, power: 1 },
    ]
    expect(sortSkillsByUnlockLevel(tied).map((s) => s.id)).toEqual([
      "sk_custom_fast_b",
      "sk_custom_fast_a",
      "sk_custom_slow",
      "sk_passive_a",
      "dg_shashen",
      "dg_jianai",
    ])
  })

  it("三國方案 A 技能欄 DOM 由左至右嚴格依 Lv.1→5→10→15→20 排列：左列大卡解鎖技、右列緊湊迷你鎖格且 tooltip 含完整招名與解鎖等級", () => {
    const sample = makeSampleBoard(makeGeneral({ level: 12, spirit: 90, skills: SCRAMBLED_ALL_5 }), {
      cd: { sk_xianzhen: 2 },
    })
    const html = renderHud({
      board: sample.board,
      shown: sample.unit,
      mine: sample.unit,
    })
    expect(extractOrderedSkillAttrs(html)).toEqual([
      { id: "sk_fenxun", unlockLv: 1 },
      { id: "sk_tiebi", unlockLv: 5 },
      { id: "sk_xianzhen", unlockLv: 10 },
      { id: "sk_zhanhun", unlockLv: 15 },
      { id: "dg_shashen", unlockLv: 20 },
    ])
    for (const lv of ["Lv.1", "Lv.5", "Lv.10", "Lv.15", "Lv.20"]) {
      expect(html, `missing progression marker ${lv}`).toContain(lv)
    }
    expect(html).toContain("sg-battle-cd-badge")
    expect(html).toContain("is-inline-muted")
    expect(html).toContain("is-darkgold")
    // 已解鎖（Lv.1/5/10）為大卡，未解鎖（Lv.15/20）縮為右側迷你鎖格
    expect(html.match(/is-mini-lock/g)?.length).toBe(2)
    expect(html.match(/class="sg-battle-sk-wrap is-unlocked/g)?.length).toBe(3)
    expect(html).toContain("戰魂光環（Lv.15 解鎖）")
    expect(html).toContain("殺神降臨（Lv.20 解鎖）")
  })

  it("?skin=classic 回退分支同步套用 sortSkillsByUnlockLevel 並保留 Lv.X 與鎖定契約", () => {
    const battleView = read("src/ui/BattleView.tsx")
    const classicStart = battleView.indexOf('data-ui-id="battle_action_bar"')
    expect(classicStart).toBeGreaterThan(-1)
    const classicSlice = battleView.slice(classicStart, classicStart + 9000)
    expect(classicSlice).toContain("sortSkillsByUnlockLevel(")
    expect(classicSlice).toContain('data-ui-id={`skill_${skill.id}`}')
    expect(classicSlice).toContain('data-skill-locked={locked ? "true" : "false"}')
    expect(classicSlice).toContain("data-unlock-level={unlockLv}")
    expect(classicSlice).toContain("Lv.{unlockLv} {skill.name}")
  })

  it("主城 SkillPanel 與 GeneralPanel 顯示暗金名將時同步 Lv.1→5→10→15→20 升序，且專屬特技仍標於 Lv.20 招式", () => {
    const baiqi: GeneralRecord = {
      id: "g75_02",
      name: "白起",
      archetype: "warrior",
      level: 12,
      exp: 0,
      equip: { weapon: null, armor: null, horse: null },
      skills: [],
      recruitedAt: 1_800_000_000_000,
      tier75: "darkgold",
    }
    const baseRoster = createRoster(GENERAL_CONFIG, 1_800_000_000_000)
    const roster: RosterState = {
      ...baseRoster,
      generals: [baiqi],
      activeId: baiqi.id,
    }

    const skillPanelHtml = renderToStaticMarkup(
      createElement(SkillPanel, {
        roster,
        config: GENERAL_CONFIG,
        generalId: baiqi.id,
        onClose: () => {},
      }),
    )
    expect(extractOrderedSkillAttrs(skillPanelHtml)).toEqual([
      { id: "sk_fenxun", unlockLv: 1 },
      { id: "sk_tiebi", unlockLv: 5 },
      { id: "sk_xianzhen", unlockLv: 10 },
      { id: "sk_zhanhun", unlockLv: 15 },
      { id: "dg_shashen", unlockLv: 20 },
    ])
    // 專屬特技標章必須跟著 dg_shashen（Lv.20），不得誤標在第一位 sk_fenxun（Lv.1）
    const dgRowStart = skillPanelHtml.indexOf('data-ui-id="skill_row_dg_shashen"')
    const fenxunRowStart = skillPanelHtml.indexOf('data-ui-id="skill_row_sk_fenxun"')
    const tiebiRowStart = skillPanelHtml.indexOf('data-ui-id="skill_row_sk_tiebi"')
    expect(skillPanelHtml.slice(fenxunRowStart, tiebiRowStart)).not.toContain("專屬特技")
    expect(skillPanelHtml.slice(dgRowStart)).toContain("專屬特技")

    const generalPanelHtml = renderToStaticMarkup(
      createElement(GeneralPanel, {
        roster,
        config: GENERAL_CONFIG,
        wallet: { coin: 1000, jade: 100 },
        onClose: () => {},
        onActive: () => {},
        onRecruit: () => {},
        onEquip: () => {},
        onSlot: () => {},
      }),
    )
    const genSkillsStart = generalPanelHtml.indexOf('data-ui-id="general_skills2009"')
    const genSkillsEnd = generalPanelHtml.indexOf("</p>", genSkillsStart)
    const genSkillsSlice = generalPanelHtml.slice(genSkillsStart, genSkillsEnd)
    const genLvs = [...genSkillsSlice.matchAll(/data-unlock-level="(\d+)"/g)].map((m) => Number(m[1]))
    expect(genLvs).toEqual([1, 5, 10, 15, 20])
    expect(genSkillsSlice).toContain("Lv.1 奮迅強擊")
    expect(genSkillsSlice).toContain("🔒Lv.15 戰魂光環")
    expect(genSkillsSlice).toContain("🔒Lv.20 殺神降臨")
  })
})
