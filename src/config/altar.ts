/**
 * WP-55B：起神壇。
 *
 * 神壇唔入 `FACILITIES`／`LATE_FACILITY_IDS`：登記表同 `data/cityLayoutV3.json`
 * 嘅 17 個熱區嚴格一對一（紅線檔唔改），神壇係 WP-53B 預留、WP-55B 落地嘅
 * 額外特殊建築，熱區由 `V3WorldLayer` 以 UI 疊層畫，唔佔校準資料。
 */

import type { ProgressionInput } from "./progression.ts"

export const ALTAR = {
  id: "altar",
  label: "起神壇",
  /** 官府 Lv.5／階段三・強兵解鎖。 */
  unlockGov: 5,
  cost: { coin: 6000, wood: 800, stone: 600, iron: 200 },
  seconds: 300,
} as const

export function altarUnlocked(progression: ProgressionInput | undefined, govLevel: number): boolean {
  if (!progression) return Math.max(1, Math.round(govLevel)) >= ALTAR.unlockGov
  if (!progression.tutorialCompleted) return false
  return Math.max(1, Math.round(progression.govLevel)) >= ALTAR.unlockGov
}

export function altarLockNotice(progression: ProgressionInput | undefined, govLevel: number): string {
  if (progression && !progression.tutorialCompleted) return "🔒 未解鎖：完成新手引導後開啟"
  const gov = progression ? progression.govLevel : govLevel
  return `🔒 未解鎖：階段三·強兵（官府 Lv.${ALTAR.unlockGov}，現 Lv.${Math.max(1, Math.round(gov))}）`
}
