import type { Squad, UnitType } from "../combat/types.ts"
import type { GeneralConfig, RosterState } from "../general/types.ts"
import { battleGeneral } from "../general/engine.ts"
import { SANDBOX_UNITS } from "../sandbox/scenario.ts"
import { TIERS } from "../config/generals2009.ts"
import { generalOverride } from "../dev/devOverrides.ts"
import type { DeployedSlot, ExpeditionReason, Stage, StageFile } from "./types.ts"

/**
 * B7 §2.2：點兵校場三格 → Squad[]。兵數在編隊時已由兵池扣除，
 * 戰後只按存活數回池，所以這裡不再二次扣兵。
 * 敵方按 data/stages.json 的關卡編制，攻防取 sandbox 同一張數值表（與 B2 棋盤同尺度）。
 */
export function buildSquads(
  roster: RosterState,
  config: GeneralConfig,
  stage: Stage,
  file: StageFile,
  /** WP-21 寶塔光環：defBonus 乘我方防禦、crit 交棋盤擲暴擊；WP-34 加書院科技乘數。 */
  aura?: {
    defBonus?: number
    /** WP-35A-2：墨家典籍收集光環（每 10 將 +2% 全軍攻擊）。 */
    atkBonus?: number
    crit?: number
    tech?: { bowAtk?: number; cavalryAtk?: number; beastAtk?: number; shieldDef?: number }
  },
): { ok: boolean; reason?: ExpeditionReason; squads: Squad[]; deployed: DeployedSlot[] } {
  const squads: Squad[] = []
  const deployed: DeployedSlot[] = []
  let seq = 1

  for (let index = 0; index < roster.formation.length; index += 1) {
    const slot = roster.formation[index]
    const position = file.attacker.positions[index]
    if (!slot?.generalId || !slot.unit || !position) continue
    const unit = slot.unit as UnitType
    const row = SANDBOX_UNITS[unit]
    if (!row) return { ok: false, reason: "unknown-unit", squads: [], deployed: [] }
    const record = withGeneralOverride(battleGeneral(roster, slot.generalId, config))
    const hp = slot.count * row.hpPer
    const tech = aura?.tech
    const atkMul = unit === "bow" ? (tech?.bowAtk ?? 1) : unit === "cavalry" ? (tech?.cavalryAtk ?? 1) : unit === "beast" ? (tech?.beastAtk ?? 1) : 1
    const defMul = unit === "shield" ? (tech?.shieldDef ?? 1) : 1
    const def = Math.round(row.def * (1 + (aura?.defBonus ?? 0)) * defMul)
    const squadId = `mo-${index}-${unit}`
    squads.push({
      id: squadId,
      side: "attacker",
      type: unit,
      atk: Math.round(row.atk * atkMul * (1 + (aura?.atkBonus ?? 0))),
      def,
      count: slot.count,
      hp,
      maxHp: hp,
      hpPer: row.hpPer,
      range: row.range,
      move: row.move,
      x: position.x,
      y: position.y,
      seq,
      general: record ? { ...record } : null,
      crit: aura?.crit ?? 0,
    })
    deployed.push({ slotIndex: index, generalId: slot.generalId, unit, count: slot.count, squadId, hpPer: row.hpPer })
    seq += 1
  }

  if (squads.length === 0) return { ok: false, reason: "empty-formation", squads: [], deployed: [] }

  for (const draft of stage.enemy) {
    const row = SANDBOX_UNITS[draft.type]
    if (!row) return { ok: false, reason: "unknown-unit", squads: [], deployed: [] }
    const hp = draft.count * row.hpPer
    squads.push({
      id: `qin-${draft.type}-${draft.x}${draft.y}`,
      side: "defender",
      type: draft.type,
      atk: row.atk,
      def: row.def,
      count: draft.count,
      hp,
      maxHp: hp,
      hpPer: row.hpPer,
      range: row.range,
      move: row.move,
      x: draft.x,
      y: draft.y,
      seq,
      general: null,
    })
    seq += 1
  }

  return { ok: true, squads, deployed }
}

/** WP-20c：`?dev=1` 控制台注入——六維／品階／精神力即時覆寫出戰武將（只改本場 copy）。 */
function withGeneralOverride(record: ReturnType<typeof battleGeneral>): ReturnType<typeof battleGeneral> {
  if (!record) return record
  const ov = generalOverride()
  if (!ov) return record
  const tier = ov.tier ? TIERS.find((row) => row.id === ov.tier) : null
  const spiritMax = record.spiritMax
  return {
    ...record,
    atk: ov.atk ?? record.atk,
    def: ov.def ?? record.def,
    int: ov.int ?? record.int,
    spi: ov.spi ?? record.spi,
    spd: ov.spd ?? record.spd,
    cmd: ov.cmd ?? record.cmd,
    tier: tier?.id ?? record.tier,
    tierLabel: tier?.label ?? record.tierLabel,
    tierColor: tier?.color ?? record.tierColor,
    spirit: ov.spirit !== undefined ? Math.max(0, Math.min(spiritMax, ov.spirit)) : record.spirit,
  }
}
