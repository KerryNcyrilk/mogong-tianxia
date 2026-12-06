/**
 * WP-53D：新手引導三段書面語解說＋後期建築單步引導資料。
 *
 * 純資料與純函式，零 UI／零副作用；CityScreen 只負責按步顯示與持久化去重。
 */

export interface TutorialCard {
  id: "dossier" | "hud" | "zones"
  title: string
  lines: readonly string[]
}

export const TUTORIAL_CARDS: readonly TutorialCard[] = [
  {
    id: "dossier",
    title: "墨門卷宗",
    lines: [
      "右上「墨門卷宗」列出主線任務：完成條件、賞賜與「領取」按鈕。",
      "卷宗只記錄已解鎖的目標；未輪到的建築不會提前出現。",
      "完成一步即可領取賞賜，資源會即時入庫。",
    ],
  },
  {
    id: "hud",
    title: "主城介面",
    lines: [
      "左上：君主名號、聲望、爵位、民心，以及七項資源存量。",
      "左下：麾下武將、兵力與兵種存量；點兵校場可編隊出征。",
      "底欄：營造與徵兵隊列、聊天與事件訊息。",
    ],
  },
  {
    id: "zones",
    title: "建築職能",
    lines: [
      "官府：提升全城上限，解鎖後續建築與功能。",
      "農田、森林、石窟、礦山：糧、木、石、鐵四項產出。",
      "民居：人口上限；徵兵營：徵召兵員；點兵校場：編隊出征。",
      "市集、酒館、工坊、書院、馬廄、亭院、寶塔、北門塔：隨官府升級逐一開放。",
    ],
  },
]

/** 哪一步先彈哪張解說卡（每張只彈一次，見 CityScreen 的 cardSeen）。 */
export function cardForStep(step: number): TutorialCard | null {
  if (step === 1) return TUTORIAL_CARDS[0] ?? null
  if (step === 2) return TUTORIAL_CARDS[1] ?? null
  if (step === 6) return TUTORIAL_CARDS[2] ?? null
  return null
}

export interface BuildingGuide {
  id: string
  title: string
  body: string
}

/** 後期建築解鎖時的一次性單步引導（每座只教一次）。 */
export const BUILDING_GUIDES: Readonly<Record<string, BuildingGuide>> = {
  market: { id: "market", title: "市集", body: "以刀幣兌換糧、木、石、鐵；季節與奇遇會影響匯率。" },
  tavern: { id: "tavern", title: "酒館", body: "尋訪並招募武將，受爵位上限限制；設宴可回復精神力。" },
  workshop: { id: "workshop", title: "工坊", body: "鍛造與強化裝備，提升武將戰力。" },
  academy: { id: "academy", title: "墨家書院", body: "研究科技樹，為全城提供長期加成。" },
  stable: { id: "stable", title: "馬廄", body: "培育騎兵，提升騎兵徵召速度與戰力。" },
  pavilion: { id: "pavilion", title: "亭院", body: "安置訪客與雅集，換取聲望與資源。" },
  shrine: { id: "shrine", title: "墨家鎮城塔", body: "逐層挑戰寶塔，通關可獲全軍光環加成。" },
  gate_n: { id: "gate_n", title: "北門塔", body: "城防駐守與出征入口；駐防武將可抵禦北門來犯。" },
  altar: { id: "altar", title: "起神壇", body: "建成後恢復四季天氣粒子與季節加成。" },
}

/**
 * 由「現時已解鎖」與「已教過」兩份清單，找出下一個需要單步引導的建築。
 * 回傳 null 代表全部教過或未解鎖新東西。
 */
export function nextBuildingGuide(
  unlockedIds: readonly string[],
  guided: readonly string[],
): BuildingGuide | null {
  for (const id of unlockedIds) {
    if (guided.includes(id)) continue
    const guide = BUILDING_GUIDES[id]
    if (guide) return guide
  }
  return null
}
