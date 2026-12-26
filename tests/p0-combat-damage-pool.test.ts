import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import {
  aliveTroops,
  applyCommand,
  applyHpDamage,
  createBoard,
  formatStrikePreview,
  previewStrike,
  type BoardState,
  type BoardUnit,
} from "../src/combat/board.ts"
import type { Squad } from "../src/combat/types.ts"
import { adjustBoardHit, troopDamageFactor } from "../src/dev/boardTune.ts"
import { STORAGE_KEY, attachOverrideStorage, resetOverrides } from "../src/dev/devOverrides.ts"
import { eventFromLog, queueFromLog } from "../src/ui/battle/vfx.ts"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")

function squad(partial: Partial<Squad> & Pick<Squad, "id" | "side" | "type" | "x" | "y">): Squad {
  const hpPer = partial.hpPer ?? 1000
  const count = partial.count ?? 100
  return {
    id: partial.id,
    side: partial.side,
    type: partial.type,
    atk: partial.atk ?? 420,
    def: partial.def ?? 260,
    count,
    hp: partial.hp ?? count * hpPer,
    maxHp: partial.maxHp ?? count * hpPer,
    hpPer,
    range: partial.range ?? 1,
    move: partial.move ?? 2,
    x: partial.x,
    y: partial.y,
    seq: partial.seq ?? 0,
    general: partial.general ?? null,
    crit: partial.crit,
  }
}

/** 1000 刀兵（420 攻）對 400 盾兵（480 防、每兵 1400 血）。 */
function thousandBladeBoard(): BoardState {
  return createBoard([
    squad({ id: "mo-1000", side: "attacker", type: "blade", x: 0, y: 0, count: 1000, hpPer: 1000, atk: 420, def: 260 }),
    squad({ id: "qin-400", side: "defender", type: "shield", x: 1, y: 0, count: 400, hpPer: 1400, atk: 240, def: 480 }),
  ])
}

describe("P0 戰鬥傷害與扣血同源", () => {
  let store: ReturnType<typeof memoryStore>

  beforeEach(() => {
    store = memoryStore()
    attachOverrideStorage(store.storage)
  })

  afterEach(() => {
    resetOverrides()
    attachOverrideStorage(null)
  })

  test("千兵只按人數縮放一次：傷害落在合理區間，不再出現人數×人數的十萬倍溢出", () => {
    const board = thousandBladeBoard()
    const target = board.units.find((unit) => unit.id === "qin-400")!
    const result = applyCommand(board, { type: "attack", unitId: "mo-1000", targetId: "qin-400" })
    const entry = result.state.log.at(-1)!
    const after = result.state.units.find((unit) => unit.id === "qin-400")!

    expect(entry.kind).toBe("attack")
    // 單兵有效傷害 = 420 × 20/(20+480) = 16.8，×1000 兵 = 16,800 血。
    expect(entry.damage!).toBeGreaterThan(10_000)
    expect(entry.damage!).toBeLessThan(30_000)
    // 舊雙重縮放會變 (126 × 1000) × 1000 ≈ 1.26 億，這裡直接排除。
    expect(entry.damage!).toBeLessThan(target.maxHp)
    expect(after.hp).toBe(target.hp - entry.damage!)
    expect(entry.loss!).toBeGreaterThanOrEqual(8)
    expect(entry.loss!).toBeLessThan(20)
    expect(aliveTroops(after)).toBe(target.count - entry.loss!)
  })

  test("人氣權重存檔值不再參與結算：舊 localStorage=1 也不會多扣一滴血", () => {
    const board = thousandBladeBoard()
    const command = { type: "attack", unitId: "mo-1000", targetId: "qin-400" } as const
    const plain = applyCommand(board, command).state
    const plainDamage = plain.log.at(-1)!.damage!

    store.map.set(STORAGE_KEY, JSON.stringify({ v: 1, troopDamageWeight: 1 }))
    attachOverrideStorage(store.storage)
    expect(troopDamageFactor(1000)).toBe(1)

    const result = applyCommand(board, command)
    const adjusted = adjustBoardHit(board, result)
    const entry = adjusted.log.at(-1)!
    const targetBefore = board.units.find((unit) => unit.id === "qin-400")!
    const targetAfter = adjusted.units.find((unit) => unit.id === "qin-400")!

    expect(entry.damage).toBe(plainDamage)
    expect(targetAfter.hp).toBe(targetBefore.hp - entry.damage!)
    expect(entry.loss).toBe((result.state.log.at(-1)!.loss ?? 0))
  })

  test("單擊傷害 ≥ 剩餘總血：必定扣到 0、全隊陣亡退場，戰報記實扣血量", () => {
    const board = createBoard([
      squad({ id: "mo", side: "attacker", type: "blade", x: 0, y: 0, count: 1000, hpPer: 1000, atk: 420 }),
      // 血池 10×1000，但只剩 5,000 血（重傷殘隊，場上 5 兵）。
      squad({ id: "qin", side: "defender", type: "shield", x: 1, y: 0, count: 10, hpPer: 1000, hp: 5000, atk: 240, def: 480 }),
    ])
    const result = applyCommand(board, { type: "attack", unitId: "mo", targetId: "qin" })
    const entry = result.state.log.at(-1)!
    const after = result.state.units.find((unit) => unit.id === "qin")!

    expect(after.hp).toBe(0)
    expect(after.count).toBe(0)
    expect(aliveTroops(after)).toBe(0)
    // 超額傷害不得寫進戰報／飄字：只記實際扣到的 5,000 血與 5 兵。
    expect(entry.damage).toBe(5000)
    expect(entry.loss).toBe(5)
    expect(result.state.over).toBe("attacker")
  })

  test("殘餘傷害留在血池：連打兩下各 500 血不吞尾數，第二下才損 1 兵", () => {
    const unit: BoardUnit = {
      id: "qin",
      side: "defender",
      type: "shield",
      atk: 240,
      def: 480,
      spd: 40,
      hp: 10_000,
      maxHp: 10_000,
      range: 1,
      move: 2,
      count: 10,
      hpPer: 1000,
      x: 1,
      y: 0,
      index: 1,
      generalAtk: 0,
      generalDef: 0,
      skills: [],
      cd: {},
    }
    const first = applyHpDamage(unit, 500)
    expect(first.hp).toBe(500)
    expect(first.loss).toBe(0)
    expect(unit.hp).toBe(9_500)
    expect(aliveTroops(unit)).toBe(10)

    const second = applyHpDamage(unit, 500)
    expect(second.hp).toBe(500)
    expect(second.loss).toBe(1)
    expect(unit.hp).toBe(9_000)
    expect(aliveTroops(unit)).toBe(9)
    // 逐擊 floor(500/1000)=0 的舊寫法會永遠打不死；這裡累積到一兵即扣。
    expect(unit.hp).toBe(10_000 - 500 - 500)
  })

  test("飄字直接讀真實損兵：-N 兵 與血池扣減／戰報同一筆結算", () => {
    const board = thousandBladeBoard()
    const result = applyCommand(board, { type: "attack", unitId: "mo-1000", targetId: "qin-400" })
    const state = result.state
    const entry = state.log.at(-1)!
    const before = board.units.find((unit) => unit.id === "qin-400")!
    const after = state.units.find((unit) => unit.id === "qin-400")!

    const events = queueFromLog(state.log, 0, {
      id: 1,
      bornMs: 0,
      cellOf: (unitId) => {
        const unit = state.units.find((item) => item.id === unitId)
        return unit ? { x: unit.x, y: unit.y } : null
      },
      isAlly: (unitId) => state.units.find((item) => item.id === unitId)?.side === "attacker",
      typeOf: (unitId) => state.units.find((item) => item.id === unitId)?.type ?? null,
    }).events

    expect(events).toHaveLength(1)
    const event = events[0]!
    expect(event.amount).toBe(entry.damage)
    expect(event.loss).toBe(entry.loss)
    expect(event.text).toContain(`${entry.loss} 兵`)
    // 畫面數字 == 棋盤兵數差 == 戰報損兵，三者同源。
    expect(aliveTroops(before) - aliveTroops(after)).toBe(entry.loss)
  })

  test("不足一兵的血池扣減講「血」，不再用血量冒充兵數", () => {
    const event = eventFromLog(
      { turn: 1, side: "defender", unitId: "mo", kind: "attack", targetId: "qin", damage: 500, loss: 0 },
      { id: 1, bornMs: 0, cellOf: () => ({ x: 1, y: 0 }), isAlly: () => true },
    )
    expect(event).not.toBeNull()
    expect(event!.text).toBe("護甲受損 -500")
    expect(event!.loss).toBe(0)
  })

  test("預估句與實際結算同一口徑：預估 -N 兵 == 實打損兵", () => {
    const board = thousandBladeBoard()
    const preview = previewStrike(board, "mo-1000", "qin-400")
    expect(preview).not.toBeNull()
    expect(preview!.troops).toBeGreaterThan(0)
    expect(formatStrikePreview(preview!)).toContain(`預估損兵 -${preview!.troops} 兵`)

    const result = applyCommand(board, { type: "attack", unitId: "mo-1000", targetId: "qin-400" })
    expect(result.state.log.at(-1)!.loss).toBe(preview!.troops)
  })

  test("戰場不接 dev 無敵／護盾旗標，只有關卡王師護盾按規則生效", () => {
    const battleView = readFileSync(join(ROOT, "src/ui/BattleView.tsx"), "utf8")
    const board = readFileSync(join(ROOT, "src/combat/board.ts"), "utf8")
    expect(battleView.includes("invincible")).toBe(false)
    expect(battleView.includes("cheats")).toBe(false)
    expect(board.includes("invincible")).toBe(false)
    expect(board.includes("godMode")).toBe(false)
    // 王師護盾是關卡詞綴（royalShield），不是全域無敵；親衛清光即失效。
    expect(board.includes("royalShield")).toBe(true)
  })
})

function memoryStore() {
  const map = new Map<string, string>()
  return {
    map,
    storage: {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value)
      },
      removeItem: (key: string) => {
        map.delete(key)
      },
    },
  }
}
