import { STYLE } from "./tokens.ts"

/**
 * 四階段「可見但鎖定」共用鎖定條。
 *
 * 面板頂部顯示醒目暗紅／金色提示，操作按鈕由各面板自行禁用；
 * 面板本身仍然可以打開預覽（不會因鎖住而無法檢視）。
 */
export function LockBar({ reason, hint }: { reason?: string; hint?: string }) {
  return (
    <div
      data-ui-id="lock_bar"
      title={reason ? `🔒 ${reason}` : undefined}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        margin: "0 0 8px",
        padding: "5px 8px",
        background: STYLE.border,
        border: `1px solid ${STYLE.cinnabar}`,
        boxShadow: `inset 0 0 0 1px ${STYLE.queued}`,
        color: STYLE.cinnabar,
        fontFamily: STYLE.fontTitle,
        fontSize: 12,
        lineHeight: 1.45,
      }}
    >
      <span>🔒 未解鎖：{reason ?? ""}</span>
      <span style={{ color: STYLE.textMuted, fontFamily: STYLE.fontValue, fontSize: 10 }}>
        {hint ?? "可以先預覽，等條件達成再操作。"}
      </span>
    </div>
  )
}
