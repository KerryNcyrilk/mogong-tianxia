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
      "引導完成後，左上「墨門卷宗」會自動展開，列出主線任務的完成條件、賞賜與「領取」按鈕。",
      "卷宗只記錄已解鎖的目標；未輪到的建築不會提前出現，完成一步即可領取賞賜。",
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

/** WP-59D：解鎖兵種時的一次性定位與克制解說（每個兵種只教一次）。 */
export const UNIT_GUIDES: Readonly<Record<string, BuildingGuide>> = {
  blade: { id: "unit_blade", title: "刀兵解鎖", body: "近戰中堅：正面衝鋒、守土最基本，廉宜量大。" },
  bow: { id: "unit_bow", title: "弓兵解鎖", body: "五格遠射：先手消耗敵軍，忌被近身。" },
  shield: { id: "unit_shield", title: "盾兵解鎖", body: "高防低攻：頂在最前吸收傷害，為弓兵護航。" },
  halberd: { id: "unit_halberd", title: "戟兵解鎖", body: "兩格長兵：隔位支援，正面剋制騎兵衝鋒。" },
  cavalry: { id: "unit_cavalry", title: "騎兵解鎖", body: "高速突進：一回合直插敵陣後排，專斬弓兵學者。" },
  scholar: { id: "unit_scholar", title: "學者解鎖", body: "四格術法：範圍壓制與增益，皮薄需盾兵保護。" },
  beast: { id: "unit_beast", title: "神獸解鎖", body: "神壇神獸：高血高壓、數量稀少，攻堅破陣之用。" },
}

/** WP-59D：取今次新解鎖、且未解說過的兵種（一次只教一個）。 */
export function nextUnitGuide(fresh: readonly string[], guided: readonly string[]): BuildingGuide | null {
  for (const id of fresh) {
    const guide = UNIT_GUIDES[id]
    if (guide && !guided.includes(guide.id)) return guide
  }
  return null
}

/** 後期建築解鎖時的一次性單步引導（每座只教一次）。 */
export const BUILDING_GUIDES: Readonly<Record<string, BuildingGuide>> = {
  market: { id: "market", title: "市集", body: "以刀幣兌換糧、木、石、鐵；季節與奇遇會影響匯率。" },
  tavern: { id: "tavern", title: "酒館", body: "尋訪並招募武將，受爵位上限限制；設宴可回復精神力。" },
  workshop: { id: "workshop", title: "工坊", body: "鍛造與強化裝備，提升武將戰力。" },
  academy: { id: "academy", title: "墨家書院", body: "研究科技樹，為全城提供長期加成。" },
  stable: { id: "stable", title: "馬廄", body: "培育騎兵，提升騎兵徵召速度與戰力。" },
  pavilion: { id: "pavilion", title: "亭院", body: "安置訪客與雅集，建成後主城開始觸發隨機奇遇事件，並換取聲望與資源。" },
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
