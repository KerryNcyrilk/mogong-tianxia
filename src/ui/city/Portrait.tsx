import { portraitOf, tierFrameOf } from "../../art/portraits.ts"
import { useSanguoHudActive } from "../../config/uiSkinFlags.ts"
import { SheenSweep } from "../../vfx/SheenSweep.tsx"

/**
 * WP-27B B3 頭像徽件：專屬／原型立繪 + 四階品階框。
 * 框圖用背景圖鋪滿外框，立繪內縮 14% 讓框的四角飾件不被遮。
 */
export function Portrait({
  id,
  system,
  tier,
  size = 36,
  fill = false,
  src,
}: {
  id: string
  system: string
  tier?: string | null
  size?: number
  /** 鋪滿父層正方形（左欄武將槽），不另寫死像素。 */
  fill?: boolean
  /** 可選覆寫立繪來源（如主公專屬頭像，與武將池解耦）。 */
  src?: string
}) {
  const frame = tier ? tierFrameOf(tier) : null
  const useSanguoSkin = useSanguoHudActive()
  const resolvedSrc = src ?? portraitOf(id, system, useSanguoSkin)
  return (
    <span
      data-ui-id="portrait"
      style={{
        width: fill ? "100%" : size,
        height: fill ? "100%" : size,
        flex: fill ? "1 1 auto" : `0 0 ${size}px`,
        display: fill ? "block" : "inline-block",
        minWidth: fill ? 0 : undefined,
        minHeight: fill ? 0 : undefined,
        position: "relative",
        backgroundImage: frame ? `url(${frame})` : "none",
        backgroundSize: "100% 100%",
        backgroundRepeat: "no-repeat",
      }}
    >
      <SheenSweep tier={tier} radius={3} />
      <img
        src={resolvedSrc}
        alt=""
        loading="lazy"
        style={{
          position: "absolute",
          left: "14%",
          top: "14%",
          width: "72%",
          height: "72%",
          objectFit: "cover",
          objectPosition: "center 18%",
        }}
      />
    </span>
  )
}
