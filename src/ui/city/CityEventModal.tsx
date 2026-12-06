import type { CSSProperties } from "react"
import {
  CATEGORY_LABELS,
  buildingDisplayLabel,
  canAffordCityEventChoice,
  formatChoiceCost,
  formatChoiceReward,
  type CityEventDef,
  type CityEventVfxCue,
} from "../../config/cityEvents20.ts"
import { facilityLevel } from "../../config/facilities.ts"
import { SEASON_META, type Season } from "../../config/seasons.ts"
import type { RosterState } from "../../general/types.ts"
import type { InternalState } from "../../internal/types.ts"
import { HUD } from "./hudAssets.ts"
import { STYLE } from "./tokens.ts"

const VUE_CUE_LABELS: Readonly<Record<CityEventVfxCue, string>> = {
  siege_beacon: "烽火告警",
  merchant_gold: "商旅獻寶",
  weather_snow: "瑞雪寒潮",
  weather_drought: "天時旱情",
  mohist_beam: "墨門機緣",
}

/** WP-48B：主城頂部古風快報橫幅（伴隨現場演出滑入，可點擊提前開卷）。 */
export function CityEventBanner({
  event,
  season,
  scale,
  onSkipWait,
}: {
  event: CityEventDef
  season: Season
  scale: number
  onSkipWait: () => void
}) {
  const seasonMeta = SEASON_META[season]
  const buildingText = event.reqBuilding ? buildingDisplayLabel(event.reqBuilding.zoneId) : "主城全域"
  return (
    <div
      data-ui-id="city_event_banner"
      style={{
        position: "absolute",
        left: "50%",
        top: Math.round(52 * scale),
        transform: "translateX(-50%)",
        zIndex: 55,
        minWidth: Math.round(340 * scale),
        maxWidth: "92%",
        background: STYLE.panel,
        backgroundImage: `url(${HUD.stageBanner})`,
        backgroundSize: "100% 100%",
        border: `2px solid ${STYLE.gold}`,
        boxShadow: `inset 0 0 0 2px ${STYLE.border}, 0 6px 18px ${STYLE.border}`,
        padding: `${Math.round(8 * scale)}px ${Math.round(16 * scale)}px`,
        display: "flex",
        alignItems: "center",
        gap: Math.round(10 * scale),
        fontFamily: STYLE.fontTitle,
        color: STYLE.text,
        boxSizing: "border-box",
      }}
    >
      <span
        style={{
          background: STYLE.cinnabar,
          color: STYLE.text,
          border: `1px solid ${STYLE.gold}`,
          padding: `${Math.round(2 * scale)}px ${Math.round(7 * scale)}px`,
          fontSize: Math.max(10, Math.round(11 * scale)),
          whiteSpace: "nowrap",
        }}
      >
        {CATEGORY_LABELS[event.category]}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: Math.max(13, Math.round(15 * scale)), color: STYLE.complete, fontWeight: 700 }}>
          城中異聞 · {event.title}
        </div>
        <div style={{ fontSize: Math.max(10, Math.round(11 * scale)), color: STYLE.textMuted }}>
          {seasonMeta.shortName} · {buildingText} · {VUE_CUE_LABELS[event.vfxCue]}
        </div>
      </div>
      <button
        type="button"
        data-ui-id="city_event_banner_open"
        onClick={onSkipWait}
        style={{
          background: STYLE.gold,
          color: STYLE.border,
          border: `1px solid ${STYLE.border}`,
          padding: `${Math.round(5 * scale)}px ${Math.round(10 * scale)}px`,
          fontFamily: STYLE.fontTitle,
          fontSize: Math.max(11, Math.round(12 * scale)),
          fontWeight: 700,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        展開卷軸
      </button>
    </div>
  )
}

/** WP-48B：古風山水卷軸奇遇彈窗（宣紙／青銅／深木寫實風格，含選項缺項提示）。 */
export function CityEventModal({
  event,
  season,
  internal,
  roster,
  scale,
  onChoose,
  onClose,
}: {
  event: CityEventDef
  season: Season
  internal: InternalState
  roster: RosterState
  scale: number
  onChoose: (choiceIndex: 0 | 1, origin?: HTMLElement | null) => void
  onClose: () => void
}) {
  const seasonMeta = SEASON_META[season]
  const buildingTag = event.reqBuilding
    ? `${buildingDisplayLabel(event.reqBuilding.zoneId)} Lv.${facilityLevel(internal.levels, event.reqBuilding.zoneId)}`
    : "墨城全域"

  const rollerStyle: CSSProperties = {
    width: Math.round(12 * scale),
    alignSelf: "stretch",
    background: STYLE.panelRaise,
    border: `1px solid ${STYLE.gold}`,
    boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
    flexShrink: 0,
  }

  return (
    <div
      data-ui-id="city_event_modal"
      style={{
        width: Math.round(620 * scale),
        maxWidth: "100%",
        background: STYLE.panel,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        padding: Math.round(12 * scale),
        boxSizing: "border-box",
      }}
    >
      {/* 頂部青銅木框標題列 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: Math.round(8 * scale),
          padding: `${Math.round(8 * scale)}px ${Math.round(12 * scale)}px`,
          background: STYLE.panelRaise,
          backgroundImage: `url(${HUD.modalHeader})`,
          backgroundSize: "100% 100%",
          border: `1px solid ${STYLE.gold}`,
          boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
          marginBottom: Math.round(10 * scale),
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: Math.round(8 * scale) }}>
          <span
            data-ui-id="city_event_category"
            style={{
              background: STYLE.cinnabar,
              color: STYLE.text,
              border: `1px solid ${STYLE.gold}`,
              padding: `${Math.round(2 * scale)}px ${Math.round(8 * scale)}px`,
              fontSize: Math.max(10, Math.round(11 * scale)),
              letterSpacing: 1,
            }}
          >
            {CATEGORY_LABELS[event.category]}
          </span>
          <h3
            data-ui-id="city_event_title"
            style={{
              margin: 0,
              color: STYLE.complete,
              fontSize: Math.max(15, Math.round(18 * scale)),
              letterSpacing: 1,
            }}
          >
            {event.title}
          </h3>
        </div>
        <button
          type="button"
          data-ui-id="city_event_close"
          onClick={onClose}
          style={{
            background: STYLE.panel,
            color: STYLE.gold,
            border: `1px solid ${STYLE.gold}`,
            padding: `${Math.round(4 * scale)}px ${Math.round(10 * scale)}px`,
            fontFamily: STYLE.fontTitle,
            fontSize: Math.max(11, Math.round(12 * scale)),
            cursor: "pointer",
          }}
        >
          暫擱
        </button>
      </div>

      {/* 季節＋建築緣由標籤列 */}
      <div
        data-ui-id="city_event_tags"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: Math.round(6 * scale),
          marginBottom: Math.round(10 * scale),
          fontFamily: STYLE.fontValue,
          fontSize: Math.max(10, Math.round(11 * scale)),
        }}
      >
        <span
          style={{
            background: STYLE.panelRaise,
            color: STYLE.gold,
            border: `1px solid ${STYLE.gold}`,
            padding: `${Math.round(3 * scale)}px ${Math.round(8 * scale)}px`,
          }}
        >
          天時：{seasonMeta.title}
        </span>
        <span
          style={{
            background: STYLE.panelRaise,
            color: STYLE.text,
            border: `1px solid ${STYLE.gold}`,
            padding: `${Math.round(3 * scale)}px ${Math.round(8 * scale)}px`,
          }}
        >
          緣由：{buildingTag}
        </span>
        <span
          style={{
            background: STYLE.border,
            color: STYLE.textMuted,
            border: `1px solid ${STYLE.queued}`,
            padding: `${Math.round(3 * scale)}px ${Math.round(8 * scale)}px`,
          }}
        >
          異象：{VUE_CUE_LABELS[event.vfxCue]}
        </span>
      </div>

      {/* 宣紙卷軸主文區（左右雙軸木滾筒） */}
      <div
        data-ui-id="city_event_scroll"
        style={{
          display: "flex",
          alignItems: "stretch",
          marginBottom: Math.round(12 * scale),
          border: `2px solid ${STYLE.gold}`,
          boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
          background: STYLE.text,
        }}
      >
        <div style={rollerStyle} aria-hidden />
        <div
          style={{
            flex: 1,
            padding: `${Math.round(14 * scale)}px ${Math.round(16 * scale)}px`,
            background: STYLE.text,
            color: STYLE.border,
            borderLeft: `1px solid ${STYLE.gold}`,
            borderRight: `1px solid ${STYLE.gold}`,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: Math.round(6 * scale),
              paddingBottom: Math.round(6 * scale),
              borderBottom: `1px solid ${STYLE.gold}`,
              fontSize: Math.max(10, Math.round(11 * scale)),
              color: STYLE.panelRaise,
            }}
          >
            <span>墨城急報・卷宗編號 {event.id}</span>
            <span style={{ color: STYLE.cinnabar, fontWeight: 700 }}>主公親裁</span>
          </div>
          <p
            data-ui-id="city_event_flavor"
            style={{
              margin: 0,
              fontSize: Math.max(13, Math.round(14 * scale)),
              lineHeight: 1.7,
              color: STYLE.border,
            }}
          >
            {event.flavor}
          </p>
        </div>
        <div style={rollerStyle} aria-hidden />
      </div>

      {/* 兩個具體抉擇選項 */}
      <div style={{ display: "grid", gap: Math.round(8 * scale) }}>
        {event.choices.map((choice, rawIdx) => {
          const idx = rawIdx as 0 | 1
          const afford = canAffordCityEventChoice({ internal, roster }, choice)
          const disabled = !afford.ok
          const costText = formatChoiceCost(choice)
          const rewardText = formatChoiceReward(choice)
          return (
            <button
              key={`${event.id}_choice_${idx}`}
              type="button"
              data-ui-id={`city_event_choice_${idx}`}
              disabled={disabled}
              onClick={disabled ? undefined : (clickEvent) => onChoose(idx, clickEvent.currentTarget)}
              style={{
                width: "100%",
                textAlign: "left",
                padding: `${Math.round(10 * scale)}px ${Math.round(12 * scale)}px`,
                background: disabled ? STYLE.queued : STYLE.panelRaise,
                color: disabled ? STYLE.textMuted : STYLE.text,
                border: `2px solid ${disabled ? STYLE.border : STYLE.gold}`,
                boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                fontFamily: STYLE.fontTitle,
                cursor: disabled ? "not-allowed" : "pointer",
                display: "grid",
                gap: Math.round(4 * scale),
                boxSizing: "border-box",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <strong style={{ fontSize: Math.max(13, Math.round(15 * scale)), color: disabled ? STYLE.textMuted : STYLE.complete }}>
                  {idx === 0 ? "甲策 · " : "乙策 · "}
                  {choice.label}
                </strong>
                <span
                  style={{
                    background: disabled ? STYLE.border : STYLE.gold,
                    color: disabled ? STYLE.textMuted : STYLE.border,
                    padding: `${Math.round(2 * scale)}px ${Math.round(8 * scale)}px`,
                    fontSize: Math.max(10, Math.round(11 * scale)),
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                  }}
                >
                  {disabled ? "資財未足" : "擇此施行"}
                </span>
              </div>
              <div style={{ fontSize: Math.max(11, Math.round(12 * scale)), color: disabled ? STYLE.textMuted : STYLE.text, lineHeight: 1.45 }}>
                {choice.desc}
              </div>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: Math.round(12 * scale),
                  marginTop: Math.round(2 * scale),
                  fontFamily: STYLE.fontValue,
                  fontSize: Math.max(11, Math.round(12 * scale)),
                }}
              >
                <span style={{ color: disabled ? STYLE.textMuted : STYLE.cinnabar }}>
                  代價：{costText}
                </span>
                <span style={{ color: disabled ? STYLE.textMuted : STYLE.building }}>
                  收益：{rewardText}
                </span>
              </div>
              {disabled ? (
                <div
                  data-ui-id={`city_event_missing_${idx}`}
                  style={{
                    marginTop: Math.round(2 * scale),
                    padding: `${Math.round(3 * scale)}px ${Math.round(8 * scale)}px`,
                    background: STYLE.border,
                    color: STYLE.cinnabar,
                    border: `1px solid ${STYLE.cinnabar}`,
                    fontFamily: STYLE.fontValue,
                    fontSize: Math.max(10, Math.round(11 * scale)),
                  }}
                >
                  不可點選原因：{afford.missing.join("、")}
                </div>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
