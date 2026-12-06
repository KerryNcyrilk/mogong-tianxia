/**
 * WP-53B：「起神壇」預留槽位。
 *
 * 官府中期開放玩家建造，建成後才恢復四季天氣粒子與季節加成；
 * 未建時介面只保留季節名稱牌，數值走中性倍率（見 seasons.ts）。
 */
export const GOD_ALTAR = {
  zoneId: "altar",
  label: "起神壇",
  /** 官府達到此級才可發起建造（暫定，隨數值調整可改）。 */
  requiredGovLevel: 20,
  /** 開局未解鎖。 */
  unlockedByDefault: false,
} as const

export interface AltarState {
  altarBuilt?: boolean
}

/** 天氣粒子／季節加成是否生效：只有起神壇建成後才 true。 */
export function weatherEffectsActive(state?: unknown): boolean {
  if (typeof state !== "object" || state === null) return false
  return (state as AltarState).altarBuilt === true
}
