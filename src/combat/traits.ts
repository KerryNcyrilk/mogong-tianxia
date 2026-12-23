/**
 * WP-36B：七大兵種特性（數值表在 data/boardMove.json 與 src/sandbox/scenario.ts）。
 *
 * 全部係純函數，方便 headless 測試；實際生效點在 `src/combat/board.ts` 的 attack 分支。
 * 設計原則：唔改 `data/units.json` 的 12 對克制環（戟→騎仍走 1.25 優勢），
 * 額外 +50% 只作為「長柄剋騎」特性疊在上層，避免破壞既有克制表檢查。
 */

/** 戟兵對騎兵額外傷害（乘在既有克制倍率之上）。蒙地卡羅校準：0.35 → 0.50。 */
export const HALBERD_VS_CAVALRY = 0.5
/** 騎兵衝鋒：本回合移動至少幾格先觸發。 */
export const CAVALRY_CHARGE_MIN_CELLS = 2
/** 騎兵衝鋒加傷（取代舊版「按攻擊距離 +6%／格」——騎兵射程 1，攻擊時距離必為 1，舊加成永遠係 0）。 */
export const CAVALRY_CHARGE_BONUS = 0.15
/** 盾兵所受遠程／法術傷害減免。蒙地卡羅校準：0.25 → 0.40。 */
export const SHIELD_RANGED_CUT = 0.4
/** 刀兵破陣：對戟兵額外傷害（乘在既有 1.25 克制之上，合計 ×1.40）。 */
export const BLADE_VS_HALBERD_BONUS = 0.12
/** 神獸兵力上限（與 `BEAST_CAP` 一致，鎖死不隨等級成長）。 */
export const BEAST_CAP_LOCK = 20

const BLADE = new Set(["dao", "blade", "rui-dao"])
const HALBERD = new Set(["ji", "halberd", "chang-ji"])
const CAVALRY = new Set(["qi", "cavalry", "zhong-qi"])
const SHIELD = new Set(["dun", "shield", "tie-dun"])
const SCHOLAR = new Set(["xuezhe", "scholar"])
const BEAST = new Set(["beast"])

/**
 * 攻擊方特性加乘：戟剋騎、刀破戟、騎兵衝鋒。
 * `movedCells` 為本回合由原格移動嘅曼哈頓格數（由 `pendingMove` 計）；未移動傳 0。
 */
export function atkTraitMultiplier(attacker: string, defender: string, _dist: number, movedCells = 0): number {
  let mul = 1
  if (HALBERD.has(attacker) && CAVALRY.has(defender)) mul *= 1 + HALBERD_VS_CAVALRY
  if (BLADE.has(attacker) && HALBERD.has(defender)) mul *= 1 + BLADE_VS_HALBERD_BONUS
  if (CAVALRY.has(attacker) && movedCells >= CAVALRY_CHARGE_MIN_CELLS) mul *= 1 + CAVALRY_CHARGE_BONUS
  return mul
}

/** 受方減傷（盾兵擋遠程／法術）。攻擊方射程 >1 或實際距離 >1 即算遠程。 */
export function takenTraitMultiplier(defender: string, dist: number, attackerRange: number): number {
  const ranged = attackerRange > 1 || dist > 1
  if (SHIELD.has(defender) && ranged) return 1 - SHIELD_RANGED_CUT
  return 1
}

/** 學者普攻視為法術：結算時無視敵方物理防禦。 */
export function piercesDefense(attacker: string): boolean {
  return SCHOLAR.has(attacker)
}

/** 戟兵隔格刺擊（距離 ≥2）不受近戰反擊；手動棋盤現時無反擊系統，旗標留給戰報引擎。 */
export function noRetaliation(attacker: string, dist: number): boolean {
  return HALBERD.has(attacker) && dist >= 2
}

/** 神獸不受一般兵種克制（units.json 既無神獸對，這裡再兜一次保險）。 */
export function ignoresCounter(unit: string): boolean {
  return BEAST.has(unit)
}

/** 神獸兵力上限鎖 20（與 `BEAST_CAP` 同值，UI 顯示用）。 */
export function beastCap(): number {
  return BEAST_CAP_LOCK
}

export interface UnitTraitCard {
  id: string
  name: string
  move: string
  range: string
  trait: string
}

/** 七兵種特性卡（UI／信內引用同一份真話）。 */
export const UNIT_TRAIT_CARDS: readonly UnitTraitCard[] = [
  { id: "blade", name: "刀兵", move: "3", range: "1", trait: "低造價、破陣主力，對戟兵額外 +12% 傷害" },
  { id: "halberd", name: "戟兵", move: "3", range: "1–2", trait: "隔格刺擊不受近戰反擊，對騎兵 +50%" },
  { id: "bow", name: "弓兵", move: "2", range: "4", trait: "遠距壓制（射程 4），移速較慢、怕被貼身" },
  { id: "shield", name: "盾兵", move: "2", range: "1", trait: "高血防，所受遠程／法術傷害 −40%" },
  { id: "cavalry", name: "騎兵", move: "5", range: "1", trait: "本回合移動 ≥2 格後衝鋒 +15% 傷害" },
  { id: "scholar", name: "學者", move: "2", range: "3", trait: "法術攻擊無視物理防禦" },
  { id: "beast", name: "機關神獸", move: "4", range: "1–2", trait: "高攻高血、不受兵種克制，上限鎖 20" },
]
