/**
 * P0 追加：主城世界層名牌顯示名。
 * 名牌文字來自紅線檔 `data/cityLayoutV3.json` 的 `label`（不可改），
 * 故在渲染出口統一映射，做到「校場 → 點兵校場」、「兵營倉庫 → 徵兵營」、
 * 「馬廐 → 墨家書院」，而 id／紅線檔維持零改動。
 *
 * WP-36B：Gemini／Kerry 拍板，將既有 `stable`（馬廐／驛站）熱區指派為「墨家書院」，
 * 取代「另開第 17 區」方案；熱區多邊形、Lv.X 名牌與升級曲線全部沿用，紅線檔零改。
 */
export const ZONE_DISPLAY_NAME: Record<string, string> = {
  校場: "點兵校場",
  兵營倉庫: "徵兵營",
  馬廐: "墨家書院",
  馬廄: "墨家書院",
  stable: "墨家書院",
}

export function zoneDisplayName(label: string): string {
  return ZONE_DISPLAY_NAME[label] ?? label
}

/** WP-36B：書院 zone 常量，供建造隊列、任務導引與點擊分流共用。 */
export const ACADEMY_ZONE_ID = "stable"
export const ACADEMY_NAME = "墨家書院"

export function isAcademyZone(zone: string): boolean {
  return zone === ACADEMY_ZONE_ID || zone === "馬廐" || zone === "馬廄" || zone === ACADEMY_NAME
}
