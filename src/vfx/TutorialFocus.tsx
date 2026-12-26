/**
 * WP-53D：引導聚光燈、解鎖破霧、全完成印章三件 VFX。
 *
 * 全部收斂在 `src/vfx/**`，不碰 `src/ui/city/**` 的色規（`rgba(`／`opacity` 禁令）。
 * 由 CityScreen 按引導狀態掛載；`vfxFlags.cityAtmosphereVfx` 无关，另受 `tutorialFocusVfx` 開關。
 */

import { useEffect, useId, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react"
import { createPortal } from "react-dom"
import { buildingArt } from "../art/buildings.ts"
import { TUTORIAL_HEROINE } from "../art/tutorialHeroine.ts"
import type { BuildingGuide } from "../config/tutorialGuides.ts"
import { subscribeVfxFlags, vfxOn } from "../config/vfxFlags.ts"
import { HUD } from "../ui/city/hudAssets.ts"
import avatarFrameAUrl from "../ui/city/skins/hud/assets/sanguo-avatar-frame-a.webp"
import inkScrollDarkUrl from "../ui/city/skins/hud/assets/sanguo-ink-scroll-dark.webp"
import bronzeCornerBlUrl from "../ui/city/skins/parchment/assets/bronze-corner-bl-v2.webp"
import bronzeCornerBrUrl from "../ui/city/skins/parchment/assets/bronze-corner-br-v2.webp"
import bronzeCornerTlUrl from "../ui/city/skins/parchment/assets/bronze-corner-tl-v2.webp"
import bronzeCornerTrUrl from "../ui/city/skins/parchment/assets/bronze-corner-tr-v2.webp"

function useTutorialFocusVfx(): boolean {
  return useSyncExternalStore(
    subscribeVfxFlags,
    () => vfxOn("tutorialFocusVfx"),
    () => true,
  )
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}

const PAD = 14
const DIM = "rgba(8, 6, 4, 0.62)"
const GOLD = "#D8C27A"

/** 量出多個目標（熱區／selector）的螢幕方框；每 250ms 追一次版面變動。 */
function useTargetBoxes(selectors: readonly string[]): (Box | null)[] {
  const key = selectors.join("\n")
  const [boxes, setBoxes] = useState<(Box | null)[]>([])
  useEffect(() => {
    const list = key ? key.split("\n") : []
    if (!list.length) {
      setBoxes([])
      return
    }
    const measure = () => {
      setBoxes(
        list.map((selector) => {
          const el = document.querySelector(selector)
          if (!el) return null
          const rect = el.getBoundingClientRect()
          if (rect.width <= 0 || rect.height <= 0) return null
          return { x: rect.x - PAD, y: rect.y - PAD, w: rect.width + PAD * 2, h: rect.height + PAD * 2 }
        }),
      )
    }
    measure()
    const timer = window.setInterval(measure, 250)
    window.addEventListener("resize", measure)
    window.addEventListener("scroll", measure, true)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("resize", measure)
      window.removeEventListener("scroll", measure, true)
    }
  }, [key])
  return boxes
}

/**
 * Focus 聚光燈金框：暗幕只畫一層（SVG mask 挖洞，多目標唔會疊暗），
 * 每個目標一個金框＋提示。成層 pointerEvents:none，拉條／確認掣照常操作，
 * 女俠對話框 zIndex 80 在暗幕之上保持明亮。
 * 向後相容：舊呼叫 targetId（建築熱區）＋hint 照用；
 * 新呼叫可用 selector（單個或多個）＋hints 逐框提示。
 */
export function TutorialSpotlight({
  targetId,
  selector,
  hint,
  hints,
}: {
  targetId?: string | null
  selector?: string | readonly string[]
  hint: string
  hints?: readonly string[]
}) {
  const enabled = useTutorialFocusVfx()
  const selectors = useMemo(() => {
    const list: string[] = []
    if (targetId) list.push(`[data-zone-id="${targetId}"]`)
    if (selector) list.push(...(typeof selector === "string" ? [selector] : selector))
    return list
  }, [targetId, selector])
  const boxes = useTargetBoxes(enabled ? selectors : [])
  const maskId = useId().replace(/[^a-zA-Z0-9]/g, "")
  const visible = boxes
    .map((box, index) => (box ? { box, label: hints?.[index] ?? (index === 0 ? hint : "") } : null))
    .filter((item): item is { box: Box; label: string } => item !== null)
  if (!enabled || !visible.length) return null
  return createPortal(
    <div data-ui-id="tutorial_spotlight" style={{ position: "fixed", inset: 0, zIndex: 72, pointerEvents: "none" }}>
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none" }} aria-hidden="true">
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {visible.map(({ box }, index) => (
              <rect key={index} x={box.x} y={box.y} width={box.w} height={box.h} fill="black" />
            ))}
          </mask>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill={DIM} mask={`url(#${maskId})`} />
      </svg>
      {visible.map(({ box, label }, index) => {
        const top = Math.max(0, box.y)
        const left = Math.max(0, box.x)
        const labelTop = top >= 42 ? top - 42 : top + box.h + 8
        return (
          <div key={index}>
            {/* WP-73：金框帶動態——呼吸光暈（本體）、外擴漣漪（第二層）、頂邊巡行掃光。 */}
            <div
              className="mg-focus-ripple"
              style={{ position: "absolute", left, top, width: box.w, height: box.h, border: `1px solid ${GOLD}`, pointerEvents: "none" }}
            />
            <div
              className="mg-focus-frame"
              style={{
                position: "absolute",
                left,
                top,
                width: box.w,
                height: box.h,
                border: `2px solid ${GOLD}`,
                pointerEvents: "none",
              }}
            >
              <div className="mg-focus-sweep" />
            </div>
            {label ? (
              <div
                className="mg-spotlight-arrow"
                style={{
                  position: "absolute",
                  left: Math.min(Math.max(6, left + box.w / 2 - 80), Math.max(6, window.innerWidth - 166)),
                  top: labelTop,
                  width: 160,
                  textAlign: "center",
                  color: "#F6E3A6",
                  background: "#241A12",
                  border: `1px solid ${GOLD}`,
                  fontFamily: "var(--mg-font-title, serif)",
                  fontSize: 13,
                  letterSpacing: 1,
                  padding: "3px 0",
                  pointerEvents: "none",
                }}
              >
                {label} {top >= 42 ? "▼" : "▲"}
              </div>
            ) : null}
          </div>
        )
      })}
    </div>,
    document.body,
  )
}

/** 每步解鎖時的金光破霧：一圈旋轉光線＋中心閃光，1.2 秒自動收。 */
export function TutorialUnlockBurst({ trigger }: { trigger: number }) {
  const enabled = useTutorialFocusVfx()
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!trigger || !enabled) return
    setOn(true)
    const timer = window.setTimeout(() => setOn(false), 1200)
    return () => window.clearTimeout(timer)
  }, [trigger, enabled])
  const rays = useMemo(() => Array.from({ length: 12 }, (_, index) => index * 30), [])
  if (!enabled || !on) return null
  return createPortal(
    <div data-ui-id="tutorial_unlock_burst" className="mg-unlock-burst" style={{ position: "fixed", inset: 0, zIndex: 73, pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0 }}>
        {rays.map((deg) => (
          <span
            key={deg}
            style={{
              position: "absolute",
              width: 3,
              height: 220,
              left: -1.5,
              top: -220,
              transformOrigin: "50% 100%",
              transform: `rotate(${deg}deg)`,
              background: `linear-gradient(to top, rgba(216,194,122,0.9), rgba(216,194,122,0))`,
            }}
          />
        ))}
        <span
          style={{
            position: "absolute",
            width: 180,
            height: 180,
            left: -90,
            top: -90,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(246,227,166,0.95) 0%, rgba(216,194,122,0.35) 42%, rgba(216,194,122,0) 70%)",
          }}
        />
      </div>
    </div>,
    document.body,
  )
}

/** 八步全部完成：古風印章壓印＋飛金，2.4 秒後自行退場。 */
export function TutorialCompleteSeal({ trigger }: { trigger: number }) {
  const enabled = useTutorialFocusVfx()
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!trigger || !enabled) return
    setOn(true)
    const timer = window.setTimeout(() => setOn(false), 2000)
    return () => window.clearTimeout(timer)
  }, [trigger, enabled])
  if (!enabled || !on) return null
  return createPortal(
    <div data-ui-id="tutorial_complete_seal" style={{ position: "fixed", inset: 0, zIndex: 74, pointerEvents: "none" }}>
      <div
        className="mg-tutorial-seal"
        style={{
          position: "absolute",
          left: "50%",
          top: "42%",
          width: 220,
          height: 220,
          marginLeft: -110,
          marginTop: -110,
          borderRadius: "50%",
          border: "6px double #A63A2E",
          boxShadow: "0 0 0 4px rgba(166,58,46,0.25), inset 0 0 0 2px rgba(166,58,46,0.55)",
          color: "#A63A2E",
          display: "grid",
          placeItems: "center",
          fontFamily: "var(--mg-font-title, serif)",
          fontSize: 30,
          letterSpacing: 4,
          background: "radial-gradient(circle, rgba(245,235,207,0.35) 0%, rgba(245,235,207,0) 70%)",
        }}
      >
        墨門引導
        <br />
        圓滿
      </div>
    </div>,
    document.body,
  )
}

const BUILDING_GLYPH_FALLBACK: Readonly<Record<string, string>> = {
  academy: "書",
  altar: "壇",
  infirmary: "醫",
  pond: "池",
  pavilion: "亭",
  tavern: "酒",
  workshop: "工",
  stable: "馬",
  market: "市",
  shrine: "塔",
  gate_n: "門",
}

export interface TutorialGuideCardProps {
  guide?: BuildingGuide
  title?: string
  lines?: readonly string[]
  /** 佇列中尚餘待閱數量（不含當前這一張）。 */
  remainingCount?: number
  useSanguoSkin?: boolean
  onClose: () => void
}

/** 墨青禾解鎖引導卡純視圖（可供 SSR／Vitest 直接驗證，不含 Portal）。 */
export function TutorialGuideCardView({
  guide,
  title,
  lines = [],
  remainingCount = 0,
  useSanguoSkin = true,
  onClose,
}: TutorialGuideCardProps) {
  const isUnit = guide?.kind === "unit"
  const heading = guide?.title ?? title ?? "墨門引導"
  const tag = guide?.tag ?? "墨門提點"
  const unlockSource = guide?.unlockSource
  const statsLine = guide?.statsLine
  const voice = guide?.qingheVoice
  const specialties = guide?.specialties ?? lines
  const playstyle = guide?.playstyle
  const iconKey = guide?.iconKey ?? (guide?.kind === "building" ? guide.id : undefined)
  const artSrc = iconKey ? (isUnit ? HUD.unit[iconKey] ?? null : buildingArt(iconKey)) : null
  const glyph = iconKey ? BUILDING_GLYPH_FALLBACK[iconKey] ?? "墨" : "墨"
  const ctaLabel = remainingCount > 0 ? `知悉（下一則，尚餘 ${remainingCount} 則）` : "知悉"
  const cardStyle = useSanguoSkin
    ? ({ "--qhg-scroll-bg": `url("${inkScrollDarkUrl}")` } as CSSProperties)
    : undefined

  return (
    <div
      data-ui-id="tutorial_guide_card"
      className="qhg-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qhg-card-title"
    >
      <div
        className={useSanguoSkin ? "qhg-card" : "qhg-card qhg-classic"}
        data-skin={useSanguoSkin ? "sanguo" : "classic"}
        style={cardStyle}
      >
        {useSanguoSkin ? (
          <>
            <img className="qhg-corner qhg-corner-tl" src={bronzeCornerTlUrl} alt="" aria-hidden="true" />
            <img className="qhg-corner qhg-corner-tr" src={bronzeCornerTrUrl} alt="" aria-hidden="true" />
            <img className="qhg-corner qhg-corner-bl" src={bronzeCornerBlUrl} alt="" aria-hidden="true" />
            <img className="qhg-corner qhg-corner-br" src={bronzeCornerBrUrl} alt="" aria-hidden="true" />
          </>
        ) : null}

        <div className="qhg-header">
          <div className="qhg-header-badges">
            <span className="qhg-chop">墨門引導 · 墨青禾</span>
            <span className={isUnit ? "qhg-tag is-unit" : "qhg-tag"}>{tag}</span>
            {unlockSource ? <span className="qhg-unlock-source">{unlockSource}</span> : null}
          </div>
          <button
            type="button"
            data-ui-id="tutorial_guide_close"
            className="qhg-close-btn"
            aria-label="關閉"
            onClick={onClose}
          >
            關閉
          </button>
        </div>

        <div className="qhg-hero">
          <div className={useSanguoSkin ? "qhg-heroine-wrap" : "qhg-heroine-wrap is-classic"}>
            <img className="qhg-heroine-img" src={TUTORIAL_HEROINE} alt="墨青禾" />
            {useSanguoSkin ? (
              <img className="qhg-heroine-frame" src={avatarFrameAUrl} alt="" aria-hidden="true" />
            ) : null}
          </div>

          <div className="qhg-hero-main">
            <div className="qhg-title-row">
              <div className={isUnit ? "qhg-subject-frame is-unit" : "qhg-subject-frame"}>
                {artSrc ? (
                  <img
                    className={isUnit ? "qhg-subject-img is-unit" : "qhg-subject-img"}
                    src={artSrc}
                    alt={heading}
                  />
                ) : (
                  <span className="qhg-subject-glyph" aria-hidden="true">{glyph}</span>
                )}
              </div>
              <div className="qhg-title-meta">
                <h2 id="qhg-card-title" className="qhg-title">{heading}</h2>
                {statsLine ? <span className="qhg-stats-pill">{statsLine}</span> : null}
              </div>
            </div>

            {voice ? (
              <p className="qhg-quote">
                <span className="qhg-speaker">墨青禾：</span>
                「{voice}」
              </p>
            ) : null}
          </div>
        </div>

        {specialties.length > 0 ? (
          <div className="qhg-section">
            <div className="qhg-section-head">
              <span className="qhg-diamond" aria-hidden="true" />
              <span>核心特色</span>
              <span className="qhg-section-line" aria-hidden="true" />
            </div>
            <ul className="qhg-list">
              {specialties.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {playstyle ? (
          <div className="qhg-playstyle">
            <span className="qhg-playstyle-label">實戰玩法</span>
            <p className="qhg-playstyle-text">{playstyle}</p>
          </div>
        ) : null}

        <div className="qhg-footer">
          {remainingCount > 0 ? (
            <span className="qhg-queue-note">尚有 {remainingCount} 則解鎖引導待閱</span>
          ) : null}
          <button
            type="button"
            data-ui-id="tutorial_guide_continue"
            className="qhg-cta-btn"
            onClick={onClose}
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

/** 解說卡（建築／兵種解鎖與墨青禾提點）：Portal 掛於 document.body。 */
export function TutorialGuideCard(props: TutorialGuideCardProps) {
  return createPortal(<TutorialGuideCardView {...props} />, document.body)
}
