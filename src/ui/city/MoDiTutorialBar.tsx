import { SKIN, STYLE } from "./tokens.ts"
import { TUTORIAL_HEROINE } from "../../art/tutorialHeroine.ts"

/**
 * 八步新手引導：墨氏·青禾人像＋羊皮紙對話框
 * （次序：官府→農田→森林→石窟→礦山→民居→徵兵營→點兵校場）。
 *
 * 女俠逐步解說建築用途、解鎖與確切操作；徵兵步教拉士兵條補滿與確認，
 * 點兵步教一鍵補滿。不設跳過引導，玩家須完成八步，只提供「前往目標」。
 * 配色一律取自 STYLE／SKIN 色票，不使用半透明色、不使用透明度屬性。
 */
export function MoDiTutorialBar({
  step,
  title,
  goal,
  hint,
  dialogue,
  rewardText,
  progressText,
  scale = 1,
  onGo,
  final = false,
  ctaLabel,
  dataUiId = "modi_tutorial_bar",
  actions,
  footerNote,
}: {
  step: number
  title: string
  goal: string
  hint: string
  /** 女俠對白；未傳入時以 goal＋hint 代替（相容舊呼叫）。 */
  dialogue?: string
  rewardText: string
  /** 目前建築等級進度（例：民居 Lv.1 → Lv.2）。 */
  progressText?: string
  scale?: number
  onGo: () => void
  /** 終章模式：收尾一拍，不顯示步數與圓點，只留最後一段話與出征按鈕。 */
  final?: boolean
  /** 按鈕文字；終章用作「出征野村」等。 */
  ctaLabel?: string
  /** 對外測試掛鉤；終章獨立於八步引導條，避免既有斷言誤判。 */
  dataUiId?: string
  /**
   * 可選：多按鈕列（戰敗整軍等非步進卡片用）。
   * 提供時取代單一 CTA；每項自帶 data-ui-id 供測試掛鉤。
   */
  actions?: { id: string; label: string; onClick: () => void; muted?: boolean }[]
  /** 底欄左側小字；final 模式預設「八步已畢…」，整軍等卡片可覆寫。 */
  footerNote?: string
  /** 已廢棄：不設跳過引導，保留型別相容舊呼叫，永不渲染、永不呼叫。 */
  onSkip?: () => void
}) {
  const total = 8
  const current = Math.min(total, Math.max(1, Math.round(step)))
  const fontSize = Math.max(12, Math.round(13 * scale))
  // WP-62D：立繪改以「高度」封頂。此前只設 width:150*scale＋maxWidth:32vw，
  // 手機窄屏時寬度被壓窄、高度仍按原比例撐開，立繪會衝出對話框底邊並貼左被裁。
  const portraitH = Math.round(214 * scale)
  const speech = dialogue && dialogue.trim() ? dialogue : `${goal}。${hint}`
  return (
    <div
      data-ui-id={dataUiId}
      style={{
        position: "absolute",
        left: Math.round(12 * scale),
        bottom: Math.round(12 * scale),
        width: Math.round(760 * scale),
        maxWidth: "94vw",
        display: "flex",
        alignItems: "flex-end",
        boxSizing: "border-box",
        fontFamily: STYLE.fontTitle,
        zIndex: 80,
      }}
    >
      <img
        src={TUTORIAL_HEROINE}
        alt="墨氏·青禾"
        style={{
          width: "auto",
          height: portraitH,
          maxWidth: "30vw",
          minWidth: 0,
          objectFit: "contain",
          objectPosition: "bottom center",
          alignSelf: "flex-end",
          display: "block",
          flex: "0 0 auto",
          marginRight: Math.round(-18 * scale),
          position: "relative",
          zIndex: 1,
        }}
      />
      <div
        style={{
          flex: "1 1 auto",
          minWidth: 0,
          background: SKIN.paper,
          border: `${Math.max(3, Math.round(5 * scale))}px solid ${SKIN.wood}`,
          boxShadow: `inset 0 0 0 1px ${SKIN.bronzeEdge}`,
          padding: `${Math.round(22 * scale)}px ${Math.round(20 * scale)}px ${Math.round(14 * scale)}px ${Math.round(34 * scale)}px`,
          boxSizing: "border-box",
          color: SKIN.ink,
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: Math.round(-16 * scale),
            left: Math.round(28 * scale),
            background: SKIN.plaque,
            color: SKIN.skinGold,
            border: `1px solid ${SKIN.skinGold}`,
            padding: `${Math.round(4 * scale)}px ${Math.round(16 * scale)}px`,
            fontSize,
            fontWeight: 700,
            letterSpacing: 2,
            whiteSpace: "nowrap",
          }}
        >
          墨氏·青禾
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
          <span style={{ color: SKIN.valueInk, fontSize, fontWeight: 700, letterSpacing: 1 }}>
            {final ? title : `第 ${current}／${total} 步｜${title}`}
          </span>
          {final ? null : (
          <span style={{ display: "flex", gap: 4, flex: "0 0 auto" }}>
            {Array.from({ length: total }, (_, index) => (
              <span
                key={index}
                style={{
                  width: Math.max(6, Math.round(8 * scale)),
                  height: Math.max(6, Math.round(8 * scale)),
                  borderRadius: "50%",
                  background: index < current ? SKIN.skinGold : SKIN.statCell,
                  boxShadow: `inset 0 0 0 1px ${SKIN.bronzeEdge}`,
                }}
              />
            ))}
          </span>
          )}
        </div>
        <div style={{ fontSize: Math.round(fontSize * 1.15), lineHeight: 1.65, color: SKIN.ink, whiteSpace: "pre-line" }}>{speech}</div>
        {progressText ? (
          <div style={{ fontSize, lineHeight: 1.5, color: SKIN.valueInk, marginTop: 4 }}>{progressText}</div>
        ) : null}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: Math.max(11, fontSize - 1), color: SKIN.timer }}>
            {final ? footerNote ?? "八步已畢，城中事由主公自決" : `完成賞賜：${rewardText}`}
          </span>
          <span style={{ display: "flex", gap: Math.round(8 * scale), flexWrap: "wrap" }}>
            {actions && actions.length > 0 ? (
              actions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  data-ui-id={action.id}
                  onClick={action.onClick}
                  style={{
                    minHeight: Math.max(30, Math.round(34 * scale)),
                    padding: `0 ${Math.round(action.muted ? 12 : 18 * scale)}px`,
                    background: action.muted ? SKIN.statCell : SKIN.plaque,
                    color: action.muted ? SKIN.ink : SKIN.skinGold,
                    border: `1px solid ${action.muted ? SKIN.bronzeEdge : SKIN.skinGold}`,
                    fontFamily: STYLE.fontTitle,
                    fontSize,
                    fontWeight: 700,
                    letterSpacing: 1,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {action.label}
                </button>
              ))
            ) : (
            <button
              type="button"
              data-ui-id={final ? "epilogue_go" : "tutorial_go"}
              onClick={onGo}
              style={{
                minHeight: Math.max(30, Math.round(34 * scale)),
                padding: `0 ${Math.round(22 * scale)}px`,
                background: SKIN.plaque,
                color: SKIN.skinGold,
                border: `1px solid ${SKIN.skinGold}`,
                fontFamily: STYLE.fontTitle,
                fontSize,
                fontWeight: 700,
                letterSpacing: 2,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {ctaLabel ?? "前往目標"}
            </button>
            )}
          </span>
        </div>
      </div>
    </div>
  )
}
