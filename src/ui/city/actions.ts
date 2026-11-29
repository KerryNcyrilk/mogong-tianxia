/**
 * WP-15 第 2 項：主城 HUD 零死掣。
 * 每個未有下一步動作的入口，統一回一句「【功能名稱】開發中，敬請期待」，
 * 令玩家每次點擊都有回應；文案集中在這裡，唔再散落 CityScreen 各分支。
 */
const LABELS: Readonly<Record<string, string>> = {
  "MOCK_任務": "任務",
  "MOCK_聯盟": "聯盟",
  "MOCK_競技": "競技",
  "MOCK_師徒": "師徒",
  "MOCK_組隊": "組隊",
  "MOCK_論壇": "論壇",
  "MOCK_幫助": "幫助",
  "MOCK_充值": "充值",
  "MOCK_商城": "商城",
  "MOCK_待建": "待建隊列",
  "MOCK_工坊": "工坊",
  "MOCK_馬廐": "馬廐",
  "MOCK_池塘": "池塘",
  "MOCK_亭院": "亭院",
  "MOCK_寶塔": "寶塔",
  "MOCK_探險": "探險",
  "MOCK_情報": "情報",
  "MOCK_世界": "聊天-世界",
  "MOCK_綜合": "聊天-綜合",
  "MOCK_私聊": "聊天-私聊",
}

/** 嚟自按鈕的 MOCK_<label> 訊息，換成人話標籤；未知一律去掉前綴。 */
export function messageLabel(message: string): string {
  const hit = LABELS[message]
  if (hit) return hit
  return message.startsWith("MOCK_") ? message.slice("MOCK_".length) : message
}

/** 統一「開發中」toast 文案。 */
export function underDevText(label: string): string {
  return `【${label}】開發中，敬請期待`
}

/** 由 MOCK_ 訊息直接出 toast 文案。 */
export function underDevOf(message: string): string {
  return underDevText(messageLabel(message))
}
