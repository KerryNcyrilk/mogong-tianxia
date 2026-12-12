import stagesJson from "../../data/stages.json"
import stagesS45Json from "../../data/stagesS45.json"
import stagesS610Json from "../../data/stagesS610.json"
import { inBounds } from "../combat/grid.ts"
import { isUnitType } from "../combat/catalog.ts"
import { scaleEnemyCount } from "../config/stageScale.ts"
import type { Stage, StageFile } from "./types.ts"

/**
 * WP-25：S1–S3 仍以 `data/stages.json`（紅線，零改動）為真源；
 * S4／S5 另立 `data/stagesS45.json`，S6–S10 另立 `data/stagesS610.json`（新檔、同 schema），載入時合併成 10 關。
 * 分檔的好處：不觸碰紅線檔，關卡擴充與舊三關的平衡參數互不干擾。
 */
const base = stagesJson as unknown as StageFile
const extra = stagesS45Json as unknown as StageFile
const extraLate = stagesS610Json as unknown as StageFile

/**
 * WP-53E：載入時按 `config/stageScale.ts` 放大敵軍數量（S1 約 48 起 → S10 約 484）。
 * 只在記憶體層改 count，JSON 真源與 12×8 站位一個不動。
 */
export const STAGE_FILE: StageFile = {
  ...base,
  stages: [...base.stages, ...extra.stages, ...extraLate.stages].map((stage) => ({
    ...stage,
    enemy: stage.enemy.map((draft, index) => ({ ...draft, count: scaleEnemyCount(stage.id, draft.count, index) })),
  })),
}

// 兩檔共用同一組出陣位置；一旦分岔，S4／S5 的列陣會與 S1–S3 不一致，直接擋在建置期。
for (const [file, label] of [
  [extra, "stagesS45.json"],
  [extraLate, "stagesS610.json"],
] as const) {
  if (JSON.stringify(base.attacker.positions) !== JSON.stringify(file.attacker.positions)) {
    throw new Error(`${label} attacker positions must match stages.json`)
  }
}

export function stageById(id: string, file: StageFile = STAGE_FILE): Stage | null {
  return file.stages.find((stage) => stage.id === id) ?? null
}

export function assertStageFile(file: StageFile = STAGE_FILE): void {
  if (file.schemaVersion !== "stages.b7.v0.1") throw new Error("stages.json schema mismatch")
  if (file.stages.length < 1) throw new Error("stages.json needs at least one stage")
  if (file.attacker.positions.length !== 3) throw new Error("stages.json attacker needs 3 positions")
  for (const position of file.attacker.positions) {
    if (!inBounds(position.x, position.y)) throw new Error(`attacker position out of bounds ${position.x},${position.y}`)
  }
  const seen = new Set(file.attacker.positions.map((position) => `${position.x},${position.y}`))
  if (seen.size !== file.attacker.positions.length) throw new Error("attacker positions overlap")
  for (const stage of file.stages) {
    if (stage.enemy.length === 0) throw new Error(`stage ${stage.id} has no enemy`)
    const cells = new Set(seen)
    for (const draft of stage.enemy) {
      if (!isUnitType(draft.type)) throw new Error(`stage ${stage.id} unknown unit ${draft.type}`)
      if (draft.count < 1) throw new Error(`stage ${stage.id} enemy count ${draft.count}`)
      if (!inBounds(draft.x, draft.y)) throw new Error(`stage ${stage.id} enemy out of bounds ${draft.x},${draft.y}`)
      const key = `${draft.x},${draft.y}`
      if (cells.has(key)) throw new Error(`stage ${stage.id} cell occupied ${key}`)
      cells.add(key)
    }
  }
  const rules = file.settle
  for (const [key, value] of Object.entries(rules)) {
    if (typeof value !== "number" || Number.isNaN(value)) throw new Error(`settle.${key} must be a number`)
  }
  if (rules.woundPctOnLose < 0 || rules.woundPctOnLose > 1) throw new Error("settle.woundPctOnLose must be 0..1")
  if (rules.retreatKeepPct < 0 || rules.retreatKeepPct > 1) throw new Error("settle.retreatKeepPct must be 0..1")
}
