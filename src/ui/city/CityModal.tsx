import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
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
  hideModalClose = false,
}: {
  label: string
  onClose: () => void
  children: ReactNode
  /** WP-56B：傳入主城底圖可視區的四邊內縮（左欄寬度／底欄高度），彈窗改以該區為居中基準。 */
  frame?: { left: number; bottom: number }
  /** 三國水墨面板已於頂部龍紋橫額內自備「關閉」專鈕，設 true 時不再疊加外層 ✕。 */
  hideModalClose?: boolean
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

  // WP-58C 熱修：以「置中容器自身高度」換算像素上限（不可用 window.innerHeight：
  // 各彈窗掛在不同高度的父層，席位會算錯）。百分比 max-height 在 grid 內解析不穩，
  // 曾令 719px 卷宗溢出 606px 框架、底部成本列被切，並令標題列被推出viewport。
  const centerRef = useRef<HTMLDivElement>(null)
  const [centerH, setCenterH] = useState(0)
  useEffect(() => {
    const el = centerRef.current
    if (!el) return
    const read = () => setCenterH(el.clientHeight)
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const modalMaxH = centerH > 0 ? Math.max(120, Math.round(centerH - 24)) : null
  const modalStyle = {
    "--mg-frame-max-h": modalMaxH ? `${Math.max(80, modalMaxH - 20)}px` : undefined,
  } as CSSProperties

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
        // WP-60A：一律以「視口」為錨。此前用 absolute，彈窗若掛在地圖容器內
        // （容器 left=左欄寬、高=視口−底欄），會變成左欄寬與底欄高各被扣兩次：
        // 徵兵營中心 1031 vs 應有 875、卷宗高 450 而非 630，實機見明顯偏右貼邊。
        position: "fixed",
        inset: 0,
        zIndex: 50,
        backdropFilter: "brightness(0.58)",
      }}
    >
      <div
        ref={centerRef}
        data-ui-id={`${label}_center`}
        style={{
          position: "absolute",
          left: useFrame ? useFrame.left : 0,
          right: 0,
          top: 0,
          bottom: useFrame ? useFrame.bottom : 0,
          display: "grid",
          // WP-58C 熱修：卷宗內容高於可視區時，隱含列會被內容撐高（739px > 606px），
          // 置中基準便偏離（實測中心 336 vs 315）。改用 minmax(0,1fr) 固定單列／單欄，
          // 令 maxHeight:100% 真正封頂在可視區，內容改在卷宗內部滾動。
          gridTemplateRows: "minmax(0, 1fr)",
          gridTemplateColumns: "minmax(0, 1fr)",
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
            ...modalStyle,
            // WP-60A：居中格（1/1），備用關閉掣收進彈窗卡內右上角，永不浮出視口右上蓋住 HUD。
            position: "relative",
            gridArea: "1 / 1",
            maxWidth: "100%",
            maxHeight: modalMaxH ? `${modalMaxH}px` : "100%",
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
          {hideModalClose ? null : (
            <button
              type="button"
              data-ui-id={`${label}_modal_close`}
              aria-label={`關閉${label}`}
              onClick={onClose}
              style={{
                position: "absolute",
                top: 6,
                right: 6,
                pointerEvents: "auto",
                width: 30,
                height: 30,
                cursor: "pointer",
                fontFamily: STYLE.fontTitle,
                fontSize: 16,
                lineHeight: "26px",
                color: STYLE.text,
                background: STYLE.panel,
                borderStyle: "solid",
                borderWidth: 2,
                borderColor: STYLE.gold,
                zIndex: 5,
              }}
            >
              ✕
            </button>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}
