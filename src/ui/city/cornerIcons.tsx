import type { ReactNode } from "react"
import { STYLE } from "./tokens.ts"

/**
 * 圓鈕中心是深色 PANEL，按下後整圓改鋪 GOLD。
 * 大塊用古銅／描金，畫在淺色紙面上的筆劃用墨褐，兩種底都看得見。
 */
const INK = STYLE.border
const BRONZE = STYLE.textMuted
const GILT = STYLE.complete
const METAL = STYLE.gold
const PAPER = STYLE.text
const SEAL = STYLE.cinnabar

const round = { strokeLinecap: "round" as const, strokeLinejoin: "round" as const }

function Icon({ size, name, arrow, children }: { size: number; name: string; arrow?: "out" | "in"; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      data-icon={name}
      data-arrow={arrow}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke={INK}
      strokeWidth={1.6}
      style={{ display: "block", pointerEvents: "none" }}
    >
      {children}
    </svg>
  )
}

/** 城門在左；出城箭頭向右，回城箭頭折向城門。 */
export function ExitIcon({ size, returning }: { size: number; returning: boolean }) {
  const tip = returning ? "24.2,12.8 18.4,16.4 24.2,20" : "23.2,12.8 29.2,16.4 23.2,20"
  const shaft = returning ? { x1: 28.4, x2: 23.2 } : { x1: 18.8, x2: 24.4 }
  return (
    <Icon size={size} name="exit" arrow={returning ? "in" : "out"}>
      <rect x={1.6} y={4.2} width={3.3} height={2.8} fill={GILT} strokeWidth={1.1} {...round} />
      <rect x={5.6} y={4.2} width={3.3} height={2.8} fill={GILT} strokeWidth={1.1} {...round} />
      <rect x={9.6} y={4.2} width={3.3} height={2.8} fill={GILT} strokeWidth={1.1} {...round} />
      <rect x={13.6} y={4.2} width={3.3} height={2.8} fill={GILT} strokeWidth={1.1} {...round} />
      <rect x={1.6} y={6.6} width={15.3} height={3.2} fill={METAL} {...round} />
      <rect x={1.6} y={9.4} width={3.6} height={14.2} fill={BRONZE} {...round} />
      <rect x={13.3} y={9.4} width={3.6} height={14.2} fill={BRONZE} {...round} />
      <path d="M5.4 23.6 V15.6 Q9.25 11.4 13.1 15.6 V23.6" fill="none" strokeWidth={2.4} {...round} />
      <path d="M5.4 23.6 V15.6 Q9.25 11.4 13.1 15.6 V23.6" fill="none" stroke={GILT} strokeWidth={1.3} {...round} />
      <line x1={shaft.x1} y1={16.4} x2={shaft.x2} y2={16.4} strokeWidth={3} {...round} />
      <line x1={shaft.x1} y1={16.4} x2={shaft.x2} y2={16.4} stroke={GILT} strokeWidth={1.5} {...round} />
      <polygon points={tip} fill={GILT} strokeWidth={1.1} {...round} />
    </Icon>
  )
}

/** 橫向地圖：左右卷軸、淺色紙面、簡路、右上司南。 */
export function ExploreIcon({ size }: { size: number }) {
  return (
    <Icon size={size} name="explore">
      <rect x={1.8} y={11.2} width={3.2} height={13.6} rx={1.4} fill={BRONZE} {...round} />
      <rect x={1.4} y={10.2} width={4} height={2.4} rx={0.5} fill={GILT} strokeWidth={1.1} {...round} />
      <rect x={1.4} y={23.4} width={4} height={2.4} rx={0.5} fill={GILT} strokeWidth={1.1} {...round} />
      <rect x={16.4} y={11.2} width={3.2} height={13.6} rx={1.4} fill={BRONZE} {...round} />
      <rect x={16} y={10.2} width={4} height={2.4} rx={0.5} fill={GILT} strokeWidth={1.1} {...round} />
      <rect x={16} y={23.4} width={4} height={2.4} rx={0.5} fill={GILT} strokeWidth={1.1} {...round} />
      <rect x={4.6} y={12.8} width={12.2} height={10.4} fill={PAPER} strokeWidth={1.1} {...round} />
      <path d="M7 20.6 H10.2 V16.2 H14.8" fill="none" strokeWidth={1.4} {...round} />
      <circle cx={25.4} cy={9.4} r={5.2} fill={PAPER} {...round} />
      <polygon points="25.4,4.6 26.9,10.6 25.4,9 23.9,10.6" fill={GILT} strokeWidth={1.1} {...round} />
      <circle cx={25.4} cy={9.4} r={1.15} fill={METAL} strokeWidth={1.1} />
    </Icon>
  )
}

/** 直向竹簡密函：三簡扇開、橫縛、兩筆、右下小印。 */
export function IntelIcon({ size }: { size: number }) {
  return (
    <Icon size={size} name="intel">
      <polygon points="3.4,8.2 9.2,6 10.6,26.4 5,28.2" fill={PAPER} {...round} />
      <rect x={12.2} y={4.4} width={5.2} height={23} fill={PAPER} {...round} />
      <polygon points="20.4,6 26.2,8.2 24.6,28.2 19,26.4" fill={PAPER} {...round} />
      <line x1={4.6} y1={12.8} x2={9.2} y2={11.8} strokeWidth={1.1} {...round} />
      <line x1={13} y1={10.2} x2={16.6} y2={10.2} strokeWidth={1.1} {...round} />
      <line x1={20} y1={11.8} x2={24.6} y2={12.8} strokeWidth={1.1} {...round} />
      <line x1={13.6} y1={12.4} x2={13.6} y2={16.2} strokeWidth={1.3} {...round} />
      <line x1={15.8} y1={12.4} x2={15.8} y2={16.2} strokeWidth={1.3} {...round} />
      <rect x={3} y={17.2} width={23.8} height={2.6} fill={BRONZE} strokeWidth={1.1} {...round} />
      <line x1={3.8} y1={18.5} x2={26} y2={18.5} stroke={GILT} strokeWidth={1.1} {...round} />
      <rect x={20.4} y={20.6} width={7.4} height={7.4} fill={SEAL} strokeWidth={1.1} {...round} />
      <rect x={22} y={22.2} width={4.2} height={4.2} fill="none" stroke={GILT} strokeWidth={1.1} {...round} />
    </Icon>
  )
}

/** 古銅號角。未靜音畫兩條實線聲波；靜音改為貫過號角的粗斜線。 */
export function SoundIcon({ size, muted }: { size: number; muted: boolean }) {
  return (
    <Icon size={size} name="sound">
      <path
        d="M2.2 15.2 H8.4 L8.4 13.6 L14.2 12.2 L18.6 7.2 L22.2 5.4 L22.2 26.6 L18.6 24.8 L14.2 19.8 L8.4 18.4 V16.8 H2.2 Z"
        fill={METAL}
        {...round}
      />
      <rect x={1.2} y={14.6} width={2.2} height={2.8} fill={BRONZE} strokeWidth={1.1} {...round} />
      <path d="M19.2 8 L22.2 5.4 L22.2 26.6 L19.2 24" fill="none" stroke={GILT} strokeWidth={1.6} {...round} />
      {muted ? (
        <>
          <line x1={27.4} y1={4.8} x2={4.2} y2={27.4} stroke={GILT} strokeWidth={4.6} {...round} />
          <line data-part="slash" x1={27.4} y1={4.8} x2={4.2} y2={27.4} strokeWidth={2.8} {...round} />
        </>
      ) : (
        <>
          <path data-part="wave" d="M25.4 12.4 C27.6 14.2 27.6 17.8 25.4 19.6" fill="none" strokeWidth={3.4} {...round} />
          <path data-part="wave" d="M25.4 12.4 C27.6 14.2 27.6 17.8 25.4 19.6" fill="none" stroke={GILT} strokeWidth={1.8} {...round} />
          <path data-part="wave" d="M28 9.2 C31 12.2 31 19.8 28 22.8" fill="none" strokeWidth={3.4} {...round} />
          <path data-part="wave" d="M28 9.2 C31 12.2 31 19.8 28 22.8" fill="none" stroke={GILT} strokeWidth={1.8} {...round} />
        </>
      )}
    </Icon>
  )
}
