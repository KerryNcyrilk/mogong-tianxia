import { Application, Assets, Container, Graphics, Sprite, Text, Texture, TilingSprite } from "pixi.js"
import { addTickerSafe, removeTickerSafe } from "./battle/tickerGuard.ts"
import { useEffect, useRef, useState } from "react"
import { allArtSlots, allySprites, artManifest, artTheme, boardTile, chromeSprites, combatSpriteSlots, fieldSprites, foeSprites, overlaySprites, type FieldId } from "../art/manifest.ts"
import { isAlive } from "../combat/battle.ts"
import { GRID_COLS, GRID_ROWS, cellKey } from "../combat/grid.ts"
import { TERRAIN, type TerrainCell } from "../config/stageModifiers.ts"
import type { Squad } from "../combat/types.ts"
import { formatDamage } from "../sandbox/format.ts"
import {
  VFX_HEX,
  VFX_TIMING,
  easeOutCubic,
  flashAlpha,
  floatAlpha,
  floatY,
  hitStopActive,
  isVfxAlive,
  knockOffset,
  popScale,
  shakeOffset,
  squashScale,
  trailAlpha,
  type VfxEvent,
} from "./battle/vfx.ts"

const EMPTY_VFX: readonly VfxEvent[] = []

const RANGE_LAYER_LABEL = "battle_range_layer"
const CELL = 64
const PAD = 36
const WIDTH = PAD * 2 + CELL * GRID_COLS
const HEIGHT = PAD * 2 + CELL * GRID_ROWS

interface BattleCanvasProps {
  squads: readonly Squad[]
  highlightId: string | null
  /** B2 手動模式：格點擊。無此 prop 時畫布只讀。 */
  onCellClick?: (cell: { x: number; y: number }) => void
  moveCells?: ReadonlySet<string>
  attackCells?: ReadonlySet<string>
  /** WP-26A2：hover 可達格時的最短路徑預覽（含起終點），null 即唔畫。 */
  previewPath?: readonly { x: number; y: number }[] | null
  /** WP-26A2：滑入／離開格，父層據此更新路徑預覽。 */
  onCellHover?: (cell: { x: number; y: number } | null) => void
  /** WP-26A2：按了「攻擊」鈕，射程內敵格要強力高亮。 */
  attackHint?: boolean
  /** WP-22：戰場地貌（三關各一），缺省野村。 */
  field?: FieldId
  /** WP-22：本回合剛出手的部隊 id，該部隊換攻擊姿態。 */
  acting?: ReadonlySet<string>
  /** WP-26B：戰鬥視覺事件（受擊震動／傷害飄字／暴擊閃光），由 BattleView 產生。 */
  vfx?: readonly VfxEvent[]
  /** WP-40：本關特色地形格（高地／箭樓／拒馬／河道／密林／火油陣）。 */
  terrain?: readonly TerrainCell[]
}

export function BattleCanvas({
  squads,
  highlightId,
  onCellClick,
  moveCells,
  attackCells,
  previewPath,
  onCellHover,
  attackHint = false,
  field = "yecun",
  acting,
  vfx,
  terrain,
}: BattleCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<Application | null>(null)
  /**
   * P0-TICKER-NULL：PixiJS 的 `app.destroy()` 會把 `app.ticker` 直接設成 `null`。
   * 結算切換時兩個 effect 的 cleanup 順序係「先 destroy、後 ticker.remove」，
   * 後者對 `null` 取 `.remove` 就拋 `TypeError: can't access property "remove", e.ticker is null`。
   * 用旗標記低「已 destroy」，ticker 側一律先查再動，杜絕同類連鎖。
   */
  const destroyedRef = useRef(false)
  const texturesRef = useRef<Map<string, Texture>>(new Map())
  // WP-26B：每個部隊一個圖層容器，震動只位移該層，不動選格／地貌。
  const layersRef = useRef<Map<string, Container>>(new Map())
  const vfxRef = useRef<readonly VfxEvent[]>([])
  const fxLayerRef = useRef<Container | null>(null)
  const fxNodesRef = useRef<Map<number, Text>>(new Map())
  const flashRef = useRef<Graphics | null>(null)
  vfxRef.current = vfx ?? EMPTY_VFX
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let initialized = false
    destroyedRef.current = false
    const app = new Application()
    const release = () => {
      if (!initialized) return
      initialized = false
      // P0-TICKER-NULL：先立旗標，令所有 ticker 相關 cleanup 知難而退，再 destroy。
      destroyedRef.current = true
      try {
        app.destroy(true)
      } catch {
        // Strict Mode can unmount while the renderer is still coming up.
      }
    }
    void app
      .init({
        width: WIDTH,
        height: HEIGHT,
        background: Number.parseInt(artTheme.paper.slice(1), 16),
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
      })
      .then(async () => {
        const loaded = new Map<string, Texture>()
        await Promise.all(
          [...allArtSlots(), ...combatSpriteSlots(field), boardTile, ...Object.values(overlaySprites), ...Object.values(chromeSprites)]
            .map(async (entry) => {
            try {
              loaded.set(entry.key, await Assets.load<Texture>(entry.src))
            } catch {
              // Paint falls back to the slot key, so a missing file stays obvious.
            }
          }),
        )
        if (cancelled) {
          initialized = true
          release()
          return
        }
        texturesRef.current = loaded
        initialized = true
        app.canvas.style.width = "100%"
        app.canvas.style.height = "auto"
        app.canvas.style.display = "block"
        app.canvas.style.cursor = "default"
        host.appendChild(app.canvas)
        appRef.current = app
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      appRef.current = null
      release()
      host.replaceChildren()
    }
  }, [field])

  useEffect(() => {
    if (!ready) return
    const app = appRef.current
    if (!app) return
    layersRef.current = paint(app, texturesRef.current, squads, highlightId, moveCells, attackCells, field, acting, terrain)
  }, [ready, squads, highlightId, moveCells, attackCells, field, acting, terrain])

  /**
   * WP-26B ticker：每幀只做「震動位移 → 閃光圓環 → 飄字節點」三件事。
   * 圖層會因 paint 重畫被 stage.removeChildren 拆掉，故每次檢查 parent 並重建。
   */
  useEffect(() => {
    if (!ready) return
    const app = appRef.current
    if (!app) return

    const tick = () => {
      // P0-TICKER-NULL：destroy 之後 ticker 可能仲有一格殘留回呼，一律即刻收手。
      if (destroyedRef.current || !appRef.current) return
      const now = performance.now()
      const events = vfxRef.current

      // WP-26B-GAME-FEEL 1：命中頓幀——45ms／暴擊 85ms 全畫面凝住，打擊「有重量」。
      if (hitStopActive(events, now)) return

      // WP-26B-GAME-FEEL 2／3／4：受擊微震＋擊退＋壓扁，同一部隊多事件疊加。
      const units = squadsRef.current
      for (const [id, layer] of layersRef.current) {
        let dx = 0
        let dy = 0
        let sx = 1
        let sy = 1
        for (const event of events) {
          if (event.unitId !== id) continue
          const shake = shakeOffset(event, now)
          dx += shake.x
          dy += shake.y
          const knock = knockOffset(event, now)
          dx += knock.x
          dy += knock.y
          const squash = squashScale(event, now)
          sx *= squash.x
          sy *= squash.y
        }
        const base = units.find((unit) => unit.id === id)
        const pivotX = base ? PAD + base.x * CELL + CELL / 2 : 0
        const pivotY = base ? PAD + (base.y + 1) * CELL + 4 : 0
        // 以單位腳底為支點縮放，避免壓扁時整支向棋盤左上飛。
        // 出擊（acting）拉長、受擊壓扁，兩者相乘。
        if (actingRef.current?.has(id)) {
          sx *= 0.96
          sy *= 1.06
        }
        layer.position.set(dx + pivotX * (1 - sx), dy + pivotY * (1 - sy))
        layer.scale.set(sx, sy)
      }

      // HOTFIX-RANGE-CLEAR：範圍層呼吸，令「邊行得、邊打得到」一眼分得出。
      const rangeLayer = app.stage.children.find((child) => child.label === RANGE_LAYER_LABEL)
      if (rangeLayer) rangeLayer.alpha = 0.66 + 0.34 * (0.5 + 0.5 * Math.sin(now / 340))

      // 2) 特效圖層（閃光底層 + 飄字）掛在 stage 最上，重畫後自動重建。
      let fx = fxLayerRef.current
      if (!fx || fx.destroyed || !fx.parent) {
        if (fx && !fx.destroyed) fx.destroy({ children: true })
        fxNodesRef.current.clear()
        fx = new Container()
        app.stage.addChild(fx)
        const canvasFlash = new Graphics()
        fx.addChild(canvasFlash)
        flashRef.current = canvasFlash
        fxLayerRef.current = fx
      }
      const flash = flashRef.current
      if (flash) flash.clear()

      // 2b) 移動軌跡（P0 追加）：由起點畫曼哈頓折線到終點，650ms 淡出，
      //     令「棋子由邊行去邊」一眼睇得出（手動與託管共用同一條出路）。
      if (flash) {
        for (const event of events) {
          if (event.kind !== "move" || !event.from) continue
          const alpha = trailAlpha(event, now)
          if (alpha <= 0) continue
          const sx = PAD + event.from.x * CELL + CELL / 2
          const sy = PAD + (event.from.y + 1) * CELL - CELL * 0.32
          const ex = PAD + event.cell.x * CELL + CELL / 2
          const ey = PAD + (event.cell.y + 1) * CELL - CELL * 0.32
          flash.moveTo(sx, sy).lineTo(ex, sy).lineTo(ex, ey).stroke({ width: 2.5, color: 0xe8dcc0, alpha })
          flash.circle(sx, sy, CELL * 0.15).fill({ color: 0xe8dcc0, alpha: alpha * 0.8 })
          flash.circle(ex, ey, CELL * 0.34).stroke({ width: 2, color: 0xc9a227, alpha })
          flash.circle(ex, ey, CELL * 0.9).stroke({ width: 1, color: 0xc9a227, alpha: alpha * 0.45 })
        }
      }

      // WP-26B-GAME-FEEL 6：火花粒子——命中／暴擊向外散射 8 粒，300ms 淡出。
      for (const event of events) {
        if (event.kind !== "hit" && event.kind !== "crit" && event.kind !== "skill") continue
        const t = (now - event.bornMs) / VFX_TIMING.sparkMs
        if (t < 0 || t >= 1 || !flash) continue
        const px = PAD + event.cell.x * CELL + CELL / 2
        const py = PAD + (event.cell.y + 1) * CELL - CELL * 0.45
        const radius = 4 + easeOutCubic(t) * 26
        const alpha = 0.9 * (1 - t)
        const hot = event.kind === "crit" ? 0xffd77a : 0xf6efe2
        for (let i = 0; i < VFX_TIMING.sparkCount; i += 1) {
          const angle = (Math.PI * 2 * i) / VFX_TIMING.sparkCount + (event.id % 3) * 0.3
          flash.circle(px + Math.cos(angle) * radius, py + Math.sin(angle) * radius, 2.4).fill({ color: hot, alpha })
        }
      }

      // 3) 暴擊／技能命中：目標腳前亮閃 150ms。
      for (const event of events) {
        const alpha = flashAlpha(event, now)
        if (alpha <= 0 || !flash) continue
        const px = PAD + event.cell.x * CELL + CELL / 2
        const feet = PAD + (event.cell.y + 1) * CELL
        flash.circle(px, feet - CELL * 0.62, CELL * 0.5).fill({ color: 0xf6efe2, alpha: alpha * 0.55 })
      }

      // 4) 飄字：建立一次、逐幀更新位置／縮放／透明度，結束即 destroy。
      const live = new Set<number>()
      for (const event of events) {
        if (!isVfxAlive(event, now)) continue
        live.add(event.id)
        let node = fxNodesRef.current.get(event.id)
        if (!node) {
          const crit = event.kind === "crit"
          node = new Text({
            text: event.text,
            style: {
              fill: VFX_HEX[event.color],
              fontSize: crit ? 16 : 13,
              fontWeight: crit ? "700" : "500",
              fontFamily: "WenQuanYi Micro Hei, sans-serif",
              stroke: { color: 0x1b1712, width: 3 },
            },
          })
          node.anchor.set(0.5, 1)
          fx.addChild(node)
          fxNodesRef.current.set(event.id, node)
        }
        const px = PAD + event.cell.x * CELL + CELL / 2
        const baseY = PAD + event.cell.y * CELL + 8
        node.position.set(px, baseY + floatY(event, now))
        node.scale.set(popScale(event, now))
        node.alpha = floatAlpha(event, now)
      }
      for (const [id, node] of fxNodesRef.current) {
        if (live.has(id)) continue
        node.destroy()
        fxNodesRef.current.delete(id)
      }
    }

    // P0-TICKER-NULL：add 亦要防 ticker 已被 destroy 清空（Strict Mode 重掛競態）。
    if (!addTickerSafe(app.ticker, tick)) return
    return () => {
      // P0-TICKER-NULL：卸載順序係「init cleanup 先 destroy、本 cleanup 後執行」，
      // 此時 app.ticker 已係 null，故先查旗標、再 try 兜底，絕不讓 TypeError 冒出去。
      if (destroyedRef.current) return
      removeTickerSafe(app.ticker, tick)
    }
  }, [ready, field])

  /**
   * HOTFIX-MANUAL-CLICK：原本在 canvas 上以 getBoundingClientRect 反算格，
   * 但整塊棋盤被 Board3D 的 perspective/rotateX 斜放，包圍盒與實際格位對不上，
   * 點擊會落錯格（玩家體感＝「點極都唔郁」）。改為在畫布上鋪一層 12×8 的
   * HTML 格層，命中交給瀏覽器處理 transform，逐格準確。
   */
  const squadsRef = useRef(squads)
  squadsRef.current = squads
  const actingRef = useRef(acting)
  actingRef.current = acting

  const overlay = ready && onCellClick ? (
    <div
      data-ui-id="battle_cell_layer"
      style={{
        position: "absolute",
        left: `${(PAD / WIDTH) * 100}%`,
        right: `${(PAD / WIDTH) * 100}%`,
        top: `${(PAD / HEIGHT) * 100}%`,
        bottom: `${(PAD / HEIGHT) * 100}%`,
        display: "grid",
        gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)`,
        gridTemplateRows: `repeat(${GRID_ROWS}, 1fr)`,
      }}
    >
      {Array.from({ length: GRID_ROWS }, (_, y) =>
        Array.from({ length: GRID_COLS }, (_, x) => (
          <button
            key={`${x},${y}`}
            type="button"
            data-ui-id={`battle_cell_${x}_${y}`}
            aria-label={`第 ${y + 1} 行第 ${x + 1} 列`}
            onPointerDown={() => onCellClick({ x, y })}
            onPointerEnter={() => onCellHover?.({ x, y })}
            onPointerLeave={() => onCellHover?.(null)}
            className={
              attackHint && attackCells?.has(cellKey(x, y))
                ? "battle-cell-attack border-[#A5342A] bg-[#A5342A]/30"
                : "hover:border-[#C8A96B] hover:bg-[#C8A96B]/25"
            }
            style={{
              padding: 0,
              border: "1px solid transparent",
              background: attackHint && attackCells?.has(cellKey(x, y)) ? "rgba(165,52,42,0.30)" : "transparent",
              cursor: "crosshair",
              borderRadius: 0,
            }}
          />
        )),
      )}
      {previewPath && previewPath.length > 1 ? (
        <svg
          data-ui-id="battle_path_preview"
          viewBox={`0 0 ${GRID_COLS} ${GRID_ROWS}`}
          preserveAspectRatio="none"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        >
          <polyline
            points={previewPath.map((cell) => `${cell.x + 0.5},${cell.y + 0.5}`).join(" ")}
            fill="none"
            stroke="#C9A227"
            strokeWidth={2.5}
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
          {(() => {
            const head = previewPath[previewPath.length - 1]
            if (!head) return null
            return <circle cx={head.x + 0.5} cy={head.y + 0.5} r={0.34} fill="none" stroke="#E8DCC0" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          })()}
        </svg>
      ) : null}
    </div>
  ) : null

  return (
    <div
      className="relative w-full overflow-hidden border border-[#3A2A1C] bg-transparent"
      data-art-slot={artManifest.board.ground.key}
    >
      {failed ? (
        <p className="px-4 py-8 text-sm text-[#7c312c]">畫布沒有鋪開。右邊的戰報仍可單步，看出手順序與傷害。</p>
      ) : null}
      <div ref={hostRef} className={failed ? "hidden" : "w-full"} aria-label="戰場棋盤" />
      {overlay}
    </div>
  )
}

function paint(
  app: Application,
  textures: Map<string, Texture>,
  squads: readonly Squad[],
  highlightId: string | null,
  moveCells?: ReadonlySet<string>,
  attackCells?: ReadonlySet<string>,
  field: FieldId = "yecun",
  acting?: ReadonlySet<string>,
  terrainCells?: readonly TerrainCell[],
): Map<string, Container> {
  const stage = app.stage
  const layers = new Map<string, Container>()
  stage.removeChildren()
  const world = new Container()
  stage.addChild(world)

  const fieldSlot = fieldSprites[field]
  const fieldTexture = textures.get(fieldSlot.key)
  if (fieldTexture) {
    const terrain = new Sprite(fieldTexture)
    terrain.x = PAD
    terrain.y = PAD
    terrain.width = CELL * GRID_COLS
    terrain.height = CELL * GRID_ROWS
    world.addChild(terrain)
  }

  const tileTexture = textures.get(boardTile.key)
  if (tileTexture) {
    const tiling = new TilingSprite({ texture: tileTexture, width: CELL * GRID_COLS, height: CELL * GRID_ROWS })
    tiling.x = PAD
    tiling.y = PAD
    world.addChild(tiling)
  }

  const ground = artManifest.board.ground
  const groundTexture = fieldTexture ? undefined : textures.get(ground.key)
  if (groundTexture) {
    const field = new Sprite(groundTexture)
    field.x = PAD
    field.y = PAD
    field.width = CELL * GRID_COLS
    field.height = CELL * GRID_ROWS
    world.addChild(field)
  } else {
    const missing = new Graphics()
    missing.rect(PAD, PAD, CELL * GRID_COLS, CELL * GRID_ROWS).stroke({ width: 2, color: 0x7c312c })
    world.addChild(missing)
    world.addChild(labelAt(PAD + 12, PAD + 28, `缺槽 ${ground.key}`))
  }

  const grid = new Graphics()
  const gridAlpha = tileTexture ? 0.12 : 0.28
  for (let x = 0; x <= GRID_COLS; x += 1) {
    const px = PAD + x * CELL
    grid.moveTo(px, PAD).lineTo(px, PAD + CELL * GRID_ROWS).stroke({ width: 1, color: 0x1b1712, alpha: gridAlpha })
  }
  for (let y = 0; y <= GRID_ROWS; y += 1) {
    const py = PAD + y * CELL
    grid.moveTo(PAD, py).lineTo(PAD + CELL * GRID_COLS, py).stroke({ width: 1, color: 0x1b1712, alpha: gridAlpha })
  }
  world.addChild(grid)

  // WP-40：特色地形格——半透明底＋邊框＋左上角兩字縮寫，一眼識別又不遮部隊。
  if (terrainCells && terrainCells.length > 0) {
    const marks = new Graphics()
    for (const cell of terrainCells) {
      const info = TERRAIN[cell.kind]
      const x0 = PAD + cell.x * CELL
      const y0 = PAD + cell.y * CELL
      marks.fill({ color: info.tint, alpha: 0.3 }).rect(x0 + 2, y0 + 2, CELL - 4, CELL - 4)
      marks.rect(x0 + 2, y0 + 2, CELL - 4, CELL - 4).stroke({ width: 1.5, color: info.tint })
    }
    world.addChild(marks)
    for (const cell of terrainCells) {
      const info = TERRAIN[cell.kind]
      const tag = new Text({
        text: info.short,
        style: { fill: 0x1B1712, fontSize: 12, fontWeight: "700", fontFamily: "WenQuanYi Micro Hei, sans-serif" },
      })
      tag.position.set(PAD + cell.x * CELL + 5, PAD + cell.y * CELL + 3)
      world.addChild(tag)
    }
  }

  // HOTFIX-RANGE-CLEAR：可走範圍原本只鋪一張 0.92 的原地貌 overlay 貼圖，
  // 在深綠地貌上幾乎睇唔出（玩家體感＝「唔知兵可以行去邊」）。
  // 改為貼圖只留 0.40 作底紋，另用實色青綠底＋2.5px 金邊＋格心亮點，逐格畫死，
  // 並由 ticker 統一呼吸（alpha 0.66→1.0），任何地貌都一眼睇得到。
  if (moveCells || attackCells) {
    const layer = new Container()
    layer.label = RANGE_LAYER_LABEL
    const fallback = new Graphics()
    const moveTexture = textures.get(overlaySprites.rangeMove.key)
    for (const key of moveCells ?? []) {
      const [mx, my] = key.split(",").map(Number)
      if (mx == null || my == null) continue
      const x0 = PAD + mx * CELL
      const y0 = PAD + my * CELL
      if (moveTexture) {
        const node = new Sprite(moveTexture)
        node.x = x0
        node.y = y0
        node.width = CELL
        node.height = CELL
        node.alpha = 0.4
        layer.addChild(node)
      }
      fallback.fill({ color: 0x6E8B4F, alpha: 0.34 }).rect(x0 + 2, y0 + 2, CELL - 4, CELL - 4)
      fallback.rect(x0 + 2, y0 + 2, CELL - 4, CELL - 4).stroke({ width: 2.5, color: 0xC9A227 })
      fallback.circle(x0 + CELL / 2, y0 + CELL / 2, 3.2).fill({ color: 0xF2E3B4, alpha: 0.85 })
    }
    const attackTexture = textures.get(overlaySprites.rangeAttack.key)
    for (const key of attackCells ?? []) {
      const [ax, ay] = key.split(",").map(Number)
      if (ax == null || ay == null) continue
      const x0 = PAD + ax * CELL
      const y0 = PAD + ay * CELL
      if (attackTexture) {
        const node = new Sprite(attackTexture)
        node.x = x0
        node.y = y0
        node.width = CELL
        node.height = CELL
        node.alpha = 0.4
        layer.addChild(node)
      }
      fallback.fill({ color: 0xA5342A, alpha: 0.4 }).rect(x0 + 2, y0 + 2, CELL - 4, CELL - 4)
      fallback.rect(x0 + 2, y0 + 2, CELL - 4, CELL - 4).stroke({ width: 2.5, color: 0xE8DCC0 })
    }
    layer.addChildAt(fallback, 0)
    world.addChild(layer)
  }

  for (const squad of [...squads].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (!isAlive(squad)) continue
    const cx = PAD + squad.x * CELL + CELL / 2
    const cy = PAD + squad.y * CELL + CELL / 2
    if (squad.id === highlightId) {
      const ov = squad.side === "attacker" ? overlaySprites.selectAlly : overlaySprites.selectFoe
      const ovTexture = textures.get(ov.key)
      if (ovTexture) {
        const halo = new Sprite(ovTexture)
        halo.x = PAD + squad.x * CELL
        halo.y = PAD + squad.y * CELL
        halo.width = CELL
        halo.height = CELL
        world.addChild(halo)
      } else {
        const mark = new Graphics()
        mark.rect(cx - CELL / 2 + 4, cy - CELL / 2 + 4, CELL - 8, CELL - 8).stroke({ width: 2, color: 0x8a6a32 })
        world.addChild(mark)
      }
    }
    if (squad.general) {
      const auraSlot = artManifest.markers.generalAura
      const auraTexture = textures.get(auraSlot.key)
      if (auraTexture) {
        const aura = new Sprite(auraTexture)
        aura.anchor.set(0.5)
        aura.position.set(cx, cy)
        aura.width = CELL - 4
        aura.height = CELL - 4
        world.addChild(aura)
      } else {
        world.addChild(labelAt(cx - 28, cy - 30, auraSlot.key))
      }
    }
    const body = new Container()
    world.addChild(body)
    layers.set(squad.id, body)
    const unitSlot = artManifest.units[squad.type]
    const pose = acting?.has(squad.id) ? "attack" : "idle"
    const spriteEntry = squad.side === "attacker" ? allySprites[squad.type][pose] : foeSprites[squad.type]
    const spriteTexture = textures.get(spriteEntry.key)
    const feetY = PAD + (squad.y + 1) * CELL + 4
    if (spriteTexture) {
      const fig = new Sprite(spriteTexture)
      fig.anchor.set(0.5, 1)
      const figHeight = CELL * 1.62
      fig.height = figHeight
      fig.width = figHeight * (spriteEntry.width / spriteEntry.height)
      fig.position.set(cx, feetY)
      // 敵方精靈原圖朝右，秦軍在右側要朝左，水平翻轉。
      if (squad.side === "defender") fig.scale.x *= -1
      body.addChild(fig)
    } else {
      const unitTexture = textures.get(unitSlot.key)
      if (unitTexture) {
        const token = new Sprite(unitTexture)
        token.anchor.set(0.5)
        token.position.set(cx, cy - 4)
        token.width = CELL - 16
        token.height = CELL - 16
        body.addChild(token)
      } else {
        body.addChild(labelAt(cx - 36, cy, unitSlot.key))
      }
    }
    const pip = new Graphics()
    const side = squad.side === "attacker" ? artTheme.attacker : artTheme.defender
    pip.circle(cx + 20, feetY - 8, 4).fill(Number.parseInt(side.slice(1), 16))
    body.addChild(pip)

    // WP-26 第 2–3 項：兵力數字 + 精簡血條，固定在格底／精靈腳下外側，不遮雙腳。
    const barY = feetY + 3
    const barW = 40
    const ratio = squad.maxHp > 0 ? Math.max(0, Math.min(1, squad.hp / squad.maxHp)) : 0
    const hpSlot = chromeSprites.hp
    const hpTexture = textures.get(hpSlot.key)
    if (hpTexture) {
      const track = new Sprite(hpTexture)
      track.position.set(cx - barW / 2, barY)
      track.width = barW
      track.height = 6
      body.addChild(track)
    } else {
      const track = new Graphics()
      track.rect(cx - barW / 2, barY, barW, 6).fill({ color: 0x1b1712, alpha: 0.75 })
      body.addChild(track)
    }
    const fill = new Graphics()
    const fillColor = squad.side === "attacker" ? artTheme.hpAttacker : artTheme.hpDefender
    fill.rect(cx - barW / 2, barY, barW * ratio, 6).fill({ color: Number.parseInt(fillColor.slice(1), 16), alpha: 0.92 })
    body.addChild(fill)

    // 兵力數字：高對比（淺字深描邊），置於血條正下方，兩行都不壓腳。
    const count = new Text({
      text: formatDamage(squad.hp),
      style: {
        fill: 0xf6efe2,
        fontSize: 12,
        fontFamily: "WenQuanYi Micro Hei, sans-serif",
        stroke: { color: 0x1b1712, width: 3 },
      },
    })
    count.anchor.set(0.5, 0)
    count.position.set(cx, barY + 7)
    body.addChild(count)
  }

  return layers
}

function labelAt(x: number, y: number, text: string) {
  const node = new Text({
    text,
    style: { fill: 0x7c312c, fontSize: 11, fontFamily: "WenQuanYi Micro Hei, sans-serif" },
  })
  node.position.set(x, y)
  return node
}
