/** Display figures are the B4 examples. Invented strings keep a MOCK_ prefix. */

export interface MockResource {
  id: string
  name: string
  value: string
  yieldText: string
  format: "cap" | "int" | "pair"
}

export interface MockQueueSlot {
  id: string
  name: string
  level: number
  seconds: number
  status: "building" | "queued"
  /** WP-19 工部隊列：起始級、建築 kind、總工期與進度。 */
  from?: number
  kind?: string
  total?: number
  fraction?: number
  /** WP-39C：真·佇列槽 id（玉石速成要對槽結算，顯示 id 只作 data-ui-id）。 */
  slotId?: string
}

/** WP-19 徵兵卡：兵種、人數、剩餘秒數與進度。 */
export interface RecruitCard {
  id: string
  unit: string
  label: string
  men: number
  seconds: number
  total: number
  fraction: number
}

export interface MockCombatEntry {
  id: string
  name: string
  disabled: boolean
  note: "B7 已接通"
}

export const MOCK_LORD = {
  name: "墨翟",
  prestige: "1280",
  peerage: "亭侯",
  alliance: "墨門",
  city: "墨城",
} as const

export const MOCK_GENERAL = {
  name: "MOCK_墨翟",
  stat: "MOCK_攻 42 防 36",
  level: 12,
  expPct: 64,
  status: "待命",
  troopLine: "統 32　帶兵上限 步 1,080／騎 320／學 120／獸 1",
} as const

export const MOCK_RESOURCES: readonly MockResource[] = [
  // WP-60C：正式開局資源與 Lv.1 倉容（四資源 2,000、刀幣 4,500）。
  { id: "res_pop", name: "人口", value: "20/80", yieldText: "+12/時", format: "cap" },
  { id: "res_jade", name: "玉石", value: "0", yieldText: "+1/時", format: "int" },
  { id: "res_coin", name: "刀幣", value: "2400", yieldText: "+1,200/時", format: "int" },
  { id: "res_food", name: "糧食", value: "1200/2000", yieldText: "+600/時", format: "pair" },
  { id: "res_wood", name: "木材", value: "1100/2000", yieldText: "+600/時", format: "pair" },
  { id: "res_iron", name: "生鐵", value: "600/2000", yieldText: "+600/時", format: "pair" },
  { id: "res_stone", name: "石頭", value: "800/2000", yieldText: "+600/時", format: "pair" },
]

export const MOCK_TROOPS = [
  { id: "blade", name: "刀兵", count: "MOCK_1200" },
  { id: "bow", name: "弓兵", count: "MOCK_960" },
  { id: "shield", name: "盾兵", count: "MOCK_640" },
  { id: "halberd", name: "戟兵", count: "MOCK_800" },
  { id: "cavalry", name: "騎兵", count: "MOCK_320" },
  { id: "scholar", name: "學者", count: "MOCK_40" },
  { id: "beast", name: "神獸", count: "MOCK_1" },
] as const

/** Two building rows and one queued row. Third name and the non-example timers are assumed. */
export const MOCK_QUEUE: readonly MockQueueSlot[] = [
  { id: "queue_farm", name: "農田", level: 17, seconds: 29 * 60 + 59, status: "building" },
  { id: "queue_storage", name: "倉庫", level: 13, seconds: 2 * 60 * 60 + 15 * 60, status: "building" },
  { id: "queue_wait", name: "兵營", level: 6, seconds: 5 * 60 * 60, status: "queued" },
]

export const MOCK_COMBAT_ENTRIES: readonly MockCombatEntry[] = [
  { id: "combat_drill", name: "點兵校場", disabled: false, note: "B7 已接通" },
  { id: "combat_muster", name: "點兵場", disabled: false, note: "B7 已接通" },
  { id: "action_arena", name: "競技", disabled: false, note: "B7 已接通" },
]

export const MOCK_CHAT_TABS = [
  { id: "chat_all", label: "綜合" },
  { id: "chat_world", label: "世界" },
  { id: "chat_party", label: "組隊" },
  { id: "chat_alliance", label: "聯盟" },
  { id: "chat_dm", label: "私聊" },
] as const

/** WP-39A：暫時隱藏「聯盟」「組隊」頁籤（資料結構保留，隨時可重開）。 */
export const VISIBLE_CHAT_TABS: readonly (typeof MOCK_CHAT_TABS)[number][] = MOCK_CHAT_TABS.filter(
  (tab) => tab.id !== "chat_alliance" && tab.id !== "chat_party",
)

export const MOCK_CHAT_SEED = ["MOCK_主城頻道已開啟"] as const

export const MOCK_ACTIONS = [
  { id: "action_quest", label: "任務" },
  { id: "action_build", label: "建築" },
  { id: "action_alliance", label: "聯盟" },
  { id: "action_arena", label: "競技" },
  { id: "action_mentor", label: "師徒" },
  { id: "action_team", label: "組隊" },
  { id: "action_forum", label: "論壇" },
  { id: "action_help", label: "幫助" },
  { id: "action_recharge", label: "充值" },
  { id: "action_shop", label: "商城" },
] as const

export function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":")
}

export function queueTitle(slot: MockQueueSlot): string {
  return slot.level > 0 ? `${slot.name} ${slot.level}級` : slot.name
}
