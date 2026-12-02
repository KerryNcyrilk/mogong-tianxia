/**
 * WP-41A ②：傷害數字分級（普通／克制／會心一擊／治療）的純樣式層。
 */

export type DamageTier = "normal" | "counter" | "crit" | "heal"

export interface TierStyle {
  /** 附加印章文字（無則空字串）。 */
  label: string
  fill: number
  /** 描邊色，保證在深色地貌可讀。 */
  stroke: number
  fontSize: number
  /** 額外震動（像素），令會心一擊更重。 */
  jitter: number
}

export const TIER_STYLE: Readonly<Record<DamageTier, TierStyle>> = {
  normal: { label: "", fill: 0xf6efe2, stroke: 0x1b1712, fontSize: 13, jitter: 0 },
  counter: { label: "克制", fill: 0xc9a227, stroke: 0x1b1712, fontSize: 14, jitter: 0.6 },
  crit: { label: "會心一擊", fill: 0xffd77a, stroke: 0xa5342a, fontSize: 19, jitter: 1.8 },
  heal: { label: "", fill: 0x8fbf6a, stroke: 0x1b1712, fontSize: 14, jitter: 0 },
}

/** 判定分級：治療 > 會心 > 克制 > 普通（會心優先蓋過克制）。 */
export function damageTierOf(input: { heal?: number; crit?: boolean; counter?: boolean }): DamageTier {
  if (typeof input.heal === "number" && input.heal > 0) return "heal"
  if (input.crit) return "crit"
  if (input.counter) return "counter"
  return "normal"
}

/** 分級文字：會心一擊帶「會心一擊」印章，克制帶「克制」，治療用加號。 */
export function tierText(tier: DamageTier, formatted: string): string {
  if (tier === "heal") return `+${formatted}`
  if (tier === "crit") return `會心一擊 -${formatted}`
  if (tier === "counter") return `克制 -${formatted}`
  return `-${formatted}`
}
