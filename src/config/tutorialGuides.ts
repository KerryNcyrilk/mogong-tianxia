/**
 * WP-53D／Item 55：新手引導三段書面語解說＋十座後期建築與七兵種「墨青禾」解鎖引導資料（單一真相）。
 *
 * 純資料與純函式，零 UI／零副作用；數值與門檻嚴格對齊：
 * - `src/config/progression.ts`（FACILITY_GOV、UNIT_BUILDING_UNLOCK、generalSlotGovLevel）
 * - `src/config/altar.ts`、`src/config/scenic.ts`、`src/config/market.ts`、`src/config/stable.ts`
 * - `src/config/techTree.ts`、`src/config/forge.ts`、`src/config/generals75.ts`、`src/config/northGateDefense.ts`
 * - `src/combat/traits.ts`、`src/combat/board.ts`、`src/config/troopCaps.ts`（WP-Balance）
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
      "市集、酒館、工坊、書院、馬廄、亭院、池塘、寶塔、北門塔、起神壇：隨官府升級逐一開放。",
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
  /** 向後相容摘要（既有測試與簡版視圖共用）。 */
  body: string
  kind: "building" | "unit"
  /** 頂欄徽章文案（新建築解鎖／新兵種解鎖）。 */
  tag: string
  /** 解鎖來源（例：官府 Lv.3、徵兵營 Lv.3）。 */
  unlockSource?: string
  /** 兵種或建築核心數值膠囊（例：移 2 · 射 4 · 遠距壓制）。 */
  statsLine?: string
  /** 墨青禾開場提點對白。 */
  qingheVoice: string
  /** 核心特色條列。 */
  specialties: readonly string[]
  /** 實戰玩法重點提示。 */
  playstyle: string
  /** 建築插畫鍵（buildingArt）或兵種圖示鍵（HUD.unit）。 */
  iconKey?: string
}

/** WP-59D／WP-Balance：七兵種解鎖「墨青禾」定位與實戰玩法詳解（每個兵種只教一次）。 */
export const UNIT_GUIDES: Readonly<Record<string, BuildingGuide>> = {
  blade: {
    id: "unit_blade",
    title: "刀兵",
    body: "徵兵營 Lv.1：移 3 射 1；廉價主力、對戟兵額外 +4% 破陣（合計 ×1.30）。開荒補線、正面切開敵方長戟陣。",
    kind: "unit",
    tag: "新兵種解鎖",
    unlockSource: "徵兵營 Lv.1",
    statsLine: "移 3 · 射 1 · 近戰主力",
    qingheVoice: "主公，刀兵乃我墨城開荒立軍之本，造價低廉、補員迅捷，最適合先穩住前線。",
    specialties: [
      "廉價主力：基礎徵召成本低、上限充裕，初期最快成軍。",
      "破陣斬戟：對戟兵額外 +4% 破陣傷害（疊加克制合計 ×1.30）。",
    ],
    playstyle: "開荒補線、正面切開敵方長戟陣；搭配後排弓兵與學者形成穩健陣型。",
    iconKey: "blade",
  },
  shield: {
    id: "unit_shield",
    title: "盾兵",
    body: "徵兵營 Lv.2：移 2 射 1；高血高防、遠程／法術減傷 40%、長柄戟兵減傷 31%、抗騎兵衝鋒再減傷 50%。",
    kind: "unit",
    tag: "新兵種解鎖",
    unlockSource: "徵兵營 Lv.2",
    statsLine: "移 2 · 射 1 · 重甲前排",
    qingheVoice: "重盾已成列。把它頂在陣前，無論箭雨還是鐵騎衝陣，都能替後排死死撐住。",
    specialties: [
      "高血高防：全軍最堅實前排，徵兵營上限為刀兵 85%。",
      "遠程／法術減傷 40%：對射程 ≥3 攻擊（弓兵、學者）大幅減傷。",
      "長柄戟兵減傷 31%：正面抵擋 2 格長兵穿刺。",
      "抗騎兵衝鋒：騎兵觸發衝鋒後，對盾兵再減傷 50%。",
    ],
    playstyle: "頂於最前排築盾牆，專扛弓箭、法術與騎兵衝鋒，保護後排弓兵與學者。",
    iconKey: "shield",
  },
  bow: {
    id: "unit_bow",
    title: "弓兵",
    body: "徵兵營 Lv.3：移 2 射 4；開戰首攻前須先「拉弓」準備 1 回合（準備一次後本場常駐），搶佔高地射程 +1（達 5 格）且傷害 +15%。",
    kind: "unit",
    tag: "新兵種解鎖",
    unlockSource: "徵兵營 Lv.3",
    statsLine: "移 2 · 射 4 · 遠距壓制",
    qingheVoice: "連弩弓手就位了！切記基礎射程為 4 格，首攻前須先拉弓蓄勢，佔住高地才真正懾人。",
    specialties: [
      "四格遠距壓制：基礎射程 4 格、移速 2 格，先手消耗敵軍主力。",
      "首攻「拉弓」準備：開戰首次攻擊前須先「拉弓」1 回合，準備一次後本場常駐。",
      "高地／箭樓增益：搶佔高地可射程 +1（達 5 格）且遠程傷害 +15%。",
    ],
    playstyle: "開局搶高地或躲盾兵後先拉弓就位，遠距點殺脆皮、忌被貼身。",
    iconKey: "bow",
  },
  halberd: {
    id: "unit_halberd",
    title: "戟兵",
    body: "徵兵營 Lv.4：移 3 射 1–2；2 格隔位刺擊不受近戰反擊，對騎兵額外 +50% 毀滅反制。",
    kind: "unit",
    tag: "新兵種解鎖",
    unlockSource: "徵兵營 Lv.4",
    statsLine: "移 3 · 射 1–2 · 長柄反騎",
    qingheVoice: "長戟列陣，兩步之外皆成禁區。敵軍敢派騎兵突陣，便讓他們撞上鐵林。",
    specialties: [
      "隔位刺擊：射程 1–2 格，於 2 格距離攻擊不受近戰反擊。",
      "長柄反騎 +50%：對騎兵額外 +50% 毀滅反制傷害（疊加既有克制）。",
    ],
    playstyle: "緊貼盾兵身後隔格補刀、鎮守側翼反制敵方重騎，避開敵方刀兵正面對砍。",
    iconKey: "halberd",
  },
  cavalry: {
    id: "unit_cavalry",
    title: "騎兵",
    body: "馬廄 Lv.1：移 5 射 1；全軍最快 5 格機動，本回合移動 ≥2 格即觸發「衝鋒」+15% 傷害。",
    kind: "unit",
    tag: "新兵種解鎖",
    unlockSource: "馬廄 Lv.1",
    statsLine: "移 5 · 射 1 · 高速突擊",
    qingheVoice: "良駒入廄，主公終於有奇兵可調！務必從側翼切入，莫要硬撞長戟與重盾。",
    specialties: [
      "極速機動：移 5 射 1，全軍最快 5 格機動力，直插敵方脆弱後排。",
      "衝鋒加傷：本回合移動 ≥2 格即觸發「衝鋒」+15% 傷害。",
      "馬廄連動：馬廄每升 1 級騎兵攻擊 +3%，行軍更省時。",
    ],
    playstyle: "側翼繞後突襲敵方弓兵與學者，切忌正面硬撞敵方盾兵（抗衝減 50%）與戟兵（反騎 +50%）。",
    iconKey: "cavalry",
  },
  scholar: {
    id: "unit_scholar",
    title: "學者",
    body: "墨家書院 Lv.3：移 2 射 4；法術普攻完全無視敵方物理防禦（重甲盾兵天敵），首攻前須先「詠唱」1 回合（詠唱一次後本場常駐）。",
    kind: "unit",
    tag: "新兵種解鎖",
    unlockSource: "墨家書院 Lv.3",
    statsLine: "移 2 · 射 4 · 法術破甲",
    qingheVoice: "書院碩學願隨軍出陣。遇上難啃的重甲鐵桶，只需讓他們安心詠唱，自有奇效。",
    specialties: [
      "無視物防：法術普攻完全無視敵方物理防禦，重甲盾兵天敵。",
      "首攻「詠唱」準備：首攻前須先「詠唱」1 回合，詠唱一次後本場常駐。",
      "四格法術射程：可於高地享射程 +1 與傷害 +15% 加成。",
    ],
    playstyle: "後排安全詠唱、盾戟護航，專破高防重甲鐵桶陣；忌被敵騎繞後突襲。",
    iconKey: "scholar",
  },
  beast: {
    id: "unit_beast",
    title: "機關神獸",
    body: "起神壇 Lv.1：移 4 射 1–2；高攻高血且不受任何兵種克制，全營編制上限鎖定 20 尊。",
    kind: "unit",
    tag: "新兵種解鎖",
    unlockSource: "起神壇 Lv.1",
    statsLine: "移 4 · 射 1–2 · 上限 20 尊",
    qingheVoice: "青銅神獸已自神壇啟封！世間兵種相剋皆難制其鋒芒，惟存世稀少，當慎用於決戰。",
    specialties: [
      "無視克制：高攻高血，不受任何兵種克制關係限制。",
      "稀缺上限：全營編制上限鎖定 20 尊，不隨徵兵營或人口成長。",
      "彈性射程：移 4 射 1–2，兼具突進壓制與隔格攻堅。",
    ],
    playstyle: "攻堅破陣王牌，無懼克制陣容，建議搭配「守禦陣」減低珍稀兵種戰損。",
    iconKey: "beast",
  },
}

/** 取得今次新解鎖、且未解說過的全部兵種引導（保留順序、依 id 去重）。 */
export function freshUnitGuides(
  fresh: readonly string[],
  guided: readonly string[],
): BuildingGuide[] {
  const seen = new Set(guided)
  const out: BuildingGuide[] = []
  for (const id of fresh) {
    const guide = UNIT_GUIDES[id]
    if (!guide || seen.has(guide.id)) continue
    seen.add(guide.id)
    out.push(guide)
  }
  return out
}

/** WP-59D：取今次新解鎖、且未解說過的首個兵種引導（相容既有呼叫）。 */
export function nextUnitGuide(fresh: readonly string[], guided: readonly string[]): BuildingGuide | null {
  return freshUnitGuides(fresh, guided)[0] ?? null
}

/** 後期 10 座建築解鎖時的一次性「墨青禾」引導（每座只教一次）。 */
export const BUILDING_GUIDES: Readonly<Record<string, BuildingGuide>> = {
  market: {
    id: "market",
    title: "市集",
    body: "以糧、木、鐵、石、刀幣五類資源互兌（基準匯率 2:1）；每 15 分鐘輪換行情快報，受季節影響匯率，升級可減免交易折耗。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.2",
    statsLine: "五資互兌 · 15 分鐘輪換行情",
    qingheVoice: "城中開市了！缺糧補糧、缺石換石，懂得看準行情低買高賣，便不愁興築斷料。",
    specialties: [
      "五類資源互兌：糧、木、鐵、石、刀幣可自由兌換（基準匯率 2:1）。",
      "即時行情與季節：每 15 分鐘輪換快報，四季變化會影響兌換匯率。",
      "升級減折耗：市集每升 1 級減免 2.5% 折耗（Lv.15 封頂 65%）。",
    ],
    playstyle: "平時多留意賤價快報屯入緊缺資源；往返兌換有手續費下限，切忌無謂來回倒手。",
    iconKey: "market",
  },
  tavern: {
    id: "tavern",
    title: "酒館",
    body: "尋訪並招募麾下武將，名冊不設上限、開通即解鎖第 2 武將出戰位、可於頂欄升級酒館解鎖紅／金／暗金名將；設宴可回復精神力。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.3",
    statsLine: "名冊不設上限 · 解鎖第 2 出戰位",
    qingheVoice: "酒館落成，天下游俠與名將皆聞風而至！主公大可廣納賢才，不必再拘泥名冊人數。",
    specialties: [
      "名冊不設上限：招募武將無人數限制，聲望僅決定同時上陣出戰位。",
      "開通即解鎖第 2 武將出戰位：編成雙將同赴戰場，戰力倍增。",
      "頂欄升級解鎖名將：Lv.2／3 開放紅將、Lv.5 開放金將、Lv.10 開放暗金名將。",
      "尋訪與設宴：支援免費冷卻尋訪、玉石重金尋訪（30 玉必出紅將以上）及設宴回精神力。",
    ],
    playstyle: "酒館一成便先添第 2 位主力將領入陣，日後隨資源充盈逐步升館追尋金、暗金統帥。",
    iconKey: "tavern",
  },
  workshop: {
    id: "workshop",
    title: "工坊",
    body: "鍛造與強化武將裝備（+1～+10，每級六維 +10%）；+6～+10 失敗不碎不降並累積祝福保底，另支援朱紅／鎏金／暗金定向鍛造。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.3",
    statsLine: "裝備 +10 · 失敗不碎不降",
    qingheVoice: "爐火已燃，工匠備齊了百煉工具。好馬配好鞍，趁早替主力武將打造稱手兵甲。",
    specialties: [
      "安全強化 +1～+10：每級基礎六維 +10%，+1～+5 百分百必成。",
      "祝福值保底：+6～+10 失敗不碎裝、不降級，祝福 +20 點、滿 100 必成。",
      "定向鍛造：可消耗碎片、生鐵與刀幣進行朱紅／鎏金／暗金定向打造（暗金不重複）。",
    ],
    playstyle: "前期先把主力武將全身強化至 +5 拿滿穩賺加成，存夠百煉碎片再衝定向神裝。",
    iconKey: "workshop",
  },
  gate_n: {
    id: "gate_n",
    title: "北門塔",
    body: "集結出征、北門守城與《山河卷》遠征三大入口；派駐武將與守兵可影響四檔警戒機率，升至 Lv.2 後開啟北門告急與突發事件。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.3",
    statsLine: "出征 · 北門守城 · 山河卷遠征",
    qingheVoice: "北門城樓開啟！從此無論是出征《山河卷》開疆，還是駐軍守城迎敵，皆由這裡發令。",
    specialties: [
      "出征與《山河卷》遠征：主線戰役與山河圖遠征的城防總入口。",
      "北門守城駐防：駐防武將與兵力決定四檔警戒機率（空虛／薄弱／戒備／固若金湯）。",
      "Lv.2 告急門檻：北門塔升至 Lv.2 後開啟北門告急與突發巡防／圍城事件。",
    ],
    playstyle: "出征《山河卷》前記得依戰力調整駐防；欲承接北門守城烽火與勳章，先穩住兵力再升 Lv.2。",
    iconKey: "gate_n",
  },
  stable: {
    id: "stable",
    title: "馬廄",
    body: "建成 Lv.1 即解鎖「騎兵」徵兵；每升 1 級騎兵攻擊 +3%、全軍神速 +1、行軍減時 −2%（封頂 30%），每日可伯樂相馬 3 次。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.4",
    statsLine: "Lv.1 解鎖騎兵 · 每日相馬 3 次",
    qingheVoice: "駿馬嘶鳴，我墨城終於能編練精騎！日後遠行赴戰與側翼包抄，皆仰賴此處。",
    specialties: [
      "解鎖騎兵：馬廄建成 Lv.1 即可於徵兵營徵召全軍最快的騎兵。",
      "全軍行軍與戰力：每級騎兵攻擊 +3%、全軍神速 +1、行軍減時 −2%（封頂 30%）。",
      "伯樂相馬：每日 3 次耗少量糧食，有機會獲得坐騎裝備、精鐵碎片或刀幣。",
    ],
    playstyle: "每日別忘相馬領取坐騎與碎片；搭配《山河卷》出征與騎兵繞後衝鋒收益極佳。",
    iconKey: "stable",
  },
  pavilion: {
    id: "pavilion",
    title: "亭院",
    body: "解鎖「武將掛機修煉」並安置訪客與名士雅集；建成後主城開始觸發隨機奇遇事件，並隨亭院等級提升武將掛機修煉經驗加成。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.4",
    statsLine: "武將掛機修煉 · 開啟隨機奇遇",
    qingheVoice: "亭院靜雅，既是諸將靜心掛機修煉之所，四方賢士與異聞亦會駐足於此，往後城中時有奇遇降臨。",
    specialties: [
      "解鎖「武將掛機修煉」：安排武將 1／4／8 小時掛機修煉，每升 1 級修煉經驗額外 +4%（Lv.15 達 ×1.56）。",
      "開啟「主城隨機奇遇事件」：建成 Lv.1 後主城解鎖隨機奇遇，並每 6 小時迎來名士雅集。",
      "雅集擇策獎勵：依選項換取聲望、糧木鐵石、經驗或全員精神力回復。",
    ],
    playstyle: "優先建成亭院同時啟用武將掛機修煉與主城隨機奇遇；長期練將時升級亭院可顯著放大修煉經驗收益。",
    iconKey: "pavilion",
  },
  academy: {
    id: "academy",
    title: "墨家書院",
    body: "研習內政 4、軍事 5、城防 3 共 12 項墨經科技（單機即時研習）；書院升至 Lv.3 即解鎖法術兵種「學者」徵兵。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.5",
    statsLine: "12 項墨經科技 · Lv.3 解鎖學者",
    qingheVoice: "書院典籍開卷了！內政興產與軍事練兵皆藏於十二篇墨經之中，升至三級更可招募學者。",
    specialties: [
      "12 項科技樹：涵蓋內政 4、軍事 5、城防 3，書院 Lv.5 全數解鎖，即時研習免等待。",
      "Lv.3 解鎖學者：開放無視物理防禦的法術遠程兵種「學者」徵兵。",
      "長期全城增益：資源增產、兵種攻防、城牆減傷與行軍減時皆可層層疊加。",
    ],
    playstyle: "先點滿內政增產科技滾動經濟，同步衝書院 Lv.3 解鎖學者以克制高防重甲敵陣。",
    iconKey: "academy",
  },
  pond: {
    id: "pond",
    title: "池塘",
    body: "水韻聚福，每升 1 級農田糧產 +2.5%（Lv.15 達 +35%）；每日可垂釣 1 次，五檔獎池含玉石、刀幣、糧木、營造加速與回精神。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.5",
    statsLine: "農田 +2.5%/級 · 每日垂釣 1 次",
    qingheVoice: "城隅碧波初現！這方池塘不僅潤澤全城農田，主公閒暇垂釣一番，說不定還能撈起墨家殘簡呢。",
    specialties: [
      "農田糧產光環：每升 1 級農田糧產額外 +2.5%（Lv.15 最高 +35%）。",
      "每日垂釣 1 次：五檔獎池涵蓋錦鯉躍水（玉石＋聲望）、沉箱古錢（刀幣）、浮木良材（糧木）、墨家殘簡（營造加速）與靜心清泉（全員精神回滿）。",
    ],
    playstyle: "每日順手垂釣一次穩拿免費玉石或加速；糧食吃緊時升級池塘可放大全城農田產能。",
    iconKey: "pond",
  },
  shrine: {
    id: "shrine",
    title: "墨家鎮城塔",
    body: "逐層挑戰 15 層寶塔試煉（第 6 層起兩隊、第 11 層起三隊），首通可得聲望、玉石與生鐵；升級提供全軍暴擊與防禦光環。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.5",
    statsLine: "15 層試煉 · 全軍暴擊＋防禦光環",
    qingheVoice: "鎮城塔聳立於城心，塔中機關層層遞進。每破一關既有厚賞，更能為全軍鑄就護體光環。",
    specialties: [
      "15 層寶塔試煉：第 1–5 層單隊、6–10 層雙隊、11–15 層三隊；首通賞賜聲望、玉石與生鐵。",
      "全軍常駐光環：每升 1 級提供全軍暴擊 +0.8%、防禦 +1.5%。",
    ],
    playstyle: "戰力每次突破就上塔推進首通領玉石與聲望；重複挑戰只掉少量鐵玉，無須反覆刷層。",
    iconKey: "shrine",
  },
  altar: {
    id: "altar",
    title: "起神壇",
    body: "建成 Lv.1 即解鎖終極兵種「機關神獸」徵兵，並恢復四季天氣粒子與季節加成；隨等級開放祈天轉季、香火兌換與神獸祝福。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "官府 Lv.6",
    statsLine: "Lv.1 解鎖神獸 · 啟用四季加成",
    qingheVoice: "青銅鼎立，四時氣韻隨之復甦！神壇既成，不僅可啟封機關神獸，更能祈天轉季、庇佑全軍。",
    specialties: [
      "Lv.1 解鎖機關神獸：啟封不受兵種克制、上限鎖 20 尊的終極王牌兵種。",
      "恢復四季加成：建成後啟用四季天氣粒子與季節資源／行軍修正。",
      "進階祭禮：Lv.3 開放祈天轉季、Lv.4 開放香火獻祭兌換急築令／碎片／玉石、Lv.5 開放指定兵種神獸祝福（攻防 +10%，24 小時）。",
    ],
    playstyle: "優先起壇 Lv.1 同時解鎖神獸與四季紅利；決戰強敵前再以 Lv.5 祝福強化核心兵種。",
    iconKey: "altar",
  },
  infirmary: {
    id: "infirmary",
    title: "醫館",
    body: "徵兵營 Lv.3 解鎖；建成後戰鬥陣亡兵力 30% 轉入醫館傷兵床，可以 35% 糧幣低成本加速治療歸隊，與「守禦陣」串聯嚴格守恆。",
    kind: "building",
    tag: "新建築解鎖",
    unlockSource: "徵兵營 Lv.3",
    statsLine: "30% 陣亡轉傷兵 · 35% 糧幣加速治療",
    qingheVoice: "墨城醫館開診了！往後沙場折損的將士不再白白流失，搶救回醫館以糧幣調養便能重披戰甲。",
    specialties: [
      "30% 陣亡轉傷兵：醫館建成 Lv.1 起，戰鬥陣亡兵力 30% 轉入傷兵床（Lv.1→15 床位 300→4,500，滿床溢出轉永久陣亡）。",
      "低成本加速治療：僅耗重徵 35% 糧食與刀幣（免鐵木石玉），醫館升級可將治療耗時減免 -20% 至 -65%。",
      "與「守禦陣」串聯嚴格守恆：先依守禦陣救回 40% 直返兵營，餘下 60% 再由醫館搶救 30%（即 18%），合計救回 58%、永久陣亡 42%，絕不憑空增兵。",
    ],
    playstyle: "大戰前後記得及時「一鍵全治」騰空傷兵床，避免滿床溢出；攻堅高戰損關卡建議搭配「守禦陣」壓低永久折損。",
    iconKey: "infirmary",
  },
}

/** 取得今次新解鎖、且尚未教過的全部建築引導（保留順序、依 id 去重）。 */
export function freshBuildingGuides(
  freshIds: readonly string[],
  guided: readonly string[],
): BuildingGuide[] {
  const seen = new Set(guided)
  const out: BuildingGuide[] = []
  for (const id of freshIds) {
    const guide = BUILDING_GUIDES[id]
    if (!guide || seen.has(guide.id)) continue
    seen.add(guide.id)
    out.push(guide)
  }
  return out
}

/**
 * 由「現時已解鎖」與「已教過」兩份清單，找出下一個需要單步引導的建築（相容既有呼叫）。
 * 回傳 null 代表全部教過或未解鎖新東西。
 */
export function nextBuildingGuide(
  unlockedIds: readonly string[],
  guided: readonly string[],
): BuildingGuide | null {
  return freshBuildingGuides(unlockedIds, guided)[0] ?? null
}
