/**
 * WP-27B B3：武將頭像與品階框（`public/art/portraits/*.webp`）。
 * 15 名主力有專屬立繪；其餘名冊武將按「系別 × 四種原型」分配共用立繪，
 * 再疊四階品階框（框色即稀有度）。原型只按 id 穩定取模，刷新不會跳臉。
 */
import { asset } from "../lib/asset.ts"

const p = (name: string) => asset(`/art/portraits/${name}.webp`)

/** 15 名主力（武將池 ids 順序前 15）——有專屬立繪。 */
export const NAMED_PORTRAIT_IDS = [
  "g75_01", "g75_02", "g75_03", "g75_04", "g75_05",
  "g75_06", "g75_07", "g75_08", "g75_09", "g75_10",
  "g75_11", "g75_12", "g75_13", "g75_14", "g75_15",
] as const

const NAMED = new Set<string>(NAMED_PORTRAIT_IDS)

/** 四階品階框；`red2`（次紅）沿用紅框。 */
export const TIER_FRAME: Readonly<Record<string, string>> = {
  white: p("tier_white"),
  red: p("tier_red"),
  red2: p("tier_red"),
  gold: p("tier_gold"),
  darkgold: p("tier_darkgold"),
}

export const SYS_MARK: Readonly<Record<string, string>> = {
  brawler: p("sys_brawler"),
  strategist: p("sys_strategist"),
}

export function tierFrameOf(tier: string): string | null {
  return TIER_FRAME[tier] ?? null
}

/** 系別歸一：`commander` 歸猛將，其餘非 strategist 亦歸猛將。 */
export function sysKeyOf(system: string): "brawler" | "strategist" {
  return system === "strategist" ? "strategist" : "brawler"
}

const ARMS = ["a", "b", "c", "d"] as const

/** 共用原型：同 id 永遠同一張（穩定雜湊，不用隨機）。 */
export function protoPortraitOf(id: string, system: string): string {
  let h = 0
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return p(`proto_${sysKeyOf(system)}_${ARMS[h % 4]}`)
}

/** 頭像：主力用專屬，其餘用共用原型。 */
export function portraitOf(id: string, system: string): string {
  return NAMED.has(id) ? p(`named_${id}`) : protoPortraitOf(id, system)
}

/** 資料是否存在（給測試／除錯用，不在 UI 呼叫）。 */
export function portraitPathFor(id: string, system: string): string {
  return portraitOf(id, system)
}
