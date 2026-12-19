/**
 * WP-21B 掉寶引擎：關卡分級掉落＋20 場保底。
 *
 * 純函數（種子 PRNG，唔讀時鐘）→ 測試可以蒙地卡羅驗比例；
 * 存檔改動全部走 `ensureLoot()` / `wearGear()` / `salvageUnequipped()` 回傳新 state，不就地改。
 */
import { GEARS, GEAR_SLOTS, gearOf, salvageOf, type GearSlot, type GearTier, type GearDef } from "../config/equipment30.ts"
import type { GearRow, LootBag, LootItem, RosterState } from "../general/types.ts"

/** 五階基準權重（按當前可用池歸一化）。 */
export const TIER_WEIGHTS: Record<GearTier, number> = {
  white: 0.55,
  green: 0.28,
  red: 0.12,
  gold: 0.042,
  darkgold: 0.008,
}

export const TIER_ORDER: readonly GearTier[] = ["white", "green", "red", "gold", "darkgold"]

/** 一般敵軍掉率；Boss 必掉。 */
export const GENERAL_DROP_CHANCE = 0.65
export const BOSS_DROP_CHANCE = 1

/** 20 場保底門檻。 */
export const PITY_THRESHOLD = 20

/** 可掉落「金以上」的階。 */
const HIGH_TIERS: readonly GearTier[] = ["gold", "darkgold"]

export const EMPTY_LOOT: LootBag = { items: [], pity: 0, counter: 0, seq: 0 }

export function emptyGearRow(): GearRow {
  return { weapon: null, armor: null, book: null, mount: null }
}

type WornUidMap = Record<string, Partial<Record<GearSlot, string>>>
type LootBagWithUids = LootBag & { wornUids?: WornUidMap }

function cloneWornUids(loot: LootBag | undefined): WornUidMap {
  const raw = (loot as LootBagWithUids | undefined)?.wornUids
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const out: WornUidMap = {}
  for (const [generalId, row] of Object.entries(raw)) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue
    const clean: Partial<Record<GearSlot, string>> = {}
    for (const slot of GEAR_SLOTS) {
      const uid = row[slot]
      if (typeof uid === "string" && uid.length > 0) clean[slot] = uid
    }
    if (Object.keys(clean).length > 0) out[generalId] = clean
  }
  return out
}

function attachWornUids(loot: LootBag, wornUids: WornUidMap): LootBag {
  const clean: WornUidMap = {}
  for (const [generalId, row] of Object.entries(wornUids)) {
    const slots: Partial<Record<GearSlot, string>> = {}
    for (const slot of GEAR_SLOTS) {
      const uid = row?.[slot]
      if (typeof uid === "string" && uid.length > 0) slots[slot] = uid
    }
    if (Object.keys(slots).length > 0) clean[generalId] = slots
  }
  const base: LootBag = { items: loot.items, pity: loot.pity, counter: loot.counter, seq: loot.seq }
  return Object.keys(clean).length > 0 ? ({ ...base, wornUids: clean } as LootBagWithUids) : base
}

function wornUidSet(loot: LootBag | undefined): Set<string> {
  const set = new Set<string>()
  for (const row of Object.values(cloneWornUids(loot))) {
    for (const slot of GEAR_SLOTS) {
      const uid = row[slot]
      if (uid) set.add(uid)
    }
  }
  return set
}

/** 舊存檔／缺欄一律補齊（schema 版本不變，純向前兼容）。 */
export function ensureLoot(state: RosterState): RosterState {
  const raw = state.loot
  const items: LootItem[] = Array.isArray(raw?.items)
    ? raw!.items
        .filter((item) => typeof item?.uid === "string" && gearOf(item?.eid) !== null)
        .map((item) => ({ uid: item.uid, eid: item.eid }))
    : []
  const loot: LootBag = {
    items,
    pity: Math.max(0, Math.min(PITY_THRESHOLD, Math.floor(raw?.pity ?? 0))),
    counter: Math.max(0, Math.floor(raw?.counter ?? 0)),
    seq: Math.max(items.length, 0) + Math.max(0, Math.floor(raw?.seq ?? 0)),
  }
  const gear: Record<string, GearRow> = {}
  for (const general of state.generals) {
    const row = state.gear?.[general.id]
    gear[general.id] = {
      weapon: gearOf(row?.weapon)?.slot === "weapon" ? row!.weapon! : null,
      armor: gearOf(row?.armor)?.slot === "armor" ? row!.armor! : null,
      book: gearOf(row?.book)?.slot === "book" ? row!.book! : null,
      mount: gearOf(row?.mount)?.slot === "mount" ? row!.mount! : null,
    }
  }
  const rawWorn = cloneWornUids(raw)
  const validWorn: WornUidMap = {}
  for (const [generalId, row] of Object.entries(gear)) {
    const src = rawWorn[generalId]
    if (!src) continue
    const kept: Partial<Record<GearSlot, string>> = {}
    for (const slot of GEAR_SLOTS) {
      if (row[slot] && src[slot]) kept[slot] = src[slot]
    }
    if (Object.keys(kept).length > 0) validWorn[generalId] = kept
  }
  return { ...state, loot: attachWornUids(loot, validWorn), gear }
}

export function lootOf(state: RosterState): LootBag {
  return state.loot ?? EMPTY_LOOT
}

export function gearRowOf(state: RosterState, generalId: string): GearRow {
  return state.gear?.[generalId] ?? emptyGearRow()
}

// —— 種子 PRNG（mulberry32），保證同種子同結果 ——

export function seedOf(...parts: (string | number)[]): number {
  let hash = 0x811c9dc5
  for (const part of parts) {
    const text = String(part)
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index)
      hash = Math.imul(hash, 0x01000193) >>> 0
    }
  }
  return hash >>> 0
}

export function mulberry32(seed: number): () => number {
  let value = seed >>> 0
  return () => {
    value = (value + 0x6d2b79f5) >>> 0
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// —— 掉落池 ——

/** 該關（或該古塔層）能出的一切裝備。 */
/**
 * WP-27A：S6–S10 未有逐件 stages 標註，改按「關卡階梯上限」開放全池；
 * S8（閼與）起解鎖暗金。既有十關以外的 stageId 仍走逐件標註。
 */
export const STAGE_TIER_CAP: Readonly<Record<string, GearTier>> = {
  s_linzi: "red",
  s_chuishui: "gold",
  s_queu: "darkgold",
  s_julu: "darkgold",
  s_moshou: "darkgold",
}

export function poolFor(stageId: string, towerFloor = 0): GearDef[] {
  if (towerFloor > 0) {
    return GEARS.filter((gear) => gear.towerFrom > 0 && towerFloor >= gear.towerFrom)
  }
  const cap = STAGE_TIER_CAP[stageId]
  if (cap) {
    const capIndex = TIER_ORDER.indexOf(cap)
    return GEARS.filter((gear) => TIER_ORDER.indexOf(gear.tier) <= capIndex)
  }
  return GEARS.filter((gear) => gear.stages.includes(stageId))
}

/** 池內實際有貨的階（按權重歸一化用）。 */
export function tiersInPool(pool: readonly GearDef[]): GearTier[] {
  return TIER_ORDER.filter((tier) => pool.some((gear) => gear.tier === tier))
}

/** 純權重抽階（蒙地卡羅驗比例用；不在池的階權重歸零後再歸一化）。 */
export function pickTier(rand: () => number, available: readonly GearTier[]): GearTier {
  const total = available.reduce((sum, tier) => sum + TIER_WEIGHTS[tier], 0)
  if (total <= 0) return available[available.length - 1] ?? "white"
  let roll = rand() * total
  for (const tier of available) {
    roll -= TIER_WEIGHTS[tier]
    if (roll <= 0) return tier
  }
  return available[available.length - 1]
}

/** 保底用：池內最高的「金以上」；若低關未解鎖金階，退回池內最高可用階。 */
export function pityTierPool(pool: readonly GearDef[]): GearTier[] {
  const available = tiersInPool(pool)
  const high = available.filter((tier) => HIGH_TIERS.includes(tier))
  if (high.length > 0) return high
  const top = available[available.length - 1]
  return top ? [top] : []
}

/** 由池中按階抽一件（該階無貨則退回整池）。 */
export function pickGear(pool: readonly GearDef[], tier: GearTier, rand: () => number): GearDef | null {
  const bucket = pool.filter((gear) => gear.tier === tier)
  const source = bucket.length > 0 ? bucket : pool
  if (source.length === 0) return null
  return source[Math.floor(rand() * source.length)] ?? source[0]
}

// —— 一場的掉落結算 ——

export interface RollInput {
  /** 當前關卡 id（古塔戰傳 `tower` 時忽略）。 */
  stageId: string
  /** 該關有 Boss（有 beast 兵種）→ 額外必掉一件。 */
  boss: boolean
  /** 古塔層（0＝非古塔）。 */
  towerFloor?: number
  /** 保底與計數（來自現有 loot）。 */
  pity: number
  counter: number
  /** 種子（通常 seedOf(stageId, counter)）。 */
  seed: number
  /** 開發者掉率倍率（1–10）。 */
  dropRateMult?: number
}

export interface RollResult {
  /** 本場掉落的 eid 清單（已去重前先合併）。 */
  drops: string[]
  /** 結算後保底／計數。 */
  pity: number
  counter: number
  /** 本場是否觸發保底。 */
  pityTriggered: boolean
}

/** 結算一場：一般掉落（0.65×倍率）＋Boss 必掉＋20 場保底（金以上或該關最高階）。 */
export function rollStageDrops(input: RollInput): RollResult {
  const pool = poolFor(input.stageId, input.towerFloor ?? 0)
  const counter = input.counter + 1
  if (pool.length === 0) return { drops: [], pity: 0, counter, pityTriggered: false }

  const rand = mulberry32(input.seed || seedOf(input.stageId, counter))
  const mult = Math.max(1, Math.min(10, input.dropRateMult ?? 1))
  const chance = Math.min(1, (input.boss ? BOSS_DROP_CHANCE : GENERAL_DROP_CHANCE) * mult)
  const extra = input.boss ? Math.min(1, BOSS_DROP_CHANCE * mult) : 0

  const drops: string[] = []
  const available = tiersInPool(pool)
  const pushRoll = () => {
    const gear = pickGear(pool, pickTier(rand, available), rand)
    if (gear) drops.push(gear.eid)
  }

  if (rand() < chance) pushRoll()
  if (extra > 0 && rand() < extra) pushRoll()

  // 保底：本場為第 20 場（pity 已累到 19）→ 必出金以上（低關退最高階），並歸零。
  let pity = input.pity
  let pityTriggered = false
  if (pity + 1 >= PITY_THRESHOLD) {
    const tiers = pityTierPool(pool)
    const gear = tiers.length > 0 ? pickGear(pool, tiers[Math.floor(rand() * tiers.length)] ?? tiers[0], rand) : null
    if (gear) drops.push(gear.eid)
    pity = 0
    pityTriggered = true
  } else {
    const hitHigh = drops.some((eid) => HIGH_TIERS.includes(gearOf(eid)?.tier ?? "white"))
    pity = hitHigh ? 0 : pity + 1
  }

  return { drops, pity, counter, pityTriggered }
}

/** 把掉落併入行囊（uid 遞增，不重用）。 */
export function addDrops(loot: LootBag, drops: readonly string[]): LootBag {
  let seq = loot.seq
  const items = [...loot.items]
  for (const eid of drops) {
    if (!gearOf(eid)) continue
    seq += 1
    items.push({ uid: `${eid}#${seq}`, eid })
  }
  return attachWornUids({ ...loot, items, seq }, cloneWornUids(loot))
}

// —— 四格穿戴 ——

/** 穿戴：同部位自動換裝（舊件保留原 uid 回行囊，確保 forge/bless 不脫鉤），並從行囊扣一件。 */
export function wearGear(state: RosterState, generalId: string, eid: string): RosterState {
  const gear = gearOf(eid)
  const loot = lootOf(state)
  const index = loot.items.findIndex((item) => item.eid === eid)
  if (!gear || index < 0) return state
  if (!state.generals.some((row) => row.id === generalId)) return state

  const row = gearRowOf(state, generalId)
  if (row[gear.slot] === eid) return state

  const picked = loot.items[index]!
  const items = loot.items.filter((_, at) => at !== index)
  const wornUids = cloneWornUids(loot)
  const generalUids: Partial<Record<GearSlot, string>> = { ...(wornUids[generalId] ?? {}) }
  const replaced = row[gear.slot]
  let seq = loot.seq
  if (replaced) {
    const old = gearOf(replaced)
    if (old) {
      const savedUid = generalUids[gear.slot]
      if (savedUid) {
        items.push({ uid: savedUid, eid: old.eid })
      } else {
        seq += 1
        items.push({ uid: `${old.eid}#${seq}`, eid: old.eid })
      }
    }
  }
  generalUids[gear.slot] = picked.uid
  wornUids[generalId] = generalUids
  return {
    ...state,
    loot: attachWornUids({ ...loot, items, seq }, wornUids),
    gear: { ...(state.gear ?? {}), [generalId]: { ...row, [gear.slot]: eid } },
  }
}

/** 卸下：保留原 uid 回行囊（確保 forge[uid]/bless[uid] 繼續關聯）。 */
export function takeOffGear(state: RosterState, generalId: string, slot: GearSlot): RosterState {
  const row = gearRowOf(state, generalId)
  const eid = row[slot]
  if (!eid) return state
  const loot = lootOf(state)
  const wornUids = cloneWornUids(loot)
  const generalUids: Partial<Record<GearSlot, string>> = { ...(wornUids[generalId] ?? {}) }
  const savedUid = generalUids[slot]
  delete generalUids[slot]
  if (Object.keys(generalUids).length > 0) wornUids[generalId] = generalUids
  else delete wornUids[generalId]
  const seq = savedUid ? loot.seq : loot.seq + 1
  const returnUid = savedUid ?? `${eid}#${seq}`
  return {
    ...state,
    loot: attachWornUids({ ...loot, items: [...loot.items, { uid: returnUid, eid }], seq }, wornUids),
    gear: { ...(state.gear ?? {}), [generalId]: { ...row, [slot]: null } },
  }
}

/**
 * 一鍵分解未穿戴的低階裝：只分解行囊內、且 uid 不在任何武將穿戴槽的裝備。
 * 若另有同款 eid 副本在行囊中（未穿戴），可正常分解而不影響已穿戴件。
 */
export function salvageUnequipped(
  state: RosterState,
  tiers: readonly GearTier[] = ["white", "green"],
): { state: RosterState; coin: number; iron: number; shard: number; count: number } {
  const loot = lootOf(state)
  const wornUids = wornUidSet(loot)
  let coin = 0
  let iron = 0
  let shard = 0
  let count = 0
  const kept: LootItem[] = []
  for (const item of loot.items) {
    const gear = gearOf(item.eid)
    if (!gear || !tiers.includes(gear.tier) || wornUids.has(item.uid)) {
      kept.push(item)
      continue
    }
    const salvage = salvageOf(item.eid)
    coin += salvage.coin
    iron += salvage.iron
    shard += salvage.shard
    count += 1
  }
  return { state: { ...state, loot: attachWornUids({ ...loot, items: kept }, cloneWornUids(loot)) }, coin, iron, shard, count }
}

// —— 六維加成 ——

/** 四格六維合計（供 stats2009 疊加）。 */
export function gearBonusOf(state: RosterState, generalId: string): { atk: number; def: number; int: number; spi: number; spd: number; cmd: number } {
  const row = gearRowOf(state, generalId)
  const sum = { atk: 0, def: 0, int: 0, spi: 0, spd: 0, cmd: 0 }
  for (const slot of GEAR_SLOTS) {
    const gear = gearOf(row[slot])
    if (!gear) continue
    for (const [key, value] of Object.entries(gear.bonus)) sum[key as keyof typeof sum] += value ?? 0
  }
  return sum
}

/** 保底進度顯示 `X / 20`。 */
export function pityLabel(pity: number): string {
  return `${Math.min(PITY_THRESHOLD, Math.max(0, pity))} / ${PITY_THRESHOLD}`
}

/** 開發者掉率倍率：`?dev=1&dropRateMult=5` 或 localStorage mg_dev_overrides_v1。 */
export function dropRateMultOf(): number {
  let value = 1
  try {
    if (typeof window !== "undefined") {
      const query = new URLSearchParams(window.location.search)
      const fromQuery = Number(query.get("dropRateMult") ?? NaN)
      if (Number.isFinite(fromQuery)) value = fromQuery
      else {
        const raw = window.localStorage.getItem("mg_dev_overrides_v1")
        const parsed = raw ? (JSON.parse(raw) as { dropRateMult?: number }) : null
        if (parsed?.dropRateMult !== undefined) value = parsed.dropRateMult
      }
    }
  } catch {
    value = 1
  }
  return Math.max(1, Math.min(10, Math.round(value * 100) / 100))
}

/**
 * WP-39D：《武將裝備》面板單件分解——只分解行囊內、未被任何武將穿戴的同款。
 * 回傳回收量，由呼叫方入帳；失敗回 ok=false（不扣任何東西）。
 */
export function salvageItem(
  state: RosterState,
  uid: string,
): { state: RosterState; ok: boolean; coin: number; iron: number; shard: number; reason?: "no-item" | "equipped" } {
  const loot = lootOf(state)
  const item = loot.items.find((row) => row.uid === uid)
  if (!item) return { state, ok: false, coin: 0, iron: 0, shard: 0, reason: "no-item" }
  if (wornUidSet(loot).has(uid)) {
    return { state, ok: false, coin: 0, iron: 0, shard: 0, reason: "equipped" }
  }
  const back = salvageOf(item.eid)
  return {
    state: {
      ...state,
      loot: attachWornUids({ ...loot, items: loot.items.filter((row) => row.uid !== uid) }, cloneWornUids(loot)),
    },
    ok: true,
    coin: back.coin,
    iron: back.iron,
    shard: back.shard,
  }
}
