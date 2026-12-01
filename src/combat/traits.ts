/**
 * WP-36B：七大兵種特性（數值表在 data/boardMove.json 與 src/sandbox/scenario.ts）。
 *
 * 全部係純函數，方便 headless 測試；實際生效點在 `src/combat/board.ts` 的 attack 分支。
 * 設計原則：唔改 `data/units.json` 的 12 對克制環（戟→騎仍走 1.25 優勢），
 * 額外 +35% 只作為「長柄剋騎」特性疊在上層，避免破壞既有克制表檢查。
 */

/** 戟兵對騎兵額外傷害（乘在既有克制倍率之上）。 */
export const HALBERD_VS_CAVALRY = 0.35
/** 騎兵每多衝 1 格（以射程 1 為基準）的額外加傷。 */
export const CAVALRY_CHARGE_PER_CELL = 0.06
/** 盾兵所受遠程／法術傷害減免。 */
export const SHIELD_RANGED_CUT = 0.25
/** 神獸兵力上限（與 `BEAST_CAP` 一致，鎖死不隨等級成長）。 */
export const BEAST_CAP_LOCK = 20

const HALBERD = new Set(["ji", "halberd", "chang-ji"])
const CAVALRY = new Set(["qi", "cavalry", "zhong-qi"])
const SHIELD = new Set(["dun", "shield", "tie-dun"])
const SCHOLAR = new Set(["xuezhe", "scholar"])
const BEAST = new Set(["beast"])

/** 攻擊方特性加乘（戟剋騎、騎兵衝鋒）。dist 為曼哈頓距離。 */
export function atkTraitMultiplier(attacker: string, defender: string, dist: number): number {
  let mul = 1
  if (HALBERD.has(attacker) && CAVALRY.has(defender)) mul *= 1 + HALBERD_VS_CAVALRY
  if (CAVALRY.has(attacker)) mul *= 1 + CAVALRY_CHARGE_PER_CELL * Math.max(0, dist - 1)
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
  { id: "blade", name: "刀兵", move: "3", range: "1", trait: "低造價、高反擊，破陣主力" },
  { id: "halberd", name: "戟兵", move: "3", range: "1–2", trait: "隔格刺擊不受近戰反擊，對騎兵 +35%" },
  { id: "bow", name: "弓兵", move: "2", range: "4–5", trait: "超遠壓制，怕被騎兵貼身" },
  { id: "shield", name: "盾兵", move: "2", range: "1", trait: "高血防，所受遠程／法術傷害 −25%" },
  { id: "cavalry", name: "騎兵", move: "5", range: "1", trait: "衝鋒每多 1 格 +6% 傷害" },
  { id: "scholar", name: "學者", move: "2", range: "3", trait: "法術攻擊無視物理防禦" },
  { id: "beast", name: "機關神獸", move: "4", range: "1–2", trait: "高攻高血、不受兵種克制，上限鎖 20" },
]
