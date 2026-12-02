/**
 * WP-41A ②：地面痕跡（焦黑／裂紋／插箭）的純狀態層。
 *
 * 火攻、箭雨、重擊後在棋盤格留下痕跡，維持 3 回合逐回合漸隱；純函數，易測。
 */

export type DecalKind = "scorch" | "crack" | "arrow"

export interface Decal {
  id: number
  kind: DecalKind
  cell: { x: number; y: number }
  bornTurn: number
}

/** 痕跡保留回合數（含出生回合）。 */
export const DECAL_LIFE_TURNS = 3

/** 由一條戰報決定要唔要留痕：火攻／箭雨→焦黑，重擊→裂紋，弓兵命中→插箭。 */
export function decalFor(input: {
  kind: "move" | "attack" | "wait" | "auto" | "skill" | "retreat"
  skillId?: string
  damage?: number
  byType?: string
  maxHp?: number
}): DecalKind | null {
  const damage = input.damage ?? 0
  if (damage <= 0) return null
  if (input.skillId === "huogong" || input.skillId === "火油陣") return "scorch"
  if (input.byType === "bow") return "arrow"
  if (input.byType === "scholar" || input.byType === "beast") return "scorch"
  if (input.maxHp && damage >= input.maxHp * 0.25) return "crack"
  return null
}

/** 加入痕跡並清走超過 3 回合的舊痕（一併避免長局累積）。 */
export function pushDecal(list: readonly Decal[], decal: Decal, turn: number): Decal[] {
  return [...list.filter((item) => turn - item.bornTurn < DECAL_LIFE_TURNS), decal]
}

/** 痕跡透明度：第 0 回合 0.9，之後每回合降 0.3。 */
export function decalAlpha(decal: Decal, turn: number): number {
  const age = turn - decal.bornTurn
  if (age < 0 || age >= DECAL_LIFE_TURNS) return 0
  return Math.max(0, 0.9 - age * 0.3)
}
