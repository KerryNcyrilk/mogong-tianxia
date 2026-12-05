import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/**
 * 四階段「可見但鎖定」共用鎖定條。
 * 青銅閉鎖負責狀態辨識，原因只寫一次；未解鎖建築介面入口已由
 * `canOpenFacilityPanel` 硬性攔截，鎖定條僅作條件說明與防禦提示。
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
        <strong style={{ fontSize: 12, fontWeight: 600 }}>🔒 未解鎖：{reason ?? ""}</strong>
        <span style={{ color: STYLE.textMuted, fontFamily: STYLE.fontValue, fontSize: 10 }}>
          {hint ?? "條件達成後方可操作；未解鎖前不開放介面。"}
        </span>
      </span>
    </div>
  )
}
