import type { RosterState } from "../../general/types.ts"
import { MOSHOU_FORGE_HINT } from "../../config/moshouForge.ts"
import {
  garrisonTroopsTotal,
  northGateDefenseOf,
  realtimeWallMaxHp,
} from "../../config/northGateDefense.ts"
import type { PatrolEventDef, PatrolResolution } from "../../config/northGatePatrol.ts"
import { SEASON_META, type Season } from "../../config/seasons.ts"
import { panelBtn, panelPrimary, PanelHeader } from "./PanelHeader.tsx"
import { STYLE } from "./tokens.ts"

export interface NorthGatePatrolModalProps {
  event: PatrolEventDef
  garrisonPower: number
  resolution: PatrolResolution | null
  onEngage: () => void
  onGoMoshouForge: () => void
  onClose: () => void
}

/** WP-49A 巡城攔截事件彈窗。 */
export function NorthGatePatrolModal({
  event,
  garrisonPower,
  resolution,
  onEngage,
  onGoMoshouForge,
  onClose,
}: NorthGatePatrolModalProps) {
  return (
    <div
      data-ui-id="northgate_patrol_modal"
      style={{
        width: 560,
        maxWidth: "94vw",
        background: STYLE.panel,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        padding: 12,
        boxSizing: "border-box",
      }}
    >
      <PanelHeader
        dataId="patrol_header"
        title={`北門巡城 · ${event.title}`}
        note={event.category}
        actions={
          <button type="button" data-ui-id="patrol_close_head" style={panelBtn} onClick={onClose}>
            關閉
          </button>
        }
      />

      <div style={{ background: STYLE.panelRaise, border: `1px solid ${STYLE.gold}`, padding: 10, marginBottom: 8 }}>
        <p style={{ margin: "0 0 6px", fontSize: 13, lineHeight: 1.6 }}>{event.flavor}</p>
        <div style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.complete }}>
          我方駐防戰力：{garrisonPower} · 推薦戰力：{event.recommendPower}
        </div>
        <div style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.gold, marginTop: 4 }}>
          預計軍功：墨守勳章 +{event.baseMedals}~{event.baseMedals + event.bonusMedals} 枚及物資繳獲
        </div>
      </div>

      {resolution ? (
        <div
          data-ui-id="patrol_resolution"
          style={{
            background: STYLE.border,
            border: `1px solid ${resolution.success ? STYLE.complete : STYLE.cinnabar}`,
            padding: 10,
            marginBottom: 8,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <div style={{ fontSize: 14, color: resolution.success ? STYLE.complete : STYLE.gold }}>
            {resolution.success ? "巡城捷報 · 圓滿攔截" : "巡城交鋒 · 穩守退敵"}
          </div>
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 12, lineHeight: 1.5 }}>{resolution.summaryText}</div>
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.gold }}>
            實獲：墨守勳章 +{resolution.medalsEarned}
            {Object.entries(resolution.resourcesEarned)
              .map(([k, v]) =>
                ` · ${k === "coin" ? "刀幣" : k === "food" ? "糧草" : k === "wood" ? "木材" : k === "iron" ? "生鐵" : "石料"} +${v}`,
              )
              .join("")}
          </div>
        </div>
      ) : null}

      <div
        data-ui-id="patrol_moshou_hint"
        style={{
          background: STYLE.panelRaise,
          border: `1px solid ${STYLE.border}`,
          padding: "7px 9px",
          fontFamily: STYLE.fontValue,
          fontSize: 11,
          color: STYLE.gold,
          marginBottom: 10,
        }}
      >
        {MOSHOU_FORGE_HINT}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!resolution ? (
          <button
            type="button"
            data-ui-id="patrol_engage"
            onClick={onEngage}
            style={{ ...panelPrimary, flex: "1 1 180px" }}
          >
            率軍迎敵攔截
          </button>
        ) : (
          <button
            type="button"
            data-ui-id="patrol_done"
            onClick={onClose}
            style={{ ...panelPrimary, flex: "1 1 180px" }}
          >
            收下捷報並返回
          </button>
        )}
        <button
          type="button"
          data-ui-id="patrol_goto_moshou_forge"
          onClick={onGoMoshouForge}
          style={{ ...panelBtn, flex: "1 1 180px", color: STYLE.gold }}
        >
          前往【工坊 · 墨守鍛造】
        </button>
      </div>
    </div>
  )
}

export interface NorthGateEmergencyModalProps {
  waveNumber: number
  gateLevel: number
  season: Season | null
  eventDefenseBonus: number
  roster: RosterState
  onFightRealtime: () => void
  onAvoid: () => void
  onGoGarrison: () => void
  onGoMoshouForge: () => void
  onPostpone: () => void
}

/** WP-49B 北門告急（即時馳援守城戰出發確認彈窗）。 */
export function NorthGateEmergencyModal({
  waveNumber,
  gateLevel,
  season,
  eventDefenseBonus,
  roster,
  onFightRealtime,
  onAvoid,
  onGoGarrison,
  onGoMoshouForge,
  onPostpone,
}: NorthGateEmergencyModalProps) {
  const defense = northGateDefenseOf(roster)
  const garrisonTotal = garrisonTroopsTotal(defense.garrisonTroops)
  const garrisonGeneral = defense.garrisonGeneralId
    ? roster.generals.find((g) => g.id === defense.garrisonGeneralId)?.name ?? null
    : null
  const wallMaxHp = realtimeWallMaxHp(gateLevel, season, eventDefenseBonus)

  return (
    <div
      data-ui-id="northgate_emergency_modal"
      style={{
        width: 580,
        maxWidth: "94vw",
        background: STYLE.panel,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        padding: 12,
        boxSizing: "border-box",
      }}
    >
      <PanelHeader
        dataId="emergency_header"
        title={`北門告急 · 第 ${waveNumber} 輪禦敵`}
        note="60–90 秒即時守城戰"
        actions={
          <button type="button" data-ui-id="emergency_postpone" style={panelBtn} onClick={onPostpone}>
            暫擱
          </button>
        }
      />

      <div style={{ background: STYLE.panelRaise, border: `1px solid ${STYLE.cinnabar}`, padding: 10, marginBottom: 8 }}>
        <p style={{ margin: "0 0 6px", fontSize: 13, lineHeight: 1.6 }}>
          秦軍四波攻城部隊逼近北門！請即親赴城樓指揮：駐防將兵將直接迎戰，戰鬥中亦可點擊底部「開閘抽兵」由徵兵營急調援軍殺出城門，戰勝後殘存援軍全數退返徵兵營。
        </p>
        <div style={{ fontFamily: STYLE.fontValue, fontSize: 12, lineHeight: 1.6 }}>
          <div>北門城牆 Lv.{gateLevel} · 耐久 {wallMaxHp.toLocaleString()}</div>
          <div>
            當前駐守：{garrisonGeneral ?? "無駐將"} · 駐軍 {garrisonTotal} 兵
          </div>
          {season === "winter" ? (
            <div style={{ color: STYLE.complete }}>{SEASON_META.winter.shortName}加成：城牆耐久與守城全軍減傷 +20%</div>
          ) : null}
          {eventDefenseBonus > 0 ? (
            <div style={{ color: STYLE.building }}>奇遇城防增益：耐久與減傷 +{Math.round(eventDefenseBonus * 100)}%</div>
          ) : null}
        </div>
      </div>

      <div
        data-ui-id="emergency_moshou_hint"
        style={{
          background: STYLE.panelRaise,
          border: `1px solid ${STYLE.gold}`,
          padding: "7px 9px",
          fontFamily: STYLE.fontValue,
          fontSize: 11,
          color: STYLE.gold,
          marginBottom: 10,
        }}
      >
        {MOSHOU_FORGE_HINT}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          data-ui-id="emergency_fight_realtime"
          onClick={onFightRealtime}
          style={{
            ...panelPrimary,
            flex: "1 1 200px",
            background: STYLE.cinnabar,
            color: STYLE.text,
            borderColor: STYLE.gold,
          }}
        >
          親臨北門馳援（即時守城）
        </button>
        <button
          type="button"
          data-ui-id="emergency_avoid"
          onClick={onAvoid}
          style={{ ...panelBtn, flex: "1 1 140px", color: STYLE.textMuted }}
        >
          閉門避戰（損少許糧幣）
        </button>
        <button
          type="button"
          data-ui-id="emergency_goto_garrison"
          onClick={onGoGarrison}
          style={{ ...panelBtn, flex: "1 1 130px" }}
        >
          調整駐防兵將
        </button>
        <button
          type="button"
          data-ui-id="emergency_goto_moshou_forge"
          onClick={onGoMoshouForge}
          style={{ ...panelBtn, flex: "1 1 160px", color: STYLE.gold }}
        >
          前往【工坊 · 墨守鍛造】
        </button>
      </div>
    </div>
  )
}
