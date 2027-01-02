import { describe, expect, it } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import {
  SIEGE_25D_ASSET_SPECS,
  SIEGE_25D_LOSS_CAP_RATIO,
  SIEGE_25D_MAX_ALLIES,
  SIEGE_25D_TRAPS,
  SIEGE_25D_UNIT_META,
  type Siege25dUnitKind,
} from "../src/config/siege25dTypes.ts"
import {
  SIEGE_25D_WAVES,
  clampToWalkableSiege25d,
  computeSiege25dCasualties,
  createSiege25dState,
  deploySiege25dReinforcement,
  isWalkableSiege25d,
  orderSiege25dFocus,
  orderSiege25dMacro,
  orderSiege25dMove,
  retreatSiege25d,
  selectSiege25dSquad,
  settleSiege25d,
  siege25dDeconflictLabels,
  startSiege25d,
  stepSiege25d,
  stepSiege25dInPlace,
  triggerSiege25dTrap,
} from "../src/combat/siege25dEngine.ts"
import {
  bilerpBgUv,
  computeSiege25dViewport,
  isoToScreen,
  screenToIsoGrid,
} from "../src/ui/battle/siege25dRenderer.ts"
import {
  ALL_SIEGE_25D_SHEET_CODES,
  SIEGE_25D_DOUBAO_SPRITE_KEYS,
  SIEGE_25D_UNIT_VISUAL_MAP,
} from "../src/ui/battle/siege25dUnitSheets.ts"
import { SIEGE_SFX_KINDS, playSiegeSynth } from "../src/audio/richBattleSfx.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, recruit } from "../src/general/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import type { RosterState } from "../src/general/types.ts"

const ROOT = process.cwd()

function mockRoster(garrisonTroops: Record<string, number>, barrackTroops: Record<string, number>): RosterState {
  const base = createRoster(GENERAL_CONFIG, 0)
  const id = "g75_01"
  const seeded = { ...base, tavern: { ...base.tavern, offers: [id] } }
  const res = recruit(seeded, GENERAL_CONFIG, id, { coin: 9_999_999, jade: 9_999_999 }, 0)
  if (!res.ok) throw new Error(`recruit failed: ${res.reason}`)
  const withGen = res.state
  const g0 = withGen.generals[0]!
  return {
    ...withGen,
    formation: [],
    troops: { ...barrackTroops },
    shards: 0,
    defenseMedal: 0,
    northGateDefense: {
      garrisonGeneralId: g0.id,
      garrisonTroops: { ...garrisonTroops },
      defenseMedals: 0,
      lastAlertAt: 0,
      pendingAlert: null,
    },
    siege: { clearedWaves: 0, lastAt: 0 },
  }
}

function mockInternal() {
  return createState(INTERNAL_CONFIG, 0)
}

describe("北門告急 2.5D 輕量 RTS 守城引擎與紅線規範", () => {
  it("1) 開戰自動部署北門駐軍並支援小隊選取／移位／集火／全軍巨集指令", () => {
    const roster = mockRoster(
      { shield: 20, blade: 20, bow: 20 },
      { shield: 40, blade: 48, halberd: 20, bow: 20 },
    )
    let state = createSiege25dState({
      waveNumber: 2,
      gateLevel: 4,
      season: null,
      eventDefenseBonus: 0,
      roster,
      generalConfig: GENERAL_CONFIG,
    })

    expect(state.status).toBe("prep")
    expect(state.garrisonDeployedTotal).toBe(60)
    const allies = state.units.filter((u) => u.side === "ally")
    expect(allies.length).toBe(3)

    const second = allies[1]!
    state = selectSiege25dSquad(state, second.id)
    expect(state.selectedId).toBe(second.id)
    state = orderSiege25dMove(state, 4.2, 3.1)
    expect(state.units.find((u) => u.id === second.id)?.order).toBe("move")

    state = startSiege25d(state)
    expect(state.status).toBe("fighting")
    expect(state.wavesSpawned).toBe(1)
    const enemy = state.units.find((u) => u.side === "enemy")!
    state = orderSiege25dFocus(state, enemy.id)
    expect(state.units.find((u) => u.id === second.id)?.targetId).toBe(enemy.id)

    state = orderSiege25dMacro(state, "attackAll")
    expect(state.units.filter((u) => u.side === "ally").every((u) => u.order === "attackAll")).toBe(true)
    state = orderSiege25dMacro(state, "recallAll")
    expect(state.units.filter((u) => u.side === "ally").every((u) => u.order === "recall")).toBe(true)
  })

  it("2) 三大城防機關冷卻與效果生效", () => {
    const roster = mockRoster({ shield: 24, blade: 24 }, { blade: 48 })
    let state = createSiege25dState({
      waveNumber: 1,
      gateLevel: 3,
      season: null,
      eventDefenseBonus: 0,
      roster,
      generalConfig: GENERAL_CONFIG,
    })
    expect(SIEGE_25D_TRAPS.map((t) => t.name)).toEqual(["猛火油罐", "滾木礌石", "全軍鼓舞"])

    state = startSiege25d(state)
    const oil = triggerSiege25dTrap(state, "oil")
    expect(oil.ok).toBe(true)
    expect(oil.state.cooldowns.oil).toBe(18)
    expect(oil.state.projectiles.some((p) => p.kind === "oilJar")).toBe(true)
    expect(triggerSiege25dTrap(oil.state, "oil").ok).toBe(false)

    const log = triggerSiege25dTrap(oil.state, "log")
    expect(log.ok).toBe(true)
    expect(log.state.rollers.length).toBe(3)
    expect(log.state.cooldowns.log).toBe(15)

    const rally = triggerSiege25dTrap(log.state, "rally")
    expect(rally.ok).toBe(true)
    expect(rally.state.rallySec).toBe(8)
    expect(rally.state.cooldowns.rally).toBe(22)
  })

  it("3) 開閘急調援軍實扣徵兵營庫存且嚴格遵守 6 隊上限與全鏈路兵力守恆", () => {
    const roster = mockRoster(
      { shield: 20, blade: 20, halberd: 20, bow: 20, cavalry: 12 },
      { shield: 36, blade: 48, scholar: 10 },
    )
    let state = startSiege25d(
      createSiege25dState({
        waveNumber: 2,
        gateLevel: 4,
        season: null,
        eventDefenseBonus: 0,
        roster,
        generalConfig: GENERAL_CONFIG,
      }),
    )

    const addScholar = deploySiege25dReinforcement(state, "scholar")
    expect(addScholar.ok).toBe(true)
    expect(addScholar.dispatched).toBe(10)
    expect(addScholar.state.barrackTroops.scholar).toBe(0)
    expect(addScholar.state.units.filter((u) => u.side === "ally").length).toBe(SIEGE_25D_MAX_ALLIES)

    const rejectDiff = deploySiege25dReinforcement(addScholar.state, "shield")
    expect(rejectDiff.ok).toBe(false)
    expect(rejectDiff.state.barrackTroops.shield).toBe(36)

    const settled = settleSiege25d(retreatSiege25d(addScholar.state), roster, mockInternal(), INTERNAL_CONFIG, 123456)
    expect(settled.garrisonTotal + settled.returnedTotal + settled.woundedSavedTotal + settled.permLostTotal).toBe(
      settled.deployedTotal,
    )
    expect(settled.roster.troops.scholar).toBe(10)
  })

  it("4) 單場 30% 永久真損保護上限：全軍陣亡超出 30% 全數轉為傷兵退回徵兵營", () => {
    const roster = mockRoster({ shield: 50, blade: 50 }, { bow: 20 })
    let state = startSiege25d(
      createSiege25dState({
        waveNumber: 3,
        gateLevel: 4,
        season: null,
        eventDefenseBonus: 0,
        roster,
        generalConfig: GENERAL_CONFIG,
      }),
    )
    const re = deploySiege25dReinforcement(state, "bow")
    state = re.state
    expect(state.garrisonDeployedTotal + state.dispatchedTotal).toBe(120)

    state = {
      ...state,
      units: state.units.map((u) => (u.side === "ally" ? { ...u, hp: 0 } : u)),
    }
    const cas = computeSiege25dCasualties(state)
    expect(cas.deployedTotal).toBe(120)
    expect(cas.rawDeadTotal).toBe(120)
    expect(cas.permCap).toBe(Math.floor(120 * SIEGE_25D_LOSS_CAP_RATIO))
    expect(cas.permLostTotal).toBe(36)
    expect(cas.woundedSavedTotal).toBe(84)

    const settled = settleSiege25d(retreatSiege25d(state), roster, mockInternal(), INTERNAL_CONFIG, 999)
    expect(settled.permLostTotal).toBe(36)
    expect(settled.woundedSavedTotal).toBe(84)
    const afterBarrackTotal =
      (settled.roster.troops.shield ?? 0) + (settled.roster.troops.blade ?? 0) + (settled.roster.troops.bow ?? 0)
    expect(afterBarrackTotal).toBe(84)
  })

  it("5) 動態短名牌避讓消除橋頭近戰重疊且模擬可穩定步進", () => {
    const placed = siege25dDeconflictLabels([
      { id: 1, x: 400, y: 200, w: 46, h: 14 },
      { id: 2, x: 405, y: 202, w: 46, h: 14 },
      { id: 3, x: 402, y: 204, w: 46, h: 14 },
    ])
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i]!
        const b = placed[j]!
        const overlap = Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 && Math.abs(a.y - b.y) < (a.h + b.h) * 0.5
        expect(overlap).toBe(false)
      }
    }

    const roster = mockRoster({ shield: 24, bow: 20 }, { blade: 24 })
    let state = startSiege25d(
      createSiege25dState({
        waveNumber: 1,
        gateLevel: 4,
        season: "winter",
        eventDefenseBonus: 0,
        roster,
        generalConfig: GENERAL_CONFIG,
      }),
    )
    for (let i = 0; i < 120; i += 1) state = stepSiege25d(state, 1 / 60)
    expect(state.elapsedSec).toBeGreaterThan(1.5)
    expect(Number.isFinite(state.wallHp)).toBe(true)
  })

  it("6) 美術資產落槽規格齊備且 UI 外殼零違規（零 rgba/opacity/combat/console）", () => {
    expect(SIEGE_25D_ASSET_SPECS.map((s) => s.filename)).toEqual([
      "north-gate-25d-bg.webp",
      "unit-ram-25d.webp",
      "unit-ladder-25d.webp",
      "unit-boss-qin-25d.webp",
      "unit-ally-guard-25d.webp",
    ])
    const modalSrc = readFileSync(join(ROOT, "src/ui/city/NorthGateSiege25dModal.tsx"), "utf8")
    expect(modalSrc).not.toContain("rgba(")
    expect(modalSrc).not.toContain("opacity")
    expect(modalSrc).not.toContain("/combat/")
    expect(modalSrc).not.toContain("console.")
    expect(modalSrc).not.toMatch(/#[0-9A-Fa-f]{3,8}/)

    const assetSrc = readFileSync(join(ROOT, "src/ui/city/skins/siege25d/siege25dAssets.ts"), "utf8")
    expect(assetSrc).not.toContain("rgba(")
    expect(assetSrc).not.toContain("opacity")
    expect(assetSrc).not.toContain("/combat/")
    expect(assetSrc).not.toMatch(/#[0-9A-Fa-f]{3,8}/)

    // 單一 60fps 迴圈守衛：Modal 不可再自起 requestAnimationFrame，且含全屏浮層與援軍抽屜開關
    expect(modalSrc).not.toContain("requestAnimationFrame")
    expect(modalSrc).toContain('data-ui-id="ng25_reinforce_toggle"')
    expect(modalSrc).toContain('data-ui-id="ng25_audio_btn"')
    expect(modalSrc).toContain("不遮擋戰場")
    expect(modalSrc).not.toMatch(/[唔嘅嘢喺咗啲佢咁睇晒]/)

    const cssSrc = readFileSync(join(ROOT, "src/sanguoSiege25d.css"), "utf8")
    expect(cssSrc).not.toContain("height: 260px")
    expect(cssSrc).toContain("rgba(20, 14, 9, 0.97)")
  })

  it("7) 擴展三橋頭可行區、零畫面外出生與 isoToScreen ↔ screenToIsoGrid 1:1 精確對應", () => {
    // 全部 4 波出生點皆嚴格落在畫面內（u ∈ [0.05, 0.95], v ∈ [0.45, 0.89]）且可行走
    for (const wave of SIEGE_25D_WAVES) {
      for (const entry of wave.entries) {
        expect(isWalkableSiege25d(entry.gx, entry.gy), `W${wave.no} ${entry.kind}`).toBe(true)
        const { u, v } = bilerpBgUv(entry.gx, entry.gy)
        expect(u).toBeGreaterThanOrEqual(0.05)
        expect(u).toBeLessThanOrEqual(0.95)
        expect(v).toBeGreaterThanOrEqual(0.45)
        expect(v).toBeLessThanOrEqual(0.89)
      }
    }

    // 護城河水面不可走，點擊水面自動導向最近橋面
    expect(isWalkableSiege25d(2.5, 1.85)).toBe(false)
    const snapped = clampToWalkableSiege25d(2.5, 1.85)
    expect(isWalkableSiege25d(snapped.gx, snapped.gy)).toBe(true)

    // 1:1 雙向座標投影精度驗證
    const mockBg = { complete: true, naturalWidth: 2048, naturalHeight: 1152 } as HTMLImageElement
    const vp = computeSiege25dViewport(1280, 720, 1, mockBg)
    for (const [gx, gy] of [
      [1.2, 2.9],
      [3.5, 0.85],
      [3.5, 2.95],
      [3.5, 5.05],
      [8.5, 3.0],
      [8.4, 1.15],
    ] as const) {
      const scr = isoToScreen(vp, gx, gy)
      const back = screenToIsoGrid(vp, scr.x, scr.y)
      expect(back.gx).toBeCloseTo(gx, 4)
      expect(back.gy).toBeCloseTo(gy, 4)
    }
  })

  it("8) 16/16 兵種全寫實圖集對照（14 套 22 幀＋4 豆包專圖＝18 款素材）與 shield 獨立圖集", () => {
    const allKinds = Object.keys(SIEGE_25D_UNIT_META) as Siege25dUnitKind[]
    expect(allKinds.length).toBe(16)
    expect(ALL_SIEGE_25D_SHEET_CODES.length).toBe(14)
    expect(SIEGE_25D_DOUBAO_SPRITE_KEYS.length).toBe(4)
    expect(ALL_SIEGE_25D_SHEET_CODES.length + SIEGE_25D_DOUBAO_SPRITE_KEYS.length).toBe(18)

    // shield 不再共用 ally_guard，改走專屬 ally_shield；bow / eBow 對應 archer
    expect(SIEGE_25D_UNIT_META.shield.spriteKey).toBeUndefined()
    expect(SIEGE_25D_UNIT_VISUAL_MAP.shield).toMatchObject({ mode: "sheet", sheetCode: "ally_shield" })
    expect(SIEGE_25D_UNIT_VISUAL_MAP.bow).toMatchObject({ mode: "sheet", sheetCode: "ally_archer" })
    expect(SIEGE_25D_UNIT_VISUAL_MAP.eBow).toMatchObject({ mode: "sheet", sheetCode: "enemy_archer" })
    expect(SIEGE_25D_UNIT_VISUAL_MAP.hero).toMatchObject({ mode: "doubao", spriteKey: "ally_guard" })
    expect(SIEGE_25D_UNIT_VISUAL_MAP.eRam).toMatchObject({ mode: "doubao", spriteKey: "ram" })
    expect(SIEGE_25D_UNIT_VISUAL_MAP.eLadder).toMatchObject({ mode: "doubao", spriteKey: "ladder" })
    expect(SIEGE_25D_UNIT_VISUAL_MAP.eBoss).toMatchObject({ mode: "doubao", spriteKey: "boss_qin" })

    for (const kind of allKinds) {
      const spec = SIEGE_25D_UNIT_VISUAL_MAP[kind]
      expect(spec).toBeDefined()
      if (spec.mode === "sheet") expect(ALL_SIEGE_25D_SHEET_CODES).toContain(spec.sheetCode)
      else expect(SIEGE_25D_DOUBAO_SPRITE_KEYS).toContain(spec.spriteKey)
    }

    // 確認 14 套 PNG + JSON 全數存在於 public/art/units/spritesheets/
    for (const code of ALL_SIEGE_25D_SHEET_CODES) {
      expect(existsSync(join(ROOT, "public/art/units/spritesheets", `${code}.png`)), code).toBe(true)
      expect(existsSync(join(ROOT, "public/art/units/spritesheets", `${code}.json`)), code).toBe(true)
    }
  })

  it("9) 動畫狀態、死亡漸隱屍體（corpses）、就地步進與三大機關獨立音效事件", () => {
    const roster = mockRoster({ shield: 24, blade: 24, bow: 20 }, { cavalry: 12 })
    let state = createSiege25dState({
      waveNumber: 1,
      gateLevel: 4,
      season: null,
      eventDefenseBonus: 0,
      roster,
      generalConfig: GENERAL_CONFIG,
    })

    state = startSiege25d(state)
    expect(state.sfxEvents.some((e) => e.kind === "battle_start")).toBe(true)

    // 三大機關各自發射獨立 trap 事件，不再共用 forge_hit
    const oil = triggerSiege25dTrap(state, "oil")
    const log = triggerSiege25dTrap(oil.state, "log")
    const rally = triggerSiege25dTrap(log.state, "rally")
    const trapIds = rally.state.sfxEvents.filter((e) => e.kind === "trap").map((e) => e.trapId)
    expect(trapIds).toEqual(["oil", "log", "rally"])
    for (const k of SIEGE_SFX_KINDS) {
      expect(playSiegeSynth(k)).toBe(true)
    }

    // 就地步進觸發敵軍殲滅 → 產生 corpses 陣列與 unit_down 音效事件
    const live = rally.state
    const firstEnemy = live.units.find((u) => u.side === "enemy")!
    firstEnemy.hp = 5
    firstEnemy.gx = live.projectiles[0]!.tx
    firstEnemy.gy = live.projectiles[0]!.ty
    for (let i = 0; i < 50; i += 1) {
      stepSiege25dInPlace(live, 1 / 60)
    }
    expect(live.corpses.length).toBeGreaterThanOrEqual(1)
    expect(live.sfxEvents.some((e) => e.kind === "oil_impact")).toBe(true)
    expect(live.sfxEvents.some((e) => e.kind === "unit_down")).toBe(true)

    const rtViewSrc = readFileSync(join(ROOT, "src/ui/battle/RealtimeSiegeView.tsx"), "utf8")
    expect(rtViewSrc).toContain('playSiegeSfx("oil_cast")')
    expect(rtViewSrc).toContain('playSiegeSfx("log_roll")')
    expect(rtViewSrc).toContain('playSiegeSfx("rally_horn")')
    expect(rtViewSrc).toContain('playBgm(result.victory ? "victory" : "defeat")')
  })
})
