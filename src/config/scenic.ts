/**
 * WP-21 三大景觀玩法底座（單一真相）：池塘、亭院、寶塔。
 *
 * 純資料＋純函數：被動加成、垂釣五檔獎池、名士來訪六篇奇遇、登塔十五層敵配與首通獎勵。
 * 狀態（每日垂釣、下次奇遇、已通層數）住 `src/city/scenic.ts`；此檔唔讀寫任何存儲。
 */
import type { UnitType } from "../combat/types.ts"
import type { EnemyDraft } from "../demo/types.ts"

/* ───────────────────────── 池塘（水韻聚福） ───────────────────────── */

export const POND_MAX_LEVEL = 15
/** 每級農田糧產 +2.5%。 */
export const POND_FARM_BONUS_PER_LEVEL = 0.025

/** Lv.1 為原產出，之後每升一級 +2.5%（Lv.15 = +35%）。 */
export function pondFarmBonus(pondLevel: number): number {
  return POND_FARM_BONUS_PER_LEVEL * Math.max(0, Math.round(pondLevel) - 1)
}

/** 每日垂釣 1 次。 */
export const POND_DAILY_LIMIT = 1

export interface PondReward {
  id: string
  label: string
  /** 百分比權重，五檔合計 100。 */
  weight: number
  jade?: (level: number) => number
  coin?: (level: number) => number
  wood?: (level: number) => number
  food?: (level: number) => number
  /** 營造隊列即時縮短（秒）。 */
  buildBoostSeconds?: number
  /** 全員精神力回滿。 */
  spiritFull?: boolean
  prestige?: number
}

/** 五檔獎池：15 / 30 / 25 / 20 / 10。 */
export const POND_POOL: readonly PondReward[] = [
  { id: "koi", label: "錦鯉躍水", weight: 15, jade: (lv) => 5 + lv, prestige: 25 },
  { id: "chest", label: "沉箱古錢", weight: 30, coin: (lv) => 600 + lv * 200 },
  { id: "drift", label: "浮木良材", weight: 25, wood: (lv) => 300 + lv * 120, food: (lv) => 300 + lv * 120 },
  { id: "slip", label: "墨家殘簡", weight: 20, buildBoostSeconds: 180 },
  { id: "spring", label: "靜心清泉", weight: 10, spiritFull: true, prestige: 15 },
]

/** 依 0–1 隨機值（或指定 id）取檔；UI 用真隨機，測試可指定。 */
export function pickPondReward(roll = Math.random(), forcedId?: string): { reward: PondReward; roll: number } {
  if (forcedId) {
    const hit = POND_POOL.find((item) => item.id === forcedId)
    if (hit) return { reward: hit, roll }
  }
  const weights = POND_POOL.reduce((total, item) => total + item.weight, 0)
  let cursor = Math.max(0, Math.min(0.9999, roll)) * weights
  for (const item of POND_POOL) {
    cursor -= item.weight
    if (cursor <= 0) return { reward: item, roll }
  }
  return { reward: POND_POOL[POND_POOL.length - 1]!, roll }
}

/** 垂釣獎勵的具體數量（按池塘等級）。 */
export function pondRewardAmounts(reward: PondReward, pondLevel: number): { jade: number; coin: number; wood: number; food: number; prestige: number; buildBoostSeconds: number } {
  const lv = Math.max(1, Math.round(pondLevel))
  return {
    jade: reward.jade ? reward.jade(lv) : 0,
    coin: reward.coin ? reward.coin(lv) : 0,
    wood: reward.wood ? reward.wood(lv) : 0,
    food: reward.food ? reward.food(lv) : 0,
    prestige: reward.prestige ?? 0,
    buildBoostSeconds: reward.buildBoostSeconds ?? 0,
  }
}

/* ───────────────────────── 亭院（名士雅集） ───────────────────────── */

export const PAVILION_MAX_LEVEL = 15
/** 每級點兵校場修煉經驗 +4%。 */
export const PAVILION_EXP_BONUS_PER_LEVEL = 0.04
/** 每 6 小時觸發 1 次名士來訪。 */
export const PAVILION_INTERVAL_HOURS = 6
export const PAVILION_INTERVAL_MS = PAVILION_INTERVAL_HOURS * 3_600_000

/** 修煉經驗加成（與點兵校場等級加成相乘，見 camp.trainCollect）。 */
/** Lv.1 為原經驗，之後每升一級 +4%（Lv.15 = ×1.56）。 */
export function pavilionExpBonus(pavilionLevel: number): number {
  return 1 + PAVILION_EXP_BONUS_PER_LEVEL * Math.max(0, Math.round(pavilionLevel) - 1)
}

export interface ScenicEffect {
  /** 給主將的經驗。 */
  exp?: number
  coin?: number
  food?: number
  wood?: number
  iron?: number
  stone?: number
  morale?: number
  /** 補兵（步卒入兵池）。 */
  troops?: number
  /** 全員精神力 +（不足上限才加）。 */
  spirit?: number
  /** 營造加速（秒）。 */
  buildBoostSeconds?: number
  prestige?: number
}

export interface PavilionOption {
  id: string
  label: string
  note: string
  effect: ScenicEffect
}

export interface PavilionEvent {
  id: string
  title: string
  desc: string
  options: [PavilionOption, PavilionOption]
}

/** 六篇戰國奇遇，每篇二選一。 */
export const PAVILION_EVENTS: readonly PavilionEvent[] = [
  {
    id: "ev_mo_jian",
    title: "墨者論劍",
    desc: "一位墨家遊俠登門，願與城中主將切磋劍理，亦或登壇講守城之道。",
    options: [
      { id: "spar", label: "與之論劍", note: "主將經驗 +120、聲望 +30", effect: { exp: 120, prestige: 30 } },
      { id: "lecture", label: "請其登壇", note: "主將經驗 +80、士氣 +6", effect: { exp: 80, morale: 6 } },
    ],
  },
  {
    id: "ev_artisan",
    title: "遊方匠師",
    desc: "自稱墨門匠師，擅長修械與築城，願以一手技藝換一席之地。",
    options: [
      { id: "repair", label: "留其修械", note: "生鐵 +300、石 +200", effect: { iron: 300, stone: 200 } },
      { id: "teach", label: "請其授藝", note: "營造加速 4 分鐘", effect: { buildBoostSeconds: 240 } },
    ],
  },
  {
    id: "ev_zhouheng",
    title: "縱橫策士",
    desc: "策士挾一卷竹簡而來，或言合縱之利，或陳連橫之術。",
    options: [
      { id: "he_zong", label: "聽其合縱", note: "聲望 +55", effect: { prestige: 55 } },
      { id: "lian_heng", label: "納其連橫", note: "刀幣 +1,500", effect: { coin: 1500 } },
    ],
  },
  {
    id: "ev_physician",
    title: "隱世醫者",
    desc: "醫者背藥簍過城，能調理將士精神，亦願留下幾味備用草藥。",
    options: [
      { id: "treat", label: "請其調理", note: "全員精神力 +40", effect: { spirit: 40 } },
      { id: "stock", label: "留下備藥", note: "糧 +800、聲望 +25", effect: { food: 800, prestige: 25 } },
    ],
  },
  {
    id: "ev_musician",
    title: "雲遊樂師",
    desc: "樂師攜筑而至，一闕雅樂可安民心，亦可鼓舞將士。",
    options: [
      { id: "yayue", label: "奏一闕雅樂", note: "士氣 +10、聲望 +30", effect: { morale: 10, prestige: 30 } },
      { id: "drum", label: "擂鼓勵士", note: "主將經驗 +150", effect: { exp: 150 } },
    ],
  },
  {
    id: "ev_merchant",
    title: "散財豪商",
    desc: "豪商車隊滿載而歸，願捐資助城，或直接贈糧犒軍。",
    options: [
      { id: "donate", label: "納其捐資", note: "刀幣 +2,500", effect: { coin: 2500 } },
      { id: "grain", label: "收其贈糧", note: "糧 +1,200、木 +600", effect: { food: 1200, wood: 600 } },
    ],
  },
]

/** 依 0–1 隨機值（或指定 id）取奇遇。 */
export function pickPavilionEvent(roll = Math.random(), forcedId?: string): PavilionEvent {
  if (forcedId) {
    const hit = PAVILION_EVENTS.find((item) => item.id === forcedId)
    if (hit) return hit
  }
  const index = Math.min(PAVILION_EVENTS.length - 1, Math.max(0, Math.floor(roll * PAVILION_EVENTS.length)))
  return PAVILION_EVENTS[index]!
}

/** 下一次名士來訪時間。 */
export function pavilionReadyAt(lastVisitAt: number): number {
  return lastVisitAt + PAVILION_INTERVAL_MS
}

export function pavilionReady(lastVisitAt: number, now = Date.now()): boolean {
  return now >= pavilionReadyAt(lastVisitAt)
}

/* ───────────────────────── 寶塔（墨家鎮城塔） ───────────────────────── */

export const TOWER_MAX_LEVEL = 15
/** 全軍光環：暴擊 +0.8%/級、防禦 +1.5%/級。 */
export const TOWER_CRIT_PER_LEVEL = 0.008
export const TOWER_DEF_PER_LEVEL = 0.015

export function towerAura(towerLevel: number): { crit: number; defBonus: number } {
  const lv = Math.max(0, Math.round(towerLevel))
  return {
    crit: Math.round(TOWER_CRIT_PER_LEVEL * lv * 1000) / 1000,
    defBonus: Math.round(TOWER_DEF_PER_LEVEL * lv * 1000) / 1000,
  }
}

export const TOWER_FLOORS = 15

export interface TowerFloor {
  floor: number
  name: string
  enemy: EnemyDraft[]
  /** 首通聲望（Lv.1 = 60，第 15 層 = 600）。 */
  prestige: number
  jade: number
  iron: number
}

/** 十五層敵軍：兵數隨層遞增，第 6 層起兩隊、第 11 層起三隊。 */
export function towerFloor(floor: number): TowerFloor {
  const n = Math.max(1, Math.min(TOWER_FLOORS, Math.round(floor)))
  const units: UnitType[] = ["blade", "bow", "shield", "halberd", "cavalry"]
  const count = 20 + n * 6
  const spots = [
    { x: 10, y: 2 },
    { x: 10, y: 5 },
    { x: 8, y: 3 },
  ]
  const size = n >= 11 ? 3 : n >= 6 ? 2 : 1
  const enemy: EnemyDraft[] = spots.slice(0, size).map((spot, index) => ({
    type: units[(n + index) % units.length]!,
    count,
    x: spot.x,
    y: spot.y,
  }))
  return {
    floor: n,
    name: `寶塔試煉 · 第${n}層`,
    enemy,
    prestige: 60 + Math.round(((n - 1) * 540) / 14),
    jade: Math.round(1 + n * 0.6),
    iron: 100 + n * 40,
  }
}

/** 重複通關獎（無聲望，只給少量鐵／玉，避免無限刷聲望）。 */
export function towerRepeatReward(floor: number): { jade: number; iron: number } {
  const n = Math.max(1, Math.min(TOWER_FLOORS, Math.round(floor)))
  return { jade: Math.round(n / 3), iron: 50 + n * 10 }
}

/** 是否需要重新提交（只可挑戰「已通最高層 + 1」以內）。 */
export function towerUnlocked(floor: number, best: number): boolean {
  return floor >= 1 && floor <= Math.min(TOWER_FLOORS, best + 1)
}

/** 匯出三景設定（dev 下載／信件引用）。 */
export function exportScenicConfig(): Record<string, unknown> {
  return {
    schema: 1,
    pond: {
      maxLevel: POND_MAX_LEVEL,
      farmBonusPerLevel: POND_FARM_BONUS_PER_LEVEL,
      dailyLimit: POND_DAILY_LIMIT,
      pool: POND_POOL.map((item) => ({ id: item.id, label: item.label, weight: item.weight, prestige: item.prestige ?? 0 })),
    },
    pavilion: {
      maxLevel: PAVILION_MAX_LEVEL,
      expBonusPerLevel: PAVILION_EXP_BONUS_PER_LEVEL,
      intervalHours: PAVILION_INTERVAL_HOURS,
      events: PAVILION_EVENTS.map((event) => ({ id: event.id, title: event.title, options: event.options.map((option) => option.label) })),
    },
    tower: {
      maxLevel: TOWER_MAX_LEVEL,
      floors: TOWER_FLOORS,
      auraPerLevel: { crit: TOWER_CRIT_PER_LEVEL, def: TOWER_DEF_PER_LEVEL },
      floorRewards: Array.from({ length: TOWER_FLOORS }, (_, index) => towerFloor(index + 1)).map((row) => ({
        floor: row.floor,
        prestige: row.prestige,
        jade: row.jade,
        iron: row.iron,
      })),
    },
  }
}
