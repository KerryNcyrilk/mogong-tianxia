/**
 * WP-53E：取消徵兵二次確認。
 *
 * 取消係不可逆操作（會按時間比例入列＋退還未徵部分），先用古風木框問清楚，
 * 避免手滑。全檔只用十六進位色值與不透明底色，符合 `src/ui/city/**` 靜態紅線。
 */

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
          background: "#2A1B12",
          border: "2px solid #8B6A38",
          boxShadow: "inset 0 0 0 1px #5A4025, 0 16px 40px #050403",
          padding: "18px 22px 16px",
          color: "#E8D9B5",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <span style={{ width: 8, height: 8, background: "#A63A2E", transform: "rotate(45deg)" }} />
          <span style={{ fontSize: 17, letterSpacing: 2 }}>取消徵兵</span>
        </div>
        <p style={{ margin: "0 0 6px", fontSize: 13, lineHeight: 1.9 }}>
          將按已完成時間比例保留已徵兵力，並退還未徵部分資源，確認取消「{unitName}」？
        </p>
        <p style={{ margin: "0 0 14px", fontSize: 12, color: "#B9A985", lineHeight: 1.8 }}>
          現時進度 {Math.round(progress * 100)}%　·　已徵 {completed}／{men} 兵
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button
            type="button"
            data-ui-id="recruit_cancel_keep"
            onClick={onClose}
            style={{ minWidth: 96, height: 34, background: "#3A2718", color: "#E8D9B5", border: "1px solid #6B4A2A", fontSize: 13, cursor: "pointer" }}
          >
            繼續徵兵
          </button>
          <button
            type="button"
            data-ui-id="recruit_cancel_confirm_yes"
            onClick={onConfirm}
            style={{ minWidth: 96, height: 34, background: "#80623A", color: "#F6E3A6", border: "1px solid #3E2A20", fontSize: 13, cursor: "pointer" }}
          >
            確認取消
          </button>
        </div>
      </div>
    </div>
  )
}
