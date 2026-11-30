import { useMemo, useState } from "react"
import { STYLE } from "../city/tokens.ts"
import { HUD } from "../city/hudAssets.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { recruitLimits, recruitPreview, recruitStep } from "../../demo/recruit.ts"
import { barrackCapFor, recruitSeconds } from "../../config/economy.ts"
import type { RosterState } from "../../general/types.ts"
import type { InternalState } from "../../internal/types.ts"

/**
 * WP-32 徵兵營：可拉動滑桿自由選量＋雙上限（徵兵營容量 ∩ 官府可用人口）＋即時消耗預覽。
 * 確認前唔扣任何資源；不足項標朱紅。
 */
export function RecruitPanel({
  roster,
  internal,
  barrackLevel,
  drillLevel,
  notice,
  onRecruit,
  onClose,
  pending = 0,
  pendingReady = 0,
  onCollect,
}: {
  roster: RosterState
  internal: InternalState
  barrackLevel: number
  drillLevel: number
  notice: string
  onRecruit: (unit: string, amount: number) => void
  onClose: () => void
  /** 徵兵隊列（WP-32A-FIX：主城「徵兵營」入口與徵兵入口共用同一面板，收兵條在此）。 */
  pending?: number
  pendingReady?: number
  onCollect?: () => void
}) {
  const [picks, setPicks] = useState<Record<string, number>>({})
  const total = useMemo(
    () => GENERAL_CONFIG.troops.reduce((sum, row) => sum + Math.floor(roster.troops[row.id] ?? 0), 0),
    [roster.troops],
  )
  const store = barrackCapFor(barrackLevel)

  return (
    <div
      data-ui-id="recruit_panel"
      style={{
        width: 660,
        maxWidth: "100%",
        maxHeight: "100%",
        overflow: "auto",
        background: STYLE.panel,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        fontSize: 12,
        padding: 12,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "2px 8px",
          backgroundImage: `url(${HUD.modalHeader})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
        }}
      >
        <span style={{ color: STYLE.border, fontSize: 14 }}>徵兵營</span>
        <span data-ui-id="recruit_store" style={{ fontFamily: STYLE.fontValue, color: STYLE.border, fontSize: 11 }}>
          徵兵營 Lv.{barrackLevel}　容量 {total.toLocaleString()}／{store.toLocaleString()}
        </span>
        <button
          type="button"
          onClick={onClose}
          style={{
            marginLeft: "auto",
            minWidth: 64,
            minHeight: 32,
            background: STYLE.panelRaise,
            color: STYLE.text,
            border: 0,
            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
            fontFamily: STYLE.fontValue,
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          關閉
        </button>
      </div>

      <div
        data-ui-id="recruit_pending_bar"
        style={{ display: "flex", alignItems: "center", gap: 10, margin: "2px 0 6px", color: STYLE.textMuted }}
      >
        <span>待入列 {pending} 批</span>
        <span style={{ color: pendingReady > 0 ? STYLE.complete : STYLE.textMuted }}>可收 {pendingReady}</span>
        <button
          type="button"
          data-ui-id="recruit_collect"
          disabled={pendingReady <= 0 || !onCollect}
          onClick={() => onCollect?.()}
          style={{
            marginLeft: "auto",
            minWidth: 88,
            minHeight: 32,
            background: pendingReady > 0 ? STYLE.gold : STYLE.queued,
            color: pendingReady > 0 ? STYLE.border : STYLE.textMuted,
            border: 0,
            fontFamily: STYLE.fontTitle,
            fontSize: 12,
            cursor: pendingReady > 0 ? "pointer" : "not-allowed",
          }}
        >
          一鍵收兵
        </button>
      </div>

      <p data-ui-id="recruit_limits_note" style={{ margin: "6px 0 10px", color: STYLE.textMuted, lineHeight: 1.6 }}>
        選量受兩重上限夾住：<b style={{ color: STYLE.text }}>徵兵營剩餘容量</b> 與{" "}
        <b style={{ color: STYLE.text }}>官府可用人口</b>。存糧 {Math.floor(internal.resources.food)}　刀幣{" "}
        {Math.floor(internal.resources.coin)}　人口 {Math.floor(internal.resources.pop)}
      </p>

      {GENERAL_CONFIG.troops.map((troupe) => {
        const limits = recruitLimits(roster, internal, INTERNAL_CONFIG, barrackLevel, troupe.id)
        const current = Math.floor(roster.troops[troupe.id] ?? 0)
        const step = recruitStep(troupe.id)
        const picked = Math.min(picks[troupe.id] ?? 0, limits.max)
        const preview = recruitPreview(troupe.id, picked)
        const seconds = picked > 0 ? recruitSeconds(troupe.id, picked, drillLevel) : 0
        const unitCap = limits.unitRoom + current
        const shortCoin = preview.cost.coin > internal.resources.coin
        const shortFood = preview.cost.food > internal.resources.food
        const shortIron = preview.cost.iron > internal.resources.iron
        const shortPop = preview.cost.pop > internal.resources.pop
        const disabled = picked <= 0 || shortCoin || shortFood || shortIron || shortPop || limits.max <= 0
        const setPick = (value: number) => {
          const clamped = Math.max(0, Math.min(limits.max, Math.floor(value)))
          setPicks((prev) => ({ ...prev, [troupe.id]: clamped }))
        }
        const costColor = (short: boolean) => (short ? STYLE.cinnabar : STYLE.complete)
        const perStep = recruitPreview(troupe.id, step).cost
        return (
          <div
            key={troupe.id}
            data-troop-id={troupe.id}
            data-ui-id={`recruit-row-${troupe.id}`}
            style={{ padding: "8px 0", borderBottom: `1px solid ${STYLE.border}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <img src={HUD.unit[troupe.id]} alt={troupe.name} style={{ width: 22, height: 22, objectFit: "contain" }} />
              <span style={{ width: 44, color: STYLE.text }}>{troupe.name}</span>
              <span data-ui-id={`recruit-have-${troupe.id}`} style={{ width: 130, fontFamily: STYLE.fontValue, color: STYLE.textMuted }}>
                現有 {current.toLocaleString()}／{Number.isFinite(unitCap) ? unitCap.toLocaleString() : "∞"}
              </span>
              <span style={{ fontFamily: STYLE.fontValue, color: limits.max > 0 ? STYLE.textMuted : STYLE.cinnabar, fontSize: 11 }}>
                可徵 {limits.max.toLocaleString()}
              </span>
              <span style={{ marginLeft: "auto", fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}>
                每 {step}：刀幣 {perStep.coin} 糧 {perStep.food}
                {perStep.iron > 0 ? ` 鐵 ${perStep.iron}` : ""}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
              <input
                type="range"
                data-ui-id={`recruit-slider-${troupe.id}`}
                min={0}
                max={limits.max}
                step={1}
                value={picked}
                onChange={(event) => setPick(Number(event.target.value))}
                style={{ flex: 1, minWidth: 120, accentColor: STYLE.gold }}
              />
              <input
                type="number"
                data-ui-id={`recruit-input-${troupe.id}`}
                min={0}
                max={limits.max}
                value={picked}
                onChange={(event) => setPick(Number(event.target.value))}
                style={{
                  width: 72,
                  minHeight: 28,
                  background: STYLE.panelRaise,
                  color: STYLE.text,
                  border: 0,
                  boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                  fontFamily: STYLE.fontValue,
                  fontSize: 12,
                  padding: "0 6px",
                  boxSizing: "border-box",
                }}
              />
              {[
                { key: "10", label: "10%", value: Math.floor((limits.max * 0.1) / step) * step },
                { key: "50", label: "50%", value: Math.floor((limits.max * 0.5) / step) * step },
                { key: "max", label: "最大", value: limits.max },
              ].map((quick) => (
                <button
                  key={quick.key}
                  type="button"
                  data-ui-id={`recruit-quick-${troupe.id}-${quick.key}`}
                  onClick={() => setPick(quick.value)}
                  style={{
                    minWidth: 44,
                    minHeight: 30,
                    background: STYLE.panelRaise,
                    color: STYLE.text,
                    border: 0,
                    boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                    fontFamily: STYLE.fontValue,
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  {quick.label}
                </button>
              ))}
              <button
                type="button"
                data-ui-id={`recruit-confirm-${troupe.id}`}
                disabled={disabled}
                onClick={disabled ? undefined : () => onRecruit(troupe.id, picked)}
                style={{
                  minWidth: 72,
                  minHeight: 30,
                  background: disabled ? STYLE.queued : STYLE.gold,
                  backgroundImage: `url(${disabled ? HUD.btnDisabled : HUD.btnPrimary})`,
                  backgroundSize: "100% 100%",
                  backgroundRepeat: "no-repeat",
                  color: disabled ? STYLE.textMuted : STYLE.border,
                  border: 0,
                  fontFamily: STYLE.fontTitle,
                  fontSize: 12,
                  cursor: disabled ? "not-allowed" : "pointer",
                }}
              >
                徵兵
              </button>
            </div>

            <div
              data-ui-id={`recruit-preview-${troupe.id}`}
              style={{ display: "flex", gap: 12, marginTop: 4, fontFamily: STYLE.fontValue, fontSize: 11, flexWrap: "wrap" }}
            >
              <span style={{ color: STYLE.textMuted }}>本次 {picked.toLocaleString()} 兵</span>
              <span style={{ color: costColor(shortCoin) }}>刀幣 {preview.cost.coin.toLocaleString()}</span>
              <span style={{ color: costColor(shortFood) }}>糧食 {preview.cost.food.toLocaleString()}</span>
              {preview.cost.iron > 0 ? (
                <span style={{ color: costColor(shortIron) }}>生鐵 {preview.cost.iron.toLocaleString()}</span>
              ) : null}
              <span style={{ color: costColor(shortPop) }}>人口 {preview.cost.pop.toLocaleString()}</span>
              <span style={{ color: STYLE.textMuted }}>工期 {formatSeconds(seconds)}</span>
              {limits.max <= 0 ? <span style={{ color: STYLE.cinnabar }}>已達上限</span> : null}
            </div>
          </div>
        )
      })}

      <p style={{ margin: "8px 0 0", color: notice ? STYLE.cinnabar : STYLE.textMuted, lineHeight: 1.6 }}>
        {notice || `確認後即扣資源並入徵兵隊列（點兵場 Lv.${drillLevel} 決定工期），完成後入兵額。`}
      </p>
    </div>
  )
}

function formatSeconds(seconds: number): string {
  if (seconds <= 0) return "—"
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (value: number) => String(value).padStart(2, "0")
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
