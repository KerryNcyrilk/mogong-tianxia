import type { CityEventState } from "../config/cityEvents20.ts"
import type { InfirmaryHealJob } from "../config/infirmary.ts"
import type { NorthGateDefenseState } from "../config/northGateDefense.ts"

export type ResourceKey = "pop" | "jade" | "coin" | "food" | "wood" | "iron" | "stone"

export interface ResourceDef {
  id: string
  key: ResourceKey
  name: string
  rate: number
  cap: { base: number; unit: number; levels: number } | null
  taxable: boolean
}

export interface TaxRate {
  id: "low" | "mid" | "high"
  label: string
  tax: number
  moralePerHour: number
}

export interface BuildingDef {
  kind: string
  label: string
  seconds: number
  cost: Partial<Record<ResourceKey, number>>
}

export interface EventDef {
  id: string
  label: string
  perHour: number
  effect: Record<string, number>
}

export interface InternalConfig {
  schema: number
  tickSeconds: number
  morale: { start: number; min: number; max: number; lowPenalty: number; highBonus: number; lowGate: number; highGate: number }
  tax: { rates: TaxRate[]; default: TaxRate["id"] }
  newbieProtectHours: number
  resources: ResourceDef[]
  start: Record<ResourceKey, number>
  queue: { slots: number }
  buildings: BuildingDef[]
  refundPct: number
  events: EventDef[]
}

export type SlotStatus = "building" | "queued" | "done"

export interface QueueSlot {
  id: string
  kind: string
  label: string
  levelAtStart: number
  seconds: number
  remaining: number
  elapsed: number
  status: SlotStatus
  paid: Partial<Record<ResourceKey, number>>
  /** WP-55A：絕對完工時間戳（牆鐘毫秒）；重載後以它重算剩餘秒，刷新不會清空。 */
  endsAt?: number
}

export interface InternalState {
  schema: number
  createdAt: number
  clock: number
  resources: Record<ResourceKey, number>
  levels: Record<string, number>
  morale: number
  tax: TaxRate["id"]
  slots: QueueSlot[]
  /** WP-39C：同時動工的建造佇列上限（1 條為預設，100 玉永久增至 2 條）。 */
  buildQueueCap?: number
  rng: number
  seed: number
  eventLog: { at: number; id: string; label: string }[]
  /** WP-48A：主城隨機奇遇狀態（冷卻時間戳／近 3 次去重／限時增益）。 */
  cityEventState?: CityEventState
  /** WP-49A：北門駐防狀態鏡像，確保內政／名冊匯出還原兼容。 */
  northGateDefense?: NorthGateDefenseState
  /** WP-49A：墨守勳章鏡像欄位。 */
  defenseMedal?: number
  /** WP-55B：起神壇是否已建成（建成後季節數值與天氣粒子才生效）。 */
  altarBuilt?: boolean
  /** WP-57B：神壇等級（0＝未建；舊存檔只有 altarBuilt 者視為 Lv.1）。 */
  altarLevel?: number
  /** WP-57B：上次「祈天轉季」的牆鐘毫秒（冷卻 4 小時）。 */
  altarPrayerAt?: number
  /** WP-57B：「祈天轉季」累計轉季數（每祈一次 +1 季）。 */
  altarSeasonShift?: number
  /** WP-57B：香火值（0–1000，滿格可兌換）。 */
  altarIncense?: number
  /** WP-57B：神獸祝福（指定兵種於時限內攻防加成）。 */
  altarBlessing?: { unit: string; until: number } | null
  /** item:56：墨城醫館等級（0＝未建；不污染 17 棟登記表）。 */
  infirmaryLevel?: number
  /** item:56：醫館病床內待治傷兵數（按兵種 ID 記錄）。 */
  infirmaryWounded?: Record<string, number>
  /** item:56：醫館進行中與排隊中之治療任務（牆鐘持久化）。 */
  infirmaryHealJobs?: InfirmaryHealJob[]
}

export interface TickResult {
  state: InternalState
  events: { id: string; label: string; at: number }[]
  blocked: ResourceKey[]
}
