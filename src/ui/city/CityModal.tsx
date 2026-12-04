import { useEffect, type ReactNode } from "react"
import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/**
 * WP-09 第 3 項：主城主彈窗統一層。
 * - 一律視口正中（grid placeItems center），唔再左上／中上／偏右各擺一份；
 * - 點擊彈窗外空白即關（backdrop 收 onClick，內容 stopPropagation）；
 * - 保留關閉鈕與 Esc（Esc 在本層統一掛）。
 * 壓暗用 backdropFilter brightness（半透明調色一律照紅線：唔碰色值透明度語法）。
 * chrome="bare" 只給官府升級與亭院：自備木框、按 1280 座標擺放，不套共用 hud_modal 框、不壓暗城景。
 */
export function CityModal({
  label,
  onClose,
  children,
  chrome = "framed",
  place,
}: {
  label: string
  onClose: () => void
  children: ReactNode
  chrome?: "framed" | "bare"
  place?: { left: number; top: number; width: number; height: number }
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const bare = chrome === "bare"
  return (
    <div
      data-ui-id={`${label}_backdrop`}
      onClick={onClose}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 70,
        display: bare ? "block" : "grid",
        placeItems: bare ? undefined : "center",
        backdropFilter: bare ? undefined : "brightness(0.58)",
        padding: bare ? 0 : 12,
        boxSizing: "border-box",
      }}
    >
      <div
        data-ui-id={`${label}_modal`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
        style={
          bare
            ? {
                position: "absolute",
                left: place?.left ?? 0,
                top: place?.top ?? 0,
                width: place?.width,
                height: place?.height,
                maxWidth: "100%",
                maxHeight: "100%",
                boxSizing: "border-box",
                overflow: "hidden",
              }
            : {
                maxWidth: "100%",
                maxHeight: "100%",
                overflow: "auto",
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
              }
        }
      >
        {children}
      </div>
    </div>
  )
}
