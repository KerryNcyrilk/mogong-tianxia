import type { GeneralConfig, GeneralRecord, GeneralStats, RosterState, SkillDef } from "./types.ts"
import { ensureLoot, emptyGearRow, gearBonusOf } from "../engine/lootTable.ts"
import { commandCapByUnit, general2009Of, schoolTotalCap, stats2009 } from "../config/generals2009.ts"
import { getSkillUnlockLevel } from "../config/skillUnlock.ts"
import { makeGeneral75, tavern75PoolIds } from "./tavern75.ts"
import { ensureInventory } from "./treasury.ts"
import { calcExpeditionSpiritCost, type Season } from "../config/seasons.ts"
import { emptyCityEventState, normalizeCityEventState } from "../config/cityEvents20.ts"
import { emptyNorthGateDefense, normalizeNorthGateDefense } from "../config/northGateDefense.ts"
import { TUTORIAL_LAST_STEP } from "../config/tutorial.ts"


const SAVE_KEY = "mogong.general.v1"
const SAVE_VERSION = 1

export const EMPTY_SLOT = { generalId: null, unit: null, count: 0 } as const

/** Item 39（方案 A1）：入門白將「玄甲親衛長」ID 與請纓入陣喜報。 */
export const STARTER_GENERAL_ID = "g75_75" as const
export const STARTER_GENERAL_NOTICE = "玄甲親衛長請纓入陣，願率守軍衛護墨城！"

/**
 * 方案 A1：發放入門白將「玄甲親衛長（g75_75）」（嚴格冪等）。
 * 僅在 `roster.generals.length === 0` 時寫入 `g75_75`、設為 `activeId`、
 * 補齊 `gear["g75_75"]`，並自今日酒館候選移除同 id；已有武將則原樣返回。
 */
export function grantStarterGeneral(
  roster: RosterState,
  now = Date.now(),
): { roster: RosterState; granted: boolean } {
  if (roster.generals.length > 0) return { roster, granted: false }
  const starter = makeGeneral75(STARTER_GENERAL_ID, now)
  if (!starter) return { roster, granted: false }
  const nextRoster: RosterState = {
    ...roster,
    generals: [starter],
    activeId: starter.id,
    gear: {
      ...(roster.gear ?? {}),
      [starter.id]: roster.gear?.[starter.id] ?? emptyGearRow(),
    },
    tavern: {
      ...roster.tavern,
      offers: (roster.tavern?.offers ?? []).filter((id) => id !== starter.id),
    },
  }
  return { roster: nextRoster, granted: true }
}

/** WP-20b：點兵校場開局站位 12×8。 */
export const GRID_COLS = 12
export const GRID_ROWS = 8
export const GRID_CELLS = GRID_COLS * GRID_ROWS

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function seedOf(text: string): number {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = (hash * 16777619) % 4294967296
  }
  return hash
}

export function dayKey(now = Date.now()): string {
  const date = new Date(now)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, "0")
  const day = String(date.getUTCDate()).padStart(2, "0")
  return `${year}${month}${day}`
}

/** 統一酒館日期格式為 YYYYMMDD，相容舊存檔的 YYYY-MM-DD。 */
export function normalizeTavernDay(day: string | null | undefined): string {
  if (!day) return ""
  const trimmed = day.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  return match ? `${match[1]}${match[2]}${match[3]}` : trimmed
}

export function expToNext(level: number, config: GeneralConfig): number {
  return Math.round(config.level.expBase * Math.pow(config.level.expGrow, Math.max(0, level - 1)))
}

export function expPct(record: GeneralRecord, config: GeneralConfig): number {
  if (record.level >= config.level.max) return 100
  return Math.min(100, Math.floor((record.exp / expToNext(record.level, config)) * 100))
}

export function skillOf(id: string, config: GeneralConfig): SkillDef | null {
  return config.skills.find((item) => item.id === id) ?? null
}

function archetypeOf(record: GeneralRecord, config: GeneralConfig) {
  return config.archetypes.find((item) => item.id === record.archetype) ?? config.archetypes[0]
}

/** 屬性＝原型基礎 + (等級-1)×每級成長 + 裝備加成；帶兵上限＝(基礎 + 統率×係數)×兵法加成。 */
export function statsOf(record: GeneralRecord, config: GeneralConfig, drillLevel = 1): GeneralStats {
  const archetype = archetypeOf(record, config)
  const grow = config.level.perLevel
  let atk = (archetype?.atk ?? 0) + grow.atk * (record.level - 1)
  let def = (archetype?.def ?? 0) + grow.def * (record.level - 1)
  let lead = (archetype?.lead ?? 0) + grow.lead * (record.level - 1)
  for (const slot of config.equipment.slots) {
    const itemId = record.equip[slot]
    const item = config.equipment.items.find((entry) => entry.id === itemId)
    if (!item) continue
    atk += item.atk
    def += item.def
    lead += item.lead
  }
  let defPct = 0
  for (const skillId of record.skills) {
    const skill = skillOf(skillId, config)
    if (!skill) continue
    defPct += skill.defPct ?? 0
  }
  def = Math.round(def * (1 + defPct))
  return {
    atk,
    def,
    lead,
    // WP-60B：帶兵上限一律走校場新曲線（舊 統×16 倍率會令開局統 16 顯示 4,480）。
    troopCap: schoolTotalCap(stats2009(record, config).cmd, drillLevel),
  }
}

export function makeGeneral(id: string, config: GeneralConfig, now = Date.now()): GeneralRecord | null {
  const entry = config.pool.find((item) => item.id === id)
  // WP-27C：紅線 pool 冇嘅 id 先查 75 名冊（g75_*），名冊武將自帶五檔成長倍率。
  if (!entry) return makeGeneral75(id, now)
  return {
    id: entry.id,
    name: entry.name,
    archetype: entry.archetype,
    level: 1,
    exp: 0,
    equip: { weapon: null, armor: null, horse: null },
    skills: [...entry.skills],
    recruitedAt: now,
  }
}

export function createRoster(config: GeneralConfig, now = Date.now()): RosterState {
  const troops: Record<string, number> = {}
  for (const row of config.troops) troops[row.id] = row.start
  const starter = makeGeneral(config.pool[0]?.id ?? "g_mozi", config, now)
  return {
    schema: SAVE_VERSION,
    generals: starter ? [starter] : [],
    activeId: starter?.id ?? null,
    tavern: { day: dayKey(now), offers: [] },
    troops,
    formation: Array.from({ length: config.formation.slots }, () => ({ ...EMPTY_SLOT })),
    clock: now,
    spirit: {},
    training: {},
    trainPlan: {},
    grid: Array.from({ length: GRID_CELLS }, () => null),
    // WP-21B：開局行囊空、保底 0、四格全空。
    loot: { items: [], pity: 0, counter: 0, seq: 0 },
    gear: starter ? { [starter.id]: emptyGearRow() } : {},
    // WP-27C：首通關卡紀錄（首通聲望只領一次）。
    clearedStages: [],
    // WP-28A：科技／強化／祝福／碎片——開局全空。
    tech: {},
    forge: {},
    bless: {},
    shards: 0,
    // WP-36A：寶庫開局空（七款道具皆靠獎勵產出）。
    inventory: {},
    claims: {},
    claimedQuests: [],
    // WP-48A：奇遇狀態預設值。
    cityEventState: emptyCityEventState(),
    // WP-49A：北門駐防與墨守勳章預設值。
    northGateDefense: emptyNorthGateDefense(0),
    defenseMedal: 0,
  }
}

/** 升級曲線：可連續升多級，滿級封頂不再收經驗。 */
export function gainExp(state: RosterState, id: string, amount: number, config: GeneralConfig): { state: RosterState; levels: number } {
  const next = clone(state)
  const record = next.generals.find((item) => item.id === id)
  if (!record || amount <= 0) return { state, levels: 0 }
  let levels = 0
  let rest = amount
  record.exp += rest
  while (record.level < config.level.max && record.exp >= expToNext(record.level, config)) {
    record.exp -= expToNext(record.level, config)
    record.level += 1
    levels += 1
  }
  if (record.level >= config.level.max) record.exp = 0
  return { state: next, levels }
}

export function equip(
  state: RosterState,
  id: string,
  itemId: string,
  config: GeneralConfig,
): { state: RosterState; ok: boolean; reason?: string } {
  const item = config.equipment.items.find((entry) => entry.id === itemId)
  if (!item) return { state, ok: false, reason: "unknown-item" }
  const next = clone(state)
  const record = next.generals.find((entry) => entry.id === id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  record.equip[item.slot] = item.id
  return { state: next, ok: true }
}

export function unequip(state: RosterState, id: string, slot: "weapon" | "armor" | "horse"): RosterState {
  const next = clone(state)
  const record = next.generals.find((entry) => entry.id === id)
  if (record) record.equip[slot] = null
  return next
}

/**
 * 酒館：每日固定三名候選（同日重算結果一致），已招募者不再出現。
 * WP-27C：`tavernLevel` 決定 75 名冊解鎖檔次（白 Lv.1／次紅 Lv.2／紅 Lv.3／金 Lv.5／暗金 Lv.10），
 * 名冊候選優先入池，紅線 4 原型池補位；同名（開局墨翟 vs 名冊 g75_01）一律剔除。
 */
export function refreshTavern(state: RosterState, config: GeneralConfig, now = Date.now(), tavernLevel = 0): RosterState {
  const day = dayKey(now)
  const next = clone(state)
  if (normalizeTavernDay(next.tavern.day) === day && next.tavern.offers.length === config.tavern.slots) return next
  const taken = new Set(next.generals.map((item) => item.id))
  const takenNames = new Set(next.generals.map((item) => item.name))
  // Item 39：移走開局暗金墨翟（g_mozi）後，舊紅線池中的 g_mozi 不應在低級酒館出現；真正暗金墨翟由名冊 g75_01 於酒館 Lv.10 登場。
  const legacy = config.pool
    .filter((item) => item.id !== "g_mozi" && !taken.has(item.id) && !takenNames.has(item.name))
    .map((item) => item.id)
  const named = tavern75PoolIds(next, tavernLevel)
  const pool: string[] = [...named, ...legacy]
  // seedOf 走位運算可能回負數 → 只把負值翻正；正值原樣保留（沿用舊日候選序列，老玩家唔會忽然換人）。
  // 名冊未解鎖（tavernLevel 0）時沿用舊種子格式，保證舊檔／舊測試候選序列不變。
  const seedText = named.length > 0 ? `${day}:${pool.length}:${tavernLevel}` : `${day}:${pool.length}`
  const rawSeed = seedOf(seedText)
  const seed = rawSeed < 0 ? -rawSeed : rawSeed
  const offers: string[] = []
  let cursor = seed
  while (offers.length < config.tavern.slots && pool.length > 0) {
    cursor = (cursor * 1103515245 + 12345) % 2147483648
    const pick = pool[Math.floor((cursor / 2147483648) * pool.length)]
    if (!pick) break
    if (offers.includes(pick)) {
      cursor += 1
      continue
    }
    offers.push(pick)
  }
  // WP-35A：只換候選，保留免費冷卻／付費次數／保底計數。
  next.tavern = { ...next.tavern, day, offers }
  return next
}

export function recruit(
  state: RosterState,
  config: GeneralConfig,
  offerId: string,
  wallet: { coin: number; jade: number },
  now = Date.now(),
): { state: RosterState; ok: boolean; reason?: string; cost?: { coin: number; jade: number } } {
  if (!state.tavern.offers.includes(offerId)) return { state, ok: false, reason: "no-offer" }
  if (state.generals.some((item) => item.id === offerId)) return { state, ok: false, reason: "already-recruited" }
  const cost = config.tavern.cost
  if (wallet.coin < cost.coin || wallet.jade < cost.jade) return { state, ok: false, reason: "not-enough-resource" }
  const record = makeGeneral(offerId, config, now)
  if (!record) return { state, ok: false, reason: "no-offer" }
  const next = clone(state)
  next.generals.push(record)
  next.tavern.offers = next.tavern.offers.filter((item) => item !== offerId)
  return { state: next, ok: true, cost }
}

export function setActive(state: RosterState, id: string): { state: RosterState; ok: boolean; reason?: string } {
  if (!state.generals.some((item) => item.id === id)) return { state, ok: false, reason: "unknown-general" }
  if (state.northGateDefense?.garrisonGeneralId === id) return { state, ok: false, reason: "garrisoned" }
  if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march" }
  if (state.training?.[id]) return { state, ok: false, reason: "in-training" }
  const next = clone(state)
  next.activeId = id
  return { state: next, ok: true }
}

/** 點兵校場編隊：每格一名武將＋一兵種＋兵數；兵數受帶兵上限與兵池限制，離隊即回池。 */
export function setFormation(
  state: RosterState,
  config: GeneralConfig,
  slotIndex: number,
  id: string | null,
  unit: string | null,
  count: number,
): { state: RosterState; ok: boolean; reason?: string } {
  const slot = state.formation[slotIndex]
  if (!slot) return { state, ok: false, reason: "no-slot" }
  const next = clone(state)
  const target = next.formation[slotIndex]
  if (!target) return { state, ok: false, reason: "no-slot" }
  if (id !== null) {
    if (state.northGateDefense?.garrisonGeneralId === id) return { state, ok: false, reason: "garrisoned" }
    if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march" }
    if (state.training?.[id]) return { state, ok: false, reason: "in-training" }
  }
  if (slot.generalId) next.troops[slot.unit ?? ""] = (next.troops[slot.unit ?? ""] ?? 0) + slot.count
  target.generalId = null
  target.unit = null
  target.count = 0
  if (id === null) return { state: next, ok: true }
  const record = next.generals.find((item) => item.id === id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  if (!config.troops.some((row) => row.id === unit)) return { state, ok: false, reason: "unknown-unit" }
  if (next.formation.some((entry, index) => index !== slotIndex && entry?.generalId === id)) {
    return { state, ok: false, reason: "general-busy" }
  }
  // WP-20c：編隊上限同點兵校場調兵同一真相——逐兵種統帥 ×16 換算。
  const cap = Math.min(commandCapByUnit(stats2009(record, config).cmd)[unit ?? ""] ?? 0, next.troops[unit ?? ""] ?? 0)
  const wanted = Math.floor(count)
  if (wanted < config.formation.minCount || wanted > cap) return { state, ok: false, reason: "bad-count" }
  next.troops[unit ?? ""] = (next.troops[unit ?? ""] ?? 0) - wanted
  target.generalId = id
  target.unit = unit
  target.count = wanted
  return { state: next, ok: true }
}

export function troopRows(state: RosterState, config: GeneralConfig): { name: string; count: number }[] {
  return config.troops.map((row) => ({ name: row.name, count: Math.floor(state.troops[row.id] ?? 0) }))
}

export function formationSummary(state: RosterState, config: GeneralConfig): string[] {
  return state.formation.map((slot, index) => {
    if (!slot?.generalId) return `第 ${index + 1} 格空`
    const record = state.generals.find((item) => item.id === slot.generalId)
    const unit = config.troops.find((row) => row.id === slot.unit)
    return `第 ${index + 1} 格 ${record?.name ?? slot.generalId} · ${unit?.name ?? "?"} ${slot.count}`
  })
}

/** 給 B2 戰棋用的武將物件（技能已轉成棋盤可用的主動／被動資料）。 */
/**
 * 給 12×8 戰場用的武將檔（WP-20c）：2009 六維＋品階＋系別＋精神力（讀 `state.spirit`）＋雙系技能。
 * 主動技能帶 mp／effect／range／cooldown，交由棋盤做真實結算；被動一併列出供 UI 顯示。
 */
export function battleGeneral(
  state: RosterState,
  id: string,
  config: GeneralConfig,
  skillIds?: string[],
  season?: Season | null,
): BattleGeneral | null {
  const record = state.generals.find((item) => item.id === id)
  if (!record) return null
  // WP-21B：四格裝備加成匯入戰場六維（與點兵校場同一口徑）。
  const six = general2009Of(record, config, gearBonusOf(state, record.id))
  void skillIds
  const spiritMax = six.spiritMax
  const rawSpirit = state.spirit?.[record.id]
  const spirit = rawSpirit === undefined || rawSpirit === null ? spiritMax : Math.max(0, Math.min(spiritMax, Math.round(rawSpirit)))
  const skills = six.skills.map((skill) => ({
    id: skill.id,
    name: skill.name,
    kind: skill.kind,
    mp: calcExpeditionSpiritCost(skill.mp, season),
    effect: skill.effect,
    range: skill.range ?? 1,
    cooldown: skill.cooldown ?? 1,
    power: skill.effect ? 1 : 1,
    desc: skill.desc,
    // 技能解鎖階梯：全部技能保留在陣列（戰鬥列要顯示鎖定格），只附門檻唔預先剔除。
    unlockLevel: getSkillUnlockLevel(skill.id),
  }))
  return {
    id: record.id,
    name: record.name,
    atk: six.atk,
    def: six.def,
    int: six.int,
    spi: six.spi,
    spd: six.spd,
    cmd: six.cmd,
    sys: six.system,
    tier: six.tier.id,
    tierLabel: six.tier.label,
    tierColor: six.tier.color,
    level: six.level,
    spirit,
    spiritMax,
    skills,
  }
}

export interface BattleGeneral {
  id: string
  name: string
  atk: number
  def: number
  int: number
  spi: number
  spd: number
  cmd: number
  sys: "brawler" | "strategist"
  tier: string
  tierLabel: string
  tierColor: string
  level: number
  spirit: number
  spiritMax: number
  skills: {
    id: string
    name: string
    kind: "active" | "passive"
    mp: number
    effect?: string
    range: number
    cooldown: number
    power: number
    desc: string
    /** 主將等級解鎖門檻。 */
    unlockLevel: number
  }[]
}

export function serialize(state: RosterState): string {
  return JSON.stringify({ version: SAVE_VERSION, state })
}

type Unknown = Record<string, unknown>

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null
}

function asRecord(value: unknown): Unknown | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Unknown) : null
}

function sanitizeNumberRecord(
  raw: unknown,
  opts?: { floor?: boolean; positiveOnly?: boolean },
): Record<string, number> {
  const row = asRecord(raw)
  if (!row) return {}
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(row)) {
    if (typeof value !== "number" || !Number.isFinite(value)) continue
    const clean = Math.max(0, opts?.floor ? Math.floor(value) : value)
    if (opts?.positiveOnly && clean <= 0) continue
    out[key] = clean
  }
  return out
}

/**
 * 新手引導存檔正規化：缺欄（舊存檔）一律補成「已完成」，有欄則逐項洗成安全值。
 * 舊存檔只會多一個 `tutorial` 欄，既有資源／兵力／建築一個都唔會被截斷。
 */
function normalizeTutorial(raw: unknown): RosterState["tutorial"] {
  const row = asRecord(raw)
  if (!row) return { step: TUTORIAL_LAST_STEP, completed: true, skipped: false, claimedSteps: [] }
  const stepRaw = Math.round(asNumber(row.step, TUTORIAL_LAST_STEP))
  // WP-85：步數上限由引導定義檔提供，十步化之後唔再硬編碼。
  const step = Math.min(TUTORIAL_LAST_STEP, Math.max(1, stepRaw)) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
  const claimed = Array.isArray(row.claimedSteps)
    ? (row.claimedSteps as unknown[])
      .map((item) => Math.round(asNumber(item, 0)))
      .filter((item) => item >= 1 && item <= TUTORIAL_LAST_STEP)
    : []
  const guided = Array.isArray(row.guidedBuildings)
    ? (row.guidedBuildings as unknown[]).filter((item): item is string => typeof item === "string" && item.length > 0)
    : []
  // WP-66：已按「明白」的步驟也要留住，否則重載後卡又彈回同一段話。
  const acked = Array.isArray(row.ackSteps)
    ? (row.ackSteps as unknown[])
      .map((item) => Math.round(asNumber(item, 0)))
      .filter((item) => item >= 1 && item <= TUTORIAL_LAST_STEP)
    : []
  const unlockedUnits = Array.isArray(row.unlockedUnits)
    ? (row.unlockedUnits as unknown[]).filter((item): item is string => typeof item === "string" && item.length > 0)
    : []
  const base = {
    step,
    completed: row.completed === true,
    skipped: row.skipped === true,
    claimedSteps: Array.from(new Set(claimed)).sort((a, b) => a - b),
    guidedBuildings: Array.from(new Set(guided)),
    ...(acked.length > 0 ? { ackSteps: Array.from(new Set(acked)).sort((a, b) => a - b) } : {}),
    ...(unlockedUnits.length > 0 ? { unlockedUnits: Array.from(new Set(unlockedUnits)) } : {}),
  }
  // 只在真的有 ack／unlockedUnits 記錄時才寫回，舊存檔與新局存檔形狀維持原樣。
  return base
}

/**
 * HOTFIX-FORMATION-EXPEDITION：舊存檔逐欄補齊。
 *
 * 舊版（WP-16／WP-19 期）缺 `grid`／`spirit`／`training`，`formation` 亦可能係 `[null, null, null]`；
 * 舊版直接 `...state` 覆蓋會令點兵校場 `.map(cell => cell.generalId)` 拋 TypeError（面板白屏 → 編唔到隊），
 * 而 version 不符時會整份丟棄（玩家武將一夜消失）。此處改為：
 * 1) 版本寬容：只要認得 shape 就遷移，唔再因 version 不同而 return null；
 * 2) 逐格 sanitize formation（null／缺欄 → 空格）；
 * 3) grid 補足 96 格、spirit／training 補成物件、generals 空則補回開局武將；
 * 4) troops 逐兵種補回起始值，唔會因為缺一個兵種而 NaN。
 */
export function deserialize(raw: string | null, config: GeneralConfig): RosterState | null {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  const envelope = asRecord(parsed)
  if (!envelope) return null
  const body = asRecord(envelope.state) ?? envelope
  const hasShape = Array.isArray(body.generals) || Array.isArray(body.formation) || asRecord(body.troops) !== null
  if (!hasShape) return null

  const merged = createRoster(config)
  // 新手引導：舊存檔缺 `tutorial` 欄 → 一律視為已完成，絕不清空或截斷既有資源／兵力／建築。
  const tutorial = normalizeTutorial(body.tutorial)

  // generals：逐筆驗 id／name；正式開局引導第 1–9 步允許 0 武將跨重載保存，
  // 其餘情況（已達第 10 步點兵入伍／已完成／已跳過／壞檔）若為空則自動補齊入門白將玄甲親衛長。
  const rawGenerals = Array.isArray(body.generals) ? body.generals : []
  const generals = rawGenerals
    .map((item) => {
      const row = asRecord(item)
      const id = asString(row?.id)
      if (!row || !id) return null
      return {
        ...(row as unknown as RosterState["generals"][number]),
        id,
        name: asString(row.name) ?? id,
        level: Math.max(1, Math.round(asNumber(row.level, 1))),
        exp: Math.max(0, asNumber(row.exp, 0)),
      }
    })
    .filter((row): row is RosterState["generals"][number] => row !== null)
  const isExplicitEmpty = Array.isArray(body.generals) && body.generals.length === 0
  const allowEmptyGenerals =
    isExplicitEmpty &&
    Boolean(tutorial && !tutorial.completed && !tutorial.skipped && tutorial.step < TUTORIAL_LAST_STEP)
  const fallbackStarter = makeGeneral75(STARTER_GENERAL_ID)
  const finalGenerals =
    generals.length > 0
      ? generals
      : allowEmptyGenerals
        ? []
        : fallbackStarter
          ? [fallbackStarter]
          : merged.generals

  // formation：逐格 sanitize（舊 null／缺欄 → 空格）
  // P0-CORE-LOOP：編隊格改為按（武將 × 兵種）動態擴充，不再截回 config 的 3 格；
  // 上限 = 武將數 × 七兵種，舊存檔照樣讀得返。
  const rawFormation = Array.isArray(body.formation) ? body.formation : []
  const maxSlots = Math.max(config.formation.slots, finalGenerals.length * config.troops.length)
  const slotCount = Math.min(maxSlots, Math.max(config.formation.slots, rawFormation.length))
  const formation = Array.from({ length: slotCount }, (_, index) => {
    const cell = asRecord(rawFormation[index])
    if (!cell) return { ...EMPTY_SLOT }
    const generalId = asString(cell.generalId)
    const unit = asString(cell.unit)
    const count = Math.max(0, Math.floor(asNumber(cell.count, 0)))
    const known = generalId && finalGenerals.some((row) => row.id === generalId) ? generalId : null
    const unitOk = unit && config.troops.some((row) => row.id === unit) ? unit : null
    return known && unitOk && count > 0 ? { generalId: known, unit: unitOk, count } : { ...EMPTY_SLOT }
  })

  // troops：逐兵種補起始值
  const rawTroops = asRecord(body.troops) ?? {}
  const troops: Record<string, number> = {}
  for (const row of config.troops) troops[row.id] = Math.max(0, Math.floor(asNumber(rawTroops[row.id], merged.troops[row.id] ?? 0)))

  // grid：補足 96 格，只保留真實存在的武將
  const rawGrid = Array.isArray(body.grid) ? body.grid : []
  const grid = Array.from({ length: GRID_CELLS }, (_, index) => {
    const id = asString(rawGrid[index])
    return id && finalGenerals.some((row) => row.id === id) ? id : null
  })

  // WP-32：陣勢偏好（舊存檔缺欄 → balance）。
  const prefRaw = asString(body.formationPref)
  const formationPref: RosterState["formationPref"] =
    prefRaw === "spear" || prefRaw === "guard" || prefRaw === "balance" ? prefRaw : "balance"

  const activeId = asString(body.activeId)
  const tavern = asRecord(body.tavern)

  const result: RosterState = {
    ...merged,
    schema: SAVE_VERSION,
    generals: finalGenerals,
    activeId: activeId && finalGenerals.some((row) => row.id === activeId) ? activeId : finalGenerals[0]?.id ?? null,
    tavern: {
      day: normalizeTavernDay(asString(tavern?.day)) || merged.tavern.day,
      offers: Array.isArray(tavern?.offers) ? (tavern?.offers as string[]).filter((item) => typeof item === "string") : merged.tavern.offers,
      // WP-35A：舊存檔無此三欄 → 0（即「可免費尋訪／未計過付費／未累計保底」）。
      nextFreeAt: Math.max(0, asNumber(tavern?.nextFreeAt, 0)),
      paid: Math.max(0, Math.floor(asNumber(tavern?.paid, 0))),
      pity: Math.max(0, Math.floor(asNumber(tavern?.pity, 0))),
    },
    troops,
    formation,
    formationPref,
    // 舊存檔可能帶 checkin。每日簽到入口已移除；缺欄、壞值或未知形狀一律容忍，不可拋錯。
    checkin: (() => {
      const raw = asRecord(body.checkin)
      const last = asString(raw?.last)
      const streakRaw = raw?.streak
      const streak = typeof streakRaw === "number" && Number.isFinite(streakRaw) && streakRaw > 0 ? Math.floor(streakRaw) : 0
      return last ? { last, streak } : merged.checkin ?? { last: "", streak: 0 }
    })(),
    grid,
    spirit: sanitizeNumberRecord(body.spirit, { floor: true }),
    training: sanitizeNumberRecord(body.training, { positiveOnly: true }),
    // WP-33：舊存檔無 trainPlan → 補空（結算時回退按實際時間）。
    trainPlan: sanitizeNumberRecord(body.trainPlan, { floor: true, positiveOnly: true }),
    clock: Math.max(0, asNumber(body.clock, merged.clock)),
    // WP-21B／WP-27C：舊存檔保留行囊與四格穿戴（`ensureLoot` 再逐件驗證），掉落唔會因遷移蒸發。
    loot: asRecord(body.loot) ? (body.loot as unknown as RosterState["loot"]) : undefined,
    gear: asRecord(body.gear) ? (body.gear as unknown as RosterState["gear"]) : undefined,
    // WP-27C：舊存檔無 clearedStages 欄 → 安全補空陣列；有就只留字串 id（非字串丟棄）。
    clearedStages: Array.isArray(body.clearedStages)
      ? (body.clearedStages as unknown[]).filter((item): item is string => typeof item === "string")
      : [...(merged.clearedStages ?? [])],
    // WP-28A：舊存檔無此四欄 → 補空，唔會清走已存嘅科技／強化。
    tech: sanitizeNumberRecord(body.tech, { floor: true }),
    forge: sanitizeNumberRecord(body.forge, { floor: true }),
    bless: sanitizeNumberRecord(body.bless, { floor: true }),
    shards: Math.max(0, Math.floor(asNumber(body.shards, merged.shards ?? 0))),
    ...(body.forgeFavor !== undefined
      ? { forgeFavor: Math.max(0, Math.floor(asNumber(body.forgeFavor, 0))) }
      : {}),
    claims: sanitizeNumberRecord(body.claims, { positiveOnly: true }),
    claimedQuests: Array.isArray(body.claimedQuests)
      ? (body.claimedQuests as unknown[]).filter((item): item is string => typeof item === "string")
      : [...(merged.claimedQuests ?? [])],
    siege: (() => {
      const rawSiege = asRecord(body.siege)
      if (!rawSiege) return merged.siege
      return {
        clearedWaves: Math.max(0, Math.floor(asNumber(rawSiege.clearedWaves, 0))),
        lastAt: Math.max(0, asNumber(rawSiege.lastAt, 0)),
      }
    })(),
    // WP-36A：舊存檔無寶庫欄 → 補空字典；精鐵碎片沿用 `shards`，唔會因遷移蒸發。
    inventory: asRecord(body.inventory) ? { ...(body.inventory as Record<string, number>) } : { ...(merged.inventory ?? {}) },
    // 新手引導：已在上方先行正規化。
    tutorial,
    // WP-48A：舊存檔缺 `cityEventState` 欄 → 安全補齊預設值，零白屏不損既有進度。
    cityEventState: normalizeCityEventState(body.cityEventState),
    // WP-49A：舊存檔缺 `northGateDefense` 欄 → 自動補齊空駐防與 0 勳章，零白屏。
    ...(() => {
      const validIds = new Set(finalGenerals.map((row) => row.id))
      const normalized = normalizeNorthGateDefense(
        body.northGateDefense,
        validIds,
        body.defenseMedal,
      )
      const rawBusy = asRecord(body.busyReasons)
      const busyReasons: Record<string, "world_march"> = {}
      if (rawBusy) {
        for (const [gid, reason] of Object.entries(rawBusy)) {
          if (reason === "world_march" && validIds.has(gid)) {
            busyReasons[gid] = "world_march"
          }
        }
      }
      // WP-63C：顯式出戰位（可含 null 空位）。舊存檔無此欄位時保持 undefined，沿用舊版名冊 fallback。
      const rawLineup = Array.isArray(body.lineup) ? (body.lineup as unknown[]) : null
      let lineup: (string | null)[] | undefined
      if (rawLineup) {
        const seen = new Set<string>()
        lineup = Array.from({ length: 4 }, (_, index) => {
          const id = asString(rawLineup[index])
          if (!id || !validIds.has(id)) return null
          if (id === normalized.garrisonGeneralId) return null
          if (busyReasons[id] === "world_march") return null
          if (seen.has(id)) return null
          seen.add(id)
          return id
        })
      }
      return {
        northGateDefense: normalized,
        defenseMedal: normalized.defenseMedals,
        ...(Object.keys(busyReasons).length > 0 ? { busyReasons } : {}),
        ...(lineup ? { lineup } : {}),
      }
    })(),
  }
  // WP-21B：舊存檔（無 loot／gear 欄）自動遷移補齊，schema 版本不變。
  return ensureInventory(ensureLoot(result))
}

export function save(state: RosterState, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(SAVE_KEY, serialize(state))
}

export function load(config: GeneralConfig, storage: Pick<Storage, "getItem"> = localStorage): RosterState | null {
  return deserialize(storage.getItem(SAVE_KEY), config)
}

export { SAVE_KEY, SAVE_VERSION }
