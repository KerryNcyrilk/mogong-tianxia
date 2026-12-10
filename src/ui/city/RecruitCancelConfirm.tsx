/**
 * WP-53E：取消徵兵二次確認。
 *
 * 取消係不可逆操作（會按時間比例入列＋退還未徵部分），先用古風木框問清楚，
 * 避免手滑。色值一律取自 tokens 的 `SKIN`／`STYLE`（WP-60A 收斂裸 hex），底層保持不透明。
 */
import { SKIN, STYLE } from "./tokens.ts"

export interface RecruitCancelConfirmProps {
  /** 兵種名（例如「刀兵」）。 */
  unitName: string
  /** 已入列比例（0–1）。 */
  progress: number
  completed: number
  men: number
  onConfirm: () => void
  onClose: () => void
}

export function RecruitCancelConfirm({ unitName, progress, completed, men, onConfirm, onClose }: RecruitCancelConfirmProps) {
  return (
    <div
      data-ui-id="recruit_cancel_confirm"
      onClick={onClose}
      style={{ position: "absolute", inset: 0, zIndex: 78, display: "grid", placeItems: "center", backdropFilter: "brightness(0.58)" }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "min(440px, 86vw)",
          background: SKIN.card,
          border: `2px solid ${SKIN.cardEdge}`,
          boxShadow: `inset 0 0 0 1px ${SKIN.cardRing}, 0 16px 40px ${SKIN.deepShadow}`,
          padding: "18px 22px 16px",
          color: SKIN.cardText,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <span style={{ width: 8, height: 8, background: STYLE.cinnabar, transform: "rotate(45deg)" }} />
          <span style={{ fontSize: 17, letterSpacing: 2 }}>取消徵兵</span>
        </div>
        <p style={{ margin: "0 0 6px", fontSize: 13, lineHeight: 1.9 }}>
          將按已完成時間比例保留已徵兵力，並退還未徵部分資源，確認取消「{unitName}」？
        </p>
        <p style={{ margin: "0 0 14px", fontSize: 12, color: SKIN.cardMuted, lineHeight: 1.8 }}>
          現時進度 {Math.round(progress * 100)}%　·　已徵 {completed}／{men} 兵
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button
            type="button"
            data-ui-id="recruit_cancel_keep"
            onClick={onClose}
            style={{ minWidth: 96, height: 34, background: SKIN.cardBtn, color: SKIN.cardText, border: `1px solid ${SKIN.cardBtnEdge}`, fontSize: 13, cursor: "pointer" }}
          >
            繼續徵兵
          </button>
          <button
            type="button"
            data-ui-id="recruit_cancel_confirm_yes"
            onClick={onConfirm}
            style={{ minWidth: 96, height: 34, background: SKIN.buttonOn, color: SKIN.cardBtnText, border: `1px solid ${SKIN.wood}`, fontSize: 13, cursor: "pointer" }}
          >
            確認取消
          </button>
        </div>
      </div>
    </div>
  )
}
