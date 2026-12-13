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
  audio: string
}

/** 第 6 幕：三位主公各一句亮相台詞（素材只備這三條語音）。 */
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

