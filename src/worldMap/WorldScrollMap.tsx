/**
 * WP-38B/C/D 天下大地圖「山河卷」可拖曳／縮放 7 層畫布主元件。
 *
 * 層序嚴格依規格書（L0 → L7）：
 * - L0 底圖層（Vite 靜態 import `src/worldMap/assets/world_scroll_base_2k.jpg`）
 * - L1 行軍路線層（SVG `viewBox="0 0 2720 1530"`，二次貝茲朱紅虛線箭頭／返程墨綠金線）
 * - L2 據點點擊熱區層
 * - L3 城旗與陣營標記層（墨城帥旗、我方墨綠、列國靛藍、中立青銅三角旗）
 * - L4 動態行軍軍隊層（依 `getPointAtLength` 沿路徑移動＋倒數小牌）
 * - L5 戰爭迷霧層（水墨雲霧羽化遮罩＋攻佔破霧動畫）
 * - L6 點擊特效層（`pointer-events: none`：5 款水墨青銅 VFX）
 * - L7 城池名牌與急報浮標層
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react"
import worldScrollBase from "./assets/world_scroll_base_2k.jpg"
import "./worldMap.css"
import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { ProgressionInput } from "../config/progression.ts"
import { isWorldDevMode } from "../config/worldMapFlags.ts"
import {
  WORLD_CAPITAL_ID,
  WORLD_MAP_VIEWBOX,
  WORLD_NODES,
  WORLD_ROAD_CURVES,
  buildMarchPathD,
  pctToViewBox,
  worldNodeById,
  type WorldFaction,
  type WorldNodeDef,
} from "../config/worldMapNodes.ts"
import {
  battleForecast,
  calcArmyPower,
  countCapturedNodes,
  formatCountdownMMSS,
  pendingWorldTribute,
  unreadWorldReportCount,
  type WorldMapState,
  type WorldMarchOrder,
  type WorldReport,
} from "./engine.ts"
import {
  INK_RIPPLE_MS,
  INK_RIPPLE_POOL_MAX,
  MARCH_DUST_MS,
  NODE_BURST_MS,
  canPlayWorldMapVfx,
  createDustPlume,
  createInkRipple,
  createNodeBurst,
  factionBurstColor,
  playWorldMapSound,
  pruneExpired,
  pushCappedPool,
  type WorldDustPlume,
  type WorldInkRipple,
  type WorldNodeBurst,
} from "../vfx/worldMapVfx.ts"
import { NodeOrderModal } from "./NodeOrderModal.tsx"
import { WorldReportsModal } from "./WorldReportsModal.tsx"

export interface WorldScrollMapProps {
  worldState: WorldMapState
  reports: readonly WorldReport[]
  roster: RosterState
  config: GeneralConfig
  marchFactor: number
  prestige?: number
  progression?: ProgressionInput
  now: number
  onDispatch: (payload: { nodeId: string; generalId: string; troops: Record<string, number> }) => boolean
  onRecall: (orderId: string) => void
  onCollectTribute: () => void
  onClaimReport: (reportId: string) => void
  onClaimAllReports: () => void
  onDevInstantComplete?: () => number
  onClose: () => void
}

const INK_DROPLET_ANGLES = [0.2, 1.4, 2.5, 3.8, 5.1] as const
const DUST_ANGLES = [0.1, 1.0, 1.9, 2.8, 3.7, 4.6, 5.5] as const

function FlagGlyph({ faction, isCapital }: { faction: WorldFaction; isCapital: boolean }) {
  if (isCapital) {
    return (
      <svg className="wm-flag-svg" width="46" height="54" viewBox="0 0 46 54" aria-hidden="true">
        <line x1="8" y1="4" x2="8" y2="53" stroke="#3b2b1a" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="8" cy="4" r="2.8" fill="#d9b362" stroke="#3b2b1a" strokeWidth="1" />
        <path d="M9 7 L43 10 L38 22 L44 33 L9 35 Z" fill="#8e241c" stroke="#d9b362" strokeWidth="2" />
        <path d="M12 11 L37 13 L33 22 L38 30 L12 31" fill="none" stroke="#d9b362" strokeWidth="0.9" strokeOpacity="0.65" />
        <text x="23" y="26" textAnchor="middle" fill="#f2d28b" fontSize="15" fontWeight="700">
          墨
        </text>
      </svg>
    )
  }
  if (faction === "ally") {
    return (
      <svg className="wm-flag-svg" width="24" height="34" viewBox="0 0 24 34" aria-hidden="true">
        <line x1="4" y1="2" x2="4" y2="33" stroke="#3b2b1a" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="4" cy="2" r="1.8" fill="#d6b46a" />
        <path d="M5 4 L21 4 L21 19 L17 16 L13 19 L9 16 L5 19 Z" fill="#2e4a36" stroke="#d6b46a" strokeWidth="1.2" />
        <rect x="8.5" y="7.5" width="9" height="6.5" fill="none" stroke="#d6b46a" strokeWidth="0.9" />
      </svg>
    )
  }
  if (faction === "enemy") {
    return (
      <svg className="wm-flag-svg" width="24" height="34" viewBox="0 0 24 34" aria-hidden="true">
        <line x1="4" y1="2" x2="4" y2="33" stroke="#2a1d12" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="4" cy="2" r="1.8" fill="#d6b46a" />
        <path d="M5 4 L22 6 L16 12 L22 18 L5 20 Z" fill="#1e3a5f" stroke="#d6b46a" strokeWidth="1.2" />
        <path d="M8 10 L13 12 L8 14" fill="none" stroke="#d6b46a" strokeWidth="1" />
      </svg>
    )
  }
  return (
    <svg className="wm-flag-svg" width="18" height="26" viewBox="0 0 18 26" aria-hidden="true">
      <line x1="3" y1="2" x2="3" y2="25" stroke="#4f3720" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M4 4 L17 9.5 L4 15 Z" fill="#8c6d3f" stroke="#e5d2b0" strokeWidth="0.9" />
      <circle cx="8" cy="9.5" r="1.6" fill="#f3e7ce" />
    </svg>
  )
}

interface MovingTokenSample {
  order: WorldMarchOrder
  xPct: number
  yPct: number
  headingLeft: boolean
}

function formatTributeInline(pending: Readonly<Record<string, number>>): string {
  const sum = Object.values(pending).reduce((acc, v) => acc + (v > 0 ? v : 0), 0)
  return sum > 0 ? `收取進貢（+${sum}）` : "進貢積蓄中"
}

export function WorldScrollMap({
  worldState,
  reports,
  roster,
  config,
  marchFactor,
  prestige = 0,
  progression,
  now,
  onDispatch,
  onRecall,
  onCollectTribute,
  onClaimReport,
  onClaimAllReports,
  onDevInstantComplete,
  onClose,
}: WorldScrollMapProps) {
  const devMode = useMemo(() => isWorldDevMode(), [])
  const canvasRef = useRef<HTMLDivElement>(null)
  const pathRefs = useRef<Record<string, SVGPathElement | null>>({})
  const vfxSeqRef = useRef(1)
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; panX: number; panY: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    panX: 0,
    panY: 0,
  })

  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [orderModalNodeId, setOrderModalNodeId] = useState<string | null>(null)
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null)
  const [reportsOpen, setReportsOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const [ripples, setRipples] = useState<WorldInkRipple[]>([])
  const [bursts, setBursts] = useState<WorldNodeBurst[]>([])
  const [dusts, setDusts] = useState<WorldDustPlume[]>([])
  const [tappedNodeId, setTappedNodeId] = useState<string | null>(null)
  const [tokenSamples, setTokenSamples] = useState<MovingTokenSample[]>([])

  const unreadCount = useMemo(() => unreadWorldReportCount(reports), [reports])
  const capturedCount = useMemo(() => countCapturedNodes(worldState), [worldState])
  const pendingTribute = useMemo(() => pendingWorldTribute(worldState, now), [worldState, now])
  const hasPendingTribute = Object.values(pendingTribute).some((v) => v > 0)

  const activeOrders = useMemo(
    () => worldState.orders.filter((order) => order.status === "marching" || order.status === "returning"),
    [worldState.orders],
  )

  const capturingNodeSet = useMemo(
    () => new Set(worldState.recentCaptures.filter((c) => now - c.at < 900).map((c) => c.nodeId)),
    [worldState.recentCaptures, now],
  )

  // Esc 依層關閉彈窗或山河卷
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      if (orderModalNodeId) {
        setOrderModalNodeId(null)
        return
      }
      if (reportsOpen) {
        setReportsOpen(false)
        return
      }
      onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [orderModalNodeId, reportsOpen, onClose])

  // 清理已過期 VFX 實例
  useEffect(() => {
    if (ripples.length === 0 && bursts.length === 0 && dusts.length === 0) return
    const timer = window.setInterval(() => {
      const ts = Date.now()
      setRipples((prev) => pruneExpired(prev, INK_RIPPLE_MS + 60, ts))
      setBursts((prev) => pruneExpired(prev, NODE_BURST_MS + 60, ts))
      setDusts((prev) => pruneExpired(prev, MARCH_DUST_MS + 80, ts))
    }, 180)
    return () => window.clearInterval(timer)
  }, [ripples.length, bursts.length, dusts.length])

  // 依真實 SVG Path `getPointAtLength` 計算 L4 移動隊伍座標與朝向
  useEffect(() => {
    if (activeOrders.length === 0) return
    const sampleAll = () => {
      const ts = Date.now()
      const next: MovingTokenSample[] = []
      for (const order of activeOrders) {
        const el = pathRefs.current[order.id]
        const span = Math.max(1, order.arriveAt - order.departAt)
        const t = Math.max(0, Math.min(1, (ts - order.departAt) / span))
        if (el && typeof el.getTotalLength === "function" && typeof el.getPointAtLength === "function") {
          const len = el.getTotalLength()
          const p = el.getPointAtLength(len * t)
          const pAhead = el.getPointAtLength(Math.min(len, len * t + 8))
          next.push({
            order,
            xPct: (p.x / WORLD_MAP_VIEWBOX.width) * 100,
            yPct: (p.y / WORLD_MAP_VIEWBOX.height) * 100,
            headingLeft: pAhead.x < p.x - 0.1,
          })
        } else {
          const origin = worldNodeById(order.status === "returning" ? order.nodeId : order.originNodeId)
          const dest = worldNodeById(order.status === "returning" ? order.originNodeId : order.nodeId)
          if (origin && dest) {
            const x = origin.pos.x + (dest.pos.x - origin.pos.x) * t
            const y = origin.pos.y + (dest.pos.y - origin.pos.y) * t
            next.push({ order, xPct: x, yPct: y, headingLeft: dest.pos.x < origin.pos.x })
          }
        }
      }
      setTokenSamples(next)
    }
    sampleAll()
    const timer = window.setInterval(sampleAll, 250)
    return () => window.clearInterval(timer)
  }, [activeOrders])

  const displayedTokens = activeOrders.length === 0 ? [] : tokenSamples

  const showNotice = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200)
  }

  const clampPan = (x: number, y: number, z: number) => {
    if (z <= 1.01) return { x: 0, y: 0 }
    const limitX = (z - 1) * 420
    const limitY = (z - 1) * 240
    return {
      x: Math.max(-limitX, Math.min(limitX, x)),
      y: Math.max(-limitY, Math.min(limitY, y)),
    }
  }

  const handleZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(2.2, Number((prev + delta).toFixed(2))))
      setPan((cur) => clampPan(cur.x, cur.y, next))
      return next
    })
  }

  const resetView = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    const step = event.deltaY < 0 ? 0.16 : -0.16
    handleZoom(step)
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement)?.closest("button")) return
    dragRef.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
    }
    setDragging(true)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return
    const dx = event.clientX - dragRef.current.startX
    const dy = event.clientY - dragRef.current.startY
    if (Math.hypot(dx, dy) > 6) dragRef.current.moved = true
    if (dragRef.current.moved && zoom > 1) {
      setPan(clampPan(dragRef.current.panX + dx, dragRef.current.panY + dy, zoom))
    }
  }

  const handlePointerUp = () => {
    dragRef.current.active = false
    setDragging(false)
  }

  const handleBlankClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false
      return
    }
    if ((event.target as HTMLElement)?.closest("button")) return
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    const xPct = ((event.clientX - rect.left) / rect.width) * 100
    const yPct = ((event.clientY - rect.top) / rect.height) * 100
    setSelectedNodeId(null)
    if (canPlayWorldMapVfx()) {
      const id = vfxSeqRef.current++
      setRipples((prev) => pushCappedPool(prev, createInkRipple(xPct, yPct, id, Date.now()), INK_RIPPLE_POOL_MAX))
      playWorldMapSound("ink")
    }
  }

  const handleNodeSelect = (node: WorldNodeDef) => {
    const faction = worldState.factions[node.id] ?? node.initialFaction
    const isEmergency = worldState.emergency?.nodeId === node.id
    setSelectedNodeId(node.id)
    setOrderModalNodeId(node.id)

    if (canPlayWorldMapVfx()) {
      const id = vfxSeqRef.current++
      setBursts((prev) =>
        pushCappedPool(prev, createNodeBurst(node.id, node.pos.x, node.pos.y, faction, isEmergency, id, Date.now()), 6),
      )
      setTappedNodeId(node.id)
      window.setTimeout(() => setTappedNodeId((cur) => (cur === node.id ? null : cur)), 210)
      playWorldMapSound(isEmergency ? "beacon" : faction === "enemy" ? "bronze" : "wood")
    }
  }

  const handleDispatchFromModal = (payload: {
    nodeId: string
    generalId: string
    troops: Record<string, number>
  }): boolean => {
    const ok = onDispatch(payload)
    if (ok && canPlayWorldMapVfx()) {
      const capital = worldNodeById(WORLD_CAPITAL_ID)
      if (capital) {
        const id = vfxSeqRef.current++
        setDusts((prev) => pushCappedPool(prev, createDustPlume(capital.pos.x, capital.pos.y + 1.5, id, Date.now()), 4))
      }
    }
    if (ok) {
      const dest = worldNodeById(payload.nodeId)
      showNotice(`大軍已自墨城拔營，開赴${dest?.name ?? "目標據點"}`)
    }
    return ok
  }

  const handleRecallWithNotice = (orderId: string) => {
    onRecall(orderId)
    showNotice("已鳴金召回，兵將全數歸營")
  }

  const activeModalNode = orderModalNodeId ? worldNodeById(orderModalNodeId) : null

  return (
    <div className="wm-overlay" data-ui-id="world_scroll_map" role="region" aria-label="山河卷天下地圖">
      <header className="wm-topbar">
        <div className="wm-topbar-left">
          <div className="wm-title-badge">
            <span className="wm-title-seal" aria-hidden="true">圖</span>
            <span>山河卷</span>
          </div>
          <button
            type="button"
            className="wm-btn"
            data-ui-id="wm_reports_btn"
            onClick={() => setReportsOpen(true)}
          >
            信件／戰報
            {unreadCount > 0 ? <span className="wm-badge-dot">{unreadCount}</span> : null}
          </button>
          <span className="wm-stat-chip" data-ui-id="wm_captured_chip">
            已收服 {capturedCount}／14
          </span>
          <span className="wm-stat-chip" data-ui-id="wm_march_chip">
            在途 {activeOrders.length} 隊
          </span>
        </div>

        <div className="wm-topbar-right">
          {devMode && onDevInstantComplete ? (
            <button
              type="button"
              className="wm-btn wm-btn-crimson"
              data-ui-id="wm_dev_instant_btn"
              disabled={activeOrders.length === 0}
              onClick={() => {
                const count = onDevInstantComplete()
                showNotice(count > 0 ? `除錯：已立即結算 ${count} 筆遠征` : "目前無在途遠征")
              }}
            >
              測試：立即結算
            </button>
          ) : null}
          <button
            type="button"
            className="wm-btn wm-btn-jade"
            data-ui-id="wm_tribute_btn"
            disabled={!hasPendingTribute}
            onClick={() => {
              onCollectTribute()
              showNotice("已收取各處據點歲貢")
            }}
          >
            {formatTributeInline(pendingTribute)}
          </button>
          <button type="button" className="wm-btn" onClick={() => handleZoom(-0.2)} aria-label="縮小地圖">
            －
          </button>
          <button type="button" className="wm-btn" onClick={resetView} aria-label="復位地圖">
            復位
          </button>
          <button type="button" className="wm-btn" onClick={() => handleZoom(0.2)} aria-label="放大地圖">
            ＋
          </button>
          <button type="button" className="wm-btn" data-ui-id="wm_close_btn" onClick={onClose}>
            關閉
          </button>
        </div>
      </header>

      <div
        className={dragging ? "wm-viewport is-dragging" : "wm-viewport"}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div
          ref={canvasRef}
          className="wm-canvas"
          data-ui-id="wm_canvas"
          onClick={handleBlankClick}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          {/* L0 底圖層 */}
          <img
            src={worldScrollBase}
            alt="山河卷天下地圖底圖"
            className="wm-base-img"
            draggable={false}
          />

          {/* L1 行軍路線層（SVG 2720×1530） */}
          <svg
            className="wm-roads-svg"
            viewBox={`0 0 ${WORLD_MAP_VIEWBOX.width} ${WORLD_MAP_VIEWBOX.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <marker id="wm-arrow-march" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="6.5" markerHeight="6.5" orient="auto">
                <path d="M1,1 L11,6 L1,11 L3.5,6 Z" fill="#A6261B" stroke="#F3E7CE" strokeWidth="0.8" />
              </marker>
              <marker id="wm-arrow-return" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="6.5" markerHeight="6.5" orient="auto">
                <path d="M1,1 L11,6 L1,11 L3.5,6 Z" fill="#2E4A36" stroke="#C89B3C" strokeWidth="0.9" />
              </marker>
            </defs>

            {/* 底圖古道淡紋導引 */}
            {WORLD_ROAD_CURVES.map((curve) => {
              const a = worldNodeById(curve.from)
              const b = worldNodeById(curve.to)
              if (!a || !b) return null
              const p0 = pctToViewBox(a.pos)
              const p2 = pctToViewBox(b.pos)
              const c = pctToViewBox(curve.controlPct)
              return (
                <path
                  key={`${curve.from}-${curve.to}`}
                  d={`M ${p0.x.toFixed(1)},${p0.y.toFixed(1)} Q ${c.x.toFixed(1)},${c.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`}
                  fill="none"
                  stroke="#5C4328"
                  strokeWidth="2"
                  strokeDasharray="6 10"
                  strokeOpacity="0.24"
                />
              )
            })}

            {/* 在途朱紅虛線行軍箭頭／返程墨綠金線 */}
            {activeOrders.map((order) => {
              const isReturning = order.status === "returning"
              const d = isReturning
                ? buildMarchPathD(order.nodeId, order.originNodeId, 48, 22)
                : buildMarchPathD(order.originNodeId, order.nodeId, 36, 28)
              if (!d) return null
              return (
                <g key={order.id} data-ui-id={`wm_route_${order.id}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={isReturning ? "#E5D2B0" : "#5C4328"}
                    strokeWidth="7"
                    strokeOpacity="0.45"
                    strokeLinecap="round"
                  />
                  <path
                    ref={(el) => {
                      pathRefs.current[order.id] = el
                    }}
                    d={d}
                    fill="none"
                    stroke={isReturning ? "#2E4A36" : "#A6261B"}
                    strokeWidth="4.2"
                    strokeDasharray="14 9"
                    strokeLinecap="round"
                    markerEnd={isReturning ? "url(#wm-arrow-return)" : "url(#wm-arrow-march)"}
                    className={isReturning ? "wm-march-line is-returning" : "wm-march-line"}
                  />
                </g>
              )
            })}
          </svg>

          {/* L2 據點點擊熱區層 */}
          <div className="wm-hotspot-layer">
            {WORLD_NODES.map((node) => {
              const radiusW = node.kind === "capital" ? 13 : 8.4
              const radiusH = node.kind === "capital" ? 16 : 11
              return (
                <button
                  key={node.id}
                  type="button"
                  aria-label={node.name}
                  data-node-id={node.id}
                  data-ui-id={`wm_hotspot_${node.id}`}
                  className="wm-hotspot"
                  style={{
                    left: `${node.pos.x}%`,
                    top: `${node.pos.y}%`,
                    width: `${radiusW}%`,
                    height: `${radiusH}%`,
                  }}
                  onMouseEnter={() => setHoverNodeId(node.id)}
                  onMouseLeave={() => setHoverNodeId((cur) => (cur === node.id ? null : cur))}
                  onClick={(event) => {
                    event.stopPropagation()
                    handleNodeSelect(node)
                  }}
                />
              )
            })}
          </div>

          {/* L3 城旗與陣營標記層 */}
          <div className="wm-flags-layer">
            {WORLD_NODES.map((node) => {
              const faction = worldState.factions[node.id] ?? node.initialFaction
              const isCapital = node.kind === "capital"
              const isCapturing = capturingNodeSet.has(node.id)
              const isTapped = tappedNodeId === node.id
              const cls = [
                "wm-flag-anchor",
                isCapital ? "is-capital" : "",
                faction === "neutral" && !isCapital ? "is-neutral" : "",
                isCapturing ? "is-capturing" : "",
                isTapped ? "is-tapped" : "",
              ]
                .filter(Boolean)
                .join(" ")
              return (
                <div
                  key={node.id}
                  className={cls}
                  data-ui-id={`wm_flag_${node.id}`}
                  data-faction={faction}
                  style={{
                    left: `${node.flagAnchor.x}%`,
                    top: `${node.flagAnchor.y}%`,
                  }}
                >
                  {isCapturing ? <div className="wm-smoke-puff" aria-hidden="true" /> : null}
                  <FlagGlyph faction={faction} isCapital={isCapital} />
                </div>
              )
            })}
          </div>

          {/* L4 動態行軍軍隊層 */}
          <div className="wm-army-layer">
            {displayedTokens.map(({ order, xPct, yPct, headingLeft }) => {
              const remain = order.arriveAt - now
              const isReturning = order.status === "returning"
              return (
                <button
                  key={order.id}
                  type="button"
                  className="wm-army-token"
                  data-ui-id={`wm_token_${order.id}`}
                  style={{ left: `${xPct}%`, top: `${yPct}%` }}
                  aria-label={`${order.generalName}行軍隊伍`}
                  onClick={(event) => {
                    event.stopPropagation()
                    setSelectedNodeId(order.nodeId)
                    setOrderModalNodeId(order.nodeId)
                  }}
                >
                  <span className="wm-army-countdown">
                    {isReturning ? "返 " : ""}
                    {formatCountdownMMSS(remain)}
                  </span>
                  <svg
                    className={headingLeft ? "wm-army-sprite is-left" : "wm-army-sprite"}
                    viewBox="0 0 38 24"
                    aria-hidden="true"
                  >
                    <ellipse cx="19" cy="20" rx="14" ry="3" fill="#b89862" fillOpacity="0.45" />
                    <line x1="16" y1="2" x2="16" y2="18" stroke="#3b2b1a" strokeWidth="1.6" />
                    <path
                      d="M17 3 L29 6.5 L17 10 Z"
                      fill={isReturning ? "#2E4A36" : "#A6261B"}
                      stroke="#D9B362"
                      strokeWidth="0.9"
                    />
                    <circle cx="11" cy="14" r="3" fill="#2a1d12" />
                    <rect x="8.5" y="16" width="5" height="4.5" rx="1" fill="#4f3720" />
                    <circle cx="24" cy="14.5" r="2.6" fill="#2a1d12" />
                    <rect x="21.5" y="16.5" width="5" height="4" rx="1" fill="#5c4328" />
                  </svg>
                </button>
              )
            })}
          </div>

          {/* L5 戰爭迷霧層 */}
          <svg
            className="wm-fog-layer"
            viewBox={`0 0 ${WORLD_MAP_VIEWBOX.width} ${WORLD_MAP_VIEWBOX.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="wm-fog-grad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#cfc1a5" stopOpacity="0.9" />
                <stop offset="55%" stopColor="#c4b393" stopOpacity="0.62" />
                <stop offset="100%" stopColor="#b8a584" stopOpacity="0" />
              </radialGradient>
            </defs>
            {WORLD_NODES.map((node) => {
              const shrouded = Boolean(worldState.fog[node.id])
              const dissolving = capturingNodeSet.has(node.id)
              if (!shrouded && !dissolving) return null
              const pt = pctToViewBox(node.pos)
              return (
                <ellipse
                  key={node.id}
                  data-fog-node={node.id}
                  className={dissolving ? "wm-fog-patch is-dissolving" : "wm-fog-patch"}
                  cx={pt.x}
                  cy={pt.y}
                  rx="240"
                  ry="160"
                  fill="url(#wm-fog-grad)"
                />
              )
            })}
          </svg>

          {/* L6 點擊特效層（pointer-events: none） */}
          <div className="wm-vfx-layer" aria-hidden="true">
            {selectedNodeId ? (() => {
              const node = worldNodeById(selectedNodeId)
              if (!node) return null
              return (
                <div
                  className="wm-selected-compass"
                  style={{ left: `${node.pos.x}%`, top: `${node.pos.y}%` }}
                />
              )
            })() : null}

            {worldState.emergency ? (() => {
              const node = worldNodeById(worldState.emergency.nodeId)
              if (!node) return null
              return (
                <div
                  className="wm-emergency-beacon"
                  style={{ left: `${node.pos.x}%`, top: `${node.pos.y}%` }}
                />
              )
            })() : null}

            {ripples.map((ripple) => (
              <div
                key={ripple.id}
                className="wm-ink-ripple"
                style={{ left: `${ripple.xPct}%`, top: `${ripple.yPct}%` }}
              >
                <div className="wm-ink-ring-outer" />
                <div className="wm-ink-ring-inner" />
                {INK_DROPLET_ANGLES.map((angle, idx) => (
                  <div
                    key={idx}
                    className="wm-ink-droplet"
                    style={{
                      "--dx": `${Math.cos(angle) * (18 + (idx % 2) * 8)}px`,
                      "--dy": `${Math.sin(angle) * (18 + (idx % 2) * 8)}px`,
                    } as CSSProperties}
                  />
                ))}
              </div>
            ))}

            {bursts.map((burst) => (
              <div
                key={burst.id}
                className="wm-node-burst"
                style={{
                  left: `${burst.xPct}%`,
                  top: `${burst.yPct}%`,
                  "--wm-burst-color": factionBurstColor(burst.faction, burst.isEmergency),
                } as CSSProperties}
              >
                <div className="wm-burst-seal" />
                <div className="wm-burst-ring-gold" />
                <div className="wm-burst-ring-faction" />
                {DUST_ANGLES.map((angle, idx) => (
                  <div
                    key={idx}
                    className="wm-burst-dust"
                    style={{
                      "--dx": `${Math.cos(angle) * (24 + (idx % 3) * 8)}px`,
                      "--dy": `${Math.sin(angle) * (24 + (idx % 3) * 8)}px`,
                    } as React.CSSProperties}
                  />
                ))}
              </div>
            ))}

            {dusts.map((dust) => (
              <div
                key={dust.id}
                className="wm-march-dust"
                style={{ left: `${dust.xPct}%`, top: `${dust.yPct}%` }}
              />
            ))}
          </div>

          {/* L7 城池名牌與急報浮標層 */}
          <div className="wm-plaques-layer">
            {WORLD_NODES.map((node) => {
              const faction = worldState.factions[node.id] ?? node.initialFaction
              const isCapital = node.kind === "capital"
              const isSelected = selectedNodeId === node.id
              const isHovered = hoverNodeId === node.id
              const isEmergency = worldState.emergency?.nodeId === node.id
              const samplePower = roster.generals[0]
                ? calcArmyPower(roster.generals[0], roster.troops, config)
                : 0
              const forecast = battleForecast(samplePower, node.enemyPower)
              const tributeSum = Object.values(node.tributePerHour).reduce((s, v) => s + (v ?? 0), 0)

              const cls = [
                "wm-plaque",
                isCapital ? "is-capital" : "",
                isSelected ? "is-selected" : "",
                isEmergency ? "is-emergency" : "",
              ]
                .filter(Boolean)
                .join(" ")

              return (
                <button
                  key={node.id}
                  type="button"
                  data-ui-id={`wm_plaque_${node.id}`}
                  className={cls}
                  style={{
                    left: `${node.nameplatePos.x}%`,
                    top: `${node.nameplatePos.y}%`,
                  }}
                  onMouseEnter={() => setHoverNodeId(node.id)}
                  onMouseLeave={() => setHoverNodeId((cur) => (cur === node.id ? null : cur))}
                  onClick={(event) => {
                    event.stopPropagation()
                    handleNodeSelect(node)
                  }}
                >
                  {isCapital ? (
                    <span className="wm-capital-seal" aria-hidden="true">墨</span>
                  ) : (
                    <span className={`wm-plaque-dot is-${faction}`} aria-hidden="true" />
                  )}
                  <span>{node.name}</span>
                  {isEmergency ? <span className="wm-urgent-seal">急</span> : null}
                  {(isHovered || isSelected) && !isCapital ? (
                    <span
                      className={`wm-plaque-sub ${
                        faction === "ally" ? "is-favored" : `is-${forecast.tier}`
                      }`}
                    >
                      {faction === "ally"
                        ? `每時進貢 +${tributeSum}`
                        : `戰力 ${node.enemyPower} · ${forecast.label}`}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {activeModalNode ? (
        <NodeOrderModal
          node={activeModalNode}
          worldState={worldState}
          roster={roster}
          config={config}
          marchFactor={marchFactor}
          prestige={prestige}
          progression={progression}
          now={now}
          emergency={worldState.emergency}
          onDispatch={handleDispatchFromModal}
          onRecall={handleRecallWithNotice}
          onClose={() => setOrderModalNodeId(null)}
        />
      ) : null}

      {reportsOpen ? (
        <WorldReportsModal
          reports={reports}
          onClaimOne={onClaimReport}
          onClaimAll={onClaimAllReports}
          onClose={() => setReportsOpen(false)}
        />
      ) : null}

      {toast ? <div className="wm-toast">{toast}</div> : null}
    </div>
  )
}
