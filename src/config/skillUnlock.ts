/**
 * 主將等級 × 技能解鎖階梯（純資料＋純函式，無任何 DOM／戰鬥依賴）。
 *
 * 玩家訴求：「技能要等主將升級先至可以開放某啲技能，唔會一開始全部開放曬。」
 * 此檔是唯一真相：戰鬥守衛、託管 AI、怒氣技挑選、戰鬥技能列與主城技能面板全部讀同一張表。
 *
 * 放 `src/config/` 而非 `src/combat/`：`scripts/ui-check.mjs` 禁止 `src/ui/city/` 匯入 `src/combat/`，
 * 但主城技能面板必須顯示解鎖等級，故資料層留在 config。
 */

/**
 * 技能 id → 解鎖所需主將等級。
 *
 * - 猛將系：奮迅強擊 Lv.1（開局即有）→ 鐵壁固守 Lv.5 → 陷陣衝鋒 Lv.10 → 戰魂光環 Lv.15
 * - 智將系：火攻焚營 Lv.1 → 疑兵惑敵 Lv.5 → 連環妙計 Lv.10 → 墨家謀略 Lv.15
 * - 暗金十將專屬特技：統一 Lv.20（名將特技屬後期獎勵）
 * - 其餘舊技能／未列明技能：Lv.1（保持舊存檔與舊測試行為不變）
 */
export const SKILL_UNLOCK_LEVELS: Readonly<Record<string, number>> = {
  // 猛將系
  sk_fenxun: 1,
  sk_tiebi: 5,
  sk_xianzhen: 10,
  sk_zhanhun: 15,
  // 智將系
  sk_huogong: 1,
  sk_yibing: 5,
  sk_lianhuan: 10,
  sk_mouyi: 15,
  // 暗金專屬特技（原有 10 將 + Item 34 新增 3 女將）
  dg_jianai: 20,
  dg_shashen: 20,
  dg_jianbi: 20,
  dg_qingguo: 20,
  dg_fujing: 20,
  dg_weiwu: 20,
  dg_weiwuzu: 20,
  dg_wuguolianheng: 20,
  dg_guzhu: 20,
  dg_huoniu: 20,
  dg_yuenujian: 20,
  dg_xuantong: 20,
  dg_wuyan: 20,
}

/** 未列明 `dg_*` 專屬技的預設門檻。 */
export const DARKGOLD_UNLOCK_LEVEL = 20

/** 未列明技能的預設門檻（舊技能一律開局可用）。 */
export const DEFAULT_UNLOCK_LEVEL = 1

/** 技能解鎖所需主將等級；未列明 `dg_*` 視為 20，其餘 1。 */
export function getSkillUnlockLevel(skillId: string): number {
  const preset = SKILL_UNLOCK_LEVELS[skillId]
  if (typeof preset === "number" && Number.isFinite(preset)) return Math.max(1, Math.floor(preset))
  if (skillId.startsWith("dg_")) return DARKGOLD_UNLOCK_LEVEL
  return DEFAULT_UNLOCK_LEVEL
}

/** 主將等級（向下取整、下限 1）是否達到該技能門檻。 */
export function isSkillUnlocked(skillId: string, generalLevel: number): boolean {
  return Math.max(1, Math.floor(generalLevel)) >= getSkillUnlockLevel(skillId)
}

/**
 * 棋盤單位是否解鎖該技能。
 * `generalLevel == null`（純戰鬥 fixture 冇 `level` 欄位）視為已解鎖，100% 相容舊單測。
 */
export function isUnitSkillUnlocked(generalLevel: number | null | undefined, skillId: string): boolean {
  if (generalLevel == null) return true
  return isSkillUnlocked(skillId, generalLevel)
}

/** 由技能清單篩出該等級已解鎖的招式（保留原順序）。 */
export function getUnlockedSkills<T extends { id: string }>(skills: readonly T[], generalLevel: number): T[] {
  return skills.filter((skill) => isSkillUnlocked(skill.id, generalLevel))
}

/**
 * 依解鎖等級由低至高穩定排序（Lv.1 → Lv.5 → Lv.10 → Lv.15 → Lv.20），
 * 同級依「主動優先於被動 → 冷卻時間短優先 → 原陣列順序 → id」穩定破平手。
 */
export function sortSkillsByUnlockLevel<
  T extends { id: string; unlockLevel?: number; kind?: "active" | "passive"; cooldown?: number },
>(skills: readonly T[]): T[] {
  return skills
    .map((skill, index) => {
      const unlockLv =
        typeof skill.unlockLevel === "number" && Number.isFinite(skill.unlockLevel)
          ? Math.max(1, Math.floor(skill.unlockLevel))
          : getSkillUnlockLevel(skill.id)
      const kindRank = (skill.kind ?? "active") === "active" ? 0 : 1
      const cd =
        typeof skill.cooldown === "number" && Number.isFinite(skill.cooldown)
          ? Math.max(0, skill.cooldown)
          : 0
      return { skill, index, unlockLv, kindRank, cd }
    })
    .sort(
      (a, b) =>
        a.unlockLv - b.unlockLv ||
        a.kindRank - b.kindRank ||
        a.cd - b.cd ||
        a.index - b.index ||
        a.skill.id.localeCompare(b.skill.id),
    )
    .map((entry) => entry.skill)
}

/** 例：`Lv.5 解鎖`。 */
export function skillUnlockLabel(skillId: string): string {
  return `Lv.${getSkillUnlockLevel(skillId)} 解鎖`
}

/** 例：`鐵壁固守需主將 Lv.5 解鎖`；無名稱時 `需主將 Lv.5 解鎖`。 */
export function skillLockedNotice(skillId: string, skillName?: string): string {
  const level = getSkillUnlockLevel(skillId)
  return skillName ? `${skillName}需主將 Lv.${level} 解鎖` : `需主將 Lv.${level} 解鎖`
}
