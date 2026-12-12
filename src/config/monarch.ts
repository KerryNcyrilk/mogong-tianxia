/**
 * WP-39C：開局立號——君主名號與頭像（1–8 字），只於首次無存檔時寫入。
 * 單獨存 `mogong.monarch.v1`，不污染 roster／internal 存檔版本。
 */

export interface Monarch {
  name: string
  avatarId: string
  system: string
}

export const MONARCH_KEY = "mogong.monarch.v1"
export const MONARCH_NAME_MAX = 8
export const DEFAULT_MONARCH: Monarch = { name: "墨翟", avatarId: "g75_01", system: "commander" }

/** 4–6 款寫實古風君主頭像：複用既有專屬立繪（非 Q 版）。 */
export const MONARCH_AVATARS: readonly Monarch[] = [
  { name: "墨翟", avatarId: "g75_01", system: "commander" },
  { name: "禽滑釐", avatarId: "g75_02", system: "commander" },
  { name: "公輸般", avatarId: "g75_03", system: "strategist" },
  { name: "田鳩", avatarId: "g75_04", system: "strategist" },
  { name: "腹䵍", avatarId: "g75_05", system: "commander" },
  { name: "相里勤", avatarId: "g75_06", system: "strategist" },
]

/** 主公加成（開局選角）：細加成，按 avatarId 生效；舊存檔 g75_04–06 無加成。 */
export interface MonarchBonus {
  title: string
  text: string
  buildSpeedMul: number
  woodCostMul: number
  wallDurabilityMul: number
  popCapacityMul: number
  recruitSpeedMul: number
  troopAttackMul: number
}
const NO_BONUS: MonarchBonus = { title: "", text: "", buildSpeedMul: 1, woodCostMul: 1, wallDurabilityMul: 1, popCapacityMul: 1, recruitSpeedMul: 1, troopAttackMul: 1 }
export const MONARCH_BONUSES: Readonly<Record<string, MonarchBonus>> = {
  g75_03: { ...NO_BONUS, title: "機關", text: "建造速度 +5% · 木材消耗 -3%", buildSpeedMul: 1.05, woodCostMul: 0.97 },
  g75_01: { ...NO_BONUS, title: "守城", text: "城牆耐久 +8% · 徵兵速度 +5%", wallDurabilityMul: 1.08, recruitSpeedMul: 1.05 },
  g75_02: { ...NO_BONUS, title: "征戰", text: "人口上限 +5% · 部隊攻擊 +3%", popCapacityMul: 1.05, troopAttackMul: 1.03 },
}
export function monarchBonusFor(avatarId: string | null | undefined): MonarchBonus {
  return (avatarId && MONARCH_BONUSES[avatarId]) || NO_BONUS
}
/** 讀已存主公加成（無存檔／舊主公回無加成，唔影響舊存檔）。 */
export function loadMonarchBonus(storage?: MonarchStorage): MonarchBonus {
  return monarchBonusFor(loadMonarch(storage)?.avatarId)
}

export const MONARCH_NAME_POOL = ["墨翟", "禽滑釐", "公輸般", "田鳩", "腹䵍", "相里勤", "隨巢子", "胡非子"] as const

/** 名號清洗：去頭尾空白、壓連續空白、截 1–8 字（按字符，不切斷代理對）。 */
export function clampMonarchName(raw: string): string {
  const trimmed = String(raw ?? "").replace(/\s+/g, " ").trim()
  return Array.from(trimmed).slice(0, MONARCH_NAME_MAX).join("")
}

export function isValidMonarchName(raw: string): boolean {
  // 驗的是輸入本身：超長即不合法（唔靠 clamp 截短後再驗）。
  const rawLength = Array.from(String(raw ?? "").replace(/\s+/g, " ").trim()).length
  if (rawLength < 1 || rawLength > MONARCH_NAME_MAX) return false
  return clampMonarchName(raw).length >= 1
}

/** 隨機古風名（排除目前名，同池取模不重複）。 */
export function rollMonarchName(seed = Math.random()): string {
  const index = Math.floor(Math.abs(seed) * MONARCH_NAME_POOL.length) % MONARCH_NAME_POOL.length
  return MONARCH_NAME_POOL[index]!
}

type MonarchStorage = Pick<Storage, "getItem" | "setItem">

export function loadMonarch(storage?: MonarchStorage): Monarch | null {
  try {
    const store = storage ?? localStorage
    const raw = store.getItem(MONARCH_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Monarch> | null
    if (!parsed || typeof parsed.name !== "string") return null
    const name = clampMonarchName(parsed.name)
    if (!name) return null
    const picked = MONARCH_AVATARS.find((item) => item.avatarId === parsed.avatarId) ?? MONARCH_AVATARS[0]!
    return { name, avatarId: picked.avatarId, system: picked.system }
  } catch {
    return null
  }
}

export function saveMonarch(monarch: Monarch, storage?: MonarchStorage): Monarch {
  const picked = MONARCH_AVATARS.find((item) => item.avatarId === monarch.avatarId) ?? MONARCH_AVATARS[0]!
  const next: Monarch = {
    name: clampMonarchName(monarch.name) || DEFAULT_MONARCH.name,
    avatarId: picked.avatarId,
    system: picked.system,
  }
  try {
    const store = storage ?? localStorage
    store.setItem(MONARCH_KEY, JSON.stringify(next))
  } catch {
    // 私隱模式寫入失敗時仍可遊玩，只失去自訂名。
  }
  return next
}

/** 舊存檔相容：已有 roster／internal 但無 monarch 時回預設值。 */
export function resolveMonarch(hasSave: boolean, storage?: MonarchStorage): Monarch {
  const stored = loadMonarch(storage)
  if (stored) return stored
  return hasSave ? { ...DEFAULT_MONARCH } : { ...DEFAULT_MONARCH }
}
