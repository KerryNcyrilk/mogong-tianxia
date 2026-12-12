/**
 * WP-60A：兵種顯示順序單一真相。
 *
 * `data/generals.json` 的 troops 陣列是歷史遺留次序（戟兵排第二），但戟兵自 WP-59D 起
 * 改為徵兵營 Lv.4 解鎖，夾在前期常用兵種中間會令人誤讀。顯示層一律改用「解鎖先後」：
 * 刀兵 → 盾兵 → 弓兵 → 戟兵 → 騎兵 → 學者 → 神獸（WP-62C：盾先於弓）。
 *
 * 只改顯示次序，不動數值、不動 `data/*.json`（紅線）。
 */
export const TROOP_DISPLAY_ORDER = ["blade", "shield", "bow", "halberd", "cavalry", "scholar", "beast"] as const

/** 依解鎖先後重排兵種列；未知兵種（日後新增）保持原序排在最尾。 */
export function orderedTroops<T extends { id: string }>(rows: readonly T[]): T[] {
  const rank = (id: string) => {
    const index = TROOP_DISPLAY_ORDER.indexOf(id as (typeof TROOP_DISPLAY_ORDER)[number])
    return index === -1 ? TROOP_DISPLAY_ORDER.length : index
  }
  return [...rows].sort((a, b) => rank(a.id) - rank(b.id))
}
