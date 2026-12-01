/**
 * P0 追加：主城世界層名牌顯示名。
 * 名牌文字來自紅線檔 `data/cityLayoutV3.json` 的 `label`（不可改），
 * 故在渲染出口統一映射，做到「校場 → 點兵校場」、「兵營倉庫 → 徵兵營」。
 *
 * WP-36B 覆寫（2026-12-02）：墨家書院獨立成第 17 區 `academy`，
 * `stable`（馬廐）還原原樣，不再做任何映射。
 */
export const ZONE_DISPLAY_NAME: Record<string, string> = {
  校場: "點兵校場",
  兵營倉庫: "徵兵營",
}

export function zoneDisplayName(label: string): string {
  return ZONE_DISPLAY_NAME[label] ?? label
}

/** WP-36B：書院 zone 常量（獨立第 17 區），供建造隊列、任務導引與點擊分流共用。 */
export const ACADEMY_ZONE_ID = "academy"
export const ACADEMY_NAME = "墨家書院"

export function isAcademyZone(zone: string): boolean {
  return zone === ACADEMY_ZONE_ID || zone === ACADEMY_NAME
}
