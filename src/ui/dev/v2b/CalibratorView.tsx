import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react"
import { createPortal } from "react-dom"
import { V3_LAYOUT } from "../../../demo/cityV3.ts"
import { pushDevEvent } from "../../../dev/v2b/eventRing.ts"
import {
  PROVISIONAL_MAX_LEVEL,
  batchBuildingLevel,
  layoutV3Diff,
  layoutV3DiffJson,
  layoutV3Json,
  badgeAt,
  clearDraft,
  loadDraft,
  polygonCount,
  resetBadge,
  saveDraft,
  setBadge,
  setPolygon,
  storageHealthy,
  setStyle,
  moveBadge,
  moveVertex,
  readCalibrator,
  resetCalibrator,
  resetZone,
  setAllBuilding,
  shownLevel,
  subscribeCalibrator,
  toggleBuilding,
  type LevelPreset,
} from "../../../dev/v2b/layoutCalibrator.ts"
import { mapFrames } from "../../../dev/v2b/mapFrame.ts"
import { WIDE_WORLD, v3WideScreenFrame } from "../../city/rects.ts"
import { STYLE } from "../../city/tokens.ts"
import { chip, downloadJson, fieldStyle } from "./chrome.tsx"

/** pano 世界座標（4096×2000）與核心美術（2496×1440）的位移。 */
const WORLD = { w: WIDE_WORLD.w, h: WIDE_WORLD.h, ox: WIDE_WORLD.margin, oy: WIDE_WORLD.padTop }

function useViewport(): { w: number; h: number } {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])
  return size
}

export function CalibratorView() {
  const snap = useSyncExternalStore(subscribeCalibrator, readCalibrator, readCalibrator)
  const [selected, setSelected] = useState(snap.zones[0]?.id ?? "")
  const [overlay, setOverlay] = useState(true)
  const [draw, setDraw] = useState(false)
  const [draft, setDraft] = useState<[number, number][]>([])
  const [note, setNote] = useState("")
  const zone = snap.zones.find((item) => item.id === selected) ?? snap.zones[0]
  const changed = layoutV3Diff().zones.length
  const selectedId = zone?.id ?? ""
  const viewport = useViewport()
  const frames = mapFrames(viewport.w, viewport.h)

  useEffect(() => {
    if (!selectedId) return
    setDraft(loadDraft(selectedId))
    setNote("")
  }, [selectedId])

  /**
   * WP-59A：開始重繪／切換目標時，自動清空該建築舊有草稿點，
   * 手繪畫面上只留新點，唔會殘留上一座建築嘅紅／黃控制點。
   */
  function startRedraw(id: string, announce = true) {
    if (!id) return
    clearDraft(id)
    setDraft([])
    if (announce) setNote(`已清空此區舊點，可以直接開始重繪（${snap.zones.find((item) => item.id === id)?.label ?? id}）`)
  }

  function toggleDraw() {
    if (!draw) startRedraw(selectedId)
    setDraw((value) => !value)
  }

  function switchTarget(nextId: string) {
    if (draw && selectedId && selectedId !== nextId) clearDraft(selectedId)
    setSelected(nextId)
    if (draw) startRedraw(nextId, false)
  }

  function level(preset: LevelPreset) {
    const ids = batchBuildingLevel(preset)
    pushDevEvent("calibrator.level", { level: preset, count: ids.length })
  }

  function undoPoint() {
    if (!selectedId) return
    const next = draft.slice(0, -1)
    setDraft(next)
    saveDraft(selectedId, next)
  }

  function commitDraft() {
    if (!zone) return
    if (draft.length < 3) {
      setNote(`至少要 3 點先寫得入（現有 ${draft.length} 點）`)
      return
    }
    const count = draft.length
    if (!setPolygon(zone.id, draft)) {
      setNote("寫入失敗：區唔存在，請重新揀區")
      return
    }
    pushDevEvent("calibrator.polygon", { zoneId: zone.id, points: count })
    setDraft([])
    setNote(
      storageHealthy()
        ? `已寫入 ${zone.label} ${count} 點，已存 localStorage，刷新都仲喺度`
        : `已寫入 ${zone.label} ${count} 點，但瀏覽器封鎖 localStorage，今次只留記憶體`,
    )
  }

  function clearPoints() {
    if (selectedId) clearDraft(selectedId)
    setDraft([])
    setNote("草稿已清（手繪仲開住，可以即刻再點）")
  }

  // 手繪時收起右邊控制台，否則它會壓住底圖右半邊，點落去變按面板、加唔到點。
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("mogong:calibrator-draw", { detail: { on: draw } }))
    return () => {
      window.dispatchEvent(new CustomEvent("mogong:calibrator-draw", { detail: { on: false } }))
    }
  }, [draw])

  return (
    <div data-ui-id="dev_v2b_calibrator">
      <p style={{ margin: "0 0 8px", color: STYLE.textMuted }}>
        十五區疊在主城上。拖頂點或名牌只改記憶體，匯出 layout-v3-diff.json，不寫回原檔。滿級暫定 Lv.{PROVISIONAL_MAX_LEVEL}。
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <button type="button" style={chip(overlay)} onClick={() => setOverlay((value) => !value)}>
          {overlay ? "隱藏疊加" : "顯示疊加"}
        </button>
        <button type="button" style={chip(false)} onClick={() => level(1)}>
          批次 Lv.1
        </button>
        <button type="button" style={chip(false)} onClick={() => level(5)}>
          批次 Lv.5
        </button>
        <button type="button" style={chip(false)} onClick={() => level(10)}>
          批次 Lv.10
        </button>
        <button type="button" style={chip(false)} onClick={() => level(PROVISIONAL_MAX_LEVEL)}>
          批次滿級
        </button>
      </div>
      <p style={{ margin: "6px 0", color: STYLE.textMuted }}>滿級暫映射為 Lv.{PROVISIONAL_MAX_LEVEL}，不是官方滿級。只套在有 levelKind 的六種建築。</p>
      <div style={{ borderTop: `1px solid ${STYLE.border}`, margin: "8px 0", paddingTop: 8 }}>
        <p style={{ margin: "0 0 6px", color: STYLE.gold }}>手繪熱區 Outline</p>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
          揀好區再開手繪，直接在底圖點落去加點；拖圓點改頂點。草稿只存記憶體，按「完成寫入」才入 polygon，並自動存 localStorage。
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button type="button" style={chip(draw)} onClick={toggleDraw}>
            {draw ? "手繪中（點底圖加點，名牌暫停拖動）" : "開手繪模式"}
          </button>
          <button type="button" style={chip(false)} onClick={undoPoint}>
            撤銷上一點
          </button>
          <button type="button" style={chip(false)} onClick={commitDraft}>
            完成寫入（草稿 {draft.length} 點）
          </button>
          <button type="button" style={chip(false)} onClick={() => startRedraw(selectedId)}>
            重繪（清舊點同草稿）
          </button>
        </div>
        <p data-ui-id="dev_v2b_draft_count" style={{ margin: "6px 0 0", color: draft.length >= 3 ? STYLE.gold : STYLE.textMuted }}>
          草稿 {draft.length} 點{draw ? "（點底圖加點）" : ""}｜此區已寫入 {zone ? polygonCount(zone.id) : 0} 點
          {zone && zone.polygon.length > 0 ? "（刷新後仍在）" : ""}
        </p>
        {note ? (
          <p data-ui-id="dev_v2b_write_note" style={{ margin: "4px 0 0", color: STYLE.gold }}>
            {note}
          </p>
        ) : null}
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
          <span>填充半透明 {snap.style.fillOpacity.toFixed(2)}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={snap.style.fillOpacity}
            onChange={(event) => setStyle("fillOpacity", Number(event.target.value))}
          />
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
          <span>描邊半透明 {snap.style.strokeOpacity.toFixed(2)}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={snap.style.strokeOpacity}
            onChange={(event) => setStyle("strokeOpacity", Number(event.target.value))}
          />
        </label>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span>區</span>
        <select value={zone?.id ?? ""} onChange={(event) => switchTarget(event.target.value)} style={{ ...fieldStyle(), width: "auto" }}>
          {snap.zones.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      {zone ? (
        <div style={{ marginTop: 8 }}>
          <p style={{ margin: "0 0 4px" }}>
            {zone.label}　名牌 ({badgeAt(zone)[0]}, {badgeAt(zone)[1]})　偏移 {zone.badgeOffset[0]}, {zone.badgeOffset[1]}
            {zone.level !== null ? `　臨時 Lv.${zone.level}` : ""}
            {zone.building ? "　建造中" : ""}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 6 }}>
            <span style={{ color: STYLE.textMuted }}>名牌可拖：手繪關閉時直接拖底圖上嘅名字／Lv.X，即時更新並存 localStorage、一併入匯出。</span>
            <button
              type="button"
              style={chip(false)}
              onClick={() => {
                if (resetBadge(zone.id)) {
                  pushDevEvent("calibrator.badge", { zoneId: zone.id, badgeX: badgeAt(zone)[0], badgeY: badgeAt(zone)[1] })
                  setNote(`名牌已回原點（${zone.label}）`)
                }
              }}
            >
              還原名牌
            </button>
            <label style={{ display: "flex", gap: 4, alignItems: "center" }}>
              <span>名牌 x</span>
              <input
                type="number"
                value={badgeAt(zone)[0]}
                onChange={(event) => {
                  setBadge(zone.id, Number(event.target.value), badgeAt(zone)[1])
                  setNote(`名牌 ${event.target.value}, ${badgeAt(zone)[1]} 已存`)
                }}
                style={{ ...fieldStyle(), width: 84 }}
              />
              <span>y</span>
              <input
                type="number"
                value={badgeAt(zone)[1]}
                onChange={(event) => {
                  setBadge(zone.id, badgeAt(zone)[0], Number(event.target.value))
                  setNote(`名牌 ${badgeAt(zone)[0]}, ${event.target.value} 已存`)
                }}
                style={{ ...fieldStyle(), width: 84 }}
              />
            </label>
          </div>
          {zone.polygon.map((point, index) => (
            <p key={`${zone.id}-${index}`} style={{ margin: 0, color: STYLE.textMuted }}>
              頂點 {index}　{point[0]}, {point[1]}
            </p>
          ))}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            <button
              type="button"
              style={chip(zone.building)}
              onClick={() => {
                toggleBuilding(zone.id)
                pushDevEvent("calibrator.building", { zoneId: zone.id, building: !zone.building })
              }}
            >
              切換建造中
            </button>
            <button
              type="button"
              style={chip(false)}
              onClick={() => {
                setAllBuilding(true)
                pushDevEvent("calibrator.building", { zoneId: "*", building: true })
              }}
            >
              全部建造中
            </button>
            <button
              type="button"
              style={chip(false)}
              onClick={() => {
                setAllBuilding(false)
                pushDevEvent("calibrator.building", { zoneId: "*", building: false })
              }}
            >
              清掉浮標
            </button>
            <button type="button" style={chip(false)} onClick={() => resetZone(zone.id)}>
              還原此區
            </button>
            <button type="button" style={chip(false)} onClick={() => resetCalibrator()}>
              還原全部
            </button>
          </div>
        </div>
      ) : null}
      <p style={{ margin: "8px 0", color: STYLE.gold }}>差異 {changed} 區</p>
      <button
        type="button"
        style={chip(true)}
        onClick={() => {
          const text = layoutV3DiffJson()
          pushDevEvent("calibrator.export", { zones: layoutV3Diff().zones.length })
          downloadJson("layout-v3-diff.json", text)
        }}
      >
        匯出 layout-v3-diff.json
      </button>
      <button
        type="button"
        style={{ ...chip(false), marginTop: 6 }}
        onClick={() => {
          const text = layoutV3DiffJson()
          void navigator.clipboard?.writeText(text)
          pushDevEvent("calibrator.export.clipboard", { zones: layoutV3Diff().zones.length })
          setNote("已複製 layout-v3-diff JSON，可直接貼回 repo 永久固化")
        }}
      >
        一鍵複製 JSON（貼回 repo）
      </button>
      <button
        type="button"
        style={{ ...chip(false), marginTop: 6 }}
        onClick={() => {
          pushDevEvent("calibrator.export.full", { zones: snap.zones.length })
          downloadJson("cityLayoutV3.json", layoutV3Json())
        }}
      >
        匯出整份 cityLayoutV3.json（可直接覆蓋）
      </button>
      {draw
        ? createPortal(
            <div
              data-ui-id="dev_v2b_draw_toolbar"
              style={{
                position: "fixed",
                left: frames.leftW + 10,
                top: 10,
                width: Math.min(560, Math.max(320, frames.mapW - 20)),
                zIndex: 95,
                background: STYLE.panel,
                border: `2px solid ${STYLE.gold}`,
                padding: 8,
                fontFamily: STYLE.fontValue,
                fontSize: 12,
                color: STYLE.text,
                pointerEvents: "auto",
                boxSizing: "border-box",
              }}
            >
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <strong style={{ color: STYLE.gold }}>手繪中</strong>
                <select
                  value={selectedId}
                  onChange={(event) => switchTarget(event.target.value)}
                  style={{ ...fieldStyle(), width: "auto" }}
                >
                  {snap.zones.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <button type="button" style={chip(false)} onClick={undoPoint}>
                  撤銷
                </button>
                <button type="button" style={chip(false)} onClick={commitDraft}>
                  完成寫入（{draft.length} 點）
                </button>
                <button type="button" style={chip(false)} onClick={clearPoints}>
                  重繪
                </button>
                <button type="button" style={chip(false)} onClick={() => setDraw(false)}>
                  退出（右側面板返嚟）
                </button>
              </div>
              <p data-ui-id="dev_v2b_toolbar_count" style={{ margin: "6px 0 0", color: draft.length >= 3 ? STYLE.gold : STYLE.textMuted }}>
                草稿 {draft.length} 點｜此區已寫入 {zone ? polygonCount(zone.id) : 0} 點｜右側面板已暫時收起，唔會再遮住底圖
              </p>
              {note ? (
                <p data-ui-id="dev_v2b_toolbar_note" style={{ margin: "4px 0 0", color: STYLE.gold }}>
                  {note}
                </p>
              ) : null}
            </div>,
            document.body,
          )
        : null}
      {overlay ? (
        <CalibratorOverlay
          selected={zone?.id ?? ""}
          onSelect={setSelected}
          draw={draw}
          draft={draft}
          onAdd={(point) => {
            const next = [...draft, point]
            setDraft(next)
            if (selectedId) saveDraft(selectedId, next)
          }}
        />
      ) : null}
    </div>
  )
}

function CalibratorOverlay({
  selected,
  onSelect,
  draw,
  draft,
  onAdd,
}: {
  selected: string
  onSelect: (id: string) => void
  draw: boolean
  draft: [number, number][]
  onAdd: (point: [number, number]) => void
}) {
  const snap = useSyncExternalStore(subscribeCalibrator, readCalibrator, readCalibrator)
  const viewport = useViewport()
  const frames = mapFrames(viewport.w, viewport.h)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const artW = V3_LAYOUT.art.w
  const artH = V3_LAYOUT.art.h
  // WP-53A：手繪畫布由核心 2496×1440 擴到 pano 4096×2000，邊緣延伸段都畫得、點得。
  const wide = v3WideScreenFrame(frames.cover)
  const box = {
    position: "fixed" as const,
    left: frames.leftW + wide.x,
    top: wide.y,
    width: wide.w,
    height: wide.h,
    zIndex: 70,
    pointerEvents: "none" as const,
  }

  function drag(event: ReactPointerEvent, apply: (x: number, y: number) => void, done: () => void) {
    event.preventDefault()
    event.stopPropagation()
    const svg = svgRef.current
    if (!svg) return
    const move = (ev: PointerEvent) => {
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      // WP-55B：拖點同加點用同一套寬世界換算，否則延伸段會偏移兼拉唔出核心區。
      const wx = ((ev.clientX - rect.left) / rect.width) * WORLD.w
      const wy = ((ev.clientY - rect.top) / rect.height) * WORLD.h
      apply(wx - WORLD.ox, wy - WORLD.oy)
    }
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      done()
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  return createPortal(
    <div data-ui-id="dev_v2b_overlay">
      <div
        data-ui-id="dev_v2b_zoom04"
        style={{
          position: "fixed",
          left: frames.leftW + frames.zoom04.x,
          top: frames.zoom04.y,
          width: frames.zoom04.w,
          height: frames.zoom04.h,
          boxShadow: `inset 0 0 0 2px ${STYLE.cinnabar}`,
          zIndex: 70,
          pointerEvents: "none",
        }}
      >
        <span style={{ position: "absolute", left: 4, top: 4, color: STYLE.cinnabar, background: STYLE.border, fontSize: 11 }}>
          zoom=0.4
        </span>
      </div>
      <svg ref={svgRef} viewBox={`0 0 ${WORLD.w} ${WORLD.h}`} preserveAspectRatio="none" style={box}>
        <g transform={`translate(${WORLD.ox} ${WORLD.oy})`}>
        {snap.zones.map((zone) => (
          <polygon
            key={zone.id}
            points={zone.polygon.map((point) => point.join(",")).join(" ")}
            fill={zone.id === selected ? STYLE.gold : "none"}
            fillOpacity={zone.id === selected ? snap.style.fillOpacity : 0}
            stroke={zone.id === selected ? STYLE.cinnabar : STYLE.gold}
            strokeOpacity={snap.style.strokeOpacity}
            strokeWidth={zone.id === selected ? 10 : 6}
          />
        ))}
        {draft.length > 0 ? (
          <polygon
            points={draft.map((point) => point.join(",")).join(" ")}
            fill={STYLE.gold}
            fillOpacity={snap.style.fillOpacity}
            stroke={STYLE.cinnabar}
            strokeOpacity={snap.style.strokeOpacity}
            strokeWidth={8}
            strokeDasharray="18 10"
          />
        ) : null}
        </g>
        {draw ? (
          <rect
            data-ui-id="dev_v2b_art_rect"
            x={0}
            y={0}
            width={WORLD.w}
            height={WORLD.h}
            fill={STYLE.border}
            fillOpacity={0}
            style={{ pointerEvents: "all", cursor: "crosshair" }}
            onPointerDown={(event) => {
              if (event.button !== 0) return
              const svg = svgRef.current
              if (!svg) return
              const rect = svg.getBoundingClientRect()
              if (rect.width <= 0 || rect.height <= 0) return
              const wx = Math.round(((event.clientX - rect.left) / rect.width) * WORLD.w)
              const wy = Math.round(((event.clientY - rect.top) / rect.height) * WORLD.h)
              // 轉回核心美術座標：延伸段會落到負數或 >2496，照樣保留（唔再被舊框截斷）。
              onAdd([
                Math.min(artW + WORLD.ox, Math.max(-WORLD.ox, wx - WORLD.ox)),
                Math.min(artH + WORLD.oy, Math.max(-WORLD.oy, wy - WORLD.oy)),
              ])
            }}
          />
        ) : null}
        {draft.map((point, index) => (
          <circle key={`draft-${index}`} cx={point[0]} cy={point[1]} r={16} fill={STYLE.cinnabar} style={{ pointerEvents: "none" }} />
        ))}
        {/* WP-59A：手繪時只顯示新草稿點；非手繪時只顯示選中區嘅頂點，
            唔再把 17 區全部頂點鋪成一片紅／黃雜點。 */}
        {!draw
          ? snap.zones
              .filter((zone) => zone.id === selected)
              .map((zone) =>
                zone.polygon.map((point, index) => (
            <circle
              key={`${zone.id}-${index}`}
              cx={point[0]}
              cy={point[1]}
              r={18}
              fill={STYLE.cinnabar}
              style={{ pointerEvents: "all", cursor: "grab" }}
              onPointerDown={(event) => {
                onSelect(zone.id)
                drag(
                  event,
                  (x, y) => moveVertex(zone.id, index, x, y),
                  () => pushDevEvent("calibrator.vertex", { zoneId: zone.id, index }),
                )
              }}
            />
                )),
              )
          : null}
      </svg>
      <div style={box}>
        {snap.zones.map((zone) => {
          const x = zone.badge[0] + zone.badgeOffset[0]
          const y = zone.badge[1] + zone.badgeOffset[1]
          const level = shownLevel(zone)
          return (
            <div key={zone.id}>
              <div
                data-badge-id={zone.id}
                style={{
                  position: "absolute",
                  left: `${((x + WORLD.ox) / WORLD.w) * 100}%`,
                  top: `${((y + WORLD.oy) / WORLD.h) * 100}%`,
                  transform: "translate(-50%, -50%)",
                  background: zone.id === selected ? STYLE.gold : STYLE.border,
                  color: zone.id === selected ? STYLE.border : STYLE.text,
                  border: `1px solid ${STYLE.gold}`,
                  fontSize: 11,
                  padding: "2px 6px",
                  whiteSpace: "nowrap",
                  pointerEvents: draw ? "none" : "auto",
                  cursor: draw ? "crosshair" : "grab",
                  userSelect: "none",
                }}
                onPointerDown={(event) => {
                  onSelect(zone.id)
                  drag(
                    event,
                    (px, py) => moveBadge(zone.id, px, py),
                    () => pushDevEvent("calibrator.badge", { zoneId: zone.id }),
                  )
                }}
              >
                {level !== null ? `${zone.label} Lv.${level}` : zone.label}
              </div>
              {zone.building ? (
                <div
                  style={{
                    position: "absolute",
                    left: `${((x + WORLD.ox) / WORLD.w) * 100}%`,
                    top: `calc(${((y + WORLD.oy) / WORLD.h) * 100}% + 14px)`,
                    transform: "translate(-50%, 0)",
                    background: STYLE.building,
                    color: STYLE.text,
                    border: `1px solid ${STYLE.gold}`,
                    fontSize: 10,
                    padding: "1px 4px",
                    pointerEvents: "none",
                  }}
                >
                  建造中
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>,
    document.body,
  )
}
