/**
 * 北門烽火・守城戰役（精簡版核心配置）。
 * 純邏輯：唔碰 React／Pixi，只出「波次難度、敵軍編成、箭塔與城防數值」。
 */

import type { UnitType } from "../combat/types.ts"
import type { EnemyDraft, Stage } from "../demo/types.ts"
import type { RosterState } from "../general/types.ts"
import { wallDurability, wallReduction } from "./economy.ts"
import { getSeasonModifiers, isSeason, type Season } from "./seasons.ts"
import type { SiegeWave } from "./questsAndSiege.ts"

/** 攻城關卡 id 前綴（`siege_wave_1` 起）。 */
export const NORTHGATE_STAGE_PREFIX = "siege_wave_"

/** 城門減傷含冬季天時加成之總上限（75%）。 */
export const SIEGE_WALL_REDUCE_CAP = 0.75

/** 城門前 4 列（`x = 0..3`）為箭塔射界。 */
export const ARROW_TOWER_MAX_X = 3

/** 敵軍進入 `x = 0..1` 即貼近城門列，回合結束扣減城防耐久。 */
export const WALL_BREACH_MAX_X = 1

/** 兵種中文名（守城編成顯示用，唔依賴戰鬥層文案）。 */
const SIEGE_UNIT_LABEL: Record<UnitType, string> = {
  blade: "刀兵",
  bow: "弓兵",
  shield: "盾兵",
  halberd: "戟兵",
  cavalry: "騎兵",
  beast: "攻城強敵",
  scholar: "學者",
}

/* ────────────────────────── 舊存檔相容 ────────────────────────── */

function finiteInt(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  return Math.floor(value)
}

/** 把舊存檔的 `siege` 欄位安全收斂成 `{ clearedWaves, lastAt }`，永不拋錯。 */
export function normalizeSiegeState(
  siege: { clearedWaves?: unknown; lastAt?: unknown } | null | undefined,
  now = Date.now(),
): { clearedWaves: number; lastAt: number } {
  const clearedWaves = Math.max(0, finiteInt(siege?.clearedWaves, 0))
  const rawLastAt = siege?.lastAt
  // `0` 是合法值：代表敵情已到期／即刻壓境，不可被覆寫成 `now`。
  const lastAt = typeof rawLastAt === "number" && Number.isFinite(rawLastAt) && rawLastAt >= 0 ? Math.floor(rawLastAt) : now
  return { clearedWaves, lastAt }
}

export function isNorthGateSiegeStage(stageId: string | undefined): boolean {
  return typeof stageId === "string" && stageId.startsWith(NORTHGATE_STAGE_PREFIX)
}

/** `siege_wave_3` → 3；非攻城關卡或格式不對回 null。 */
export function siegeWaveFromStageId(stageId: string | undefined): number | null {
  if (stageId == null || !isNorthGateSiegeStage(stageId)) return null
  const raw = stageId.slice(NORTHGATE_STAGE_PREFIX.length)
  if (raw.length === 0) return null
  const wave = Number(raw)
  if (!Number.isInteger(wave) || wave <= 0) return null
  return wave
}

/** 可出征兵力：優先點兵陣勢，其次屯兵，最後保底 60。 */
export function playerSiegeTroops(roster: Pick<RosterState, "formation" | "troops"> | null | undefined): number {
  let formed = 0
  for (const slot of roster?.formation ?? []) {
    if (!slot || !slot.generalId || !slot.unit) continue
    const count = typeof slot.count === "number" && Number.isFinite(slot.count) ? slot.count : 0
    if (count > 0) formed += count
  }
  if (formed > 0) return Math.round(formed)

  let stock = 0
  for (const value of Object.values(roster?.troops ?? {})) {
    const count = typeof value === "number" && Number.isFinite(value) ? value : 0
    if (count > 0) stock += count
  }
  if (stock > 0) return Math.round(stock)
  return 60
}

/* ────────────────────────── 三段守城難度 ────────────────────────── */

export interface SiegeDifficultyTier {
  tier: 1 | 2 | 3
  label: string
  ratioMin: number
  ratioMax: number
  ratioTarget: number
  bgm: "battle" | "boss_siege"
  hasTelegraphBoss: boolean
  note: string
}

export function siegeDifficultyTier(waveNumber: number): SiegeDifficultyTier {
  if (waveNumber <= 1) {
    return {
      tier: 1,
      label: "初試守城・適中",
      ratioMin: 1.0,
      ratioMax: 1.1,
      ratioTarget: 1.05,
      bgm: "battle",
      hasTelegraphBoss: false,
      note: "敵軍兵力約我方 100%–110%，善用城門前箭塔射界與卡位迎敵。",
    }
  }
  if (waveNumber >= 2 && waveNumber <= 4) {
    return {
      tier: 2,
      label: "血戰北門・中高難",
      ratioMin: 1.25,
      ratioMax: 1.4,
      ratioTarget: waveNumber === 2 ? 1.28 : waveNumber === 3 ? 1.34 : 1.39,
      bgm: "battle",
      hasTelegraphBoss: true,
      note: "敵軍兵力約我方 125%–140%，刀盾＋弓兵混編並附敵將預兆，考驗兵種克制與箭塔協同。",
    }
  }
  return {
    tier: 3,
    label: "秦軍圍城・高難攻城戰",
    ratioMin: 1.5,
    ratioMax: 1.65,
    ratioTarget: waveNumber === 5 ? 1.58 : 1.62,
    bgm: "boss_siege",
    hasTelegraphBoss: true,
    note: "敵軍兵力約我方 150%–165%，重步＋騎兵＋攻城強敵壓境，全力守住北門！",
  }
}

/* ────────────────────────── 箭塔／破城／糧損 ────────────────────────── */

/** 箭塔齊射威力：隨城牆等級嚴格單調遞增。 */
export function arrowTowerVolleyDamage(wallLevel: number): number {
  const lv = Math.max(1, Math.round(wallLevel))
  return Math.round(80 + lv * 45 + Math.pow(lv, 1.35) * 18)
}

/** 單支貼門敵軍的破城傷害（`x = 0` 全額、`x = 1` 打 65 折）。 */
export function siegeGateBreachDamage(
  unit: { x: number; atk: number; count: number; hp: number; maxHp: number; type: UnitType },
  wallReduce = 0,
): number {
  if (unit.hp <= 0 || unit.x > WALL_BREACH_MAX_X) return 0
  const aliveRatio = Math.max(0.15, Math.min(1, unit.hp / Math.max(1, unit.maxHp)))
  const effectiveTroops = Math.max(1, Math.round(unit.count * aliveRatio))
  const proximityMul = unit.x === 0 ? 1.0 : 0.65
  const siegeTypeMul = unit.type === "beast" ? 1.45 : unit.type === "cavalry" ? 1.15 : 1.0
  const raw = (85 + effectiveTroops * (unit.atk * 0.45)) * proximityMul * siegeTypeMul
  const reduce = Math.max(0, Math.min(SIEGE_WALL_REDUCE_CAP, wallReduce))
  return Math.max(30, Math.round(raw * (1 - reduce)))
}

/** 北門城牆耐久（供 WP-50 冬季 +20%、WP-48A 奇遇防禦增益與 WP-49 復用）。 */
export function siegeWallDurability(wallLevel: number, season?: Season | null, eventDefenseBonus = 0): number {
  const base = wallDurability(wallLevel)
  const seasonBonus = isSeason(season) ? getSeasonModifiers(season).siegeDefenseBonus : 0
  const eventBonus = Number.isFinite(eventDefenseBonus) ? Math.max(0, eventDefenseBonus) : 0
  return Math.round(base * (1 + seasonBonus + eventBonus))
}

/** 守城減傷合併天時與奇遇加成並夾於 SIEGE_WALL_REDUCE_CAP（75%）。 */
export function siegeWallReductionWithSeason(baseReduce: number, season?: Season | null, eventDefenseBonus = 0): number {
  const safeBase = Number.isFinite(baseReduce) ? Math.max(0, baseReduce) : 0
  const seasonBonus = isSeason(season) ? getSeasonModifiers(season).siegeDefenseBonus : 0
  const eventBonus = Number.isFinite(eventDefenseBonus) ? Math.max(0, eventDefenseBonus) : 0
  return Math.min(SIEGE_WALL_REDUCE_CAP, safeBase + seasonBonus + eventBonus)
}

/** 北門城牆總減傷（城牆等級＋科技＋天時冬季／奇遇加成）。 */
export function siegeWallReductionOf(wallLevel: number, techReduce = 0, season?: Season | null, eventDefenseBonus = 0): number {
  return siegeWallReductionWithSeason(wallReduction(wallLevel) + techReduce, season, eventDefenseBonus)
}

/** 守城全軍受擊傷害倍率（冬季 -20% 疊加奇遇城防增益）。 */
export function siegeDefenderDamageTakenMult(season?: Season | null, eventDefenseBonus = 0): number {
  const seasonBonus = isSeason(season) ? getSeasonModifiers(season).siegeDefenseBonus : 0
  const eventBonus = Number.isFinite(eventDefenseBonus) ? Math.max(0, eventDefenseBonus) : 0
  return Math.max(0.25, 1 - Math.min(SIEGE_WALL_REDUCE_CAP, seasonBonus + eventBonus))
}

/** 守敗輕量糧損：在倉糧草 6%，單場上限 1,200；永不為負。 */
export function siegeDefeatFoodLoss(food: number): number {
  return Math.min(1200, Math.floor(Math.max(0, food) * 0.06))
}

/* ────────────────────────── 敵軍編成 ────────────────────────── */

interface SiegeSquadSpec {
  type: UnitType
  x: number
  y: number
  ratio: number
  min: number
  boss: boolean
}

export interface SiegeCompositionEntry {
  type: UnitType
  label: string
  count: number
  isBoss: boolean
}

export interface NorthGateSiegeBattlePlan {
  stage: Stage
  wave: SiegeWave
  tier: SiegeDifficultyTier
  playerBaseline: number
  enemyTotal: number
  ratio: number
  bossCell: { x: number; y: number } | null
  bgm: SiegeDifficultyTier["bgm"]
  wallLevel: number
  wallMaxHp: number
  allyDamageReduce?: number
  towerDamage: number
  arrowZoneMaxX: number
  breachMaxX: number
  composition: SiegeCompositionEntry[]
}

/** 依難度給出唯一座標的編成骨架（座標全部落在 `x = 7..11`，與出陣位不衝突）。 */
function squadSpecs(tier: SiegeDifficultyTier): SiegeSquadSpec[] {
  if (tier.tier === 1) {
    return [
      { type: "blade", x: 8, y: 3, ratio: 0.55, min: 1, boss: false },
      { type: "bow", x: 10, y: 5, ratio: 0.45, min: 1, boss: false },
    ]
  }
  if (tier.tier === 2) {
    return [
      { type: "shield", x: 7, y: 4, ratio: 0.3, min: 1, boss: false },
      { type: "blade", x: 8, y: 1, ratio: 0.26, min: 1, boss: false },
      { type: "bow", x: 10, y: 6, ratio: 0.24, min: 1, boss: false },
      { type: "halberd", x: 11, y: 3, ratio: 0.2, min: 1, boss: true },
    ]
  }
  return [
    { type: "shield", x: 7, y: 3, ratio: 0.28, min: 1, boss: false },
    { type: "halberd", x: 8, y: 6, ratio: 0.24, min: 1, boss: false },
    { type: "cavalry", x: 9, y: 1, ratio: 0.28, min: 1, boss: false },
    { type: "beast", x: 11, y: 4, ratio: 0.2, min: 4, boss: true },
  ]
}

/**
 * 按比例分兵，總和嚴格等於 `total`：
 * 先取整＋守下限，再按小數部分由大到小逐隊補 1；仍有殘差時由兵數最多者回收。
 */
function allocateTroops(total: number, specs: readonly SiegeSquadSpec[]): number[] {
  const floors = specs.map((spec) => Math.max(1, spec.min))
  const minSum = floors.reduce((acc, value) => acc + value, 0)
  const budget = Math.max(minSum, total)
  const ideals = specs.map((spec) => budget * spec.ratio)
  const counts = ideals.map((value, index) => Math.max(floors[index] ?? 1, Math.floor(value)))

  let diff = budget - counts.reduce((acc, value) => acc + value, 0)
  const order = ideals
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index)

  let cursor = 0
  while (diff > 0) {
    const slot = order[cursor % order.length]
    if (slot) counts[slot.index] = (counts[slot.index] ?? 0) + 1
    diff -= 1
    cursor += 1
  }
  // 下限頂住時可能超額：由兵數最多、且仍高於下限的隊回收。
  while (diff < 0) {
    let picked = -1
    for (let index = 0; index < counts.length; index += 1) {
      const current = counts[index] ?? 0
      if (current <= (floors[index] ?? 1)) continue
      if (picked < 0 || current > (counts[picked] ?? 0)) picked = index
    }
    if (picked < 0) break
    counts[picked] = (counts[picked] ?? 0) - 1
    diff += 1
  }
  return counts
}

export function buildNorthGateSiegeStage(
  wave: SiegeWave,
  playerTroops: number,
  wallLevel: number,
  season?: Season | null,
  eventDefenseBonus = 0,
): NorthGateSiegeBattlePlan {
  const tier = siegeDifficultyTier(wave.wave)
  const playerBaseline = Math.max(60, Math.round(playerTroops))
  const minTotal = Math.ceil(playerBaseline * tier.ratioMin)
  const maxTotal = Math.floor(playerBaseline * tier.ratioMax)
  const targetTotal = Math.max(minTotal, Math.min(maxTotal, Math.round(playerBaseline * tier.ratioTarget)))

  const specs = squadSpecs(tier)
  const counts = allocateTroops(targetTotal, specs)
  const enemy: EnemyDraft[] = specs.map((spec, index) => ({
    type: spec.type,
    count: counts[index] ?? spec.min,
    x: spec.x,
    y: spec.y,
  }))
  const enemyTotal = enemy.reduce((acc, draft) => acc + draft.count, 0)
  const bossSpec = specs.find((spec) => spec.boss) ?? null
  const bossCell = bossSpec ? { x: bossSpec.x, y: bossSpec.y } : null
  const composition: SiegeCompositionEntry[] = specs.map((spec, index) => ({
    type: spec.type,
    label: spec.boss ? "秦軍主將" : SIEGE_UNIT_LABEL[spec.type],
    count: counts[index] ?? spec.min,
    isBoss: spec.boss,
  }))

  const wallLv = Math.max(1, Math.round(wallLevel))
  const stage: Stage = {
    id: `${NORTHGATE_STAGE_PREFIX}${wave.wave}`,
    name: `北門烽火·第${wave.wave}波 ${wave.name}`,
    level: Math.max(1, wave.wave * 3),
    note: tier.note,
    enemy,
    briefing: [
      "北門烽火再起，秦軍鼓角相聞。",
      `我軍可戰之兵約 ${playerBaseline}，敵勢${tier.tier === 1 ? "初顯" : tier.tier === 2 ? "漸盛" : "滔天"}，依城牆箭塔據守，勿令敵軍貼門。`,
    ],
  }

  const seasonBonus = isSeason(season) ? getSeasonModifiers(season).siegeDefenseBonus : 0
  const eventBonus = Number.isFinite(eventDefenseBonus) ? Math.max(0, eventDefenseBonus) : 0
  const allyDamageReduce = Math.min(SIEGE_WALL_REDUCE_CAP, seasonBonus + eventBonus)
  return {
    stage,
    wave,
    tier,
    playerBaseline,
    enemyTotal,
    ratio: enemyTotal / playerBaseline,
    bossCell,
    bgm: tier.bgm,
    wallLevel: wallLv,
    wallMaxHp: siegeWallDurability(wallLv, season, eventBonus),
    allyDamageReduce,
    towerDamage: arrowTowerVolleyDamage(wallLv),
    arrowZoneMaxX: ARROW_TOWER_MAX_X,
    breachMaxX: WALL_BREACH_MAX_X,
    composition,
  }
}
