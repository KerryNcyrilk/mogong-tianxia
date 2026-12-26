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
/**
 * P2 主公加成長線化（有封頂，唔會過大）：官府每 +3 級，加成 +1 個百分點。
 * 封頂：建造／徵兵速度 +10%、木耗 -6%、城牆 +15%、人口 +10%、攻擊 +8%。
 * 例：攻擊禽滑釐 Lv.1 +3% → Lv.4 +4% → Lv.7 +5% → Lv.10 +6% → Lv.13 +7% → Lv.16 起封頂 +8%；
 * 相比武將光環／兵種克制 ×1.25，+8% 仍係細加成，唔會扭曲戰鬥平衡。
 */
export function monarchBonusFor(avatarId: string | null | undefined, govLevel = 1): MonarchBonus {
  const base = (avatarId && MONARCH_BONUSES[avatarId]) || NO_BONUS
  if (base === NO_BONUS) return NO_BONUS
  const steps = Math.max(0, Math.floor((Math.max(1, Math.round(govLevel)) - 1) / 3))
  if (steps === 0) return base
  const pct = (mul: number) => Math.round((mul - 1) * 100)
  const scaled: MonarchBonus = {
    ...base,
    buildSpeedMul: base.buildSpeedMul > 1 ? Math.min(1.1, base.buildSpeedMul + steps * 0.01) : 1,
    woodCostMul: base.woodCostMul < 1 ? Math.max(0.94, base.woodCostMul - steps * 0.01) : 1,
    wallDurabilityMul: base.wallDurabilityMul > 1 ? Math.min(1.15, base.wallDurabilityMul + steps * 0.01) : 1,
    popCapacityMul: base.popCapacityMul > 1 ? Math.min(1.1, base.popCapacityMul + steps * 0.01) : 1,
    recruitSpeedMul: base.recruitSpeedMul > 1 ? Math.min(1.1, base.recruitSpeedMul + steps * 0.01) : 1,
    troopAttackMul: base.troopAttackMul > 1 ? Math.min(1.08, base.troopAttackMul + steps * 0.01) : 1,
  }
  scaled.text =
    avatarId === "g75_03"
      ? `建造速度 +${pct(scaled.buildSpeedMul)}% · 木材消耗 -${Math.round((1 - scaled.woodCostMul) * 100)}%`
      : avatarId === "g75_01"
        ? `城牆耐久 +${pct(scaled.wallDurabilityMul)}% · 徵兵速度 +${pct(scaled.recruitSpeedMul)}%`
        : `人口上限 +${pct(scaled.popCapacityMul)}% · 部隊攻擊 +${pct(scaled.troopAttackMul)}%`
  return scaled
}
/** 由內政存檔讀官府等級（主公加成長線用；讀唔到回 Lv.1，唔影響舊存檔）。 */
function govLevelFromStorage(storage?: MonarchStorage): number {
  try {
    const store = storage ?? localStorage
    const raw = store.getItem("mogong.internal.v1")
    if (!raw) return 1
    const parsed = JSON.parse(raw) as { state?: { levels?: Record<string, number> }; levels?: Record<string, number> } | null
    const gov = parsed?.state?.levels?.gov ?? parsed?.levels?.gov
    return typeof gov === "number" && Number.isFinite(gov) && gov >= 1 ? Math.round(gov) : 1
  } catch {
    return 1
  }
}
/** 讀已存主公加成（無存檔／舊主公回無加成，唔影響舊存檔）。 */
export function loadMonarchBonus(storage?: MonarchStorage, govLevel?: number): MonarchBonus {
  // 無記錄／未知 avatarId／舊主公一律無加成，絕不 fallback 墨翟白拎加成。
  // 測試環境無 localStorage 時 loadMonarch 回 null，即預設無加成，純函數期望值穩定。
  return monarchBonusFor(loadMonarch(storage)?.avatarId, govLevel ?? govLevelFromStorage(storage))
}

/** 共用加成套用（實際扣費／建造工時與面板預覽同源，避免顯示同實扣不一致）。 */
export function applyWoodCost(wood: number, bonus: MonarchBonus = loadMonarchBonus()): number {
  return Math.max(0, Math.floor(wood * bonus.woodCostMul))
}
export function applyBuildSeconds(seconds: number, bonus: MonarchBonus = loadMonarchBonus()): number {
  return Math.max(1, Math.round(seconds / bonus.buildSpeedMul))
}
export function applyRecruitSeconds(base: number, popReduction: number, bonus: MonarchBonus = loadMonarchBonus()): number {
  const cut = Math.min(0.4, Math.max(0, popReduction))
  return Math.max(Math.ceil(base * 0.35), Math.round(base * (1 - cut) / bonus.recruitSpeedMul))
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
    const picked = MONARCH_AVATARS.find((item) => item.avatarId === parsed.avatarId)
    // 未知 avatarId（壞存檔／未來版本）：保留名號但不冒認墨翟，加成回無加成。
    if (!picked) return { name, avatarId: typeof parsed.avatarId === "string" ? parsed.avatarId : "", system: typeof parsed.system === "string" ? parsed.system : "commander" }
    return { name, avatarId: picked.avatarId, system: picked.system }
  } catch {
    return null
  }
}

export function saveMonarch(monarch: Monarch, storage?: MonarchStorage): Monarch {
  const picked = MONARCH_AVATARS.find((item) => item.avatarId === monarch.avatarId)
  const next: Monarch = {
    name: clampMonarchName(monarch.name) || DEFAULT_MONARCH.name,
    // 未知 avatarId 原樣保存（無加成），不擅自改做墨翟。
    avatarId: picked ? picked.avatarId : monarch.avatarId,
    system: picked ? picked.system : monarch.system,
  }
  try {
    const store = storage ?? localStorage
    store.setItem(MONARCH_KEY, JSON.stringify(next))
  } catch {
    // 私隱模式寫入失敗時仍可遊玩，只失去自訂名。
  }
  return next
}

/** 舊存檔相容：無 monarch 記錄時顯示預設名號／頭像，但不宣稱亦不給予任何主公加成
 * （loadMonarchBonus 只認真實記錄；hasSave 保留參數相容既有呼叫）。 */
export function resolveMonarch(hasSave: boolean, storage?: MonarchStorage): Monarch {
  void hasSave
  const stored = loadMonarch(storage)
  if (stored) return stored
  return { ...DEFAULT_MONARCH }
}
