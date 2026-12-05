import { useEffect, type ReactNode } from "react"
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
  bare = false,
}: {
  label: string
  onClose: () => void
  children: ReactNode
  /** 官府升級自備木框，不再套深色共用外框。其他彈窗維持原框。 */
  bare?: boolean
}) {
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
        display: "grid",
        placeItems: "center",
        backdropFilter: "brightness(0.58)",
        padding: 12,
        boxSizing: "border-box",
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
          overflow: bare ? "visible" : "auto",
          color: STYLE.text,
          boxSizing: "border-box",
          fontFamily: STYLE.fontTitle,
          ...(bare
            ? { background: "transparent", border: 0, boxShadow: "none" }
            : {
                background: STYLE.panel,
                borderStyle: "solid",
                borderWidth: 10,
                borderImageSource: `url(${HUD.modalFrame})`,
                borderImageSlice: 64,
                borderImageRepeat: "stretch",
                boxShadow: `inset 0 0 0 2px ${STYLE.gold}`,
              }),
        }}
      >
        {children}
      </div>
    </div>
  )
}
