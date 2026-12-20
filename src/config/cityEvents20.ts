import type { ProgressionInput } from "./progression.ts"
import { FACILITIES, isUnlocked } from "./facilities.ts"
import { consumableOf } from "./itemsConsumable.ts"
import { isSeason, type Season } from "./seasons.ts"
import type { InternalState, ResourceKey } from "../internal/types.ts"
import type { RosterState } from "../general/types.ts"
import { grantItems, itemCount, takeItems } from "../general/treasury.ts"

export const CITY_EVENT_COOLDOWN_MS = 120 * 60 * 1000
export const CITY_EVENT_RECENT_LIMIT = 3

export type CityEventCategory = "raid" | "merchant" | "livelihood" | "mohist"

export type CityEventVfxCue =
  | "siege_beacon"
  | "merchant_gold"
  | "weather_snow"
  | "weather_drought"
  | "mohist_beam"

export type CityEventTroopId =
  | "blade"
  | "halberd"
  | "bow"
  | "shield"
  | "cavalry"
  | "scholar"
  | "beast"

export type CityEventBuffKey =
  | "foodProdMult"
  | "woodProdMult"
  | "ironStoneProdMult"
  | "coinTaxMult"
  | "popGrowthMult"
  | "recruitSpeedMult"
  | "marketRateMult"
  | "siegeDefenseBonus"

export interface ActiveCityEventBuff {
  id: string
  eventId: string
  label: string
  effect: Partial<Record<CityEventBuffKey, number>>
  startedAt: number
  expiresAt: number
}

export interface CityEventState {
  lastTriggeredAt: number
  recentIds: string[]
  activeBuffs: ActiveCityEventBuff[]
}

export interface CityEventBuffSpec {
  label: string
  durationMinutes: number
  effect: Partial<Record<CityEventBuffKey, number>>
}

export interface CityEventChoice {
  label: string
  desc: string
  cost: {
    resources?: Partial<Record<ResourceKey, number>>
    troops?: Partial<Record<CityEventTroopId, number>>
    items?: Record<string, number>
  }
  reward: {
    resources?: Partial<Record<ResourceKey, number>>
    troops?: Partial<Record<CityEventTroopId, number>>
    items?: Record<string, number>
    morale?: number
    prestige?: number
    buff?: CityEventBuffSpec
  }
}

export interface CityEventDef {
  id: string
  category: CityEventCategory
  title: string
  flavor: string
  reqBuilding?: { zoneId: string; minLv: number }
  allowedSeasons?: readonly Season[]
  vfxCue: CityEventVfxCue
  choices: readonly [CityEventChoice, CityEventChoice]
}

export interface CityEventBuffModifiers {
  foodProdMult: number
  woodProdMult: number
  ironStoneProdMult: number
  coinTaxMult: number
  popGrowthMult: number
  recruitTimeMult: number
  marketRateMult: number
  siegeDefenseBonus: number
}

export const CATEGORY_LABELS: Readonly<Record<CityEventCategory, string>> = {
  raid: "戰事突襲",
  merchant: "商賈訪客",
  livelihood: "民生天時",
  mohist: "墨家機緣",
}

const RESOURCE_LABELS: Readonly<Record<ResourceKey, string>> = {
  pop: "人口",
  jade: "玉石",
  coin: "刀幣",
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石頭",
}

const TROOP_LABELS: Readonly<Record<CityEventTroopId, string>> = {
  blade: "刀兵",
  halberd: "戟兵",
  bow: "弓兵",
  shield: "盾兵",
  cavalry: "騎兵",
  scholar: "學者",
  beast: "神獸",
}

const BUFF_KEYS: readonly CityEventBuffKey[] = [
  "foodProdMult",
  "woodProdMult",
  "ironStoneProdMult",
  "coinTaxMult",
  "popGrowthMult",
  "recruitSpeedMult",
  "marketRateMult",
  "siegeDefenseBonus",
]

export const NEUTRAL_CITY_EVENT_BUFF_MODS: CityEventBuffModifiers = {
  foodProdMult: 1,
  woodProdMult: 1,
  ironStoneProdMult: 1,
  coinTaxMult: 1,
  popGrowthMult: 1,
  recruitTimeMult: 1,
  marketRateMult: 1,
  siegeDefenseBonus: 0,
}

export const CITY_EVENTS_20: readonly CityEventDef[] = [
  // ── 戰事突襲（E01–E05） ──
  {
    id: "E01",
    category: "raid",
    title: "邊烽初警",
    flavor: "斥候自北疆馳報，秦國遊騎窺伺關外糧道，官府鼓角戒備。",
    reqBuilding: { zoneId: "gov", minLv: 1 },
    vfxCue: "siege_beacon",
    choices: [
      {
        label: "閉關固守",
        desc: "撥發守卒巡城口糧並嚴守四門，鼓舞全城軍民守志。",
        cost: { resources: { food: 60 } },
        reward: {
          morale: 3,
          prestige: 8,
          buff: { label: "固守戒嚴", durationMinutes: 30, effect: { siegeDefenseBonus: 0.08 } },
        },
      },
      {
        label: "募兵迎哨",
        desc: "撥發軍餉糧草召募義勇巡邊，充實前哨刀兵戰力。",
        cost: { resources: { coin: 200, food: 120 } },
        reward: { troops: { blade: 35 }, morale: 5, prestige: 18 },
      },
    ],
  },
  {
    id: "E02",
    category: "raid",
    title: "校場夜襲",
    flavor: "夜半營外驟聞馬蹄聲，點兵校場燈火通明，將士整甲以待。",
    reqBuilding: { zoneId: "drill", minLv: 1 },
    vfxCue: "siege_beacon",
    choices: [
      {
        label: "鳴鼓震懾",
        desc: "加派夜巡軍糧並擂鼓立威，收編驚散義從。",
        cost: { resources: { food: 80 } },
        reward: { troops: { blade: 20 }, morale: 4, prestige: 10 },
      },
      {
        label: "銳卒截擊",
        desc: "遣精銳刀兵伏擊夜襲敵騎，繳獲兵甲鍛材。",
        cost: { troops: { blade: 30 }, resources: { coin: 250 } },
        reward: { resources: { iron: 140 }, items: { item_iron_shard: 2 }, prestige: 22 },
      },
    ],
  },
  {
    id: "E03",
    category: "raid",
    title: "營壘搶修",
    flavor: "徵兵營外圍木柵經連番操練略有鬆動，遠方潰卒趁勢窺探。",
    reqBuilding: { zoneId: "barrack", minLv: 1 },
    allowedSeasons: ["summer", "autumn", "winter"],
    vfxCue: "siege_beacon",
    choices: [
      {
        label: "木石修繕",
        desc: "調撥良木加固營柵，順勢整肅新卒操演紀律。",
        cost: { resources: { wood: 100 } },
        reward: {
          morale: 4,
          prestige: 10,
          buff: { label: "整軍急訓", durationMinutes: 45, effect: { recruitSpeedMult: 0.15 } },
        },
      },
      {
        label: "急築強固",
        desc: "動用急築令趕工築壘並厚賞投效壯丁。",
        cost: { items: { item_rush_order: 1 }, resources: { coin: 180 } },
        reward: { troops: { blade: 60, shield: 20 }, prestige: 25 },
      },
    ],
  },
  {
    id: "E04",
    category: "raid",
    title: "北門拒敵",
    flavor: "朔風捲旗，秦軍先鋒試探北門城牆虛實，矢石一觸即發。",
    reqBuilding: { zoneId: "gate_n", minLv: 2 },
    allowedSeasons: ["autumn", "winter"],
    vfxCue: "siege_beacon",
    choices: [
      {
        label: "矢石壓陣",
        desc: "補充城頭檑木箭鏃，強化北門防禦工事。",
        cost: { resources: { wood: 260, iron: 120 } },
        reward: {
          morale: 6,
          prestige: 24,
          buff: { label: "北門鐵壁", durationMinutes: 60, effect: { siegeDefenseBonus: 0.12 } },
        },
      },
      {
        label: "重甲破鋒",
        desc: "遣盾兵死士出門反衝敵陣，奪回敵將輜重箱。",
        cost: { resources: { coin: 600 }, troops: { shield: 25 } },
        reward: { items: { item_iron_shard: 3, item_box_coin: 1 }, prestige: 35 },
      },
    ],
  },
  {
    id: "E05",
    category: "raid",
    title: "輕騎截糧",
    flavor: "敵軍輜重隊沿官道北返，馬廐斥候請命率騎突襲奪糧。",
    reqBuilding: { zoneId: "stable", minLv: 2 },
    allowedSeasons: ["spring", "summer", "autumn"],
    vfxCue: "siege_beacon",
    choices: [
      {
        label: "遠哨擾敵",
        desc: "以輕裝游騎沿途驚擾敵隊，迫敵棄財而遁。",
        cost: { resources: { food: 180 } },
        reward: { resources: { coin: 380 }, prestige: 16 },
      },
      {
        label: "鐵騎劫營",
        desc: "遣騎兵精銳直撲敵輜重中營，大獲糧鐵軍資。",
        cost: { troops: { cavalry: 20 }, resources: { coin: 350 } },
        reward: { resources: { food: 900, iron: 260 }, prestige: 32 },
      },
    ],
  },

  // ── 商賈訪客（E06–E10） ──
  {
    id: "E06",
    category: "merchant",
    title: "洛陽行商",
    flavor: "洛陽商隊車馬入城，沿民居巷陌求購林產並兜售遠方軍資。",
    reqBuilding: { zoneId: "house", minLv: 1 },
    vfxCue: "merchant_gold",
    choices: [
      {
        label: "平價互市",
        desc: "出讓部分備用木材與商隊交易，充實庫府刀幣。",
        cost: { resources: { wood: 90 } },
        reward: { resources: { coin: 240 }, prestige: 8 },
      },
      {
        label: "厚禮結納",
        desc: "出資採購遠方糧秣與生鐵，厚植城內儲備。",
        cost: { resources: { coin: 220 } },
        reward: { resources: { food: 320, iron: 100 }, prestige: 14 },
      },
    ],
  },
  {
    id: "E07",
    category: "merchant",
    title: "鹽鐵牙商",
    flavor: "齊魯鹽鐵大賈拜謁官府，願納商稅換取城內通關符節。",
    reqBuilding: { zoneId: "gov", minLv: 1 },
    allowedSeasons: ["spring", "autumn"],
    vfxCue: "merchant_gold",
    choices: [
      {
        label: "依律徵稅",
        desc: "給發通關符節食宿用度，並依墨城商律徵收市稅。",
        cost: { resources: { food: 50 } },
        reward: {
          resources: { coin: 240 },
          prestige: 8,
          buff: { label: "通商課稅", durationMinutes: 45, effect: { coinTaxMult: 0.2 } },
        },
      },
      {
        label: "大宗採辦",
        desc: "與商賈議定批發價格，一口氣購足生鐵與石材。",
        cost: { resources: { coin: 350 } },
        reward: { resources: { iron: 180, stone: 180 }, prestige: 16 },
      },
    ],
  },
  {
    id: "E08",
    category: "merchant",
    title: "西市奇貨",
    flavor: "秋高氣爽，市集百商雲集，胡商攜西域良材與兵書殘卷而來。",
    reqBuilding: { zoneId: "market", minLv: 2 },
    allowedSeasons: ["autumn"],
    vfxCue: "merchant_gold",
    choices: [
      {
        label: "平抑市價",
        desc: "撥款整頓市集牙行秩序，令各貨匯率更趨實惠。",
        cost: { resources: { coin: 300 } },
        reward: {
          prestige: 18,
          buff: { label: "秋市繁興", durationMinutes: 60, effect: { marketRateMult: 0.15 } },
        },
      },
      {
        label: "重金收珍",
        desc: "重金購入商隊秘藏典籍與急築令，入藏墨城寶庫。",
        cost: { resources: { coin: 800, food: 300 } },
        reward: { items: { item_exp_book: 1, item_rush_order: 1 }, prestige: 28 },
      },
    ],
  },
  {
    id: "E09",
    category: "merchant",
    title: "醉仙豪客",
    flavor: "酒館高朋滿座，一位佩劍豪客自稱攜有散落江湖的軍械與名駒。",
    reqBuilding: { zoneId: "tavern", minLv: 2 },
    vfxCue: "merchant_gold",
    choices: [
      {
        label: "濁酒相待",
        desc: "置辦酒食宴請豪客，結交四方遊俠並得贈旅資。",
        cost: { resources: { food: 220 } },
        reward: { resources: { coin: 450 }, morale: 5, prestige: 15 },
      },
      {
        label: "玉璧結義",
        desc: "以玉璧重金購下其名駒兵書，編入騎兵精銳。",
        cost: { resources: { jade: 12, coin: 400 } },
        reward: { troops: { cavalry: 25 }, items: { item_exp_book: 1 }, prestige: 30 },
      },
    ],
  },
  {
    id: "E10",
    category: "merchant",
    title: "遠商獻玉",
    flavor: "遠道商賈感念墨城商道清平，特攜和氏遺玉求換批文與護衛。",
    reqBuilding: { zoneId: "market", minLv: 3 },
    allowedSeasons: ["summer", "winter"],
    vfxCue: "merchant_gold",
    choices: [
      {
        label: "減稅通關",
        desc: "資助商旅修築驛道並廣開商路，獲贈美玉並增稅收。",
        cost: { resources: { coin: 500 } },
        reward: {
          resources: { jade: 8 },
          prestige: 20,
          buff: { label: "商路廣開", durationMinutes: 60, effect: { coinTaxMult: 0.25 } },
        },
      },
      {
        label: "護送換寶",
        desc: "抽調刀兵沿途護送商隊出境，贏得豐厚玉石與刀幣賞賜。",
        cost: { troops: { blade: 40 }, resources: { food: 400 } },
        reward: { resources: { jade: 15 }, items: { item_box_coin: 1 }, prestige: 34 },
      },
    ],
  },

  // ── 民生天時（E11–E15） ──
  {
    id: "E11",
    category: "livelihood",
    title: "春耕勸農",
    flavor: "時值農忙，田間水渠亟待疏浚，農官請官府撥付人力資糧共促收成。",
    reqBuilding: { zoneId: "farm", minLv: 1 },
    allowedSeasons: ["spring", "summer"],
    vfxCue: "weather_drought",
    choices: [
      {
        label: "組織民夫",
        desc: "徵調輕壯疏通溝渠，換取新穀充倉並提升農田收成。",
        cost: { resources: { pop: 10 } },
        reward: {
          resources: { food: 260 },
          prestige: 10,
          buff: { label: "風調雨順", durationMinutes: 60, effect: { foodProdMult: 0.25 } },
        },
      },
      {
        label: "賑貸農具",
        desc: "撥發刀幣與木材添置犁耙水車，大興農產。",
        cost: { resources: { coin: 180, wood: 120 } },
        reward: {
          resources: { food: 450 },
          morale: 4,
          buff: { label: "五穀豐登", durationMinutes: 90, effect: { foodProdMult: 0.35 } },
        },
      },
    ],
  },
  {
    id: "E12",
    category: "livelihood",
    title: "寒冬賑粥",
    flavor: "霜雪早臨，民居坊市寒氣逼人，百姓盼官府設棚施粥以安人心。",
    reqBuilding: { zoneId: "house", minLv: 1 },
    allowedSeasons: ["autumn", "winter"],
    vfxCue: "weather_snow",
    choices: [
      {
        label: "施粥安民",
        desc: "開倉發放熱粥撫恤流民，廣納人丁並振奮民心。",
        cost: { resources: { food: 100 } },
        reward: {
          resources: { pop: 18 },
          morale: 8,
          prestige: 14,
          buff: { label: "安民聚丁", durationMinutes: 60, effect: { popGrowthMult: 0.25 } },
        },
      },
      {
        label: "炭薪並濟",
        desc: "同時撥發糧食與木柴禦寒，城外百姓聞風歸附。",
        cost: { resources: { food: 180, wood: 140 } },
        reward: { resources: { pop: 32 }, morale: 12, prestige: 22 },
      },
    ],
  },
  {
    id: "E13",
    category: "livelihood",
    title: "旱魃祈雨",
    flavor: "盛夏酷旱，池塘水位驟降，農田龜裂，急需引水抗旱保收。",
    reqBuilding: { zoneId: "pond", minLv: 2 },
    allowedSeasons: ["summer"],
    vfxCue: "weather_drought",
    choices: [
      {
        label: "開渠分流",
        desc: "以木板築槽引池塘餘水灌田，保住夏糧收成。",
        cost: { resources: { wood: 220 } },
        reward: {
          resources: { food: 350 },
          morale: 5,
          buff: { label: "引水抗旱", durationMinutes: 60, effect: { foodProdMult: 0.25 } },
        },
      },
      {
        label: "築壩蓄水",
        desc: "出資採石築成堅固蓄水壩，惠及全城糧倉與生計。",
        cost: { resources: { coin: 500, stone: 200 } },
        reward: { items: { item_box_food: 1 }, resources: { pop: 25 }, prestige: 26 },
      },
    ],
  },
  {
    id: "E14",
    category: "livelihood",
    title: "山林採伐",
    flavor: "城西山林林木茂盛，伐木匠師稟報發現成片良材，可應營造急需。",
    reqBuilding: { zoneId: "forest", minLv: 1 },
    vfxCue: "weather_drought",
    choices: [
      {
        label: "循序採伐",
        desc: "給發工錢依山林輪伐之法採木，木料源源入庫。",
        cost: { resources: { coin: 90 } },
        reward: {
          resources: { wood: 240 },
          prestige: 10,
          buff: { label: "林木繁茂", durationMinutes: 60, effect: { woodProdMult: 0.25 } },
        },
      },
      {
        label: "重賞伐運",
        desc: "厚給工錢並撥發乾糧趕運巨木，另封裝木材補給箱。",
        cost: { resources: { coin: 220, food: 120 } },
        reward: { resources: { wood: 460 }, items: { item_box_wood: 1 }, prestige: 18 },
      },
    ],
  },
  {
    id: "E15",
    category: "livelihood",
    title: "瑞雪兆年",
    flavor: "瑞雪紛飛，亭院銀裝素裹，文士與父老聚首議政，共籌來歲生計。",
    reqBuilding: { zoneId: "pavilion", minLv: 2 },
    allowedSeasons: ["winter"],
    vfxCue: "weather_snow",
    choices: [
      {
        label: "煮雪論政",
        desc: "於亭院設茶宴聽取民隱，安定人心並促人口繁息。",
        cost: { resources: { coin: 240 } },
        reward: {
          morale: 8,
          prestige: 20,
          buff: { label: "和樂興城", durationMinutes: 60, effect: { popGrowthMult: 0.3 } },
        },
      },
      {
        label: "賜宴犒民",
        desc: "設席款待鄉老義士，民間感戴獻出珍藏玉石。",
        cost: { resources: { food: 500, coin: 350 } },
        reward: { morale: 15, resources: { jade: 6 }, prestige: 32 },
      },
    ],
  },

  // ── 墨家機緣（E16–E20） ──
  {
    id: "E16",
    category: "mohist",
    title: "墨經殘卷",
    flavor: "墨門弟子整理舊檔，於官府藏書閣夾層尋得先賢所留守禦手記。",
    reqBuilding: { zoneId: "gov", minLv: 1 },
    vfxCue: "mohist_beam",
    choices: [
      {
        label: "抄錄研讀",
        desc: "撥款置備簡牘燈油謄錄條文，傳閱各營以加快徵訓節奏。",
        cost: { resources: { coin: 80 } },
        reward: {
          morale: 4,
          prestige: 12,
          buff: { label: "守禦心得", durationMinutes: 45, effect: { recruitSpeedMult: 0.15 } },
        },
      },
      {
        label: "刻板頒行",
        desc: "耗費良木與工費刊印兵書，留贈麾下武將研習。",
        cost: { resources: { wood: 120, coin: 160 } },
        reward: { items: { item_exp_book: 1 }, prestige: 20 },
      },
    ],
  },
  {
    id: "E17",
    category: "mohist",
    title: "鼓風新爐",
    flavor: "礦山匠人改良水力風箱，爐火驟旺，可大幅提升生鐵與石材產量。",
    reqBuilding: { zoneId: "mine", minLv: 2 },
    vfxCue: "mohist_beam",
    choices: [
      {
        label: "試行新爐",
        desc: "供給炭木點燃新式高爐，鐵石雙料產能顯著躍升。",
        cost: { resources: { wood: 180 } },
        reward: {
          resources: { iron: 240, stone: 160 },
          buff: { label: "精鍊鼓風", durationMinutes: 60, effect: { ironStoneProdMult: 0.3 } },
        },
      },
      {
        label: "精鐵淬煉",
        desc: "重鑄初煉生鐵提純成材，另得百煉精鐵碎片。",
        cost: { resources: { coin: 400, iron: 100 } },
        reward: { items: { item_iron_shard: 3, item_box_iron: 1 }, prestige: 24 },
      },
    ],
  },
  {
    id: "E18",
    category: "mohist",
    title: "連弩巧製",
    flavor: "工坊巧匠徹夜推演墨家機關，於連弩絞盤處忽有所悟。",
    reqBuilding: { zoneId: "workshop", minLv: 2 },
    vfxCue: "mohist_beam",
    choices: [
      {
        label: "試製連弩",
        desc: "取上等良木生鐵試造連弩，充實弓兵並強化城守火力。",
        cost: { resources: { wood: 260, iron: 160 } },
        reward: {
          troops: { bow: 45 },
          prestige: 22,
          buff: { label: "巧匠連弩", durationMinutes: 60, effect: { siegeDefenseBonus: 0.1 } },
        },
      },
      {
        label: "量產軍械",
        desc: "拆開生鐵補給箱全力趕工，成批造出強弓與精鐵碎片。",
        cost: { items: { item_box_iron: 1 }, resources: { coin: 500 } },
        reward: { troops: { bow: 80 }, items: { item_iron_shard: 4 }, prestige: 35 },
      },
    ],
  },
  {
    id: "E19",
    category: "mohist",
    title: "格物講學",
    flavor: "墨家書院開壇講授幾何力學與兵陣推演，四方學子慕名聽講。",
    reqBuilding: { zoneId: "academy", minLv: 2 },
    allowedSeasons: ["spring", "autumn"],
    vfxCue: "mohist_beam",
    choices: [
      {
        label: "廣開學席",
        desc: "撥發講學津貼延攬良才，吸納學者並改進採礦工藝。",
        cost: { resources: { coin: 320 } },
        reward: {
          troops: { scholar: 12 },
          prestige: 24,
          buff: { label: "格物致知", durationMinutes: 90, effect: { ironStoneProdMult: 0.25 } },
        },
      },
      {
        label: "賜予經書",
        desc: "設席款待賢達並編纂講義，收穫雙倍兵法經驗書與學者。",
        cost: { resources: { food: 450, coin: 450 } },
        reward: { items: { item_exp_book: 2 }, troops: { scholar: 20 }, prestige: 36 },
      },
    ],
  },
  {
    id: "E20",
    category: "mohist",
    title: "巨子遺光",
    flavor: "夜深星朗，寶塔頂端忽現墨家星儀清輝，照徹墨城四方城門。",
    reqBuilding: { zoneId: "shrine", minLv: 1 },
    vfxCue: "mohist_beam",
    choices: [
      {
        label: "祭告先賢",
        desc: "備禮祭祀墨家先賢，獲玉石祥瑞並受城防庇佑。",
        cost: { resources: { food: 400, coin: 600 } },
        reward: {
          resources: { jade: 12 },
          morale: 12,
          prestige: 38,
          buff: { label: "墨魂庇佑", durationMinutes: 90, effect: { siegeDefenseBonus: 0.15 } },
        },
      },
      {
        label: "鑄器銘德",
        desc: "熔煉鐵石鑄造紀念禮器，換取急築令與精鐵碎片。",
        cost: { resources: { iron: 300, stone: 300 } },
        reward: { items: { item_rush_order: 2, item_iron_shard: 5 }, prestige: 45 },
      },
    ],
  },
] as const

export function emptyCityEventState(): CityEventState {
  return {
    lastTriggeredAt: 0,
    recentIds: [],
    activeBuffs: [],
  }
}

function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** 舊存檔缺失或格式毀損時安全補齊 `{ lastTriggeredAt: 0, recentIds: [], activeBuffs: [] }`。 */
export function normalizeCityEventState(raw: unknown): CityEventState {
  const row = asRecord(raw)
  if (!row) return emptyCityEventState()
  const lastRaw = asFiniteNumber(row.lastTriggeredAt, 0)
  const lastTriggeredAt = lastRaw >= 0 ? Math.floor(lastRaw) : 0
  const knownIds = new Set(CITY_EVENTS_20.map((event) => event.id))
  const recentIds = Array.isArray(row.recentIds)
    ? Array.from(
        new Set(
          (row.recentIds as unknown[]).filter(
            (item): item is string => typeof item === "string" && knownIds.has(item),
          ),
        ),
      ).slice(-CITY_EVENT_RECENT_LIMIT)
    : []
  const activeBuffs: ActiveCityEventBuff[] = []
  if (Array.isArray(row.activeBuffs)) {
    for (const entry of row.activeBuffs) {
      const buff = asRecord(entry)
      if (!buff) continue
      const id = typeof buff.id === "string" && buff.id.length > 0 ? buff.id : ""
      const eventId = typeof buff.eventId === "string" && buff.eventId.length > 0 ? buff.eventId : ""
      const label = typeof buff.label === "string" && buff.label.length > 0 ? buff.label : ""
      const startedAt = Math.max(0, Math.floor(asFiniteNumber(buff.startedAt, 0)))
      const expiresAt = Math.max(0, Math.floor(asFiniteNumber(buff.expiresAt, 0)))
      const rawEffect = asRecord(buff.effect)
      if (!id || !eventId || !label || !rawEffect || expiresAt <= 0) continue
      const effect: Partial<Record<CityEventBuffKey, number>> = {}
      for (const key of BUFF_KEYS) {
        const val = rawEffect[key]
        if (typeof val === "number" && Number.isFinite(val) && val > 0) {
          effect[key] = val
        }
      }
      if (Object.keys(effect).length === 0) continue
      activeBuffs.push({ id, eventId, label, effect, startedAt, expiresAt })
    }
  }
  return { lastTriggeredAt, recentIds, activeBuffs }
}

/** 檢視奇遇冷卻是否已滿 120 分鐘（`lastTriggeredAt === 0` 視為立即可觸發）。 */
export function isCityEventCooldownReady(
  state: Pick<CityEventState, "lastTriggeredAt"> | null | undefined,
  nowMs = Date.now(),
): boolean {
  const safeNow = asFiniteNumber(nowMs, 0)
  const last = Math.max(0, asFiniteNumber(state?.lastTriggeredAt, 0))
  if (last === 0) return true
  return safeNow - last >= CITY_EVENT_COOLDOWN_MS
}

/** 主城隨機奇遇開放門檻：亭院（`pavilion`）至少須建成至 Lv.1。 */
export const CITY_EVENT_MIN_PAVILION_LEVEL = 1

/**
 * 讀取亭院實際建成等級：缺鍵、未建（0）或異常值一律回 0，
 * 不沿用 `facilityLevel` 的舊存檔缺鍵預設 Lv.1，避免剛開局／未建亭院被誤判為已建成。
 */
export function pavilionBuiltLevel(levels: Readonly<Record<string, number>> | null | undefined): number {
  if (!levels) return 0
  const raw = levels.pavilion
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 0
  return Math.max(0, Math.floor(raw))
}

/** 判斷亭院是否已建成（`pavilion >= 1`），可供主城隨機奇遇自動觸發與顯示。 */
export function isPavilionBuiltForCityEvents(
  levelsOrLevel: Readonly<Record<string, number>> | number | null | undefined,
): boolean {
  const lv =
    typeof levelsOrLevel === "number"
      ? (Number.isFinite(levelsOrLevel) ? Math.max(0, Math.floor(levelsOrLevel)) : 0)
      : pavilionBuiltLevel(levelsOrLevel)
  return lv >= CITY_EVENT_MIN_PAVILION_LEVEL
}

export interface CityEventTriggerGuardInput {
  state: CityEventState | null | undefined
  /** 亭院建成等級（Lv.>=1 方可觸發主城隨機事件；未傳時檢查 `levels.pavilion`，缺席視為 0）。 */
  pavilionLevel?: number
  /** 內政建築等級表（可替代 `pavilionLevel` 傳入）。 */
  levels?: Readonly<Record<string, number>> | null
  nowMs?: number
  anyModalOpen: boolean
  tutorialActive: boolean
  inBattle?: boolean
  isFreshStart?: boolean
}

/** 進城／回城奇遇觸發守衛：亭院已建成（Lv.>=1）、冷卻滿 120 分鐘、無彈窗、無新手引導阻塞、非新局首屏、非戰鬥中。 */
export function canTriggerCityEvent(input: CityEventTriggerGuardInput): boolean {
  const pavilionReady =
    input.pavilionLevel !== undefined
      ? isPavilionBuiltForCityEvents(input.pavilionLevel)
      : isPavilionBuiltForCityEvents(input.levels)
  if (!pavilionReady) return false
  if (input.isFreshStart) return false
  if (input.inBattle) return false
  if (input.anyModalOpen) return false
  if (input.tutorialActive) return false
  return isCityEventCooldownReady(input.state, input.nowMs ?? Date.now())
}

/** 依亭院建成門檻（Lv.>=1）、建築解鎖、等級門檻與天時季節嚴格過濾可用奇遇。 */
export function getEligibleCityEvents(input: {
  levels: Readonly<Record<string, number>>
  season: Season
  progression?: ProgressionInput
}): CityEventDef[] {
  if (!isPavilionBuiltForCityEvents(input.levels)) return []
  const govRaw = asFiniteNumber(input.levels.gov, 1)
  const govLevel = Math.max(1, Math.round(govRaw))
  const seasonOk = isSeason(input.season) ? input.season : "spring"
  return CITY_EVENTS_20.filter((event) => {
    if (event.allowedSeasons && event.allowedSeasons.length > 0) {
      if (!event.allowedSeasons.includes(seasonOk)) return false
    }
    if (event.reqBuilding) {
      const { zoneId, minLv } = event.reqBuilding
      if (!FACILITIES.some((fac) => fac.id === zoneId)) return false
      if (!isUnlocked(zoneId, govLevel, input.progression)) return false
      const rawLv = input.levels[zoneId]
      const actualLv = rawLv === undefined ? 1 : Math.max(0, Math.floor(asFiniteNumber(rawLv, 0)))
      if (actualLv < minLv) return false
    }
    return true
  })
}

/** 抽選奇遇：優先排除近 3 次 `recentIds`；全數命中時安全降級自全部合資格事件挑選。 */
export function pickCityEvent(
  eligible: readonly CityEventDef[],
  recentIds: readonly string[] = [],
  rng: () => number = Math.random,
): CityEventDef | null {
  if (eligible.length === 0) return null
  const recentSet = new Set(recentIds.slice(-CITY_EVENT_RECENT_LIMIT))
  const freshPool = eligible.filter((item) => !recentSet.has(item.id))
  const pool = freshPool.length > 0 ? freshPool : eligible
  const raw = rng()
  const unit = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0
  const index = Math.floor(unit * pool.length)
  return pool[index] ?? pool[0] ?? null
}

/** 檢核選項代價是否足夠支付，並回傳缺項明文。 */
export function canAffordCityEventChoice(
  state: { internal: Pick<InternalState, "resources">; roster: Pick<RosterState, "troops" | "inventory" | "shards"> },
  choice: CityEventChoice,
): { ok: boolean; missing: string[] } {
  const missing: string[] = []
  for (const [key, rawNeed] of Object.entries(choice.cost.resources ?? {})) {
    const need = Math.max(0, Math.floor(asFiniteNumber(rawNeed, 0)))
    if (need <= 0) continue
    const have = asFiniteNumber(state.internal.resources[key as ResourceKey], 0)
    if (have < need) {
      missing.push(`${RESOURCE_LABELS[key as ResourceKey] ?? key}不足（需 ${need}）`)
    }
  }
  for (const [unit, rawNeed] of Object.entries(choice.cost.troops ?? {})) {
    const need = Math.max(0, Math.floor(asFiniteNumber(rawNeed, 0)))
    if (need <= 0) continue
    const have = asFiniteNumber(state.roster.troops[unit], 0)
    if (have < need) {
      missing.push(`${TROOP_LABELS[unit as CityEventTroopId] ?? unit}不足（需 ${need}）`)
    }
  }
  for (const [itemId, rawNeed] of Object.entries(choice.cost.items ?? {})) {
    const need = Math.max(0, Math.floor(asFiniteNumber(rawNeed, 0)))
    if (need <= 0) continue
    const have = itemCount(state.roster as RosterState, itemId)
    if (have < need) {
      const label = consumableOf(itemId)?.name ?? itemId
      missing.push(`${label}不足（需 ${need}）`)
    }
  }
  return { ok: missing.length === 0, missing }
}

/** 清除已過期之限時增益。 */
export function pruneExpiredCityEventBuffs(
  buffs: readonly ActiveCityEventBuff[] | null | undefined,
  nowMs = Date.now(),
): ActiveCityEventBuff[] {
  if (!Array.isArray(buffs)) return []
  const now = asFiniteNumber(nowMs, 0)
  return buffs.filter((buff) => Number.isFinite(buff.expiresAt) && buff.expiresAt > now)
}

/** 將未過期增益匯總為統一倍率／加成表（單純函數，永不拋錯或產出 NaN）。 */
export function aggregateCityEventBuffs(
  buffs: readonly ActiveCityEventBuff[] | null | undefined,
  nowMs = Date.now(),
): CityEventBuffModifiers {
  const active = pruneExpiredCityEventBuffs(buffs, nowMs)
  if (active.length === 0) return { ...NEUTRAL_CITY_EVENT_BUFF_MODS }
  let foodBonus = 0
  let woodBonus = 0
  let ironStoneBonus = 0
  let coinTaxBonus = 0
  let popGrowthBonus = 0
  let recruitSpeedBonus = 0
  let marketRateBonus = 0
  let siegeDefenseBonus = 0

  for (const buff of active) {
    const eff = buff.effect
    foodBonus += Math.max(0, asFiniteNumber(eff.foodProdMult, 0))
    woodBonus += Math.max(0, asFiniteNumber(eff.woodProdMult, 0))
    ironStoneBonus += Math.max(0, asFiniteNumber(eff.ironStoneProdMult, 0))
    coinTaxBonus += Math.max(0, asFiniteNumber(eff.coinTaxMult, 0))
    popGrowthBonus += Math.max(0, asFiniteNumber(eff.popGrowthMult, 0))
    recruitSpeedBonus += Math.max(0, asFiniteNumber(eff.recruitSpeedMult, 0))
    marketRateBonus += Math.max(0, asFiniteNumber(eff.marketRateMult, 0))
    siegeDefenseBonus += Math.max(0, asFiniteNumber(eff.siegeDefenseBonus, 0))
  }

  return {
    foodProdMult: 1 + foodBonus,
    woodProdMult: 1 + woodBonus,
    ironStoneProdMult: 1 + ironStoneBonus,
    coinTaxMult: 1 + coinTaxBonus,
    popGrowthMult: 1 + popGrowthBonus,
    recruitTimeMult: Math.max(0.5, 1 / (1 + recruitSpeedBonus)),
    marketRateMult: 1 + marketRateBonus,
    siegeDefenseBonus: Math.min(0.35, siegeDefenseBonus),
  }
}

export interface CityEventApplyResult {
  ok: boolean
  reason?: "bad-choice" | "insufficient-cost"
  missing?: string[]
  internal: InternalState
  roster: RosterState
  prestigeDelta: number
  resourceGains: Partial<Record<ResourceKey, number>>
  summaryText: string
}

/** 結算奇遇選項：扣減代價、發放獎勵與限時 Buff，並更新 `lastTriggeredAt` 與近 3 次 `recentIds`。 */
export function applyCityEventChoice(
  input: { internal: InternalState; roster: RosterState; nowMs?: number },
  event: CityEventDef,
  choiceIndex: 0 | 1,
): CityEventApplyResult {
  const choice = event.choices[choiceIndex]
  if (!choice) {
    return {
      ok: false,
      reason: "bad-choice",
      internal: input.internal,
      roster: input.roster,
      prestigeDelta: 0,
      resourceGains: {},
      summaryText: "無效的奇遇選項",
    }
  }
  const afford = canAffordCityEventChoice({ internal: input.internal, roster: input.roster }, choice)
  if (!afford.ok) {
    return {
      ok: false,
      reason: "insufficient-cost",
      missing: afford.missing,
      internal: input.internal,
      roster: input.roster,
      prestigeDelta: 0,
      resourceGains: {},
      summaryText: afford.missing.join("・"),
    }
  }

  const nowMs = Math.max(0, Math.floor(asFiniteNumber(input.nowMs, Date.now())))
  const nextResources: Record<ResourceKey, number> = { ...input.internal.resources }
  for (const key of Object.keys(nextResources) as ResourceKey[]) {
    const safe = asFiniteNumber(nextResources[key], 0)
    nextResources[key] = Math.max(0, safe)
  }

  // 扣減資源代價
  for (const [key, rawCost] of Object.entries(choice.cost.resources ?? {})) {
    const cost = Math.max(0, Math.floor(asFiniteNumber(rawCost, 0)))
    const resKey = key as ResourceKey
    nextResources[resKey] = Math.max(0, asFiniteNumber(nextResources[resKey], 0) - cost)
  }

  // 發放資源獎勵
  const resourceGains: Partial<Record<ResourceKey, number>> = {}
  for (const [key, rawGain] of Object.entries(choice.reward.resources ?? {})) {
    const gain = Math.max(0, Math.floor(asFiniteNumber(rawGain, 0)))
    if (gain <= 0) continue
    const resKey = key as ResourceKey
    nextResources[resKey] = Math.max(0, asFiniteNumber(nextResources[resKey], 0) + gain)
    resourceGains[resKey] = gain
  }

  // 民心調整（夾在 0..100）
  const moraleDelta = asFiniteNumber(choice.reward.morale, 0)
  const nextMorale = Math.min(100, Math.max(0, Math.round(asFiniteNumber(input.internal.morale, 70) + moraleDelta)))

  const nextInternal: InternalState = {
    ...input.internal,
    resources: nextResources,
    morale: nextMorale,
  }

  // 兵力扣減與發放
  const nextTroops: Record<string, number> = { ...input.roster.troops }
  for (const [unit, rawCost] of Object.entries(choice.cost.troops ?? {})) {
    const cost = Math.max(0, Math.floor(asFiniteNumber(rawCost, 0)))
    nextTroops[unit] = Math.max(0, Math.floor(asFiniteNumber(nextTroops[unit], 0)) - cost)
  }
  for (const [unit, rawGain] of Object.entries(choice.reward.troops ?? {})) {
    const gain = Math.max(0, Math.floor(asFiniteNumber(rawGain, 0)))
    if (gain <= 0) continue
    nextTroops[unit] = Math.max(0, Math.floor(asFiniteNumber(nextTroops[unit], 0)) + gain)
  }

  let workingRoster: RosterState = { ...input.roster, troops: nextTroops }

  // 道具扣減與發放
  for (const [itemId, rawCost] of Object.entries(choice.cost.items ?? {})) {
    const cost = Math.max(0, Math.floor(asFiniteNumber(rawCost, 0)))
    if (cost > 0) workingRoster = takeItems(workingRoster, itemId, cost).state
  }
  for (const [itemId, rawGain] of Object.entries(choice.reward.items ?? {})) {
    const gain = Math.max(0, Math.floor(asFiniteNumber(rawGain, 0)))
    if (gain > 0) workingRoster = grantItems(workingRoster, itemId, gain)
  }

  // 奇遇狀態更新：近 3 次去重紀錄 ＋ 限時 Buff（同步寫入內政與名冊狀態）
  const prevEventState = normalizeCityEventState(workingRoster.cityEventState ?? nextInternal.cityEventState)
  const nextRecent = [...prevEventState.recentIds.filter((id) => id !== event.id), event.id].slice(-CITY_EVENT_RECENT_LIMIT)
  let nextBuffs = pruneExpiredCityEventBuffs(prevEventState.activeBuffs, nowMs)
  if (choice.reward.buff) {
    const durationMs = Math.max(1, Math.floor(asFiniteNumber(choice.reward.buff.durationMinutes, 30))) * 60 * 1000
    const nextBuff: ActiveCityEventBuff = {
      id: `${event.id}_${nowMs}`,
      eventId: event.id,
      label: choice.reward.buff.label,
      effect: { ...choice.reward.buff.effect },
      startedAt: nowMs,
      expiresAt: nowMs + durationMs,
    }
    nextBuffs = [...nextBuffs.filter((b) => b.eventId !== event.id), nextBuff]
  }

  const nextCityEventState: CityEventState = {
    lastTriggeredAt: nowMs,
    recentIds: nextRecent,
    activeBuffs: nextBuffs,
  }
  nextInternal.cityEventState = nextCityEventState
  workingRoster = {
    ...workingRoster,
    cityEventState: nextCityEventState,
  }

  const prestigeDelta = Math.max(0, Math.floor(asFiniteNumber(choice.reward.prestige, 0)))
  const parts: string[] = []
  for (const [key, val] of Object.entries(resourceGains)) {
    if (val && val > 0) parts.push(`${RESOURCE_LABELS[key as ResourceKey] ?? key} +${val}`)
  }
  for (const [unit, val] of Object.entries(choice.reward.troops ?? {})) {
    if (val && val > 0) parts.push(`${TROOP_LABELS[unit as CityEventTroopId] ?? unit} +${val}`)
  }
  for (const [itemId, val] of Object.entries(choice.reward.items ?? {})) {
    if (val && val > 0) parts.push(`${consumableOf(itemId)?.name ?? itemId} ×${val}`)
  }
  if (moraleDelta > 0) parts.push(`民心 +${moraleDelta}`)
  if (prestigeDelta > 0) parts.push(`聲望 +${prestigeDelta}`)
  if (choice.reward.buff) parts.push(`增益「${choice.reward.buff.label}」${choice.reward.buff.durationMinutes}分`)

  return {
    ok: true,
    internal: nextInternal,
    roster: workingRoster,
    prestigeDelta,
    resourceGains,
    summaryText: `${event.title}・${choice.label}：${parts.join("、") || "處置完成"}`,
  }
}

export function formatChoiceCost(choice: CityEventChoice): string {
  const parts: string[] = []
  for (const [key, raw] of Object.entries(choice.cost.resources ?? {})) {
    const amt = Math.max(0, Math.floor(asFiniteNumber(raw, 0)))
    if (amt > 0) parts.push(`${RESOURCE_LABELS[key as ResourceKey] ?? key} ${amt}`)
  }
  for (const [unit, raw] of Object.entries(choice.cost.troops ?? {})) {
    const amt = Math.max(0, Math.floor(asFiniteNumber(raw, 0)))
    if (amt > 0) parts.push(`${TROOP_LABELS[unit as CityEventTroopId] ?? unit} ${amt}`)
  }
  for (const [itemId, raw] of Object.entries(choice.cost.items ?? {})) {
    const amt = Math.max(0, Math.floor(asFiniteNumber(raw, 0)))
    if (amt > 0) parts.push(`${consumableOf(itemId)?.name ?? itemId} ×${amt}`)
  }
  return parts.length > 0 ? parts.join(" · ") : "無額外消耗"
}

export function formatChoiceReward(choice: CityEventChoice): string {
  const parts: string[] = []
  for (const [key, raw] of Object.entries(choice.reward.resources ?? {})) {
    const amt = Math.max(0, Math.floor(asFiniteNumber(raw, 0)))
    if (amt > 0) parts.push(`${RESOURCE_LABELS[key as ResourceKey] ?? key} +${amt}`)
  }
  for (const [unit, raw] of Object.entries(choice.reward.troops ?? {})) {
    const amt = Math.max(0, Math.floor(asFiniteNumber(raw, 0)))
    if (amt > 0) parts.push(`${TROOP_LABELS[unit as CityEventTroopId] ?? unit} +${amt}`)
  }
  for (const [itemId, raw] of Object.entries(choice.reward.items ?? {})) {
    const amt = Math.max(0, Math.floor(asFiniteNumber(raw, 0)))
    if (amt > 0) parts.push(`${consumableOf(itemId)?.name ?? itemId} ×${amt}`)
  }
  if (choice.reward.morale && choice.reward.morale > 0) parts.push(`民心 +${choice.reward.morale}`)
  if (choice.reward.prestige && choice.reward.prestige > 0) parts.push(`聲望 +${choice.reward.prestige}`)
  if (choice.reward.buff) {
    parts.push(`${choice.reward.buff.label}（${choice.reward.buff.durationMinutes} 分鐘）`)
  }
  return parts.join(" · ")
}

export function buildingDisplayLabel(zoneId: string): string {
  return FACILITIES.find((fac) => fac.id === zoneId)?.label ?? zoneId
}
