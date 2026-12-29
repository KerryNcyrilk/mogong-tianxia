import { useMemo, useState, useSyncExternalStore } from "react"
import { asset } from "../../lib/asset.ts"
import { SKIN, STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { V3_LAYOUT, spriteFor, type V3Zone } from "../../demo/cityV3.ts"
import { splitSpriteFor } from "../../demo/citySplit.ts"
import { cityPlotFor, specialPlotFor } from "../../demo/cityPlots.ts"
import { hoverMaskFor } from "../../demo/hoverMasks.ts"
import { hoverLitFor } from "../../demo/hoverLit.ts"
import { readCalibrator, subscribeCalibrator } from "../../dev/v2b/layoutCalibrator.ts"
import { zonesWithCalibration } from "./v3ZonesWithCalibration.ts"
import type { InternalState } from "../../internal/types.ts"
import { facilityLevel } from "../../config/facilities.ts"
import { pavilionBuiltLevel } from "../../config/cityEvents20.ts"
import { facilityUnlockInfo, facilityLockNotice, type ProgressionInput } from "../../config/progression.ts"
import { zoneDisplayName } from "./zoneName.ts"
import { ALTAR_HOTSPOT } from "../../config/altar.ts"
import { INFIRMARY_HOTSPOT } from "../../config/infirmary.ts"
import { useSanguoHudActive } from "../../config/uiSkinFlags.ts"
import { BronzeHammerIcon } from "./BronzeHammerIcon.tsx"
import { WIDE_WORLD } from "./rects.ts"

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
  /** WP-88：玩家選中（面板開緊）嘅建築 id——面板開住期間該棟保持微高亮。 */
  selectedId?: string | null
  /** 四階段解鎖判定；未傳即全部視為已解鎖（舊呼叫端相容）。 */
  progression?: ProgressionInput
  /** 點未解鎖建築時的額外提示（由主城補 toast）。 */
  onLockedNotice?: (text: string) => void
  /** 新手引導目前步驟的目標建築（金色外框＋「★ 指引」名牌）。 */
  tutorialTargets?: readonly string[]
  /** WP-53C：引導期間只亮出已輪到的建築；null = 全部顯示（引導完成後走四階段解鎖）。 */
  revealedIds?: readonly string[] | null
  /** WP-55B：起神壇熱區／名牌（官府中期解鎖後才亮出）。 */
  altar?: { visible: boolean; built: boolean; level?: number }
  onAltarClick?: () => void
  /** item:56：墨城醫館熱區／名牌（徵兵營 Lv.3 解鎖；零紅線 UI 疊層）。 */
  infirmary?: { visible: boolean; unlocked: boolean; level: number; wounded?: number }
  onInfirmaryClick?: () => void
  /** WP-74：城市分層切片模式——空城底圖由 CityScreen 提供，這裡逐棟疊回並可單獨抬升。 */
  split?: "v1" | "v2" | null
  /** WP-55B：改用 pano 4096×2000 寬世界框，令核心區外嘅手繪熱區都渲染得到。 */
  wide?: { frame: { x: number; y: number; w: number; h: number }; margin: number; padTop: number; w: number; h: number }
  sanguoHud?: boolean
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
  selectedId = null,
  progression,
  onLockedNotice,
  tutorialTargets = [],
  revealedIds = null,
  altar,
  onAltarClick,
  infirmary,
  onInfirmaryClick,
  wide,
  split = null,
  sanguoHud,
}: Props) {
  const skinActive = useSanguoHudActive()
  const isSanguo = sanguoHud ?? skinActive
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
  // WP-88：hover 優先，跟住係玩家揀中（面板開緊）嗰棟，最後先係證據用 focusId。
  const activeId = hoverId ?? selectedId ?? focusId
  const hovered: V3Zone | null = zones.find((zone) => zone.id === activeId && isShown(zone.id)) ?? null
  // WP-89：貼邊微高亮——用 GrabCut 由底圖抽出嘅建築剪影遮罩（alpha）切提亮範圍，
  // 唔再靠多邊形（多邊形只留作後備／visual-qa 契約）。
  const hoverMask = hovered && !isPlotShown(hovered.id) ? hoverMaskFor(hovered.id) : null
  // WP-90（方案 2）：AI 原位亮版——hover／選中時直接疊上該棟嘅「暖光微亮版」PNG，貼邊又自然。
  const hoverLit = hovered && !isPlotShown(hovered.id) ? hoverLitFor(hovered.id) : null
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

  /** WP-86：該區而家係咪顯示緊「未建空地貼片」（普通模式、有貼片、設施 Lv.0）。 */
  function isPlotShown(id: string) {
    return split === null && cityPlotFor(id) !== null && facilityLevel(internal.levels ?? {}, id) <= 0
  }

  /** 名牌／熱區是否顯示：未解鎖一律隱藏；引導期間只亮已輪到的建築。 */
  function isShown(id: string) {
    if (lockOf(id) !== null) return false
    if (revealedIds) return revealedIds.includes(id)
    return true
  }

  const shownZones = zones.filter((zone) => isShown(zone.id))

  // WP-86 wave3：醫館／起神壇唔喺 17 熱區，Lv.0（未建成）時一樣用空地貼片蓋過底圖嘅建成畫像；
  // 落成後貼片自動消失，露出底圖真建築。split 試玩模式維持原分層渲染、唔掛貼片。
  const altarPlot = split === null && altar && !altar.built && (altar.level ?? 0) <= 0 ? specialPlotFor("altar") : null
  const infirmaryPlot = split === null && infirmary && infirmary.level <= 0 ? specialPlotFor("infirmary") : null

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
      {/* WP-87：Kerry 指示「hover 唔想要浮起」——取消 WP-64A 嘅整層 1.025 倍鏡頭推近，
          hover 唔再移動／縮放任何東西（只保留名牌變色同微提亮）。 */}
      <div data-ui-id="v3_hover_zoom" style={{ position: "absolute", inset: 0 }}>
      {/* 底圖統一由 CityScreen 的 v3_world_wide（4096×2000 pano）提供：
          pano 一定覆蓋核心框（同 k、左右各多 800），再鋪一層核心圖只會多一條色差接線。
          WP-74：split 模式底圖換成空城圖，17 棟逐張疊回、按質心 y 排序（遠的先生），
          hover 只抬該棟並加短影，唔再整層推近。 */}
      {(split
        ? [...zones].sort(
            (a, b) =>
              a.polygon.reduce((sum, p) => sum + p[1], 0) / a.polygon.length -
              b.polygon.reduce((sum, p) => sum + p[1], 0) / b.polygon.length,
          )
        : zones
      ).map((zone) => {
        // WP-86：設施 Lv.0＝未建。普通模式底圖係「全城建好」嘅畫，所以要用空地貼片蓋過原建築，
        // 並跳過該棟嘅建成 sprite（否則原宮殿會疊返上嚟）；Lv.1 落成後貼片自動消失、露出底圖真建築。
        const plot = split ? null : cityPlotFor(zone.id)
        if (isPlotShown(zone.id) && plot) {
          return (
            <img
              key={`plot_${zone.id}`}
              data-plot-id={zone.id}
              src={asset(plot.src)}
              alt=""
              draggable={false}
              style={{
                position: "absolute",
                left: pctL(plot.x),
                top: pctT(plot.y),
                width: `${(plot.w / W) * 100}%`,
                height: `${(plot.h / H) * 100}%`,
                pointerEvents: "none",
                userSelect: "none",
                // WP-87：空地 hover 只係極輕微提亮，唔移位、唔放大、唔加光暈（唔會再「浮起」成座舊宮殿）。
                filter: hovered?.id === zone.id ? "brightness(1.06)" : "none",
                transition: "filter 160ms ease-out",
              }}
            />
          )
        }
        const sp = split ? splitSpriteFor(zone.id, split) : spriteFor(zone)
        if (!sp) return null
        const lifted = split && hovered?.id === zone.id
        return (
          <img
            key={`sprite_${zone.id}`}
            data-sprite-id={zone.id}
            className={lifted ? "mg-split-lift" : undefined}
            src={asset(sp.src)}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: pctL(sp.x),
              top: pctT(sp.y),
              width: `${(sp.w / W) * 100}%`,
              pointerEvents: "none",
              transform: lifted ? "translateY(-8px) scale(1.025)" : "none",
              transition: "transform 160ms ease-out, filter 160ms ease-out",
              // 常駐不加深陰影、亦唔再將未解鎖建築壓暗成黑（Kerry 指示：拆走壓暗層，全城建築常駐正常色）。
              // 只保留 split 模式 hover 嘅短影（由 className 提供），令「抽出來」的建築離開地面。
              filter: lifted ? undefined : "none",
            }}
          />
        )
      })}

        {hoverLit ? (
          <img
            key={`hover_lit_${hovered?.id ?? ""}`}
            data-hover-lit={hovered?.id}
            src={asset(hoverLit.src)}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: pctL(hoverLit.x),
              top: pctT(hoverLit.y),
              width: `${(hoverLit.w / W) * 100}%`,
              height: `${(hoverLit.h / H) * 100}%`,
              pointerEvents: "none",
              userSelect: "none",
            }}
          />
        ) : null}
        {altarPlot ? (
          <img
            key="plot_altar"
            data-plot-id="altar"
            src={asset(altarPlot.src)}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: pctL(altarPlot.x),
              top: pctT(altarPlot.y),
              width: `${(altarPlot.w / W) * 100}%`,
              height: `${(altarPlot.h / H) * 100}%`,
              pointerEvents: "none",
              userSelect: "none",
            }}
          />
        ) : null}
        {infirmaryPlot ? (
          <img
            key="plot_infirmary"
            data-plot-id="infirmary"
            src={asset(infirmaryPlot.src)}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: pctL(infirmaryPlot.x),
              top: pctT(infirmaryPlot.y),
              width: `${(infirmaryPlot.w / W) * 100}%`,
              height: `${(infirmaryPlot.h / H) * 100}%`,
              pointerEvents: "none",
              userSelect: "none",
            }}
          />
        ) : null}
        {altar?.visible ? (
          <div
            data-ui-id="v3_altar_hotspot"
            data-zone-id="altar"
            role="button"
            tabIndex={0}
            aria-label={altar.built ? `起神壇 Lv.${Math.max(1, altar.level ?? 1)}` : "起神壇（可興建）"}
            onClick={() => onAltarClick?.()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") onAltarClick?.()
            }}
            style={{
              position: "absolute",
              // WP-57B：熱區對位「石階青銅鼎紅瓦祭殿庭院」（2496×1440 核心座標），不佔 17 區紅線登記表。
              left: pctL(ALTAR_HOTSPOT.x),
              top: pctT(ALTAR_HOTSPOT.y),
              width: `${(ALTAR_HOTSPOT.w / W) * 100}%`,
              height: `${(ALTAR_HOTSPOT.h / H) * 100}%`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "flex-end",
              cursor: "pointer",
              zIndex: 6,
              boxShadow: `inset 0 0 0 ${Math.max(1, Math.round(1 * scale))}px ${altar.built ? SKIN.skinGold : SKIN.bronzeEdge}`,
            }}
          >
            <span
              className={isSanguo ? "sg-map-plaque" : undefined}
              style={{
                background: SKIN.badgeBg,
                color: altar.built ? SKIN.badgeOn : SKIN.badgeOff,
                border: `1px solid ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.round(11 * scale),
                lineHeight: 1.3,
                padding: "1px 7px",
                marginBottom: Math.round(2 * scale),
                whiteSpace: "nowrap",
                pointerEvents: "none",
              }}
            >
              {altar.built ? `起神壇 Lv.${Math.max(1, altar.level ?? 1)}` : "起神壇（可興建）"}
            </span>
          </div>
        ) : null}
        {infirmary?.visible ? (
          <div
            data-ui-id="v3_infirmary_hotspot"
            data-zone-id="infirmary"
            role="button"
            tabIndex={0}
            aria-label={
              !infirmary.unlocked
                ? "醫館（需徵兵營 Lv.3 解鎖）"
                : infirmary.level > 0
                  ? `醫館 Lv.${infirmary.level}${infirmary.wounded ? ` · 傷兵 ${infirmary.wounded}` : ""}`
                  : "醫館 · 待興建"
            }
            onClick={() => onInfirmaryClick?.()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") onInfirmaryClick?.()
            }}
            style={{
              position: "absolute",
              // item:56：對位主城右上城牆青綠雙層飛簷主殿（2496×1440 核心座標），零改 data/cityLayoutV3.json。
              left: pctL(INFIRMARY_HOTSPOT.x),
              top: pctT(INFIRMARY_HOTSPOT.y),
              width: `${(INFIRMARY_HOTSPOT.w / W) * 100}%`,
              height: `${(INFIRMARY_HOTSPOT.h / H) * 100}%`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "flex-end",
              cursor: "pointer",
              zIndex: 6,
            }}
          >
            <span
              className={isSanguo ? "sg-map-plaque" : undefined}
              style={{
                background: SKIN.badgeBg,
                color: infirmary.level > 0 ? SKIN.badgeOn : SKIN.badgeOff,
                border: `1px solid ${infirmary.unlocked ? STYLE.gold : SKIN.bronzeEdge}`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.round(11 * scale),
                lineHeight: 1.3,
                padding: "1px 7px",
                marginBottom: Math.round(2 * scale),
                whiteSpace: "nowrap",
                pointerEvents: "none",
              }}
            >
              {!infirmary.unlocked
                ? "醫館（未解鎖）"
                : infirmary.level > 0
                  ? `醫館 Lv.${infirmary.level}${infirmary.wounded ? ` · 傷${infirmary.wounded}` : ""}`
                  : "醫館 · 待興建"}
            </span>
          </div>
        ) : null}
      <svg
        viewBox={`${-ox} ${-oy} ${W} ${H}`}
        preserveAspectRatio="none"
        style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%" }}
      >
        <defs>
          {/* WP-88：微高亮——提亮範圍改用高斯羽化（σ=9 藝術像素）軟遮罩，
              唔再露出多邊形硬直線邊；提亮程度由 1.28 調低到 1.16，變成「微高亮」。 */}
          <filter id="v3-hover-soft" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <clipPath id="v3-hover-clip">
            {hovered ? (
              <polygon
                points={hovered.polygon.map((point) => point.join(",")).join(" ")}
                filter="url(#v3-hover-soft)"
              />
            ) : null}
          </clipPath>
        </defs>
        {hovered && !isPlotShown(hovered.id) ? (
          <image
            // WP-59A：寬世界模式要用同一張 4096×2000 pano 提亮；
            // 舊版貼核心 2496×1440 圖，向右下偏移一整個 margin／padTop，
            // 令延伸段（例如池塘右半）兩邊對唔上、又被核心右界切一半。
            href={asset(wide ? WIDE_WORLD.src : art.src)}
            x={wide ? -ox : 0}
            y={wide ? -oy : 0}
            width={wide ? W : art.w}
            height={wide ? H : art.h}
            preserveAspectRatio="none"
            clipPath="url(#v3-hover-clip)"
            mask={hoverMask ? "url(#v3-hover-mask)" : undefined}
            // WP-90：有 AI 穩位亮版時，格網提亮圖設 filter:none（只留 DOM 作 visual-qa 契約／後備），
            // 真正嘅微高亮由下面 <img data-hover-lit> 提供。
            style={{
              filter: hoverLit
                ? "none"
                : hoverMask
                  ? "brightness(1.2) saturate(1.04)"
                  : `brightness(1.16) drop-shadow(0 0 8px ${STYLE.gold})`,
            }}
          />
        ) : null}
        {/* WP-89：貼邊剪影遮罩（＜mask＞ 刻意放喺 hover ＜image＞ 之後：
            visual-qa ⑭-B 以 svg 內第一個 ＜image＞ 當提亮圖）。 */}
        <mask id="v3-hover-mask" maskUnits="userSpaceOnUse" x={-ox} y={-oy} width={W} height={H} style={{ maskType: "alpha" }}>
          {hoverMask ? (
            <image
              href={asset(hoverMask.src)}
              x={hoverMask.x}
              y={hoverMask.y}
              width={hoverMask.w}
              height={hoverMask.h}
              preserveAspectRatio="none"
            />
          ) : null}
        </mask>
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
        const level = zone.levelKind === "pavilion"
          ? pavilionBuiltLevel(internal.levels)
          : zone.levelKind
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
        const tutorialTarget = isTarget(zone.id)
        const plaqueClass = isSanguo
          ? [
              "sg-map-plaque",
              locked ? "is-locked" : "",
              !locked && on ? "is-hover" : "",
              !locked && tutorialTarget ? "is-tutorial" : "",
            ]
              .filter(Boolean)
              .join(" ")
          : undefined
        return (
          <div key={`chip_${zone.id}`}>
            <div
              data-ui-id={locked ? `zone_locked_${zone.id}` : `zone_chip_${zone.id}`}
              className={plaqueClass}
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
                : level !== undefined
                  ? level <= 0
                    // WP-76／WP-63B：Lv.0 ＝ 空地待興建（點擊只開興建卷宗，不可直接用）。
                    ? `${zoneDisplayName(zone.label)} · 待興建`
                    : `${zoneDisplayName(zone.label)} Lv.${level}`
                  : zoneDisplayName(zone.label)}
            </div>
            {tutorialTarget ? (
              <div
                data-ui-id={`tutorial_flag_${zone.id}`}
                className={isSanguo ? "sg-tut-flag" : undefined}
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
                  left: `calc(${left} + ${Math.round((isSanguo ? 42 : 34) * scale)}px)`,
                  top: `calc(${top} - ${Math.round((isSanguo ? 26 : 16) * scale)}px)`,
                  width: `${Math.max(isSanguo ? 34 : 12, Math.round((isSanguo ? 46 : 20) * scale))}px`,
                  height: `${Math.max(isSanguo ? 34 : 13, Math.round((isSanguo ? 46 : 22) * scale))}px`,
                  transform: "translate(-50%, -50%)",
                  pointerEvents: "none",
                }}
              >
                {isSanguo ? (
                  <BronzeHammerIcon className="mg-hammer-svg" />
                ) : (
                  <img className="mg-hammer" src={HUD.status.hammer} alt="" width="100%" height="100%" />
                )}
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
    </div>
  )
}
