/**
 * WP-41B ①：金／暗金名將專屬主動技「水墨切屏 Cut-in」的時間軸與文案表。
 *
 * 純時間軸：壓暗 0.6s → 水墨筆刷橫掃 → 燙金毛筆大字疾劃 → 停留 → 切回棋盤。
 * 全部由 `vfxFlags.battleCinemaVfx` 管控；關閉時呼叫端不掛 overlay。
 */

import { vfxOn } from "../config/vfxFlags.ts"

/** 所有 WP-41B 演出的唯一閘門：關閉即整層卸載（唔起 rAF、唔掛 overlay）。 */
export function cinemaEnabled(): boolean {
  return vfxOn("battleCinemaVfx")
}

export const CUTIN_TIMING = {
  /** 畫面壓暗。 */
  dimMs: 600,
  /** 水墨筆刷自左掃至右。 */
  sweepMs: 260,
  /** 招式名逐字疾劃。 */
  nameMs: 300,
  /** 停住讓玩家看清招式名。 */
  holdMs: 420,
  /** 淡出切回棋盤。 */
  outMs: 280,
} as const

export const CUTIN_TOTAL_MS =
  CUTIN_TIMING.dimMs + CUTIN_TIMING.sweepMs + CUTIN_TIMING.nameMs + CUTIN_TIMING.holdMs + CUTIN_TIMING.outMs

export interface CutinPose {
  /** 背景壓暗程度 0–0.62。 */
  dim: number
  /** 筆刷橫掃進度 0–1（-1 表示未開始）。 */
  sweep: number
  /** 招式名書寫進度 0–1。 */
  name: number
  /** 整體淡出 1→0。 */
  fade: number
  /** 是否仍在演出。 */
  active: boolean
}

const DIM_MAX = 0.62

/** 按經過毫秒推導 overlay 各層狀態。 */
export function cutinPose(elapsedMs: number): CutinPose {
  const t = Math.max(0, elapsedMs)
  if (t >= CUTIN_TOTAL_MS) return { dim: 0, sweep: -1, name: 0, fade: 0, active: false }
  const sweepStart = CUTIN_TIMING.dimMs
  const nameStart = sweepStart + CUTIN_TIMING.sweepMs
  const holdEnd = nameStart + CUTIN_TIMING.nameMs + CUTIN_TIMING.holdMs
  const dim = Math.min(DIM_MAX, (t / CUTIN_TIMING.dimMs) * DIM_MAX)
  const sweep = t < sweepStart ? -1 : Math.min(1, (t - sweepStart) / CUTIN_TIMING.sweepMs)
  const name = t < nameStart ? 0 : Math.min(1, (t - nameStart) / CUTIN_TIMING.nameMs)
  const fade = t < holdEnd ? 1 : Math.max(0, 1 - (t - holdEnd) / CUTIN_TIMING.outMs)
  return { dim, sweep, name, fade, active: true }
}

/** 十名暗金武將的專屬技切屏文案（skillId → 招式名／武將／一句氣勢語）。 */
export const CUTIN_SKILLS: Readonly<Record<string, { generalId: string; name: string; line: string; system: "brawler" | "strategist" }>> = {
  dg_jianai: { generalId: "g75_01", name: "兼愛非攻", line: "兼相愛，交相利", system: "strategist" },
  dg_shashen: { generalId: "g75_02", name: "殺神降臨", line: "長平一坑，天下震恐", system: "brawler" },
  dg_jianbi: { generalId: "g75_03", name: "堅壁清野", line: "壁堅野清，敵無所掠", system: "strategist" },
  dg_qingguo: { generalId: "g75_04", name: "傾國重壓", line: "一顧傾城，再顧傾國", system: "strategist" },
  dg_fujing: { generalId: "g75_05", name: "負荊鐵壁", line: "負荊請罪，以身為壁", system: "brawler" },
  dg_weiwu: { generalId: "g75_06", name: "圍魏救趙", line: "批亢搗虛，形格勢禁", system: "strategist" },
  dg_weiwuzu: { generalId: "g75_07", name: "魏武卒陣", line: "衣三屬之甲，操十二石之弩", system: "brawler" },
  dg_wuguolianheng: { generalId: "g75_08", name: "五國連橫", line: "合五國之眾，以擯強秦", system: "strategist" },
  dg_guzhu: { generalId: "g75_09", name: "孤注突襲", line: "孤注一擲，直取中軍", system: "brawler" },
  dg_huoniu: { generalId: "g75_10", name: "火牛破陣", line: "束兵刃於牛角，燔油鼓尾", system: "strategist" },
}

/** 只有專屬技才切屏；普通 2009 技能（奮迅／火攻等）不切，免拖節奏。 */
export function cutinFor(skillId: string | undefined): { generalId: string; name: string; line: string; system: "brawler" | "strategist" } | null {
  if (!skillId) return null
  return CUTIN_SKILLS[skillId] ?? null
}
