/**
 * P0 追加：主城世界層名牌顯示名。
 * 名牌文字來自紅線檔 `data/cityLayoutV3.json` 的 `label`（不可改），
 * 故在渲染出口統一映射，做到「校場 → 點兵校場」、「兵營倉庫 → 徵兵營」，
 * 而 id／紅線檔維持零改動。
 */
export const ZONE_DISPLAY_NAME: Record<string, string> = {
  校場: "點兵校場",
  兵營倉庫: "徵兵營",
}

export function zoneDisplayName(label: string): string {
  return ZONE_DISPLAY_NAME[label] ?? label
}
