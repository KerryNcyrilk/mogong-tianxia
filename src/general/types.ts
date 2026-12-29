import type { CityEventState } from "../config/cityEvents20.ts"
import type { NorthGateDefenseState } from "../config/northGateDefense.ts"

export type EquipSlot = "weapon" | "armor" | "horse"

export type SkillKind = "active" | "passive"

export interface SkillDef {
  id: string
  name: string
  kind: SkillKind
  range?: number
  power?: number
  cooldown?: number
  defPct?: number
  troopPct?: number
  desc: string
}

export interface EquipItem {
  id: string
  name: string
  slot: EquipSlot
  atk: number
  def: number
  lead: number
}

export interface Archetype {
  id: string
  label: string
  atk: number
  def: number
  lead: number
}

export interface PoolEntry {
  id: string
  name: string
  archetype: string
  skills: string[]
  leitmotif: string
}

export interface GeneralConfig {
  schemaVersion: string
  level: { max: number; expBase: number; expGrow: number; perLevel: { atk: number; def: number; lead: number } }
  lead: { capBase: number; capPer: number }
  archetypes: Archetype[]
  tavern: { slots: number; refreshHours: number; cost: { coin: number; jade: number } }
  pool: PoolEntry[]
  equipment: { slots: EquipSlot[]; items: EquipItem[] }
  skills: SkillDef[]
  troops: { id: string; name: string; start: number }[]
  formation: { slots: number; minCount: number }
}

export interface GeneralRecord {
  id: string
  name: string
  archetype: string
  level: number
  exp: number
  equip: Record<EquipSlot, string | null>
  skills: string[]
  recruitedAt: number
  /** WP-27C：75 名冊五檔（g75_* 專用）；舊 2009 原型武將無此欄。 */
  tier75?: "darkgold" | "gold" | "red" | "red2" | "white"
  /** WP-27C：五檔成長倍率（取代品階哈希；缺項即沿用 `tierOf` 哈希）。 */
  growth?: number
}

export interface FormationSlot {
  generalId: string | null
  unit: string | null
  count: number
}

/** 五步墨翟新手引導狀態（存於名冊存檔，缺欄的舊存檔一律視為已完成）。 */
export interface TutorialState {
  /** 目前步驟 1–5。 */
  step: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
  /** 五步全部完成（含賞賜發放）。 */
  completed: boolean
  /** 玩家主動跳過引導。 */
  skipped: boolean
  /** 已發賞賜的步驟（防重複發放）。 */
  claimedSteps: number[]
  /** WP-66：玩家已按「明白」的步驟——卡退場、改由聚光燈金框引導自己點建築。 */
  ackSteps?: number[]
  /** WP-53D：已教過單步引導的後期建築 id（每座只教一次）。 */
  guidedBuildings?: string[]
  /** WP-59D：已解說過的兵種 id（每個只教一次）。 */
  unlockedUnits?: string[]
}

export interface RosterState {
  schema: number
  generals: GeneralRecord[]
  activeId: string | null
  /** WP-35A：免費尋訪冷卻（`nextFreeAt`）、付費次數（`paid`）與 10 刷保底計數（`pity`）。 */
  tavern: { day: string; offers: string[]; nextFreeAt?: number; paid?: number; pity?: number }
  troops: Record<string, number>
  formation: FormationSlot[]
  /** WP-63C：4 格出戰位（武將 id 或 null 空位）；缺欄（舊存檔）沿用名冊前 N 位推算。 */
  lineup?: (string | null)[]
  clock: number
  /** WP-20b：精神力（武將 id → 當前值）；缺項即視為滿值。 */
  spirit?: Record<string, number>
  /** WP-20b：掛機修煉（武將 id → 開始時間戳）。 */
  training?: Record<string, number>
  /** WP-33：該次修煉預付工時（小時）；結算經驗以此封頂，缺項視為按實際時間。 */
  trainPlan?: Record<string, number>
  /** WP-20b：點兵校場 12×8 開局站位（96 格，武將 id 或 null）。 */
  grid?: (string | null)[]
  /** WP-21B：行囊（掉落裝備）、20 場保底計數與 uid 序號。 */
  loot?: LootBag
  /** WP-21B：武將四格穿戴（與舊 `equip` 三格互不干擾，eid 指 E01–E30）。 */
  gear?: Record<string, GearRow>
  /** WP-27C：已首通關卡 id（首通聲望只領一次；舊存檔缺欄即補空陣列）。 */
  clearedStages?: string[]
  /** WP-28A：書院科技等級（techId → 0–5）。 */
  tech?: Record<string, number>
  /** WP-28A：裝備強化等級（loot uid → 0–10）。 */
  forge?: Record<string, number>
  /** WP-28A：強化祝福值（loot uid → 0–100）。 */
  bless?: Record<string, number>
  /** WP-28A：精鐵碎片（定向鍛造材料）。 */
  shards?: number
  /** WP-39C：工坊祝福符存量（25 玉兌換）；每次強化消耗 1 枚即必成。 */
  forgeFavor?: number
  /** WP-28B：已佔領地格（"x,y" → 佔領時間戳）。 */
  claims?: Record<string, number>
  /** WP-28C：已領取的卷宗步驟 id（Q01–Q18）。 */
  claimedQuests?: string[]
  /** WP-32：一鍵陣勢偏好（balance／spear／guard），進戰場按此排左側出發區。 */
  formationPref?: "balance" | "spear" | "guard"
  /** 舊存檔相容：每日簽到入口已移除。載入時仍容忍此欄，缺欄或壞值不可令反序列化失敗。 */
  checkin?: { last: string; streak: number }
  /** WP-28C：北門烽火進度（已擊退波數＋上一波時間）。 */
  siege?: { clearedWaves: number; lastAt: number }
  /** WP-36A：寶庫消耗品（道具 id → 數量）；精鐵碎片仍以 `shards` 為真相，唔另存。 */
  inventory?: Record<string, number>
  /** 五步墨翟新手引導；缺欄（舊存檔）一律視為已完成。 */
  tutorial?: TutorialState
  /** WP-48A：主城隨機奇遇狀態（冷卻時間戳／近 3 次去重／限時增益）。 */
  cityEventState?: CityEventState
  /** WP-49A：北門駐防武將、駐軍兵種、墨守勳章與警戒狀態。 */
  northGateDefense?: NorthGateDefenseState
  /** WP-49A：墨守勳章專屬貨幣鏡像（與 northGateDefense.defenseMedals 同步）。 */
  defenseMedal?: number
  /** WP-38A：遠征武將忙碌狀態鎖（如 `world_march`），防止同時參與主線戰棋或駐防。 */
  busyReasons?: Record<string, "world_march">
}

/** 行囊一件：uid 保證同款多件可分辨。 */
export interface LootItem {
  uid: string
  eid: string
}

/** WP-21B 行囊狀態。 */
export interface LootBag {
  items: LootItem[]
  /** 連續未出金以上場數（20 保底）。 */
  pity: number
  /** 累計出戰場數（顯示用）。 */
  counter: number
  /** uid 序號，遞增不重用。 */
  seq: number
}

/** 四格穿戴（eid 或 null）。 */
export interface GearRow {
  weapon: string | null
  armor: string | null
  book: string | null
  mount: string | null
}

export interface GeneralStats {
  atk: number
  def: number
  lead: number
  troopCap: number
}
