/**
 * 21 招武將技能即時 60fps Canvas 特效疊層 & 暗金大招半暗真實立繪 Cut-in。
 * - 普通技能（Lv.1–15）：無切屏無遮擋，直接於棋盤座標繪製水墨特效。
 * - 暗金專屬大招（13 招，含 6 大頂級代表大招）：`0.7s`（`2×`／託管自動 `0.35s`）半暗切屏＋真實立繪＋古銅 A 框。
 * - 「精簡大招演出」／`prefers-reduced-motion`：略過半暗切屏，僅顯示頂部古銅短閃銘牌與戰場特效。
 * - 全程受 `vfxFlags.battleCinemaVfx` 管控；關閉即回 `null`（零 rAF、零遮擋）。
 */

import { type CSSProperties, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { portraitOf } from "../../art/portraits.ts"
import { subscribeVfxFlags, vfxOn } from "../../config/vfxFlags.ts"
import {
  BATTLE_BOARD_VIEWBOX,
  type ActiveSkillVfx,
} from "../../vfx/skillVfx.ts"
import { drawSkillVfxFrame } from "../../vfx/skillVfxDraw.ts"
import avatarFrameA from "../city/skins/hud/assets/sanguo-avatar-frame-a.webp"

function useCinemaVfxOn(): boolean {
  return useSyncExternalStore(
    subscribeVfxFlags,
    () => vfxOn("battleCinemaVfx"),
    () => true,
  )
}

function useElapsed(activeKey: number | null, totalMs: number): number {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (activeKey == null || totalMs <= 0) {
      setElapsed(0)
      return
    }
    let raf = 0
    const start = performance.now()
    setElapsed(0)
    const tick = () => {
      const dt = performance.now() - start
      setElapsed(Math.min(totalMs, dt))
      if (dt < totalMs) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [activeKey, totalMs])
  return elapsed
}

export function SkillVfxCanvasOverlay({
  cast,
  onDone,
}: {
  cast: ActiveSkillVfx | null
  onDone?: (key: number) => void
}) {
  const enabled = useCinemaVfxOn()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const doneRef = useRef<number | null>(null)

  useEffect(() => {
    if (!enabled || !cast) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    let raf = 0
    const start = performance.now()
    doneRef.current = null
    const tick = () => {
      const now = performance.now() - start
      const localMs = now - cast.cutinMs
      drawSkillVfxFrame(ctx, cast, localMs)
      if (now < cast.totalMs) {
        raf = requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, BATTLE_BOARD_VIEWBOX.width, BATTLE_BOARD_VIEWBOX.height)
        if (doneRef.current !== cast.key) {
          doneRef.current = cast.key
          onDone?.(cast.key)
        }
      }
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, BATTLE_BOARD_VIEWBOX.width, BATTLE_BOARD_VIEWBOX.height)
    }
  }, [enabled, cast, onDone])

  if (!enabled || !cast) return null
  return (
    <canvas
      ref={canvasRef}
      data-ui-id="skill_vfx_canvas"
      data-skill-id={cast.spec.id}
      className="sg-skill-vfx-canvas"
      width={BATTLE_BOARD_VIEWBOX.width}
      height={BATTLE_BOARD_VIEWBOX.height}
      aria-hidden="true"
    />
  )
}

export function SkillUltCutinOverlay({ cast }: { cast: ActiveSkillVfx | null }) {
  const enabled = useCinemaVfxOn()
  const hasBanner = Boolean(enabled && cast && cast.spec.isUltimate && cast.cutinMs > 0)
  const hasCompact = Boolean(enabled && cast && cast.spec.isUltimate && cast.cutinMs === 0 && cast.compactFlashMs > 0)
  const activeMs = hasBanner ? cast!.cutinMs : hasCompact ? cast!.compactFlashMs : 0
  const elapsed = useElapsed(activeMs > 0 && cast ? cast.key : null, activeMs)

  if (!enabled || !cast || !cast.spec.isUltimate) return null
  const { spec } = cast
  const vars = {
    "--ult-accent": spec.palette[0],
    "--ult-glow": spec.palette[2],
    "--ult-dur": `${cast.cutinMs}ms`,
  } as CSSProperties

  if (hasBanner) {
    if (elapsed >= cast.cutinMs) return null
    const portraitSrc = spec.generalId ? portraitOf(spec.generalId, spec.system) : ""
    return (
      <div
        key={cast.key}
        data-ui-id="battle_skill_cutin"
        data-skill-id={spec.id}
        data-cutin-ms={cast.cutinMs}
        className="sg-ult-cutin"
        style={vars}
        aria-hidden="true"
      >
        <div className="sg-ult-cutin-banner">
          <div className="sg-ult-cutin-lines" />
          {portraitSrc ? (
            <div className="sg-ult-portrait-wrap">
              <img className="sg-ult-portrait-img" src={portraitSrc} alt="" />
              <img className="sg-ult-portrait-frame" src={avatarFrameA} alt="" />
            </div>
          ) : null}
          <div className="sg-ult-copy">
            <div className="sg-ult-seal-row">
              <span className="sg-ult-seal">{spec.stateLabel} · {spec.titleLabel}</span>
              <span className="sg-ult-general">{spec.generalName}</span>
            </div>
            <p className="sg-ult-title">{spec.name}</p>
            <p className="sg-ult-line">「{spec.line}」</p>
          </div>
        </div>
      </div>
    )
  }

  if (hasCompact && elapsed < cast.compactFlashMs) {
    return (
      <div
        key={cast.key}
        data-ui-id="battle_skill_compact_flash"
        data-skill-id={spec.id}
        className="sg-ult-compact-flash"
        style={vars}
        aria-hidden="true"
      >
        <span>{spec.generalName}</span>
        <span>·</span>
        <span>{spec.name}</span>
      </div>
    )
  }

  return null
}
