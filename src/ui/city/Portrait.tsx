import { portraitOf, tierFrameOf } from "../../art/portraits.ts"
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
}: {
  id: string
  system: string
  tier?: string | null
  size?: number
}) {
  const frame = tier ? tierFrameOf(tier) : null
  return (
    <span
      data-ui-id="portrait"
      style={{
        width: size,
        height: size,
        flex: `0 0 ${size}px`,
        display: "inline-block",
        position: "relative",
        backgroundImage: frame ? `url(${frame})` : "none",
        backgroundSize: "100% 100%",
        backgroundRepeat: "no-repeat",
      }}
    >
      <SheenSweep tier={tier} radius={3} />
      <img
        src={portraitOf(id, system)}
        alt=""
        loading="lazy"
        style={{
          position: "absolute",
          left: "14%",
          top: "14%",
          width: "72%",
          height: "72%",
          objectFit: "cover",
          objectPosition: "50% 16%",
        }}
      />
    </span>
  )
}
