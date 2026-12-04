import type { BoardUnit } from "./board.ts"
import type { SkillRef } from "./types.ts"
import { isUnitSkillUnlocked } from "../config/skillUnlock.ts"

/**
 * 手動怒氣技對應表。只從這支部隊身上已有的主動技裡挑，不發明招式。
 *
 * 信裡的例子對到現庫是：
 * - 「火牛直線衝撞」沒有這條直線係數。田單專屬「火牛破陣」與策士「火攻焚營」都是既有 huogong（3×3、智力 ×1.4）。
 *   出戰檔 `battleGeneral` 掛的是系別通用技，所以策士的怒氣技是「火攻焚營」。
 * - 「兼愛十字回血」沒有十字形。既有「兼愛非攻」是全軍回復 25% 並自身減傷，而且目前不會自動掛到出戰檔。
 * - 「殺神破甲」沒有額外破甲係數。既有「殺神降臨」是單體重擊且必定暴擊；學者普攻才是無視物理防禦。
 * - 猛將沒有火攻時，怒氣技改放既有「陷陣衝鋒」（直線衝 2 格、1.3 倍、擊退 1 格）。
 */
const EFFECT_ORDER = ["huogong", "xianzhen", "shashen", "jianai", "fenxun", "lianhuan", "yibing", "tiebi"] as const

export function ultimateSkill(unit: BoardUnit): SkillRef | null {
  // 只從「主將等級已解鎖」的主動技裡挑：Lv.1 猛將唔會揀到 Lv.10 的陷陣衝鋒，滿怒卻放不出。
  const active = unit.skills.filter(
    (skill) => (skill.kind ?? "active") === "active" && isUnitSkillUnlocked(unit.general?.level, skill.id),
  )
  for (const effect of EFFECT_ORDER) {
    const found = active.find((skill) => skill.effect === effect)
    if (found) return found
  }
  return active[0] ?? null
}

export function ultimateAimsCell(skill: SkillRef): boolean {
  return skill.effect === "huogong"
}

export function ultimateCastsOnSelf(skill: SkillRef): boolean {
  return skill.effect === "tiebi" || skill.effect === "jianai"
}
