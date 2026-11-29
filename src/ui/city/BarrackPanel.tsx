import { STYLE } from "../city/tokens.ts"
import { HUD } from "../city/hudAssets.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { barrackCapFor } from "../../config/economy.ts"
import type { RosterState } from "../../general/types.ts"

/**
 * WP-19B 兵營倉庫（#14）：表格式整齊排列 7 兵種——
 * 圖標｜名稱｜存量／儲兵上限（進度條）｜一鍵收兵。滿倉即示暫停收兵與原因。
 */
export function BarrackPanel({
  roster,
  barrackLevel,
  drillLevel,
  pending,
  pendingReady,
  notice,
  scale = 1,
  onCollect,
  onClose,
}: {
  roster: RosterState
  barrackLevel: number
  drillLevel: number
  pending: number
  pendingReady: number
  notice: string
  scale?: number
  onCollect: () => void
  onClose: () => void
}) {
  const cap = barrackCapFor(barrackLevel)
  const total = GENERAL_CONFIG.troops.reduce((sum, row) => sum + Math.floor(roster.troops[row.id] ?? 0), 0)
  const full = total >= cap
  const size = Math.max(0.85, Math.min(scale, 1.35))

  return (
    <div
      data-ui-id="barrack_panel"
      style={{
        width: Math.round(600 * size),
        maxWidth: "100%",
        maxHeight: "100%",
        overflow: "auto",
        background: STYLE.panel,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        fontSize: Math.round(12 * size),
        padding: Math.round(12 * size),
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: Math.round(10 * size),
          padding: `2px ${Math.round(8 * size)}px`,
          backgroundImage: `url(${HUD.modalHeader})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
        }}
      >
        <span style={{ color: STYLE.border, fontSize: Math.round(15 * size) }}>兵營倉庫 ｜ 收兵</span>
        <span style={{ fontFamily: STYLE.fontValue, color: STYLE.border, fontSize: Math.round(12 * size) }}>
          Lv.{barrackLevel}　儲兵上限 {cap.toLocaleString()}
        </span>
        <button
          type="button"
          onClick={onClose}
          style={{
            marginLeft: "auto",
            background: STYLE.panelRaise,
            color: STYLE.text,
            border: 0,
            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
            padding: `${Math.round(3 * size)}px ${Math.round(10 * size)}px`,
            fontFamily: STYLE.fontTitle,
            fontSize: Math.round(12 * size),
            cursor: "pointer",
          }}
        >
          關閉
        </button>
      </div>

      <div
        style={{
          marginTop: Math.round(8 * size),
          display: "flex",
          alignItems: "center",
          gap: Math.round(10 * size),
          flexWrap: "wrap",
          fontFamily: STYLE.fontValue,
          fontSize: Math.round(12 * size),
          color: full ? STYLE.cinnabar : STYLE.textMuted,
        }}
      >
        <span>
          全軍存量 {total.toLocaleString()}／{cap.toLocaleString()}
        </span>
        <span>徵兵隊列 {pending} 批（已到 {pendingReady} 批可收）</span>
        {full ? <span>倉庫已滿：暫停收兵（先升級兵營倉庫或出戰消耗）</span> : null}
      </div>

      <div
        data-ui-id="barrack_rows"
        style={{ marginTop: Math.round(8 * size), borderTop: `1px solid ${STYLE.border}` }}
      >
        {GENERAL_CONFIG.troops.map((row) => {
          const current = Math.floor(roster.troops[row.id] ?? 0)
          const pct = cap > 0 ? Math.min(1, current / cap) : 0
          return (
            <div
              key={row.id}
              data-ui-id={`barrack-row-${row.id}`}
              style={{
                display: "grid",
                gridTemplateColumns: `${Math.round(28 * size)}px 1fr ${Math.round(150 * size)}px`,
                alignItems: "center",
                gap: Math.round(8 * size),
                padding: `${Math.round(6 * size)}px 0`,
                borderBottom: `1px solid ${STYLE.border}`,
              }}
            >
              <img
                src={HUD.unit[row.id]}
                alt={row.name ?? row.id}
                style={{ width: Math.round(24 * size), height: Math.round(24 * size), objectFit: "contain" }}
              />
              <span style={{ fontFamily: STYLE.fontTitle, fontSize: Math.round(13 * size), color: STYLE.text }}>
                {row.name ?? row.id}
              </span>
              <div>
                <span
                  style={{
                    display: "block",
                    height: Math.round(7 * size),
                    background: STYLE.queued,
                    boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                  }}
                >
                  <span style={{ display: "block", width: `${Math.round(pct * 100)}%`, height: "100%", background: pct >= 1 ? STYLE.cinnabar : STYLE.building }} />
                </span>
                <span
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontFamily: STYLE.fontValue,
                    fontSize: Math.round(11 * size),
                    color: pct >= 1 ? STYLE.cinnabar : STYLE.textMuted,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  <span>{current.toLocaleString()}</span>
                  <span>{cap.toLocaleString()}</span>
                </span>
              </div>
            </div>
          )
        })}
      </div>

      <button
        type="button"
        data-ui-id="barrack_collect_all"
        disabled={pendingReady === 0 || full}
        onClick={pendingReady > 0 && !full ? onCollect : undefined}
        style={{
          width: "100%",
          marginTop: Math.round(10 * size),
          minHeight: Math.round(34 * size),
          background: pendingReady > 0 && !full ? STYLE.gold : STYLE.queued,
          backgroundImage: `url(${pendingReady > 0 && !full ? HUD.btnPrimary : HUD.btnDisabled})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
          color: pendingReady > 0 && !full ? STYLE.border : STYLE.textMuted,
          border: 0,
          fontFamily: STYLE.fontTitle,
          fontSize: Math.round(14 * size),
          cursor: pendingReady > 0 && !full ? "pointer" : "not-allowed",
        }}
      >
        {full
          ? "倉庫已滿 · 暫停收兵"
          : pendingReady > 0
            ? `一鍵收兵（${pendingReady} 批待入）`
            : "暫無到期批次（徵兵完成後自動入帳）"}
      </button>
      <p style={{ margin: `${Math.round(8 * size)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(11 * size), color: STYLE.textMuted }}>
        {notice || `點兵場 Lv.${drillLevel}：徵兵每級 −3.5% 工期。儲兵上限 2,000＋(Lv−1)×1,200（Lv.1 下限 4,000，避免開局滿倉）。`}
      </p>
    </div>
  )
}
