import type { CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { Portrait } from "./Portrait.tsx"
import type { SiegeWave } from "../../config/questsAndSiege.ts"
import type { NorthGateSiegeBattlePlan, SiegeDifficultyTier } from "../../config/northGateSiege.ts"
import type { Season } from "../../config/seasons.ts"

export interface SiegeLineupRow {
  slot: number
  id: string
  name: string
  troops: number
  archetype: string
}

export interface NorthGateSiegeModalProps {
  scale: number
  wave: SiegeWave
  tier: SiegeDifficultyTier
  plan: NorthGateSiegeBattlePlan
  clearedWaves: number
  countdownMs: number
  wallLevel: number
  wallReduce: number
  season?: Season | null
  /** 我方城防代守戰力（可選；提供時在兵力對比卡多顯示一行）。 */
  power?: number
  /** 出戰位佈陣情況（四階段 1–4 位）。 */
  lineup?: readonly (SiegeLineupRow | null)[]
  /** 佈陣兵力合計。 */
  lineupTroops?: number
  /** 開啟點兵校場佈置兵力。 */
  onDeploy?: () => void
  onFight: () => void
  onAuto: () => void
  onPostpone: () => void
}

function rewardLine(reward: SiegeWave["reward"]): string {
  const parts: string[] = []
  if (reward.coin) parts.push(`刀幣 ${reward.coin}`)
  if (reward.food) parts.push(`糧 ${reward.food}`)
  if (reward.wood) parts.push(`木 ${reward.wood}`)
  if (reward.iron) parts.push(`鐵 ${reward.iron}`)
  if (reward.stone) parts.push(`石 ${reward.stone}`)
  if (reward.shards) parts.push(`精鐵碎片 ${reward.shards}`)
  if (reward.gear) parts.push(`裝備 ${reward.gear}`)
  if (reward.troops) parts.push(`兵力 ${reward.troops}`)
  if (reward.prestige) parts.push(`聲望 ${reward.prestige}`)
  return parts.length > 0 ? parts.join("・") : "（無）"
}

/** 北門烽火獨立軍情彈窗：來襲編制、兵力對比、城防箭塔與戰利品預覽。 */
export function NorthGateSiegeModal({
  scale,
  wave,
  tier,
  plan,
  clearedWaves,
  countdownMs,
  wallLevel,
  wallReduce,
  season,
  power,
  lineup = [],
  lineupTroops = 0,
  onDeploy,
  onFight,
  onAuto,
  onPostpone,
}: NorthGateSiegeModalProps) {
  const alarm = countdownMs <= 0
  const ratioPct = Math.round(plan.ratio * 100)
  const wallPctText = `${Math.round(wallReduce * 100)}%`
  const card: CSSProperties = {
    background: STYLE.panelRaise,
    boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
    padding: 7,
  }
  const label: CSSProperties = {
    margin: 0,
    color: STYLE.gold,
    fontSize: Math.round(12 * scale),
    letterSpacing: 1,
  }
  const value: CSSProperties = {
    margin: "2px 0 0",
    fontFamily: STYLE.fontValue,
    fontSize: Math.round(11 * scale),
    color: STYLE.text,
    lineHeight: 1.55,
  }

  return (
    <div
      data-ui-id="northgate_siege_modal"
      style={{
        width: Math.round(660 * scale),
        maxWidth: "100%",
        maxHeight: "min(620px, calc(100vh - 220px))",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: STYLE.panel,
        boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        padding: Math.round(12 * scale),
        boxSizing: "border-box",
      }}
    >
      <div data-ui-id="siege_scroll" style={{ minHeight: 0, overflow: "auto", flex: 1, margin: "0 -2px", padding: "0 2px" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span style={{ color: STYLE.gold, fontSize: Math.round(16 * scale), letterSpacing: 2 }}>
          北門烽火 · 第 {wave.wave} 波　{wave.name}
        </span>
        <span style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(11 * scale), color: STYLE.textMuted }}>
          已退 {clearedWaves}/5 波
        </span>
      </div>

      <div
        style={{
          marginTop: 8,
          padding: "5px 9px",
          background: alarm ? STYLE.cinnabar : STYLE.panelRaise,
          color: alarm ? STYLE.text : STYLE.gold,
          boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
          fontFamily: STYLE.fontValue,
          fontSize: Math.round(12 * scale),
        }}
      >
        <span style={{ letterSpacing: 1 }}>難度段位　{tier.label}</span>
        <span style={{ marginLeft: 12 }}>
          {countdownMs > 0 ? `敵情倒數 約 ${Math.ceil(countdownMs / 60_000)} 分鐘` : "秦軍已至北門，烽火壓境！"}
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8, alignItems: "start" }}>
        <div data-ui-id="siege_enemy_comp" style={card}>
          <p style={label}>來襲敵軍編制</p>
          {plan.composition.map((row, index) => (
            <p key={`${row.type}-${index}`} style={{ ...value, margin: "2px 0 0" }}>
              {row.label} ×{row.count}
              {row.isBoss ? "　（敵將・附預兆紅格）" : ""}
            </p>
          ))}
          <p style={{ ...value, margin: "4px 0 0", color: STYLE.textMuted }}>
            敵軍總兵力 {plan.enemyTotal}
          </p>
        </div>

        <div data-ui-id="siege_power_compare" style={card}>
          <p style={label}>兵力對比與城防</p>
          <p style={{ ...value, margin: "2px 0 0" }}>
            我軍 {plan.playerBaseline}　·　敵軍 {plan.enemyTotal}（{ratioPct}%）
          </p>
          {typeof power === "number" ? (
            <p data-ui-id="siege_power_defend" style={{ ...value, margin: "2px 0 0" }}>
              城防代守戰力 {power} vs 敵軍強度 {wave.power}
            </p>
          ) : null}
          <p style={{ ...value, margin: "2px 0 0" }}>
            北門城牆 Lv.{wallLevel}　耐久 {plan.wallMaxHp}　守城減傷 {wallPctText}
          </p>
          {season === "winter" ? (
            <p data-ui-id="siege_season_winter" style={{ ...value, margin: "2px 0 0", color: STYLE.complete }}>
              冬季固守：北門城牆耐久與守城全軍減傷 +20%
            </p>
          ) : null}
          <p style={{ ...value, margin: "2px 0 0" }}>
            箭塔齊射 {plan.towerDamage} 傷（射界 0–{plan.arrowZoneMaxX} 列）；敵軍貼近 0–{plan.breachMaxX} 列即扣城防
          </p>
          <p style={{ ...value, margin: "2px 0 0", color: STYLE.textMuted }}>
            要訣：卡住城門前，讓箭塔每回合清最貼門的敵軍。
          </p>
        </div>
      </div>

      <div data-ui-id="siege_deploy_card" style={{ ...card, marginTop: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
          <p style={label}>佈陣兵力</p>
          <span data-ui-id="siege_deploy_total" style={{ marginLeft: "auto", fontFamily: STYLE.fontValue, fontSize: Math.round(11 * scale), color: lineupTroops > 0 ? STYLE.complete : STYLE.cinnabar }}>
            {lineupTroops > 0 ? `合計 ${lineupTroops.toLocaleString()} 兵` : "未佈兵，城門空虛"}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6, marginTop: 6 }}>
          {[0, 1, 2, 3].map((index) => {
            const row = lineup[index] ?? null
            return (
              <div
                key={`siege_slot_${index}`}
                data-ui-id={`siege_slot_${index}`}
                data-empty={row ? "false" : "true"}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 2,
                  padding: "5px 4px",
                  background: STYLE.panel,
                  boxShadow: row ? `inset 0 0 0 1px ${STYLE.gold}` : `inset 0 0 0 1px ${STYLE.border}`,
                }}
              >
                <span style={{ fontFamily: STYLE.fontTitle, fontSize: Math.round(9 * scale), color: row ? STYLE.gold : STYLE.textMuted, letterSpacing: 1 }}>
                  出戰位 {index + 1}
                </span>
                {row ? (
                  <>
                    <Portrait id={row.id} system={row.archetype} size={Math.round(32 * scale)} />
                    <span style={{ fontFamily: STYLE.fontTitle, fontSize: Math.round(11 * scale), color: STYLE.text, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {row.name}
                    </span>
                    <span data-ui-id={`siege_slot_troops_${index}`} style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(10 * scale), color: row.troops > 0 ? STYLE.complete : STYLE.cinnabar }}>
                      兵 {row.troops.toLocaleString()}
                    </span>
                  </>
                ) : (
                  <span style={{ display: "grid", placeItems: "center", height: Math.round(48 * scale), color: STYLE.textMuted, fontSize: Math.round(10 * scale) }}>
                    未派將
                  </span>
                )}
              </div>
            )
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <span style={{ flex: 1, minWidth: 180, fontFamily: STYLE.fontValue, fontSize: Math.round(10 * scale), color: STYLE.textMuted, lineHeight: 1.6 }}>
            先到點兵校場補滿殘兵；迎擊只帶出陣兵力，代守則靠城牆耐久硬扛。
          </span>
          <button
            type="button"
            data-ui-id="siege_deploy"
            disabled={!onDeploy}
            onClick={() => onDeploy?.()}
            style={{
              minWidth: Math.round(120 * scale),
              minHeight: Math.round(34 * scale),
              background: onDeploy ? STYLE.gold : STYLE.queued,
              color: onDeploy ? STYLE.border : STYLE.textMuted,
              border: 0,
              boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
              fontFamily: STYLE.fontTitle,
              fontSize: Math.round(13 * scale),
              letterSpacing: 2,
              cursor: onDeploy ? "pointer" : "not-allowed",
            }}
          >
            佈 置 兵 力
          </button>
        </div>
      </div>

      <div data-ui-id="siege_loot_preview" style={{ ...card, marginTop: 8 }}>
        <p style={label}>戰利品預覽（守城勝利發放）</p>
        <p style={{ ...value, margin: "2px 0 0", color: STYLE.gold }}>{rewardLine(wave.reward)}</p>
        <p style={{ ...value, margin: "2px 0 0", color: STYLE.textMuted }}>
          敗北或撤退不滅檔：只損少許糧草，其餘全保留。
        </p>
      </div>

      </div>

      <div data-ui-id="siege_actions" style={{ display: "flex", gap: 8, marginTop: 8, paddingTop: 8, flexWrap: "wrap", borderTop: `1px solid ${STYLE.border}`, flex: "0 0 auto" }}>
        <button
          type="button"
          data-ui-id="siege_fight"
          onClick={onFight}
          style={{
            flex: "1 1 200px",
            minHeight: Math.round(42 * scale),
            background: STYLE.cinnabar,
            color: STYLE.text,
            border: 0,
            boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
            fontFamily: STYLE.fontTitle,
            fontSize: Math.round(15 * scale),
            letterSpacing: 2,
            cursor: "pointer",
          }}
        >
          親 自 迎 擊
        </button>
        <button
          type="button"
          data-ui-id="siege_auto"
          onClick={onAuto}
          style={{
            flex: "1 1 140px",
            minHeight: Math.round(42 * scale),
            background: STYLE.panelRaise,
            color: STYLE.gold,
            border: 0,
            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
            fontFamily: STYLE.fontTitle,
            fontSize: Math.round(14 * scale),
            letterSpacing: 2,
            cursor: "pointer",
          }}
        >
          城 防 代 守
        </button>
        <button
          type="button"
          data-ui-id="siege_postpone"
          onClick={onPostpone}
          style={{
            flex: "1 1 140px",
            minHeight: Math.round(42 * scale),
            background: STYLE.queued,
            color: STYLE.text,
            border: 0,
            boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
            fontFamily: STYLE.fontTitle,
            fontSize: Math.round(14 * scale),
            letterSpacing: 2,
            cursor: "pointer",
          }}
        >
          暫 緩 應 戰
        </button>
      </div>
    </div>
  )
}
