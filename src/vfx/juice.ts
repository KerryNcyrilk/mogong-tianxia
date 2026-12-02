/**
 * WP-42 ②：UI 資源飛入／數字滾動／品階掃光的純數學層。
 *
 * 金幣糧粒沿二次貝茲弧線飛入左上資源欄；資源數字由舊值滾到新值；
 * 金／暗金框斜向流動金光只輸出 CSS 漸變字串，實際掛載在 `src/vfx/**` 組件。
 */

export const JUICE_TIMING = {
  /** 金幣飛行時長。 */
  flyMs: 620,
  /** 數字滾動時長。 */
  countMs: 700,
  /** 欄目彈跳時長。 */
  bounceMs: 320,
} as const

/** 飛行弧線：起點→終點，中段抬高 `lift` px（螢幕座標，y 向下）。 */
export function flyPoint(
  from: { x: number; y: number },
  to: { x: number; y: number },
  t: number,
  lift = 90,
): { x: number; y: number } {
  const k = Math.max(0, Math.min(1, t))
  const midX = (from.x + to.x) / 2
  const midY = Math.min(from.y, to.y) - lift
  const one = 1 - k
  return {
    x: one * one * from.x + 2 * one * k * midX + k * k * to.x,
    y: one * one * from.y + 2 * one * k * midY + k * k * to.y,
  }
}

/** 數字滾動：先快後慢（easeOutCubic），回整數。 */
export function countUpAt(from: number, to: number, t: number): number {
  const k = Math.max(0, Math.min(1, t))
  const eased = 1 - Math.pow(1 - k, 3)
  return Math.round(from + (to - from) * eased)
}

/** 欄目彈跳：1 → 1.07 → 1，餘弦包絡。 */
export function barBounce(t: number): number {
  const k = Math.max(0, Math.min(1, t))
  return 1 + Math.sin(k * Math.PI) * 0.07
}

/** 金光只掃金／暗金：其他品階一律不加。 */
export function isSheenTier(tier: string | null | undefined): boolean {
  return tier === "gold" || tier === "darkgold"
}

/** 斜向流動金光漸變；phase 0–1 控制位置。 */
export function sheenGradient(phase: number, dark = false): string {
  const k = ((phase % 1) + 1) % 1
  const p = Math.round(k * 100)
  const glow = dark ? "255, 236, 170, 0.55" : "255, 255, 255, 0.5"
  const edge = dark ? "201, 162, 39, 0.18" : "255, 255, 255, 0.12"
  return `linear-gradient(115deg, rgba(255,255,255,0) ${Math.max(0, p - 18)}%, rgba(${glow}) ${p}%, rgba(${edge}) ${Math.min(100, p + 8)}%, rgba(255,255,255,0) ${Math.min(100, p + 30)}%)`
}

/** 飛入資源的目標：金→左上刀幣欄、糧→左上糧秣欄。 */
export function resourceTargetId(kind: "coin" | "food" | "wood" | "iron" | "stone" | "jade"): string {
  return `res_${kind}`
}
