import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/**
 * 四階段「可見但鎖定」共用鎖定條。
 * 青銅閉鎖負責狀態辨識，原因只寫一次；面板仍可預覽，操作由各面板禁用。
 */
export function LockBar({ reason, hint }: { reason?: string; hint?: string }) {
  return (
    <div
      data-ui-id="lock_bar"
      title={reason ? `🔒 ${reason}` : undefined}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 9,
        margin: "0 0 8px",
        padding: "7px 10px",
        background: STYLE.panelRaise,
        border: `1px solid ${STYLE.cinnabar}`,
        boxShadow: `inset 3px 0 0 ${STYLE.cinnabar}`,
        color: STYLE.cinnabar,
        fontFamily: STYLE.fontTitle,
        fontSize: 12,
        lineHeight: 1.45,
        boxSizing: "border-box",
      }}
    >
      <img src={HUD.status.lock} alt="未解鎖" width={30} height={30} style={{ flex: "0 0 auto" }} />
      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <strong style={{ fontSize: 12, fontWeight: 600 }}>未解鎖：{reason ?? ""}</strong>
        <span style={{ color: STYLE.textMuted, fontFamily: STYLE.fontValue, fontSize: 10 }}>
          {hint ?? "可以先預覽，等條件達成再操作。"}
        </span>
      </span>
    </div>
  )
}
