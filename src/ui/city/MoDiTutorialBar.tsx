import { STYLE } from "./tokens.ts"

/**
 * 八步墨翟輕量新手引導條（WP-53C 次序：官府→農田→森林→石窟→礦山→民居→徵兵營→點兵校場）。
 *
 * 非侵入式：固定於地圖左下角、不遮擋主操作區，只顯示目前步驟、目標、下一步提示與賞賜；
 * 提供「前往目標」與「跳過引導」兩枚操作。配色一律取自 STYLE 色票，不使用半透明色、
 * 不使用透明度屬性，亦不做任何主控台輸出；全部文字採正式書面繁體中文。
 */
export function MoDiTutorialBar({
  step,
  title,
  goal,
  hint,
  rewardText,
  progressText,
  scale = 1,
  onGo,
  onSkip,
}: {
  step: number
  title: string
  goal: string
  hint: string
  rewardText: string
  /** 目前建築等級進度（例：民居 Lv.1 → Lv.2）。 */
  progressText?: string
  scale?: number
  onGo: () => void
  onSkip: () => void
}) {
  const total = 8
  const current = Math.min(total, Math.max(1, Math.round(step)))
  const fontSize = Math.max(11, Math.round(12 * scale))
  const btn = {
    flex: "1 1 0",
    minHeight: Math.max(26, Math.round(30 * scale)),
    background: STYLE.panelRaise,
    color: STYLE.text,
    border: `1px solid ${STYLE.gold}`,
    fontFamily: STYLE.fontTitle,
    fontSize,
    letterSpacing: 1,
    cursor: "pointer",
  } as const
  return (
    <div
      data-ui-id="modi_tutorial_bar"
      style={{
        position: "absolute",
        left: Math.round(12 * scale),
        bottom: Math.round(12 * scale),
        width: Math.round(372 * scale),
        maxWidth: "72vw",
        background: STYLE.panel,
        border: `2px solid ${STYLE.gold}`,
        boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
        padding: Math.round(10 * scale),
        boxSizing: "border-box",
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        zIndex: 18,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
        <span style={{ color: STYLE.gold, fontSize: Math.round(fontSize * 1.15), letterSpacing: 1 }}>
          墨翟引導 · 第 {current}／{total} 步｜{title}
        </span>
        <span style={{ display: "flex", gap: 4 }}>
          {Array.from({ length: total }, (_, index) => (
            <span
              key={index}
              style={{
                width: Math.max(6, Math.round(8 * scale)),
                height: Math.max(6, Math.round(8 * scale)),
                background: index < current ? STYLE.gold : STYLE.border,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              }}
            />
          ))}
        </span>
      </div>
      <div style={{ fontSize, lineHeight: 1.5, color: STYLE.text }}>{goal}</div>
      {progressText ? (
        <div style={{ fontSize, lineHeight: 1.5, color: STYLE.complete }}>{progressText}</div>
      ) : null}
      <div style={{ fontSize: Math.max(10, fontSize - 1), lineHeight: 1.45, color: STYLE.textMuted }}>{hint}</div>
      <div style={{ fontSize: Math.max(10, fontSize - 1), lineHeight: 1.45, color: STYLE.gold }}>完成賞賜：{rewardText}</div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button type="button" data-ui-id="tutorial_go" onClick={onGo} style={{ ...btn, background: STYLE.gold, color: STYLE.border }}>
          前往目標
        </button>
        <button type="button" data-ui-id="tutorial_skip" onClick={onSkip} style={btn}>
          跳過引導
        </button>
      </div>
    </div>
  )
}
