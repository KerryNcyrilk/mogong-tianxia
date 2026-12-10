import internalJson from "../../data/internal.json"
import type { InternalConfig } from "./types.ts"
import { facilityBuildings } from "../config/facilities.ts"

/**
 * The one and only tunable source: data/internal.json (B5 ruling ④).
 * WP-18：森林／礦山／石窟喺 data/internal.json 冇定義，喺 src/config/facilities.ts 集中補，
 * 運行時併入（唔改紅線檔，亦唔改 data/internal.json）。
 */
const BASE_CONFIG = internalJson as unknown as InternalConfig
const EXTRA_BUILDINGS = facilityBuildings() as unknown as InternalConfig["buildings"]

export const INTERNAL_CONFIG: InternalConfig = {
  ...BASE_CONFIG,
  buildings: [...BASE_CONFIG.buildings, ...EXTRA_BUILDINGS],
  // WP-60C：正式開局資源收緊（data/internal.json 保持紅線零改，於程式層覆寫）。
  start: { ...BASE_CONFIG.start, pop: 20, jade: 0, coin: 2400, food: 1200, wood: 1100, iron: 600, stone: 800 },
}

export function assertConfig(config: InternalConfig): void {
  if (config.schema !== 1) throw new Error("internal.json schema mismatch")
  if (config.resources.length !== 7) throw new Error("internal.json must define 7 resources")
  if (config.tax.rates.length !== 3) throw new Error("internal.json must define 3 tax rates")
  for (const def of config.resources) {
    if (!(def.key in config.start)) throw new Error(`internal.json start missing ${def.key}`)
  }
}
