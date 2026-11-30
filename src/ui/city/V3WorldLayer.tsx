import { useMemo, useState, useSyncExternalStore } from "react"
import { asset } from "../../lib/asset.ts"
import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { V3_LAYOUT, type V3Zone } from "../../demo/cityV3.ts"
import { readCalibrator, subscribeCalibrator } from "../../dev/v2b/layoutCalibrator.ts"
import { zonesWithCalibration } from "./v3ZonesWithCalibration.ts"
import type { InternalState } from "../../internal/types.ts"
import { facilityLevel } from "../../config/facilities.ts"
import { zoneDisplayName } from "./zoneName.ts"

/** v3 世界層：底圖鋪滿 frame，名牌常駐，hover 以同圖裁切提亮做光暈，不再畫方框。 */
interface Props {
  frame: { x: number; y: number; w: number; h: number }
  internal: InternalState
  onAction: (message: string) => void
  scale?: number
  /** 證據截圖用：強制亮起某個 zone，例如 ?focus=gov。 */
  focusId?: string | null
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

export function V3WorldLayer({ frame, internal, onAction, scale = 1, focusId = null }: Props) {
  const [hoverId, setHoverId] = useState<string | null>(null)
  // 校準器（含 localStorage 覆寫）即時接管多邊形與名牌偏移，主城點擊／hover／提亮都跟住走。
  const cal = useSyncExternalStore(subscribeCalibrator, readCalibrator, readCalibrator)
  const zones = useMemo<readonly V3Zone[]>(() => zonesWithCalibration(V3_LAYOUT.zones, cal), [cal])
  const art = V3_LAYOUT.art
  const activeId = hoverId ?? focusId
  const hovered: V3Zone | null = zones.find((zone) => zone.id === activeId) ?? null
  const chipFont = Math.round(11 * scale)

  return (
    <div
      style={{
        position: "absolute",
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        overflow: "hidden",
        background: STYLE.grass,
      }}
    >
      <img
        data-ui-id="v3_world_img"
        src={asset(art.src)}
        alt=""
        draggable={false}
        style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      />
      {zones.map((zone) =>
        zone.sprite ? (
          <img
            key={`sprite_${zone.id}`}
            data-sprite-id={zone.id}
            src={asset(zone.sprite.src)}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: `${(zone.sprite.x / art.w) * 100}%`,
              top: `${(zone.sprite.y / art.h) * 100}%`,
              width: `${(zone.sprite.w / art.w) * 100}%`,
              pointerEvents: "none",
              filter: `drop-shadow(0 3px 4px ${STYLE.border})`,
            }}
          />
        ) : null,
      )}
      <svg
        viewBox={`0 0 ${art.w} ${art.h}`}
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
        {zones.map((zone) => (
          <polygon
            key={zone.id}
            data-zone-id={zone.id}
            points={zone.polygon.map((point) => point.join(",")).join(" ")}
            fill="none"
            stroke="none"
            style={{ pointerEvents: "all", cursor: "pointer" }}
            onPointerEnter={() => setHoverId(zone.id)}
            onPointerLeave={() => setHoverId((current) => (current === zone.id ? null : current))}
            onClick={() => onAction(zone.action)}
          />
        ))}
      </svg>
      {zones.map((zone) => {
        const [bx, by] = zone.badge
        const level = zone.levelKind
          ? facilityLevel(internal.levels, zone.levelKind)
          : (zone.fixedLevel ?? facilityLevel(internal.levels, zone.id))
        const slot = zone.levelKind
          ? internal.slots.find((item) => item.kind === zone.levelKind && item.status !== "queued")
          : undefined
        const on = zone.id === activeId
        const left = `${(bx / art.w) * 100}%`
        const top = `${(by / art.h) * 100}%`
        const pct = slot && slot.seconds > 0 ? Math.max(0, Math.min(1, 1 - slot.remaining / slot.seconds)) : 0
        return (
          <div key={`chip_${zone.id}`}>
            <div
              style={{
                ...CHIP,
                left,
                top,
                fontSize: chipFont,
                background: on ? STYLE.gold : STYLE.border,
                backgroundImage: on ? undefined : `url(${HUD.buildingBadge})`,
                backgroundSize: "100% 100%",
                backgroundRepeat: "no-repeat",
                color: on ? STYLE.border : STYLE.text,
                border: `1px solid ${on ? STYLE.text : STYLE.gold}`,
                boxShadow: on ? `0 0 ${Math.round(10 * scale)}px ${STYLE.gold}` : "none",
              }}
            >
              {level !== undefined ? `${zoneDisplayName(zone.label)} Lv.${level}` : zoneDisplayName(zone.label)}
            </div>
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
                <svg className="mg-hammer" viewBox="0 0 24 26" width="100%" height="100%">
                  <rect x="10.4" y="8.4" width="3" height="16" rx="1.2" fill="#3A2A1C" stroke="#1A120C" strokeWidth="0.9" />
                  <path d="M3.6 2.6h16.8l-1.8 6.6H5.4z" fill="#C8A96B" stroke="#1A120C" strokeWidth="0.9" />
                  <path d="M5.4 9.2h13.2l-.5 1.6H5.9z" fill="#9C8F78" stroke="#1A120C" strokeWidth="0.5" />
                </svg>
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
