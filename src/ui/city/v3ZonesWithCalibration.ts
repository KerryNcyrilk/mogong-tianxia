import type { V3Zone } from "../../demo/cityV3.ts"

/** 校準器快照入面同 zone 有關嘅欄位。 */
export interface CalZoneLike {
  id: string
  polygon: readonly (readonly [number, number])[]
  badgeOffset: readonly [number, number]
}

export interface CalSnapshotLike {
  zones: readonly CalZoneLike[]
}

/**
 * 靜態 cityLayoutV3.json 嘅 zone 疊上校準器覆寫：
 * polygon 直接換成手繪結果，名牌用「原點＋偏移」。
 * 校準器冇該區就沿用原檔，還原即回預設。
 */
export function zonesWithCalibration(base: readonly V3Zone[], cal: CalSnapshotLike): V3Zone[] {
  return base.map((zone) => {
    const hit = cal.zones.find((item) => item.id === zone.id)
    if (!hit) return zone
    const polygon = hit.polygon.map((point) => [point[0], point[1]] as [number, number])
    return {
      ...zone,
      polygon: polygon.length >= 3 ? polygon : zone.polygon,
      badge: [zone.badge[0] + hit.badgeOffset[0], zone.badge[1] + hit.badgeOffset[1]],
    }
  })
}
