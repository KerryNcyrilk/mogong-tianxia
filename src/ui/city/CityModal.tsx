import { useEffect, useState, type ReactNode } from "react"
import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/**
 * WP-09 第 3 項：主城主彈窗統一層。
 * - 一律視口正中（grid placeItems center），唔再左上／中上／偏右各擺一份；
 * - 點擊彈窗外空白即關（backdrop 收 onClick，內容 stopPropagation）；
 * - 保留關閉鈕與 Esc（Esc 在本層統一掛）。
 * 壓暗用 backdropFilter brightness（半透明調色一律照紅線：唔碰色值透明度語法）。
 */
export function CityModal({
  label,
  onClose,
  children,
  frame,
}: {
  label: string
  onClose: () => void
  children: ReactNode
  /** WP-56B：傳入主城底圖可視區的四邊內縮（左欄寬度／底欄高度），彈窗改以該區為居中基準。 */
  frame?: { left: number; bottom: number }
}) {
  // WP-58B：未傳 frame 時自行量左欄／底欄，保證彈窗不壓欄（跨面板統一收口）。
  const [autoFrame, setAutoFrame] = useState<{ left: number; bottom: number } | null>(null)
  useEffect(() => {
    if (frame) return
    const read = () => {
      const left = document.querySelector('[data-ui-id="city_left_panel"]') as HTMLElement | null
      const bar = document.querySelector('[data-ui-id="city_bottom_bar"]') as HTMLElement | null
      setAutoFrame({
        left: left && left.offsetWidth > 0 ? left.getBoundingClientRect().right : 0,
        bottom: bar && bar.offsetHeight > 0 ? window.innerHeight - bar.getBoundingClientRect().top : 0,
      })
    }
    read()
    window.addEventListener("resize", read)
    return () => window.removeEventListener("resize", read)
  }, [frame])
  const useFrame = frame ?? autoFrame ?? undefined

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div
      data-ui-id={`${label}_backdrop`}
      onClick={onClose}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 50,
        backdropFilter: "brightness(0.58)",
      }}
    >
      <div
        data-ui-id={`${label}_center`}
        style={{
          position: "absolute",
          left: useFrame ? useFrame.left : 0,
          right: 0,
          top: 0,
          bottom: useFrame ? useFrame.bottom : 0,
          display: "grid",
          placeItems: "center",
          padding: 12,
          boxSizing: "border-box",
          pointerEvents: "none",
        }}
      >
        <div
          data-ui-id={`${label}_modal`}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          onClick={(event) => event.stopPropagation()}
          style={{
            maxWidth: "100%",
            maxHeight: "100%",
            overflow: "auto",
            pointerEvents: "auto",
            background: STYLE.panel,
            color: STYLE.text,
            borderStyle: "solid",
            borderWidth: 10,
            borderImageSource: `url(${HUD.modalFrame})`,
            borderImageSlice: 64,
            borderImageRepeat: "stretch",
            boxShadow: `inset 0 0 0 2px ${STYLE.gold}`,
            boxSizing: "border-box",
            fontFamily: STYLE.fontTitle,
          }}
        >
          {children}
        </div>
        {/* WP-58B：統一關閉掣（原有面板自帶 close 者並存，兩者皆可關）。 */}
        <button
          type="button"
          data-ui-id={`${label}_modal_close`}
          aria-label={`關閉${label}`}
          onClick={onClose}
          style={{
            gridArea: "1 / 1",
            alignSelf: "start",
            justifySelf: "end",
            pointerEvents: "auto",
            width: 34,
            height: 34,
            margin: 4,
            cursor: "pointer",
            fontFamily: STYLE.fontTitle,
            fontSize: 18,
            lineHeight: "30px",
            color: STYLE.text,
            background: STYLE.panel,
            borderStyle: "solid",
            borderWidth: 2,
            borderColor: STYLE.gold,
            zIndex: 2,
          }}
        >
          ✕
        </button>
      </div>
    </div>
  )
}
