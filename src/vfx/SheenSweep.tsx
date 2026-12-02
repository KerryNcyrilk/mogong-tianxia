/**
 * WP-42 ②：金／暗金品階框的斜向流動金光（Sheen Sweep）。
 *
 * 只包一層 pointer-events:none 的漸變層，CSS keyframes 由本檔注入一次；
 * 放 `src/vfx/**` 就唔會撞 `src/ui/city/**` 的 rgba/opacity 白名單規則。
 */

import { useEffect, useState } from "react"
import { subscribeVfxFlags, vfxOn } from "../config/vfxFlags.ts"
import { isSheenTier, sheenGradient } from "./juice.ts"

const STYLE_ID = "mg-sheen-keyframes"

function ensureKeyframes(): void {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return
  const style = document.createElement("style")
  style.id = STYLE_ID
  style.textContent = `
@keyframes mg-sheen-sweep {
  0% { transform: translateX(-140%) skewX(-18deg); }
  45% { transform: translateX(140%) skewX(-18deg); }
  100% { transform: translateX(140%) skewX(-18deg); }
}
`
  document.head.appendChild(style)
}

export function SheenSweep({ tier, radius = 4 }: { tier: string | null | undefined; radius?: number }) {
  const [enabled, setEnabled] = useState(() => vfxOn("uiJuiceVfx"))
  useEffect(() => subscribeVfxFlags(() => setEnabled(vfxOn("uiJuiceVfx"))), [])
  useEffect(() => {
    if (!enabled || !isSheenTier(tier)) return
    ensureKeyframes()
  }, [enabled, tier])
  if (!enabled || !isSheenTier(tier)) return null
  const dark = tier === "darkgold"
  return (
    <span
      data-ui-id="sheen_sweep"
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: radius,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: "-20%",
          bottom: "-20%",
          width: "60%",
          backgroundImage: sheenGradient(0.5, dark),
          animation: `mg-sheen-sweep ${dark ? 2.6 : 3.4}s ease-in-out infinite`,
          animationDelay: dark ? "0.2s" : "0.9s",
        }}
      />
    </span>
  )
}
