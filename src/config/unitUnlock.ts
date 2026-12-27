/**
 * 四階段兵種解鎖表（單一真相：`src/config/progression.ts`）。
 *
 * 階段一：刀兵；階段二：弓兵、盾兵；階段三：戟兵、騎兵；階段四：學者、神獸。
 * 傳入 `progression` 時驗完整四階段（官府＋北門烽火／主線里程碑＋測試全開）；
 * 只傳 `levels` 時以 `levels.gov ?? 1` 對照該兵種所屬階段的官府門檻（並尊重測試全開開關）。
 */
import {
  PROGRESSION_STAGES,
  UNIT_BUILDING_UNLOCK,
  isTestUnlockAll,
  stageRequirementStatus,
  unitUnlockInfo,
  type ProgressionInput,
  type ProgressionStage,
} from "./progression.ts"

export interface UnitUnlockSpec {
  /** 所屬成長階段（1–4）。 */
  stage: ProgressionStage
  /** 官府最低等級（＝該階段官府門檻）。 */
  gov: number
}

export const UNIT_UNLOCK: Readonly<Record<string, UnitUnlockSpec>> = {
  blade: { stage: 1, gov: 1 },
  bow: { stage: 2, gov: 3 },
  shield: { stage: 2, gov: 3 },
  halberd: { stage: 3, gov: 5 },
  cavalry: { stage: 3, gov: 5 },
  scholar: { stage: 4, gov: 7 },
  beast: { stage: 4, gov: 7 },
}

export const BUILDING_SHORT_NAME: Readonly<Record<string, string>> = {
  gov: "官府",
  barrack: "徵兵營",
  stable: "馬廄",
  academy: "書院",
  workshop: "工坊",
}

export interface UnlockNeed {
  id: string
  label: string
  need: number
  have: number
}

export interface UnitUnlockState {
  unlocked: boolean
  needs: UnlockNeed[]
  /** 未解鎖時的一行文案（含階段與條件）；已解鎖為空字串。 */
  text: string
}

/** 依內政建築等級（＋可選四階段輸入）判某兵種是否可徵。 */
export function unitUnlockState(
  unit: string,
  levels: Readonly<Record<string, number>>,
  progression?: ProgressionInput,
): UnitUnlockState {
  const spec = UNIT_UNLOCK[unit]
  if (!spec) return { unlocked: true, needs: [], text: "" }
  if (progression) {
    const info = unitUnlockInfo(unit, progression)
    if (info.unlocked) return { unlocked: true, needs: [], text: "" }
    const gov = Math.max(1, Math.floor(progression.govLevel || 1))
    return {
      unlocked: false,
      needs: gov >= spec.gov ? [] : [{ id: "gov", label: BUILDING_SHORT_NAME.gov, need: spec.gov, have: gov }],
      text: info.reason,
    }
  }
  const gov = Math.max(1, Math.floor(levels.gov ?? 1))
  const unlocked = isTestUnlockAll() || gov >= spec.gov
  if (unlocked) return { unlocked: true, needs: [], text: "" }
  return {
    unlocked: false,
    needs: [{ id: "gov", label: BUILDING_SHORT_NAME.gov, need: spec.gov, have: gov }],
    text: requirementText(spec.stage, gov),
  }
}

function requirementText(stage: ProgressionStage, gov: number): string {
  return stageRequirementStatus(stage, { govLevel: gov, testUnlockAll: false }).reason
}

/** 兵種中文名（徵兵面板與預告文案共用）。 */
export const UNIT_DISPLAY_NAME: Readonly<Record<string, string>> = {
  blade: "刀兵",
  bow: "弓兵",
  shield: "盾兵",
  halberd: "戟兵",
  cavalry: "騎兵",
  scholar: "學者",
  beast: "神獸",
}

/**
 * WP-63B：徵兵營兵種預告的固定階梯順序（同營先後，再跨營）。
 * 徵兵營：刀兵 Lv.1 → 盾兵 Lv.2 → 弓兵 Lv.3 → 戟兵 Lv.4；
 * 其後依次為馬廄騎兵、書院學者、起神壇神獸。
 */
export const UNIT_UNLOCK_LADDER: readonly string[] = [
  "blade",
  "shield",
  "bow",
  "halberd",
  "cavalry",
  "scholar",
  "beast",
]

/** 只保留目前已解鎖的兵種（保持傳入順序）。 */
export function unlockedUnitIds(
  units: readonly string[],
  levels: Readonly<Record<string, number>>,
  progression?: ProgressionInput,
): string[] {
  return units.filter((unit) => unitUnlockState(unit, levels, progression).unlocked)
}

/**
 * WP-63B：下一個解鎖兵種的一行預告（全解鎖回 null）。
 * 文案例：`下一解鎖：徵兵營升至 Lv.2 開放「盾兵」`。
 */
export function nextUnitUnlockHint(
  levels: Readonly<Record<string, number>>,
  progression?: ProgressionInput,
  _altarLevel = 0,
): string | null {
  for (const unit of UNIT_UNLOCK_LADDER) {
    if (unitUnlockState(unit, levels, progression).unlocked) continue
    const spec = UNIT_BUILDING_UNLOCK[unit]
    if (!spec) continue
    const name = UNIT_DISPLAY_NAME[unit] ?? "兵種"
    return `下一解鎖：${spec.label}升至 Lv.${spec.level} 開放「${name}」`
  }
  return null
}

/** 目前階段（只按官府等級，供文案用）。 */
export function stageOfGov(govLevel: number): ProgressionStage {
  const gov = Math.max(1, Math.floor(govLevel || 1))
  let stage: ProgressionStage = 1
  for (const def of PROGRESSION_STAGES) if (gov >= def.minGov) stage = def.stage
  return stage
}
