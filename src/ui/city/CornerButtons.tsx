import { useState } from "react"
import type { CSSProperties, ReactNode } from "react"
import { BGM_CREDITS, BGM_SCENES } from "../../audio/audioManager.ts"
import { ExitIcon, ExploreIcon, IntelIcon, SoundIcon } from "./cornerIcons.tsx"
import { isSanguoHudActive, toggleParchmentUpgradeUi, useUiSkinFlags } from "../../config/uiSkinFlags.ts"
import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

const BGM_CREDIT_TITLES = BGM_SCENES.map((scene) => `《${BGM_CREDITS[scene].title}》`).join("")

/**
 * 右上圓鈕：出城／探險／情報／音效。
 * WP-15：玩家端「存檔」入口已移除（背景自動保存照舊靜默運作，測試快照留在 ?dev=1）。
 * WP-31：音效鈕改為開「音量浮卡」——一鍵靜音、BGM／SFX 獨立滑桿、開源署名一行。
 * 圓鈕底仍用金框 `hud_top_btn_ring.png`；四粒圖改為內嵌古銅描金 SVG，圓框外下方各一行兩字。
 */
export function CornerButtons({
  scale,
  outside,
  onToggleExit,
  onExplore,
  onIntel,
  muted,
  onToggleMute,
  bgm,
  sfx,
  onBgmVolume,
  onSfxVolume,
  stageTitle,
  testUnlockAll = false,
  onToggleTestUnlock,
  sanguoHud,
}: {
  scale: number
  outside: boolean
  onToggleExit: () => void
  onExplore: () => void
  onIntel: () => void
  muted: boolean
  onToggleMute: () => void
  bgm: number
  sfx: number
  onBgmVolume: (value: number) => void
  onSfxVolume: (value: number) => void
  /** 四階段：目前在階段徽章顯示的文字（如「階段一・立基」或「🔓 測試全開」）。 */
  stageTitle?: string
  /** 測試一鍵全開狀態（預設關）。 */
  testUnlockAll?: boolean
  onToggleTestUnlock?: () => void
  sanguoHud?: boolean
}) {
  const skin = useUiSkinFlags()
  const isSanguo = sanguoHud ?? isSanguoHudActive(skin)
  const size = Math.round(40 * scale)
  const iconSize = Math.round(24 * scale)
  const [open, setOpen] = useState(false)
  const style = (active: boolean): CSSProperties => ({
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
    cursor: "pointer",
    pointerEvents: "auto",
  })
  const caption: CSSProperties = {
    marginTop: Math.max(1, Math.round(scale)),
    width: size,
    textAlign: "center",
    fontFamily: STYLE.fontValue,
    fontSize: Math.max(10, Math.round(10 * scale)),
    lineHeight: `${Math.max(12, Math.round(12 * scale))}px`,
    color: STYLE.border,
    whiteSpace: "nowrap",
    pointerEvents: "none",
  }
  const slot: CSSProperties = {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: size,
    overflow: "visible",
  }
  const cardW = Math.round(196 * scale)
  const row: CSSProperties = { display: "flex", alignItems: "center", gap: Math.round(6 * scale), marginTop: Math.round(6 * scale) }
  const exitLabel = outside ? "回城" : "出城"
  const soundLabel = muted ? "靜音" : "音效"

  const ring = (id: string, label: string, button: ReactNode, extra?: ReactNode) => (
    <div style={slot}>
      {button}
      <span data-ui-id={`${id}_label`} className={isSanguo ? "sg-ring-caption" : undefined} style={caption}>
        {label}
      </span>
      {extra}
    </div>
  )

  return (
    <div style={{ position: "absolute", right: Math.round(10 * scale), top: Math.round(8 * scale), display: "flex", flexDirection: "column", alignItems: "flex-end", gap: Math.round(4 * scale), overflow: "visible", pointerEvents: "none" }}>
      {stageTitle ? (
        <div
          data-ui-id="progression_stage_badge"
          className={isSanguo ? "sg-stage-badge" : undefined}
          title="四階段成長進度（官府＋烽火／主線里程碑）"
          style={{
            background: STYLE.panel,
            color: testUnlockAll ? STYLE.gold : STYLE.text,
            border: `1px solid ${testUnlockAll ? STYLE.gold : STYLE.border}`,
            padding: `${Math.round(2 * scale)}px ${Math.round(8 * scale)}px`,
            fontFamily: STYLE.fontValue,
            fontSize: Math.round(11 * scale),
            lineHeight: 1.3,
            whiteSpace: "nowrap",
            pointerEvents: "auto",
          }}
        >
          {stageTitle}
        </div>
      ) : null}
      {onToggleTestUnlock ? (
        <button
          type="button"
          data-ui-id="test_unlock_all_toggle"
          className={isSanguo ? (testUnlockAll ? "sg-test-toggle is-on" : "sg-test-toggle") : undefined}
          aria-pressed={testUnlockAll}
          aria-label={testUnlockAll ? "關閉測試全開" : "開啟測試全開"}
          title={testUnlockAll ? "測試全開：開（七兵種／全設施／4 武將位）· 點此關閉" : "測試全開：關 · 點此一鍵全開（驗收用）"}
          onClick={onToggleTestUnlock}
          style={{
            display: "flex",
            alignItems: "center",
            gap: Math.round(4 * scale),
            background: testUnlockAll ? STYLE.gold : STYLE.panel,
            color: testUnlockAll ? STYLE.border : STYLE.textMuted,
            border: `1px solid ${testUnlockAll ? STYLE.gold : STYLE.border}`,
            padding: `${Math.round(2 * scale)}px ${Math.round(6 * scale)}px`,
            fontFamily: STYLE.fontValue,
            fontSize: Math.round(11 * scale),
            lineHeight: 1.3,
            cursor: "pointer",
            whiteSpace: "nowrap",
            pointerEvents: "auto",
          }}
        >
          <span
            style={{
              display: "inline-grid",
              placeItems: "center",
              width: Math.round(16 * scale),
              height: Math.round(16 * scale),
              background: testUnlockAll ? STYLE.border : STYLE.panelRaise,
              color: testUnlockAll ? STYLE.gold : STYLE.textMuted,
              border: `1px solid ${testUnlockAll ? STYLE.gold : STYLE.border}`,
              fontFamily: STYLE.fontTitle,
              fontSize: Math.round(11 * scale),
            }}
          >
            {testUnlockAll ? "解" : "鎖"}
          </span>
          {testUnlockAll ? "測試全開：開" : "測試全開：關"}
        </button>
      ) : null}
      {ring(
        "ring_exit",
        exitLabel,
        <button type="button" data-ui-id="ring_exit" className={isSanguo ? (outside ? "sg-ring-btn is-active" : "sg-ring-btn") : undefined} aria-label={exitLabel} title={exitLabel} onClick={onToggleExit} style={style(outside)}>
          <ExitIcon size={iconSize} returning={outside} />
        </button>,
      )}
      {ring(
        "ring_explore",
        "探險",
        <button type="button" data-ui-id="ring_explore" className={isSanguo ? "sg-ring-btn" : undefined} aria-label="探險" title="探險" onClick={onExplore} style={style(false)}>
          <ExploreIcon size={iconSize} />
        </button>,
      )}
      {ring(
        "ring_intel",
        "情報",
        <button type="button" data-ui-id="ring_intel" className={isSanguo ? "sg-ring-btn" : undefined} aria-label="情報" title="情報" onClick={onIntel} style={style(false)}>
          <IntelIcon size={iconSize} />
        </button>,
      )}
      {ring(
        "ring_sound",
        soundLabel,
        <button
          type="button"
          data-ui-id="ring_sound"
          className={isSanguo ? (open ? "sg-ring-btn is-active" : "sg-ring-btn") : undefined}
          aria-label={muted ? "開啟音效" : "靜音"}
          title={muted ? "開啟音效" : "靜音"}
          onClick={() => setOpen((value) => !value)}
          style={style(open)}
        >
          <SoundIcon size={iconSize} muted={muted} />
        </button>,
        open ? (
          <div
            data-ui-id="audio_card"
            className={isSanguo ? "sg-audio-card" : undefined}
            style={{
              position: "absolute",
              right: size + Math.round(6 * scale),
              // 錨在音效圓框底緣再留 4px，不跟整欄變高，也不壓住圓下兩字。
              top: size + Math.round(4 * scale),
              width: cardW,
              background: STYLE.panel,
              border: `1px solid ${STYLE.gold}`,
              padding: Math.round(8 * scale),
              boxSizing: "border-box",
              fontFamily: STYLE.fontValue,
              fontSize: Math.round(11 * scale),
              color: STYLE.text,
              pointerEvents: "auto",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: Math.round(4 * scale) }}>
              <span style={{ color: STYLE.gold, fontWeight: 700 }}>音量</span>
              <button
                type="button"
                data-ui-id="audio_close"
                onClick={() => setOpen(false)}
                style={{ background: STYLE.panelRaise, color: STYLE.textMuted, border: `1px solid ${STYLE.border}`, padding: `0 ${Math.round(4 * scale)}px`, cursor: "pointer" }}
              >
                ×
              </button>
            </div>
            <button
              type="button"
              data-ui-id="audio_mute"
              onClick={onToggleMute}
              style={{
                width: "100%",
                background: muted ? STYLE.cinnabar : STYLE.panelRaise,
                color: muted ? STYLE.text : STYLE.gold,
                border: `1px solid ${muted ? STYLE.cinnabar : STYLE.gold}`,
                padding: `${Math.round(3 * scale)}px 0`,
                cursor: "pointer",
                fontFamily: STYLE.fontValue,
                fontSize: Math.round(11 * scale),
              }}
            >
              {muted ? "已靜音 · 點此恢復" : "一鍵靜音"}
            </button>
            <button
              type="button"
              data-ui-id="audio_parchment_toggle"
              onClick={() => toggleParchmentUpgradeUi()}
              title="切換建築升級面板外觀；關閉即 100% 回到經典原版"
              style={{
                width: "100%",
                marginTop: Math.round(4 * scale),
                marginBottom: Math.round(2 * scale),
                background: STYLE.panelRaise,
                color: skin.parchmentUpgradeUi ? STYLE.gold : STYLE.textMuted,
                border: `1px solid ${skin.parchmentUpgradeUi ? STYLE.gold : STYLE.border}`,
                padding: `${Math.round(3 * scale)}px 0`,
                cursor: "pointer",
                fontFamily: STYLE.fontValue,
                fontSize: Math.round(11 * scale),
              }}
            >
              建築升級介面：{skin.parchmentUpgradeUi ? "羊皮紙新版" : "經典原版"}
            </button>
            <div style={row}>
              <span style={{ width: Math.round(30 * scale), color: STYLE.textMuted }}>BGM</span>
              <input
                data-ui-id="audio_bgm_slider"
                type="range"
                min={0}
                max={100}
                value={Math.round(bgm * 100)}
                onChange={(event) => onBgmVolume(Number(event.target.value) / 100)}
                style={{ flex: 1, accentColor: STYLE.gold }}
              />
              <span style={{ width: Math.round(28 * scale), textAlign: "right" }}>{Math.round(bgm * 100)}%</span>
            </div>
            <div style={row}>
              <span style={{ width: Math.round(30 * scale), color: STYLE.textMuted }}>SFX</span>
              <input
                data-ui-id="audio_sfx_slider"
                type="range"
                min={0}
                max={100}
                value={Math.round(sfx * 100)}
                onChange={(event) => onSfxVolume(Number(event.target.value) / 100)}
                style={{ flex: 1, accentColor: STYLE.gold }}
              />
              <span style={{ width: Math.round(28 * scale), textAlign: "right" }}>{Math.round(sfx * 100)}%</span>
            </div>
            <div data-ui-id="audio_credit" style={{ marginTop: Math.round(6 * scale), color: STYLE.textMuted, fontSize: Math.round(9 * scale), lineHeight: 1.35 }}>
              音訊：Kenney（CC0）／Kevin MacLeod（incompetech.com，CC BY 4.0）
              <br />
              {BGM_CREDIT_TITLES}
            </div>
          </div>
        ) : null,
      )}
    </div>
  )
}
