import { useMemo, useState, useSyncExternalStore } from "react"
import { asset } from "../../lib/asset.ts"
import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { V3_LAYOUT, type V3Zone } from "../../demo/cityV3.ts"
import { readCalibrator, subscribeCalibrator } from "../../dev/v2b/layoutCalibrator.ts"
import { zonesWithCalibration } from "./v3ZonesWithCalibration.ts"
import type { InternalState } from "../../internal/types.ts"
import { facilityLevel } from "../../config/facilities.ts"
import { facilityUnlockInfo, facilityLockNotice, type ProgressionInput } from "../../config/progression.ts"
import { zoneDisplayName } from "./zoneName.ts"

/** 階段中文序數（鎖定名牌用）。 */
const STAGE_CN: Record<number, string> = { 1: "一", 2: "二", 3: "三", 4: "四" }

/** v3 世界層：底圖鋪滿 frame，名牌常駐，hover 以同圖裁切提亮做光暈，不再畫方框。 */
interface Props {
  frame: { x: number; y: number; w: number; h: number }
  internal: InternalState
  onAction: (message: string) => void
  scale?: number
  /** 證據截圖用：強制亮起某個 zone，例如 ?focus=gov。 */
  focusId?: string | null
  /** 四階段解鎖判定；未傳即全部視為已解鎖（舊呼叫端相容）。 */
  progression?: ProgressionInput
  /** 點未解鎖建築時的額外提示（由主城補 toast）。 */
  onLockedNotice?: (text: string) => void
  /** 新手引導目前步驟的目標建築（金色外框＋「★ 指引」名牌）。 */
  tutorialTargets?: readonly string[]
  /** WP-53C：引導期間只亮出已輪到的建築；null = 全部顯示（引導完成後走四階段解鎖）。 */
  revealedIds?: readonly string[] | null
  /** WP-55B：起神壇熱區／名牌（官府中期解鎖後才亮出）。 */
  altar?: { visible: boolean; built: boolean }
  onAltarClick?: () => void
  /** WP-55B：改用 pano 4096×2000 寬世界框，令核心區外嘅手繪熱區都渲染得到。 */
  wide?: { frame: { x: number; y: number; w: number; h: number }; margin: number; padTop: number; w: number; h: number }
}

const CHIP = {
  position: "absolute" as const,
  transform: "translate(-50%, -50%)",
  background: STYLE.border,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontValue,
  lineHeight: 1.2,
  padding: "2px 6px",
  whiteSpace: "nowrap" as const,
  pointerEvents: "none" as const,
}

export function V3WorldLayer({
  frame,
  internal,
  onAction,
  scale = 1,
  focusId = null,
  progression,
  onLockedNotice,
  tutorialTargets = [],
  revealedIds = null,
  altar,
  onAltarClick,
  wide,
}: Props) {
  const [hoverId, setHoverId] = useState<string | null>(null)
  // 校準器（含 localStorage 覆寫）即時接管多邊形與名牌偏移，主城點擊／hover／提亮都跟住走。
  const cal = useSyncExternalStore(subscribeCalibrator, readCalibrator, readCalibrator)
  const zones = useMemo<readonly V3Zone[]>(() => zonesWithCalibration(V3_LAYOUT.zones, cal), [cal])
  const art = V3_LAYOUT.art
  // WP-55B：寬世界座標（pano 4096×2000）；非 wide 模式保持核心 2496×1440。
  const box = wide ? wide.frame : frame
  const ox = wide ? wide.margin : 0
  const oy = wide ? wide.padTop : 0
  const W = wide ? wide.w : art.w
  const H = wide ? wide.h : art.h
  const pctL = (x: number) => `${((x + ox) / W) * 100}%`
  const pctT = (y: number) => `${((y + oy) / H) * 100}%`
  const activeId = hoverId ?? focusId
  const hovered: V3Zone | null = zones.find((zone) => zone.id === activeId && isShown(zone.id)) ?? null
  const chipFont = Math.round(11 * scale)

  /** 四階段鎖定資訊；`gate_n` 在引導完成後作為出征入口保持可開（只有城牆強化／升級受守衛）。 */
  function lockOf(id: string) {
    if (!progression) return null
    const info = facilityUnlockInfo(id, progression)
    if (info.unlocked) return null
    const tutorialDone = progression.tutorialCompleted !== false || progression.testUnlockAll === true
    if (id === "gate_n" && tutorialDone) return null
    return info
  }

  const isTarget = (id: string) => tutorialTargets.includes(id)

  /** 名牌／熱區是否顯示：未解鎖一律隱藏；引導期間只亮已輪到的建築。 */
  function isShown(id: string) {
    if (lockOf(id) !== null) return false
    if (revealedIds) return revealedIds.includes(id)
    return true
  }

  const shownZones = zones.filter((zone) => isShown(zone.id))

  return (
    <div
      style={{
        position: "absolute",
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        overflow: "hidden",
        background: "transparent",
      }}
    >
      {/* 底圖統一由 CityScreen 的 v3_world_wide（4096×2000 pano）提供：
          pano 一定覆蓋核心框（同 k、左右各多 800），再鋪一層核心圖只會多一條色差接線。 */}
      {zones.map((zone) => {
        const locked = lockOf(zone.id)
        return zone.sprite ? (
          <img
            key={`sprite_${zone.id}`}
            data-sprite-id={zone.id}
            src={asset(zone.sprite.src)}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: pctL(zone.sprite.x),
              top: pctT(zone.sprite.y),
              width: `${(zone.sprite.w / W) * 100}%`,
              pointerEvents: "none",
              filter: locked && !isTarget(zone.id) ? "grayscale(0.85) brightness(0.65)" : `drop-shadow(0 3px 4px ${STYLE.border})`,
            }}
          />
        ) : null
      })}

        {altar?.visible ? (
          <div
            data-ui-id="v3_altar_hotspot"
            data-zone-id="altar"
            role="button"
            tabIndex={0}
            aria-label={altar.built ? "起神壇 Lv.1" : "起神壇 · 可建造"}
            onClick={() => onAltarClick?.()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") onAltarClick?.()
            }}
            style={{
              position: "absolute",
              left: pctL(870),
              top: pctT(1250),
              transform: "translate(-50%, -50%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: Math.round(3 * scale),
              cursor: "pointer",
              zIndex: 6,
            }}
          >
            <svg
              width={Math.round(58 * scale)}
              height={Math.round(40 * scale)}
              viewBox="0 0 58 40"
              aria-hidden="true"
              style={{ filter: altar.built ? "drop-shadow(0 0 8px #D8C27A)" : "grayscale(0.6) brightness(0.85)" }}
            >
              <path d="M4 36 L54 36 L50 31 L8 31 Z" fill="#6E6558" stroke="#2A241D" strokeWidth="1" />
              <path d="M11 31 L47 31 L43 26 L15 26 Z" fill="#8A8172" stroke="#2A241D" strokeWidth="1" />
              <path d="M18 26 L40 26 L37 17 L21 17 Z" fill={altar.built ? "#C9A85C" : "#7C7568"} stroke="#2A241D" strokeWidth="1" />
              <path d="M22 17 L36 17 L34 9 L24 9 Z" fill={altar.built ? "#E3C87E" : "#8C8578"} stroke="#2A241D" strokeWidth="1" />
              <circle cx="29" cy="6" r="3" fill={altar.built ? "#F2D98A" : "#9B9488"} stroke="#2A241D" strokeWidth="1" />
            </svg>
            <span
              style={{
                background: "#241A12",
                color: altar.built ? "#F2D98A" : "#D9C9A6",
                border: `1px solid ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.round(11 * scale),
                lineHeight: 1.3,
                padding: "1px 7px",
                whiteSpace: "nowrap",
                pointerEvents: "none",
              }}
            >
              {altar.built ? "起神壇 Lv.1" : "起神壇 · 未建"}
            </span>
          </div>
        ) : null}
      {/* WP-53A：礦山地標（金牌＋下引線指住礦區），一眼認得又唔會扮成美術。
          純 UI 疊層，零改 public/art。 */}
      {(() => {
        const mine = zones.find((zone) => zone.id === "mine" && isShown(zone.id))
        if (!mine) return null
        const xs = mine.polygon.map((point) => point[0])
        const ys = mine.polygon.map((point) => point[1])
        // 錨在礦區底邊中點；牌面向上，避開頂部「已立號」名牌。
        const mx = (Math.min(...xs) + Math.max(...xs)) / 2 - 40
        const my = Math.max(...ys) + 55
        return (
          <div
            data-ui-id="v3_mine_marker"
            style={{
              position: "absolute",
              left: pctL(mx),
              top: pctT(my),
              transform: "translate(-50%, 0)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              pointerEvents: "none",
            }}
          >
            <span
              data-ui-id="v3_mine_glow"
              style={{
                width: Math.round(7 * scale),
                height: Math.round(7 * scale),
                background: "#F2D98A",
                border: `1px solid ${STYLE.gold}`,
                transform: "rotate(45deg)",
                boxShadow: `0 0 ${Math.round(10 * scale)}px #D8C27A`,
              }}
            />
            <span style={{ width: 1, height: Math.round(10 * scale), background: STYLE.gold }} />
            <span
              style={{
                background: "#241A12",
                color: "#F2D98A",
                border: `1px solid ${STYLE.gold}`,
                boxShadow: `0 0 ${Math.round(8 * scale)}px #8A6A2E`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.round(11 * scale),
                lineHeight: 1.3,
                padding: "1px 7px",
                whiteSpace: "nowrap",
              }}
            >
              礦山 · 可採
            </span>
          </div>
        )
      })()}
      <svg
        viewBox={`${-ox} ${-oy} ${W} ${H}`}
        preserveAspectRatio="none"
        style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%" }}
      >
        <defs>
          <clipPath id="v3-hover-clip">
            {hovered ? <polygon points={hovered.polygon.map((point) => point.join(",")).join(" ")} /> : null}
          </clipPath>
        </defs>
        {hovered ? (
          <image
            href={asset(art.src)}
            x={0}
            y={0}
            width={art.w}
            height={art.h}
            preserveAspectRatio="none"
            clipPath="url(#v3-hover-clip)"
            style={{ filter: `brightness(1.28) drop-shadow(0 0 10px ${STYLE.gold})` }}
          />
        ) : null}
        {shownZones.map((zone) => (
          <polygon
            key={zone.id}
            data-zone-id={zone.id}
            points={zone.polygon.map((point) => point.join(",")).join(" ")}
            fill="none"
            stroke="none"
            style={{ pointerEvents: "all", cursor: "pointer" }}
            onPointerEnter={() => setHoverId(zone.id)}
            onPointerLeave={() => setHoverId((current) => (current === zone.id ? null : current))}
            onClick={() => {
              const locked = lockOf(zone.id)
              // 硬性守衛：未解鎖建築一律只提示，絕不呼叫 onAction 開任何面板。
              if (locked) {
                onLockedNotice?.(progression ? facilityLockNotice(zone.id, progression) : `🔒 未解鎖：${locked.reason}`)
                return
              }
              onAction(zone.action)
            }}
          />
        ))}
        {zones
          .filter((zone) => isTarget(zone.id))
          .map((zone) => (
            <polygon
              key={`tutorial_${zone.id}`}
              data-ui-id={`tutorial_zone_${zone.id}`}
              points={zone.polygon.map((point) => point.join(",")).join(" ")}
              fill="none"
              stroke={STYLE.gold}
              strokeWidth={4}
              strokeLinejoin="round"
              style={{ pointerEvents: "none" }}
            />
          ))}
      </svg>
      {shownZones.map((zone) => {
        const [bx, by] = zone.badge
        const level = zone.levelKind
          ? facilityLevel(internal.levels, zone.levelKind)
          : (zone.fixedLevel ?? facilityLevel(internal.levels, zone.id))
        const slot = zone.levelKind
          ? internal.slots.find((item) => item.kind === zone.levelKind && item.status !== "queued")
          : undefined
        const on = zone.id === activeId
        const locked = lockOf(zone.id)
        const left = pctL(bx)
        const top = pctT(by)
        const pct = slot && slot.seconds > 0 ? Math.max(0, Math.min(1, 1 - slot.remaining / slot.seconds)) : 0
        return (
          <div key={`chip_${zone.id}`}>
            <div
              data-ui-id={locked ? `zone_locked_${zone.id}` : `zone_chip_${zone.id}`}
              title={locked ? `🔒 ${locked.reason}` : undefined}
              style={{
                ...CHIP,
                left,
                top,
                fontSize: chipFont,
                background: locked ? STYLE.border : on ? STYLE.gold : STYLE.border,
                backgroundImage: on || locked ? undefined : `url(${HUD.buildingBadge})`,
                backgroundSize: "100% 100%",
                backgroundRepeat: "no-repeat",
                color: locked ? STYLE.textMuted : on ? STYLE.border : STYLE.text,
              display: locked ? "inline-flex" : "block",
              alignItems: "center",
              gap: locked ? 4 : 0,
                border: `1px solid ${locked ? STYLE.queued : on ? STYLE.text : STYLE.gold}`,
                boxShadow: on && !locked ? `0 0 ${Math.round(10 * scale)}px ${STYLE.gold}` : "none",
              }}
            >
              {locked
                ? <><img src={HUD.status.lock} alt="" style={{ width: 14, height: 14, flex: "0 0 auto" }} /><span>{zoneDisplayName(zone.label)} · 階段{STAGE_CN[locked.stage] ?? locked.stage}</span></>
                : level !== undefined ? `${zoneDisplayName(zone.label)} Lv.${level}` : zoneDisplayName(zone.label)}
            </div>
            {isTarget(zone.id) ? (
              <div
                data-ui-id={`tutorial_flag_${zone.id}`}
                style={{
                  ...CHIP,
                  left,
                  top: `calc(${top} - ${Math.round(22 * scale)}px)`,
                  background: STYLE.gold,
                  color: STYLE.border,
                  border: `1px solid ${STYLE.border}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: chipFont,
                  letterSpacing: 1,
                }}
              >
                ★ 指引
              </div>
            ) : null}
            {slot && slot.status === "building" && slot.remaining > 0 ? (
              <div
                data-ui-id={`build_hammer_${zone.id}`}
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: `calc(${left} + ${Math.round(34 * scale)}px)`,
                  top: `calc(${top} - ${Math.round(16 * scale)}px)`,
                  width: `${Math.max(12, Math.round(20 * scale))}px`,
                  height: `${Math.max(13, Math.round(22 * scale))}px`,
                  transform: "translate(-50%, -50%)",
                  pointerEvents: "none",
                }}
              >
                <img className="mg-hammer" src={HUD.status.hammer} alt="" width="100%" height="100%" />
              </div>
            ) : null}
            {slot ? (
              <div
                style={{
                  position: "absolute",
                  left,
                  top: `calc(${top} + ${Math.round(14 * scale)}px)`,
                  transform: "translate(-50%, 0)",
                  width: `${Math.round(70 * scale)}px`,
                  height: `${Math.max(2, Math.round(4 * scale))}px`,
                  background: STYLE.border,
                  boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                  pointerEvents: "none",
                }}
              >
                <div
                  style={{
                    width: `${pct * 100}%`,
                    height: "100%",
                    background: slot.status === "done" ? STYLE.complete : STYLE.building,
                  }}
                />
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
