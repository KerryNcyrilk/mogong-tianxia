import { garrisonYield, type MapTile } from "../config/worldMap.ts"

/**
 * WP-35A-C：主城「一鍵全收」的純邏輯部分——只負責計 40×40 駐守待收產出，
 * 稅收／俸祿／修煉仍走各自既有入口（`collectTax`／`claimSalary`／`trainCollect`），
 * 由主城一次過串起，唔在此重寫經濟公式。
 */
export interface GarrisonGain {
  food: number
  wood: number
  iron: number
  stone: number
  coin: number
  /** 有駐守且時間 > 0 的地格數。 */
  tiles: number
}

export function emptyGarrison(): GarrisonGain {
  return { food: 0, wood: 0, iron: 0, stone: 0, coin: 0, tiles: 0 }
}

/** 逐格算駐守產出（最多 12 小時由 `garrisonYield` 封頂）；不修改 claims。 */
export function garrisonTotal(
  world: readonly (readonly MapTile[])[],
  claims: Record<string, number> | undefined,
  now: number,
): GarrisonGain {
  const out = emptyGarrison()
  for (const [key, at] of Object.entries(claims ?? {})) {
    const [xs, ys] = key.split(",")
    const x = Number(xs)
    const y = Number(ys)
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    const tile = world[y]?.[x]
    if (!tile) continue
    const hours = Math.max(0, (now - at) / 3_600_000)
    if (hours <= 0) continue
    const gain = garrisonYield(tile, hours)
    out.food += gain.food
    out.wood += gain.wood
    out.iron += gain.iron
    out.stone += gain.stone
    out.coin += gain.coin
    out.tiles += 1
  }
  return out
}

export interface CollectSummary {
  taxCoin: number
  taxBatches: number
  salaryCoin: number
  salaryJade: number
  salaryOk: boolean
  garrison: GarrisonGain
  trainExp: number
  trainGenerals: number
}

export function emptySummary(): CollectSummary {
  return {
    taxCoin: 0,
    taxBatches: 0,
    salaryCoin: 0,
    salaryJade: 0,
    salaryOk: false,
    garrison: emptyGarrison(),
    trainExp: 0,
    trainGenerals: 0,
  }
}

/** 有冇任何可收項（全空時按鈕提示「暫無可收」，避免白彈提示）。 */
export function hasAnything(summary: CollectSummary): boolean {
  return (
    summary.taxCoin > 0 ||
    summary.salaryOk ||
    summary.garrison.tiles > 0 ||
    summary.trainGenerals > 0
  )
}

/** 一行匯總（全書面語，唔用粵語口語）。 */
export function collectSummaryText(summary: CollectSummary): string {
  const parts: string[] = []
  if (summary.taxCoin > 0) parts.push(`城稅 ${summary.taxCoin} 刀幣（${summary.taxBatches} 筆）`)
  if (summary.salaryOk) parts.push(`俸祿 ${summary.salaryCoin} 刀／${summary.salaryJade} 玉`)
  if (summary.garrison.tiles > 0) {
    const rows: string[] = []
    if (summary.garrison.food) rows.push(`糧 ${summary.garrison.food}`)
    if (summary.garrison.wood) rows.push(`木 ${summary.garrison.wood}`)
    if (summary.garrison.iron) rows.push(`鐵 ${summary.garrison.iron}`)
    if (summary.garrison.stone) rows.push(`石 ${summary.garrison.stone}`)
    if (summary.garrison.coin) rows.push(`刀 ${summary.garrison.coin}`)
    parts.push(`駐守 ${summary.garrison.tiles} 格（${rows.join("／")}）`)
  }
  if (summary.trainGenerals > 0) parts.push(`修煉 ${summary.trainGenerals} 將 +${summary.trainExp} 經驗`)
  return parts.length > 0 ? `一鍵全收：${parts.join("；")}` : "暫無可收：稅、俸祿、駐守、修煉皆未就緒"
}
