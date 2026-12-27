/**
 * WP-68 序章《墨城初立》的純資料與進度標記（不碰 DOM／音訊，方便單測）。
 */
export const PROLOGUE_KEY = "mogong.prologue.v1"

export function prologueSeen(): boolean {
  try {
    return localStorage.getItem(PROLOGUE_KEY) === "seen"
  } catch {
    return false
  }
}

export function markPrologueSeen(): void {
  try {
    localStorage.setItem(PROLOGUE_KEY, "seen")
  } catch {
    /* 私密模式寫不進也不影響遊玩 */
  }
}

export interface LordLine {
  speaker: string
  text: string
  audio?: string
}

export interface PrologueScene extends LordLine {
  /** 背景由第幾幕開始露城主底圖。 */
  backdrop?: boolean
  /** 是否把青禾立繪推進來。 */
  heroine?: boolean
  /** 中央墨家令牌。 */
  token?: boolean
  /** 主公現身回應幕：黑邊拉開、鏡頭落地並顯示所選主公立繪。 */
  reveal?: boolean
  /** 終幕：準備進城。 */
  enter?: boolean
}

/** 《墨城初立》固定幕次（主公回應幕插入於第 6 幕青禾舉令之後、終幕之前）。 */
export const PROLOGUE_BASE_SCENES: readonly PrologueScene[] = [
  {
    speaker: "旁白",
    text: "戰國之末，列國相攻。墨者散於天下，守城之術，幾乎失傳。",
    audio: "/assets/audio/intro/01_narrator.ogg",
  },
  {
    speaker: "青禾",
    text: "主公，北門烽火已舉，流民日眾。此城雖殘，地勢可守；百姓雖困，人心未散。",
    audio: "/assets/audio/intro/02_qinghe_beimen.ogg",
    backdrop: true,
    heroine: true,
  },
  {
    speaker: "青禾",
    text: "墨家所倡，在於兼愛非攻。非攻者，非不備戰，乃使敵不敢輕犯。",
    audio: "/assets/audio/intro/03_qinghe_feigong.ogg",
    backdrop: true,
    heroine: true,
  },
  {
    speaker: "青禾",
    text: "城中官署久失修葺，田畝荒蕪，武庫空虛，城垣多有頹壞。",
    audio: "/assets/audio/intro/04_qinghe_token.ogg",
    backdrop: true,
    heroine: true,
  },
  {
    speaker: "青禾",
    text: "城外列國相攻，流民相繼而入；北門之外，敵騎斥候屢現。百姓惶惶，唯望主公主持大局。",
    audio: "/assets/audio/intro/05_qinghe_scouts.ogg",
    backdrop: true,
    heroine: true,
  },
  {
    speaker: "青禾",
    text: "自今日始，青禾願隨主公，守此一城。",
    audio: "/assets/audio/intro/06_qinghe_pledge.ogg",
    backdrop: true,
    heroine: true,
    token: true,
  },
  {
    speaker: "青禾",
    text: "請主公隨我入城，一觀此城之貌。",
    audio: "/assets/audio/intro/07_qinghe_enter_city.ogg",
    backdrop: true,
    heroine: true,
    enter: true,
  },
]

/** 主公現身回應幕：三位主公各一句亮相台詞（素材只備這三條語音）。 */
export const LORD_LINES: Readonly<Record<string, LordLine>> = {
  g75_01: { speaker: "墨翟", text: "守城者，先守人心。", audio: "/assets/audio/intro/06_lord_modi.ogg" },
  g75_02: { speaker: "禽滑釐", text: "兵不在多，而在敢戰。", audio: "/assets/audio/intro/06_lord_qinhuali.ogg" },
  g75_03: { speaker: "公輸般", text: "機關之術，可令一城抵禦萬軍。", audio: "/assets/audio/intro/06_lord_gongshuban.ogg" },
}

/** 非三巨頭（田鳩／腹䵍／相里勤）依門派挑最貼近的一條，避免素材缺檔。 */
export function lordLineFor(avatarId: string, system: string): LordLine {
  const direct = LORD_LINES[avatarId]
  if (direct) return direct
  return system === "strategist" ? LORD_LINES.g75_03 : LORD_LINES.g75_01
}

/** 依玩家開局所選主公組出完整八幕《墨城初立》劇本。 */
export function buildPrologueScenes(avatarId: string, system: string): PrologueScene[] {
  const lordScene: PrologueScene = {
    ...lordLineFor(avatarId, system),
    backdrop: true,
    reveal: true,
  }
  return [...PROLOGUE_BASE_SCENES.slice(0, 6), lordScene, ...PROLOGUE_BASE_SCENES.slice(6)]
}

