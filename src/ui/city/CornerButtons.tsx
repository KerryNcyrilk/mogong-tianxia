import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/**
 * 右上圓鈕：出城／探險／情報／音效。
 * WP-15：玩家端「存檔」入口已移除（背景自動保存照舊靜默運作，測試快照留在 ?dev=1）。
 * 探險／情報現時未有下一步動作，點擊由 CityScreen 出統一「開發中」toast。
 */
export function CornerButtons({
  scale,
  outside,
  onToggleExit,
  onExplore,
  onIntel,
  muted,
  onToggleMute,
}: {
  scale: number
  outside: boolean
  onToggleExit: () => void
  onExplore: () => void
  onIntel: () => void
  muted: boolean
  onToggleMute: () => void
}) {
  const size = Math.round(40 * scale)
  /** WP-16：圓鈕底用 `hud_top_btn_ring.png`，上層疊 48×48 圖標；無文字，靠 title／aria-label 講功能。 */
  const style = (active: boolean) => ({
    width: size,
    height: size,
    minWidth: size,
    borderRadius: 999,
    background: active ? STYLE.gold : STYLE.panel,
    backgroundImage: active ? undefined : `url(${HUD.topRing})`,
    backgroundSize: "100% 100%",
    backgroundRepeat: "no-repeat",
    border: 0,
    boxShadow: active ? `inset 0 0 0 1px ${STYLE.gold}` : "none",
    display: "grid",
    placeItems: "center",
    padding: 0,
    cursor: "pointer" as const,
  })
  const icon = { width: "62%", height: "62%", objectFit: "contain" as const, display: "block", pointerEvents: "none" as const }

  return (
    <div style={{ position: "absolute", right: Math.round(10 * scale), top: Math.round(8 * scale), display: "flex", flexDirection: "column", gap: Math.round(4 * scale) }}>
      <button
        type="button"
        data-ui-id="ring_exit"
        aria-label={outside ? "回城" : "出城"}
        title={outside ? "回城" : "出城"}
        onClick={onToggleExit}
        style={style(outside)}
      >
        <img src={HUD.top.exit} alt="" draggable={false} style={icon} />
      </button>
      <button type="button" data-ui-id="ring_explore" aria-label="探險" title="探險" onClick={onExplore} style={style(false)}>
        <img src={HUD.top.explore} alt="" draggable={false} style={icon} />
      </button>
      <button type="button" data-ui-id="ring_intel" aria-label="情報" title="情報" onClick={onIntel} style={style(false)}>
        <img src={HUD.top.intel} alt="" draggable={false} style={icon} />
      </button>
      <button
        type="button"
        data-ui-id="ring_sound"
        aria-label={muted ? "開啟音效" : "靜音"}
        title={muted ? "開啟音效" : "靜音"}
        onClick={onToggleMute}
        style={style(false)}
      >
        <img src={HUD.top.sound} alt="" draggable={false} style={icon} />
      </button>
    </div>
  )
}
