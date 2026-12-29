import type { CSSProperties } from "react"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import type { ProgressionInput } from "../../config/progression.ts"
import { unitUnlockInfo } from "../../config/progression.ts"
import type { Season } from "../../config/seasons.ts"
import { MOSHOU_FORGE_HINT } from "../../config/moshouForge.ts"
import {
  NORTH_GATE_TROOP_UNITS,
  NORTH_GATE_UNIT_LABELS,
  calcGarrisonPower,
  getNorthGateAlertTier,
  northGateCooldownRemainMs,
  northGateDefenseOf,
} from "../../config/northGateDefense.ts"
import { lineupIds, lineupLimit } from "../../general/lineup.ts"
import { Portrait } from "./Portrait.tsx"
import { panelBtn, panelPrimary } from "./PanelHeader.tsx"
import { STYLE } from "./tokens.ts"

const cardStyle: CSSProperties = {
  background: STYLE.panelRaise,
  border: `1px solid ${STYLE.border}`,
  padding: 8,
}

export interface NorthGateGarrisonPanelProps {
  roster: RosterState
  config: GeneralConfig
  prestige: number
  progression: ProgressionInput
  /** WP-63C：與 WP-63B 酒館解鎖口徑一致；未傳時 lineupLimit 會退回既有規則。 */
  tavernLevel?: number
  wallLevel: number
  season: Season | null
  eventDefenseBonus: number
  nowMs: number
  onAssignGeneral: (generalId: string) => void
  onWithdrawGeneral: () => void
  /** WP-63C：駐防中武將一鍵調回出戰位（位滿由主城提示出戰格已滿）。 */
  onReturnGeneralToLineup?: () => void
  onAdjustTroop: (unit: string, delta: number) => void
  onRecallAllTroops: () => void
  onGoMoshouForge: () => void
  onOpenRoster?: () => void
  onOpenTavern?: () => void
}

/**
 * WP-49A 北門塔「城防駐守」面板：
 * - 實時顯示四檔城防警戒狀態與觸發機率
 * - 指派／替換／撤回 1 名閒置武將（嚴禁與左下 4 出征格重疊）
 * - 徵兵營 7 兵種無損調撥與撤回（嚴格兵力守恆）
 * - 墨守勳章餘額與前往【工坊 · 墨守鍛造】捷徑
 */
export function NorthGateGarrisonPanel({
  roster,
  config,
  prestige,
  progression,
  tavernLevel,
  wallLevel,
  season,
  eventDefenseBonus,
  nowMs,
  onAssignGeneral,
  onWithdrawGeneral,
  onReturnGeneralToLineup,
  onAdjustTroop,
  onRecallAllTroops,
  onGoMoshouForge,
  onOpenRoster,
  onOpenTavern,
}: NorthGateGarrisonPanelProps) {
  const defense = northGateDefenseOf(roster)
  const tier = getNorthGateAlertTier(defense.garrisonGeneralId, defense.garrisonTroops)
  const remainMs = northGateCooldownRemainMs(defense, nowMs)
  const remainMin = remainMs > 0 ? Math.ceil(remainMs / 60_000) : 0
  const power = calcGarrisonPower(roster, config, wallLevel, season, eventDefenseBonus)
  const garrisonGeneral = defense.garrisonGeneralId
    ? roster.generals.find((g) => g.id === defense.garrisonGeneralId) ?? null
    : null
  const limit = lineupLimit(prestige, progression, tavernLevel)
  const activeIds = new Set(lineupIds(roster, prestige, progression, tavernLevel).slice(0, limit).filter((id): id is string => Boolean(id)))
  const idleCandidates = roster.generals.filter(
    (g) =>
      g.id !== defense.garrisonGeneralId &&
      !roster.training?.[g.id] &&
      roster.busyReasons?.[g.id] !== "world_march",
  )
  const visibleUnits = NORTH_GATE_TROOP_UNITS.filter((unit) => unitUnlockInfo(unit, progression).unlocked)

  return (
    <div
      data-ui-id="northgate_garrison_panel"
      style={{ display: "flex", flexDirection: "column", gap: 8, color: STYLE.text, fontFamily: STYLE.fontTitle }}
    >
      {/* 1. 城防警戒狀態與 4 檔機率即時展示 */}
      <div
        data-ui-id="garrison_alert_tier"
        style={{
          ...cardStyle,
          borderColor: tier.id === "empty" ? STYLE.cinnabar : STYLE.gold,
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <span style={{ fontSize: 14, color: tier.id === "empty" ? STYLE.cinnabar : STYLE.gold, fontWeight: 700 }}>
            城防警戒狀態：{tier.label}（{tier.condition}）
          </span>
          <span data-ui-id="garrison_power_badge" style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.complete }}>
            城防綜合戰力 {power.toLocaleString()} · 駐軍 {tier.garrisonTotal} 兵
          </span>
        </div>
        <div data-ui-id="garrison_tier_probs" style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.text }}>
          北門告急 {tier.siegePct}% · 巡城攔截 {tier.patrolPct}% · 平安無事 {tier.peacePct}%
        </div>
        <div style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}>
          {defense.pendingAlert
            ? "當前尚有未處置之北門軍情，請於主城右上角或彈窗處理。"
            : remainMin > 0
              ? `距離下次警戒檢定冷卻剩餘約 ${remainMin} 分鐘（滿 120 分鐘觸發一次）`
              : "警戒檢定冷卻已就緒，將於巡城入城檢核時依當前機率觸發"}
        </div>
      </div>

      {/* 2. 駐防武將三態切換：出戰中 ↔ 北門駐防 ↔ 閒置（WP-63C 解除不可兼駐死鎖） */}
      <div data-ui-id="garrison_general_section" style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <span style={{ fontSize: 13, color: STYLE.gold }}>北門駐防武將（出戰中／閒置／駐防中可一鍵切換）</span>
          {garrisonGeneral ? (
            <button
              type="button"
              data-ui-id="garrison_withdraw_general"
              onClick={onWithdrawGeneral}
              style={{ ...panelBtn, padding: "4px 10px", fontSize: 11, color: STYLE.cinnabar }}
            >
              撤回閒置
            </button>
          ) : null}
        </div>

        {garrisonGeneral ? (
          <div
            data-ui-id="garrison_current_general"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "5px 8px",
              marginBottom: 6,
              background: STYLE.panel,
              border: `1px solid ${STYLE.gold}`,
            }}
          >
            <Portrait id={garrisonGeneral.id} system={garrisonGeneral.archetype} tier={garrisonGeneral.tier75 ?? null} size={36} />
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 13, color: STYLE.gold }}>{garrisonGeneral.name}（Lv.{garrisonGeneral.level}）</span>
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.complete }}>北門駐防中 · 可撤回閒置或調回出戰</span>
            </div>
            <span style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
              <button
                type="button"
                data-ui-id={`garrison_withdraw_${garrisonGeneral.id}`}
                onClick={onWithdrawGeneral}
                style={{ ...panelBtn, padding: "4px 8px", fontSize: 11, color: STYLE.cinnabar }}
              >
                撤回閒置
              </button>
              <button
                type="button"
                data-ui-id={`garrison_return_${garrisonGeneral.id}`}
                onClick={() => { if (onReturnGeneralToLineup) onReturnGeneralToLineup() }}
                disabled={!onReturnGeneralToLineup}
                style={{ ...panelBtn, padding: "4px 8px", fontSize: 11, color: onReturnGeneralToLineup ? STYLE.gold : STYLE.textMuted }}
              >
                調回出戰
              </button>
            </span>
          </div>
        ) : (
          <div data-ui-id="garrison_no_general" style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.cinnabar, marginBottom: 6 }}>
            目前無駐防武將，北門處於空城警戒！
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 168, overflow: "auto" }}>
          {roster.generals.map((gen) => {
            const isStationed = gen.id === defense.garrisonGeneralId
            const inLineup = activeIds.has(gen.id)
            const inTraining = Boolean(roster.training?.[gen.id])
            const worldMarch = roster.busyReasons?.[gen.id] === "world_march"
            const canAssign = !isStationed && !inTraining && !worldMarch
            const statusText = isStationed
              ? "駐防中"
              : worldMarch
                ? "遠征中（不可駐防）"
                : inTraining
                  ? "修煉中（不可駐防）"
                  : inLineup
                    ? "出戰中"
                    : "閒置"
            return (
              <div
                key={gen.id}
                data-ui-id={`garrison_general_row_${gen.id}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "4px 6px",
                  background: STYLE.panel,
                  border: `1px solid ${isStationed ? STYLE.gold : STYLE.border}`,
                }}
              >
                <Portrait id={gen.id} system={gen.archetype} tier={gen.tier75 ?? null} size={28} />
                <span style={{ minWidth: 68, fontSize: 12 }}>{gen.name}</span>
                <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}>Lv.{gen.level}</span>
                <span
                  style={{
                    fontFamily: STYLE.fontValue,
                    fontSize: 11,
                    color: canAssign ? STYLE.complete : isStationed ? STYLE.gold : STYLE.cinnabar,
                  }}
                >
                  {statusText}
                </span>
                <button
                  type="button"
                  data-ui-id={`garrison_assign_${gen.id}`}
                  disabled={!canAssign}
                  onClick={() => { if (canAssign) onAssignGeneral(gen.id) }}
                  style={{
                    ...panelBtn,
                    marginLeft: "auto",
                    padding: "3px 9px",
                    fontSize: 11,
                    background: canAssign ? STYLE.gold : STYLE.queued,
                    color: canAssign ? STYLE.border : STYLE.textMuted,
                    cursor: canAssign ? "pointer" : "not-allowed",
                  }}
                >
                  {isStationed ? "駐防中" : !canAssign ? "不可派駐" : inLineup ? "調離並駐守" : "指派駐守"}
                </button>
              </div>
            )
          })}
        </div>

        {idleCandidates.length === 0 && !garrisonGeneral ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
            <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}>
              目前無閒置武將：可至酒館招賢或於麾下名冊調整出戰位。
            </span>
            {onOpenRoster ? (
              <button type="button" data-ui-id="garrison_goto_roster" onClick={onOpenRoster} style={{ ...panelBtn, padding: "3px 8px", fontSize: 11 }}>
                前往麾下名冊
              </button>
            ) : null}
            {onOpenTavern ? (
              <button type="button" data-ui-id="garrison_goto_tavern" onClick={onOpenTavern} style={{ ...panelBtn, padding: "3px 8px", fontSize: 11 }}>
                前往酒館招賢
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 3. 徵兵營 7 兵種無損撥入／撤回（全鏈路兵力守恆） */}
      <div data-ui-id="garrison_troops_section" style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <span style={{ fontSize: 13, color: STYLE.gold }}>北門駐軍調撥（徵兵營雙向守恆，隨時無損退回）</span>
          <button
            type="button"
            data-ui-id="garrison_recall_all"
            disabled={tier.garrisonTotal <= 0}
            onClick={onRecallAllTroops}
            style={{
              ...panelBtn,
              padding: "4px 10px",
              fontSize: 11,
              color: tier.garrisonTotal > 0 ? STYLE.gold : STYLE.textMuted,
              cursor: tier.garrisonTotal > 0 ? "pointer" : "not-allowed",
            }}
          >
            全部撤回徵兵營
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 6 }}>
          {visibleUnits.map((unit) => {
            const garrisonCount = Math.max(0, Math.floor(defense.garrisonTroops[unit] ?? 0))
            const barrackCount = Math.max(0, Math.floor(roster.troops[unit] ?? 0))
            return (
              <div
                key={unit}
                data-ui-id={`garrison_troop_row_${unit}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                  padding: "5px 7px",
                  background: STYLE.panel,
                  border: `1px solid ${STYLE.border}`,
                }}
              >
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: 12 }}>{NORTH_GATE_UNIT_LABELS[unit]}</span>
                  <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>
                    駐防 {garrisonCount} · 營存 {barrackCount}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 3 }}>
                  <button
                    type="button"
                    data-ui-id={`garrison_troop_sub10_${unit}`}
                    disabled={garrisonCount <= 0}
                    onClick={() => onAdjustTroop(unit, -10)}
                    style={{ ...panelBtn, padding: "2px 6px", fontSize: 11 }}
                  >
                    -10
                  </button>
                  <button
                    type="button"
                    data-ui-id={`garrison_troop_sub_${unit}`}
                    disabled={garrisonCount <= 0}
                    onClick={() => onAdjustTroop(unit, -1)}
                    style={{ ...panelBtn, padding: "2px 6px", fontSize: 11 }}
                  >
                    -1
                  </button>
                  <button
                    type="button"
                    data-ui-id={`garrison_troop_add_${unit}`}
                    disabled={barrackCount <= 0}
                    onClick={() => onAdjustTroop(unit, 1)}
                    style={{ ...panelBtn, padding: "2px 6px", fontSize: 11 }}
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    data-ui-id={`garrison_troop_add10_${unit}`}
                    disabled={barrackCount <= 0}
                    onClick={() => onAdjustTroop(unit, 10)}
                    style={{ ...panelBtn, padding: "2px 6px", fontSize: 11 }}
                  >
                    +10
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 4. 墨守勳章與工坊【墨守鍛造】捷徑 */}
      <div
        data-ui-id="garrison_medal_footer"
        style={{
          ...cardStyle,
          borderColor: STYLE.gold,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: 2 }}>
          <span data-ui-id="garrison_medal_count" style={{ fontSize: 13, color: STYLE.gold }}>
            持有墨守勳章：{defense.defenseMedals} 枚
          </span>
          <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}>
            {MOSHOU_FORGE_HINT}
          </span>
        </div>
        <button
          type="button"
          data-ui-id="garrison_goto_moshou_forge"
          onClick={onGoMoshouForge}
          style={{ ...panelPrimary, width: "auto", padding: "7px 14px", fontSize: 12 }}
        >
          前往【工坊 · 墨守鍛造】
        </button>
      </div>
    </div>
  )
}
