import type { CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import { STABLE_DRAW_DAILY, STABLE_DRAW_FOOD, STABLE_MAX_LEVEL, stableAura } from "../../config/stable.ts"
import { LockBar } from "./LockBar.tsx"

/**
 * WP-37B 馬廄（方案 A）：木框彈窗，顯示騎兵／神速／行軍三項加成、
 * 「升級馬廄」、「伯樂相馬（每日 3 次、耗糧）」與今日結果。零 Q 版、全書面語。
 */
export function StablePanel({
  level,
  drawLeft,
  lastDraw,
  food,
  canUpgrade,
  upgradeNote,
  onUpgrade,
  onDraw,
  onClose,
  locked = false,
  lockReason,
}: {
  level: number
  drawLeft: number
  lastDraw: string
  food: number
  canUpgrade: boolean
  upgradeNote?: string
  onUpgrade: () => void
  onDraw: () => void
  onClose: () => void
  /** 四階段：馬廐未解鎖時只可預覽，不可相馬／升級。 */
  locked?: boolean
  /** 鎖定原因（四階段條件文案）。 */
  lockReason?: string
}) {
  const aura = stableAura(level)
  const maxed = level >= STABLE_MAX_LEVEL
  const noFood = food < STABLE_DRAW_FOOD
  const drawReady = !locked && drawLeft > 0 && !noFood
  const upReady = !locked && canUpgrade
  const row: CSSProperties = { display: "flex", alignItems: "center", gap: 8, padding: "5px 0", borderBottom: `1px solid ${STYLE.border}` }
  return (
    <div
      data-ui-id="stable_panel"
      style={{
        width: 520,
        maxWidth: "100%",
        background: STYLE.panel,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        fontSize: 12,
        padding: 12,
        boxSizing: "border-box",
        boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
      }}
    >
      <PanelHeader
        dataId="stable_header"
        title="馬廄"
        level={level}
        note={<span data-ui-id="stable_note">騎兵馴養與伯樂相馬</span>}
        actions={
          <>
            <button
              type="button"
              data-ui-id="stable_upgrade"
              disabled={!upReady}
              onClick={onUpgrade}
              title={locked ? `🔒 ${lockReason ?? "馬廄未解鎖"}` : undefined}
              style={{ ...panelBtn, minWidth: 88, color: upReady ? STYLE.text : STYLE.textMuted, cursor: upReady ? "pointer" : "not-allowed" }}
            >
              {maxed ? `已達上限 Lv.${STABLE_MAX_LEVEL}` : "升級馬廄"}
            </button>
            <button type="button" data-ui-id="stable_close" onClick={onClose} style={{ ...panelBtn, minWidth: 64 }}>
              關閉
            </button>
          </>
        }
      />

      {locked ? <LockBar reason={lockReason} hint="馬廄尚未解鎖，加成與相馬可按圖預覽，未解鎖前不可操作。" /> : null}

      <div style={{ marginTop: 8 }}>
        <p data-ui-id="stable_effect_cavalry" style={row}>
          <span style={{ width: 96, color: STYLE.textMuted }}>騎兵攻擊</span>
          <span style={{ fontFamily: STYLE.fontValue }}>+{Math.round((aura.cavalryAtk - 1) * 100)}%（每級 +3%）</span>
        </p>
        <p data-ui-id="stable_effect_speed" style={row}>
          <span style={{ width: 96, color: STYLE.textMuted }}>全軍神速</span>
          <span style={{ fontFamily: STYLE.fontValue }}>+{aura.speed}（每級 +1）</span>
        </p>
        <p data-ui-id="stable_effect_march" style={{ ...row, borderBottom: 0 }}>
          <span style={{ width: 96, color: STYLE.textMuted }}>行軍減時</span>
          <span style={{ fontFamily: STYLE.fontValue }}>−{Math.round(aura.marchCut * 100)}%（每級 −2%，封頂 30%）</span>
        </p>
      </div>

      <p data-ui-id="stable_unlock" style={{ margin: "6px 0 10px", color: level >= 3 ? STYLE.complete : STYLE.textMuted }}>
        {level >= 3 ? "騎兵徵兵已解鎖（Lv.3）" : "Lv.3 解鎖騎兵徵兵"}
      </p>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          data-ui-id="stable_draw"
          disabled={!drawReady}
          onClick={onDraw}
          style={{
            ...panelBtn,
            minWidth: 132,
            minHeight: 32,
            background: drawReady ? STYLE.gold : STYLE.queued,
            color: drawReady ? STYLE.border : STYLE.textMuted,
            cursor: drawReady ? "pointer" : "not-allowed",
          }}
        >
          伯樂相馬
        </button>
        <span data-ui-id="stable_draw_left" style={{ color: STYLE.textMuted }}>
          今日 {drawLeft}/{STABLE_DRAW_DAILY}　每次耗糧 {STABLE_DRAW_FOOD}
        </span>
        <span style={{ color: noFood ? STYLE.cinnabar : STYLE.textMuted, fontFamily: STYLE.fontValue }}>存糧 {Math.floor(food).toLocaleString()}</span>
      </div>

      {lastDraw ? (
        <p data-ui-id="stable_draw_result" style={{ margin: "8px 0 0", color: STYLE.gold }}>
          {lastDraw}
        </p>
      ) : null}

      <p data-ui-id="stable_foot" style={{ margin: "8px 0 0", color: STYLE.textMuted, fontSize: 11, lineHeight: 1.7 }}>
        相馬隨機得坐騎裝備／精鐵碎片／刀幣；升級馬廄同時縮短騎兵徵兵與行軍時間。{upgradeNote ? `　${upgradeNote}` : ""}
      </p>
    </div>
  )
}
