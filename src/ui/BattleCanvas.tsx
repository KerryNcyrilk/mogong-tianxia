import { Application, Assets, Container, Graphics, Rectangle, Sprite, Text, Texture, TilingSprite } from "pixi.js"
import { addTickerSafe, removeTickerSafe } from "./battle/tickerGuard.ts"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import {
  MogongSquadSprite,
  ensureUnitSpriteSet,
  getSpriteRigEnabled,
  getUnitSpriteSet,
  DEFAULT_MOVE_MS,
  stateDurationMs,
  subscribeSpriteRig,
  unitCodeForType,
} from "../combat/spriteRig/index.ts"
import { allArtSlots, allySprites, artManifest, artTheme, boardTile, chromeSprites, combatSpriteSlots, fieldSprites, foeSprites, FORMATION_SLOT, overlaySprites, terrainSprites, type CombatComposition, type FieldId } from "../art/manifest.ts"
import { isAlive } from "../combat/battle.ts"
import { GRID_COLS, GRID_ROWS, cellKey } from "../combat/grid.ts"
import { TERRAIN, type TerrainCell } from "../config/stageModifiers.ts"
import type { BossTelegraph } from "../combat/telegraph.ts"
import { vfxOn } from "../config/vfxFlags.ts"
import { useUiSkinFlags } from "../config/uiSkinFlags.ts"
import {
  AUTHENTIC_BOARD_COLORS,
  BOARD_COL_LABELS,
  BOARD_ROW_LABELS,
  authenticFieldTextureKey,
  authenticStageBackdropSrc,
  isAuthenticBoardSkinActive,
} from "./battle/authenticBoardSkin.ts"
import { ATTACK_TIMING, ATTACK_TOTAL_MS, attackPose, idleBreath } from "../vfx/motion.ts"
import { marchPath, marchPose } from "../vfx/march.ts"
import { footAnchoredPosition } from "../vfx/motion.ts"
import { PROJECTILE_BY_TYPE, arcPoint, arrayPose, cubicPoint, inkDrops, quakeRings, shockRadius, slashCurve } from "../vfx/projectile.ts"
import { TIER_STYLE } from "../vfx/damageTier.ts"
import { decalAlpha, type Decal } from "../vfx/decals.ts"
import { AMBIENT_COUNT, emberAt, smokeAt, terrainFx, warFrameAlpha } from "../vfx/atmosphere.ts"
import { flagAlive, flagPose } from "../vfx/flag.ts"
import type { Squad, UnitType } from "../combat/types.ts"
import "../battlePathWave.css"
import { PATH_WAVE_STYLE, pathEnds, straightPathD } from "./battle/pathWave.ts"
import {
  RANGE_WAVE,
  RANGE_WAVE_COLOR,
  rangeCoreRing,
  rangeDrift,
  rangeLift,
  rangeRing,
  rangeRise,
  rangeWaveCells,
} from "./battle/rangeWave.ts"
import { formatDamage } from "../sandbox/format.ts"
import {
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
const EMPTY_SET: ReadonlySet<string> = new Set<string>()

/**
 * P0-CANVAS-BLANK：開 Pixi 之前先試一次 WebGL。
 * 有上下文就立即以 `loseContext` 釋放，免得白白佔用瀏覽器的 context 名額。
 */
function webglAvailable(): boolean {
  try {
    const probe = document.createElement("canvas")
    const gl = (probe.getContext("webgl2") ?? probe.getContext("webgl")) as WebGLRenderingContext | null
    if (!gl) return false
    gl.getExtension("WEBGL_lose_context")?.loseContext()
    return true
  } catch {
    return false
  }
}

const RANGE_LAYER_LABEL = "battle_range_layer"
const CELL = 64
const PAD = 36
const WIDTH = PAD * 2 + CELL * GRID_COLS
const HEIGHT = PAD * 2 + CELL * GRID_ROWS

/**
 * WP-62A：範圍波紋的觸發狀態。
 * 只在「換到另一支部隊」時重設起波時間，令同一支選中期間重繪不會反覆重播浮起。
 */
const rangeWaveState: { unitId: string | null; startMs: number } = { unitId: null, startMs: 0 }
const rangeWaveTextureCache = new Map<number, Texture>()

interface RangeCellMeta {
  kind: "range-cell"
  distance: number
  phase: number
  /** WP-74d：是否可打格，出場波要比移動格再遲一段 */
  attack?: boolean
  wave?: TilingSprite
  /** 格內出場環（浮起瞬間由格心擴到格緣） */
  ring?: Graphics
  /** 該格原本的 y（逐格出場要疊位移，不能直接覆蓋） */
  baseY?: number
}

/** Pixi v8 的 Container 不再帶 userData，改用 WeakMap 掛回圈資料，隨物件回收自動釋放。 */
const rangeCellMetaOf = new WeakMap<Container, RangeCellMeta>()
const rangeLayerMetaOf = new WeakMap<Container, { startMs: number; coreRing?: Graphics }>()

function clearRangeWaveTextureCache(): void {
  for (const texture of rangeWaveTextureCache.values()) {
    try {
      if (!texture.destroyed) texture.destroy(true)
    } catch {
      /* Renderer 可能已釋放，忽略銷毀錯誤 */
    }
  }
  rangeWaveTextureCache.clear()
}

/** 程序生成一格無縫波紋貼圖（64×64、三條正弦線），按顏色快取，避免每次重繪都新建 GPU 紋理。 */
function rangeWaveTexture(app: Application, color: number): Texture | null {
  const cached = rangeWaveTextureCache.get(color)
  if (cached && !cached.destroyed) return cached
  try {
    const tile = new Graphics()
    for (let row = 0; row < 3; row += 1) {
      const baseY = 14 + row * 18
      for (let x = 0; x <= CELL; x += 2) {
        const y = baseY + Math.sin((x / CELL) * Math.PI * 2 + row * 1.1) * 5
        if (x === 0) tile.moveTo(x, y)
        else tile.lineTo(x, y)
      }
      tile.stroke({ width: 2, color, alpha: 0.95 })
    }
    const texture = app.renderer.generateTexture({
      target: tile,
      frame: new Rectangle(0, 0, CELL, CELL),
      resolution: 2,
    })
    tile.destroy()
    rangeWaveTextureCache.set(color, texture)
    return texture
  } catch {
    // 生成失敗就退回原本的淨色格，不影響玩法（此檔禁 console，故靜默降級）。
    return null
  }
}

interface BattleCanvasProps {
  squads: readonly Squad[]
  highlightId: string | null
  /** B2 手動模式：格點擊。無此 prop 時畫布只讀。 */
  onCellClick?: (cell: { x: number; y: number }) => void
  moveCells?: ReadonlySet<string>
  attackCells?: ReadonlySet<string>
  /** WP-26A2：hover 可達格時的最短路徑預覽（含起終點），null 即唔畫。 */
  previewPath?: readonly { x: number; y: number }[] | null
  /** 路徑所屬兵種：決定波紋的顏色、波幅與流速（缺省按刀兵）。 */
  previewType?: UnitType | null
  /** WP-26A2：滑入／離開格，父層據此更新路徑預覽。 */
  onCellHover?: (cell: { x: number; y: number } | null) => void
  /** WP-26A2：按了「攻擊」鈕，射程內敵格要強力高亮。 */
  attackHint?: boolean
  /** Phase 2：滑過可攻擊敵人時的預估句。 */
  damagePreview?: { x: number; y: number; text: string } | null
  /** Phase 2：敵將下一擊可及的格子。 */
  telegraph?: BossTelegraph | null
  /** WP-22：戰場地貌（三關各一），缺省野村。 */
  field?: FieldId
  /** WP-22：本回合剛出手的部隊 id，該部隊換攻擊姿態。 */
  acting?: ReadonlySet<string>
  /** WP-26B：戰鬥視覺事件（受擊震動／傷害飄字／暴擊閃光），由 BattleView 產生。 */
  vfx?: readonly VfxEvent[]
  /** WP-40：本關特色地形格（高地／箭樓／拒馬／河道／密林／火油陣）。 */
  terrain?: readonly TerrainCell[]
  /** WP-41A：地面痕跡（焦黑／裂紋／插箭），由戰報派生、3 回合漸隱。 */
  decals?: readonly Decal[]
  /** WP-41A：當前回合（痕跡淡出用）。 */
  turn?: number
  /** 北門烽火：箭塔射界右界（`3` 即 `x = 0..3` 共 4 列）。 */
  arrowZoneMaxX?: number
  /** 北門烽火：城門警戒列右界（`1` 即 `x = 0..1`）。 */
  wallBreachMaxX?: number
  /**
   * 載入閘門：所有貼圖載完、畫布真正畫得出來之後才回呼。
   * 出征頁用黑幕／倒數掩住這段，入場即見盤與兵，不會再見到半成品。
   */
  onReady?: () => void
  /** 載圖進度（0–1），供黑幕顯示「兵馬整備 xx%」。 */
  onProgress?: (ratio: number) => void
  /** 畫布起唔到（無 WebGL／GPU 重設）時回報，讓外層收起黑幕並提供重試。 */
  onFail?: (reason: string) => void
}

export function BattleCanvas({
  squads,
  highlightId,
  onCellClick,
  moveCells,
  attackCells,
  previewPath,
  previewType = null,
  onCellHover,
  attackHint = false,
  damagePreview = null,
  telegraph = null,
  field = "yecun",
  acting,
  vfx,
  terrain,
  decals,
  turn = 1,
  arrowZoneMaxX,
  wallBreachMaxX,
  onReady,
  onProgress,
  onFail,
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
  // WP-41A：殘影／腳底影／出手起始時間／陣亡旗。
  const ghostsRef = useRef<Map<string, Sprite[]>>(new Map())
  const shadowsRef = useRef<Map<string, Graphics>>(new Map())
  // WP-44 ①：行軍中的腳底黃土（每幀由 ticker 寫入，flash 層繪出）。
  const marchDustRef = useRef<Map<string, { x: number; y: number; dust: number }>>(new Map())
  const actingStartRef = useRef<Map<string, number>>(new Map())
  const deathsRef = useRef<Map<string, { cell: { x: number; y: number }; bornMs: number; side: string }>>(new Map())
  const prevAliveRef = useRef<Set<string>>(new Set())
  // WP-61A：Sprite Rig 執行期狀態（只在新渲染開啟時使用；關閉時空轉）。
  const rigEnabled = useSyncExternalStore(subscribeSpriteRig, getSpriteRigEnabled)
  const rigMapRef = useRef<Map<string, MogongSquadSprite>>(new Map())
  const rigDeadSpritesRef = useRef<Map<string, MogongSquadSprite>>(new Map())
  const rigSnapshotRef = useRef<Map<string, { x: number; y: number; type: Squad["type"]; side: Squad["side"] }>>(new Map())
  const rigDeadRef = useRef<Map<string, { cell: { x: number; y: number }; type: Squad["type"]; side: Squad["side"]; diedMs: number }>>(new Map())
  const rigActingPrevRef = useRef<Set<string>>(new Set())
  const rigHitSeenRef = useRef<Set<number>>(new Set())
  const rigLastTickRef = useRef(0)
  const rigLoadedRef = useRef(false)
  const [rigEpoch, setRigEpoch] = useState(0)

  // WP-61A：圖集預載。缺檔回 null，繪製端逐兵種降級；首次有圖時重繪一次。
  useEffect(() => {
    if (!rigEnabled) return
    const codes = new Set<string>()
    for (const squad of squads ?? []) if (isAlive(squad)) codes.add(unitCodeForType(squad.type, squad.side))
    if (codes.size === 0) return
    let cancelled = false
    void Promise.all([...codes].map((code) => ensureUnitSpriteSet(code))).then(() => {
      if (cancelled || rigLoadedRef.current) return
      if ([...codes].some((code) => getUnitSpriteSet(code))) {
        rigLoadedRef.current = true
        setRigEpoch((value) => value + 1)
      }
    })
    return () => {
      cancelled = true
    }
  }, [rigEnabled, squads])
  const terrainCellsRef = useRef<readonly TerrainCell[]>([])
  terrainCellsRef.current = terrain ?? []
  vfxRef.current = vfx ?? EMPTY_VFX
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  /**
   * P0-CANVAS-BLANK（Kerry 回報「戰鬥載入唔到」）：WebGL 起不來時原本只剩一句紅字。
   * 依 Kerry 指示「不走後備、等全部組件準備好才入戰鬥」，改為由外層黑幕／倒數
   * 掩住整段整備期，`onReady` 才揭幕；失敗則回報原因並可重試。
   */
  const [failReason, setFailReason] = useState<string>("")
  const [attempt, setAttempt] = useState(0)
  const skinFlags = useUiSkinFlags()
  const authenticSkin = isAuthenticBoardSkinActive()
  void skinFlags
  // WP-62B：入戰只載場上真正出場的兵種（整備期 squads 已定，入場後唔會換兵種）。
  const compositionRef = useRef<CombatComposition>({
    ally: [...new Set(squads.filter((squad) => squad.side === "attacker").map((squad) => squad.type))],
    foe: [...new Set(squads.filter((squad) => squad.side === "defender").map((squad) => squad.type))],
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let initialized = false
    // 前置探測：無 WebGL 就別開 Pixi，免得先白等一輪再彈紅字。
    if (!webglAvailable()) {
      const reason = "瀏覽器未提供 WebGL（可能關閉了硬體加速）"
      setFailReason(reason)
      setFailed(true)
      onFail?.(reason)
      return
    }
    const onContextLost = () => {
      const reason = "WebGL 繪圖內容遺失（GPU 重設或驅動被重置）"
      setFailReason(reason)
      setFailed(true)
      onFail?.(reason)
    }
    destroyedRef.current = false
    const app = new Application()
    const release = () => {
      if (!initialized) return
      initialized = false
      // P0-TICKER-NULL：先立旗標，令所有 ticker 相關 cleanup 知難而退，再 destroy。
      destroyedRef.current = true
      for (const sprite of rigMapRef.current.values()) sprite.destroy()
      rigMapRef.current.clear()
      for (const sprite of rigDeadSpritesRef.current.values()) sprite.destroy()
      rigDeadSpritesRef.current.clear()
      rigSnapshotRef.current.clear()
      rigDeadRef.current.clear()
      fxNodesRef.current.clear()
      fxLayerRef.current = null
      flashRef.current = null
      clearRangeWaveTextureCache()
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
        const entries = [...allArtSlots(), ...combatSpriteSlots(field, compositionRef.current), ...Object.values(terrainSprites), boardTile, ...Object.values(overlaySprites), ...Object.values(chromeSprites)]
        if (authenticSkin) {
          entries.push({
            key: authenticFieldTextureKey(field),
            src: authenticStageBackdropSrc(field),
            width: 1536,
            height: 1024,
            format: "jpg",
            label: field,
          })
        }
        let finished = 0
        onProgress?.(0)
        await Promise.all(
          entries.map(async (entry) => {
            try {
              loaded.set(entry.key, await Assets.load<Texture>(entry.src))
            } catch {
              // Paint falls back to the slot key, so a missing file stays obvious.
            } finally {
              finished += 1
              onProgress?.(entries.length > 0 ? finished / entries.length : 1)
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
        app.canvas.addEventListener("webglcontextlost", onContextLost)
        appRef.current = app
        setReady(true)
        // 等 Pixi 真正畫好第一帧（兩帧）才揭幕，避免黑幕一收仍見空白盤。
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (!cancelled) onReady?.()
          })
        })
      })
      .catch((error: unknown) => {
        // 失敗亦要釋放，否則每入一次戰鬥就浪費一個 WebGL context，越玩越易起唔到。
        clearRangeWaveTextureCache()
        try {
          app.destroy(true)
        } catch {
          // Renderer 未完成初始化，destroy 本身都可能拋。
        }
        if (cancelled) return
        const message = error instanceof Error ? error.message : String(error ?? "")
        const reason = message.slice(0, 120)
        setFailReason(reason)
        setFailed(true)
        onFail?.(reason)
      })
    return () => {
      cancelled = true
      appRef.current = null
      try {
        app.canvas?.removeEventListener("webglcontextlost", onContextLost)
      } catch {
        // 畫布未建立時無 listener 可移除。
      }
      release()
      host.replaceChildren()
    }
  }, [field, attempt, authenticSkin])

  useEffect(() => {
    if (!ready) return
    const app = appRef.current
    if (!app) return
    const now = performance.now()
    const aliveNow = (squads ?? []).filter((squad) => isAlive(squad))
    const aliveIds = new Set(aliveNow.map((squad) => squad.id))
    if (rigEnabled) {
      // 由上一幀快照找出剛陣亡者，保留位置與兵種以播放 die。
      for (const [id, info] of rigSnapshotRef.current) {
        if (aliveIds.has(id)) continue
        rigDeadRef.current.set(id, { cell: { x: info.x, y: info.y }, type: info.type, side: info.side, diedMs: now })
      }
      const dieLife = stateDurationMs("die") + 420
      for (const [id, entry] of [...rigDeadRef.current]) {
        if (aliveIds.has(id) || now - entry.diedMs > dieLife) rigDeadRef.current.delete(id)
      }
      rigSnapshotRef.current = new Map(aliveNow.map((squad) => [squad.id, { x: squad.x, y: squad.y, type: squad.type, side: squad.side }]))
    } else {
      rigDeadRef.current.clear()
      rigSnapshotRef.current.clear()
    }
    ghostsRef.current.clear()
    shadowsRef.current.clear()
    layersRef.current = paint(
      app,
      texturesRef.current,
      squads,
      highlightId,
      moveCells,
      attackCells,
      field,
      acting,
      terrain,
      decals,
      turn,
      ghostsRef.current,
      shadowsRef.current,
      arrowZoneMaxX,
      wallBreachMaxX,
      {
        enabled: rigEnabled,
        registry: rigMapRef.current,
        deadSprites: rigDeadSpritesRef.current,
        dead: [...rigDeadRef.current.entries()].map(([id, entry]) => ({ id, ...entry })),
        nowMs: now,
      },
      authenticSkin,
    )
  }, [ready, squads, highlightId, moveCells, attackCells, field, acting, terrain, decals, turn, arrowZoneMaxX, wallBreachMaxX, rigEnabled, rigEpoch, authenticSkin])

  // WP-41A：記低邊支部隊幾時陣亡，旗幟倒下＋化煙用（純視覺，唔影響戰報）。
  useEffect(() => {
    const alive = new Set((squads ?? []).filter((squad) => isAlive(squad)).map((squad) => squad.id))
    const previous = prevAliveRef.current
    if (previous.size > 0) {
      for (const id of previous) {
        if (alive.has(id)) continue
        const gone = (squads ?? []).find((squad) => squad.id === id)
        if (!gone) continue
        deathsRef.current.set(id, { cell: { x: gone.x, y: gone.y }, bornMs: performance.now(), side: gone.side })
      }
    }
    prevAliveRef.current = alive
  }, [squads])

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

      // WP-61A：序列幀動畫推進（與舊渲染的震動／殘影完全獨立，關閉時整段跳過）。
      if (getSpriteRigEnabled()) {
        const dt = rigLastTickRef.current > 0 ? Math.min(120, now - rigLastTickRef.current) : 16
        rigLastTickRef.current = now
        const liveIds = new Set(events.map((event) => event.id))
        const freshHits = new Set<string>()
        for (const event of events) {
          if (rigHitSeenRef.current.has(event.id)) continue
          rigHitSeenRef.current.add(event.id)
          if (event.kind === "hit" || event.kind === "crit" || event.kind === "skill") freshHits.add(event.unitId)
        }
        for (const id of [...rigHitSeenRef.current]) if (!liveIds.has(id)) rigHitSeenRef.current.delete(id)
        const actingNow = actingRef.current ?? EMPTY_SET
        const prevActing = rigActingPrevRef.current
        for (const [id, sprite] of rigMapRef.current) {
          const unit = squadsRef.current.find((item) => item.id === id)
          const moving = unit
            ? events.some(
                (event) =>
                  event.kind === "move" &&
                  !!event.from &&
                  event.cell.x === unit.x &&
                  event.cell.y === unit.y,
              )
            : false
          if (sprite.state === "die") {
            sprite.update(dt)
            continue
          }
          if (actingNow.has(id)) {
            if (!prevActing.has(id)) sprite.play("attack", { restart: true })
          } else if (freshHits.has(id)) {
            sprite.play("hit", { restart: true })
          } else if (moving) {
            sprite.play("move", { moveMs: DEFAULT_MOVE_MS })
          } else if (sprite.state === "move") {
            sprite.play("idle")
          } else if (sprite.state !== "attack" && sprite.state !== "hit") {
            sprite.play("idle")
          }
          sprite.update(dt)
        }
        for (const sprite of rigDeadSpritesRef.current.values()) sprite.update(dt)
        rigActingPrevRef.current = new Set(actingNow)
      } else if (rigLastTickRef.current !== 0) {
        rigLastTickRef.current = 0
        rigActingPrevRef.current = new Set()
        rigHitSeenRef.current.clear()
      }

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
        // 以單位腳底為支點縮放／旋轉，避免壓扁或前傾時整支向棋盤左上飛。
        let rotation = 0
        if (vfxOn("battleMotionVfx")) {
          const started = actingStartRef.current.get(id)
          const attacking = actingRef.current?.has(id) && started != null && now - started < ATTACK_TOTAL_MS
          if (attacking && started != null) {
            // WP-41A ①：前搖 → 猛撲（殘影）→ 頓幀 → 緩動回位。
            const direction = base?.side === "defender" ? -1 : 1
            const pose = attackPose(now - started, direction)
            dx += pose.advanceX
            rotation = (pose.tiltDeg * Math.PI) / 180
            sx *= pose.scaleX
            sy *= pose.scaleY
            const ghosts = ghostsRef.current.get(id)
            if (ghosts) {
              ghosts.forEach((ghost, index) => {
                const on = pose.ghostCount > index && pose.ghostAlpha > 0
                ghost.visible = on
                if (!on) return
                ghost.alpha = pose.ghostAlpha * (1 - index * 0.3)
                ghost.position.set(pivotX - direction * (index + 1) * 9, pivotY)
              })
            }
            const shadow = shadowsRef.current.get(id)
            if (shadow) shadow.alpha = 0.3
          } else {
            // 待機微呼吸：scaleY 0.985↔1.015。
            sy *= idleBreath(id, now)
            const ghosts = ghostsRef.current.get(id)
            if (ghosts) for (const ghost of ghosts) ghost.visible = false
          }
          // WP-44 ①：真行軍——棋子沿曼哈頓折線逐格插值，跨一格一次踏步彈跳＋落腳黃土。
          const marchEvent = base
            ? events.find(
                (event) => event.kind === "move" && !!event.from && event.cell.x === base.x && event.cell.y === base.y,
              )
            : undefined
          if (marchEvent?.from && base) {
            const plan = marchPath(marchEvent.from, marchEvent.cell)
            const pose = marchPose(plan, now - marchEvent.bornMs, base.type)
            dx += (pose.x - base.x) * CELL
            dy += (pose.y - base.y) * CELL + pose.bounceY
            rotation += (pose.tiltDeg * Math.PI) / 180
            const shadow = shadowsRef.current.get(id)
            if (shadow) shadow.alpha = 0.45 - Math.min(0.18, Math.abs(pose.bounceY) * 0.03)
            if (!pose.done) marchDustRef.current.set(id, { x: pose.x, y: pose.y, dust: pose.dust })
            else marchDustRef.current.delete(id)
          } else {
            const shadow = shadowsRef.current.get(id)
            if (shadow) shadow.alpha = 0.45
            marchDustRef.current.delete(id)
          }
        } else if (actingRef.current?.has(id)) {
          sx *= 0.96
          sy *= 1.06
        }
        layer.pivot.set(pivotX, pivotY)
        const anchored = footAnchoredPosition(pivotX, pivotY, dx, dy)
        layer.position.set(anchored.x, anchored.y)
        layer.scale.set(sx, sy)
        layer.rotation = rotation
      }

      // HOTFIX-RANGE-CLEAR：範圍層呼吸，令「邊行得、邊打得到」一眼分得出。
      // WP-62A：呼吸放輕，主戲交給「換到該兵種時浮起一波」＋之後的緩流。
      // WP-74d：範圍層掛在世界容器內（世界會縮放），必須深搜，否則逐格出場永遠停在 alpha 0。
      const rangeLayer =
        app.stage.getChildByLabel?.(RANGE_LAYER_LABEL, true) ??
        app.stage.children.find((child) => child.label === RANGE_LAYER_LABEL)
      if (rangeLayer) {
        const meta = rangeLayerMetaOf.get(rangeLayer)
        const age = now - (meta?.startMs ?? now)
        // WP-74d：整層只留極輕呼吸，主戲交給「每格自己出場」，唔再同逐格波打架。
        rangeLayer.alpha = 0.93 + 0.03 * (0.5 + 0.5 * Math.sin(now / 470))
        if (meta?.coreRing && !meta.coreRing.destroyed) {
          const core = rangeCoreRing(age)
          meta.coreRing.alpha = 0.55 * (1 - core)
          meta.coreRing.scale.set(0.2 + 0.86 * core)
        }
        for (const child of rangeLayer.children) {
          const cell = rangeCellMetaOf.get(child)
          if (cell?.kind !== "range-cell") continue
          const rise = rangeRise(age, cell.distance, cell.attack)
          const lift = rangeLift(age, cell.distance)
          // 逐格出場：淡入、由 0.86 浮到 1、由下沉 10px 回到原位。
          child.alpha = rise.a
          child.scale.set(rise.s + RANGE_WAVE.liftScale * lift * 0.4)
          child.y = (cell.baseY ?? child.y) + rise.y
          if (cell.ring) {
            const rp = rangeRing(age, cell.distance, cell.attack)
            cell.ring.alpha = 0.62 * (1 - rp)
            cell.ring.scale.set(0.55 + 0.95 * rp)
          }
          if (cell.wave) {
            cell.wave.tilePosition.x = -rangeDrift(now, cell.phase)
            cell.wave.alpha = RANGE_WAVE.driftAlpha + RANGE_WAVE.liftAlpha * lift
            // 浮起時整層波紋微向上抬，配合格子的放大，做出「水面鼓起」的實感。
            cell.wave.y = -4 * lift
          }
        }
      }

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

      // WP-44 ①：行軍落腳黃土——每格落地時在腳下抹一小撮塵，跟住步伐節奏。
      if (flash && vfxOn("battleMotionVfx")) {
        for (const dust of marchDustRef.current.values()) {
          if (dust.dust <= 0.04) continue
          const px = PAD + (dust.x + 0.5) * CELL
          const py = PAD + (dust.y + 1) * CELL - CELL * 0.14
          flash.ellipse(px, py, CELL * 0.3, CELL * 0.11).fill({ color: 0xc8a96b, alpha: 0.16 * dust.dust })
          flash.ellipse(px - CELL * 0.12, py, CELL * 0.17, CELL * 0.07).fill({ color: 0xe8dcc0, alpha: 0.13 * dust.dust })
        }
      }

      // WP-41B ②：沙場氛圍——火星餘燼、烽煙、兩側軍旗、地形聯動、殘血暗紅邊框。
      if (flash && vfxOn("battleCinemaVfx")) {
        const W = 12 * CELL
        const H = 8 * CELL
        for (let index = 0; index < AMBIENT_COUNT.embers; index += 1) {
          const ember = emberAt(index, now, W, H)
          flash.circle(PAD + ember.x, PAD + ember.y, ember.r).fill({ color: 0xd98a3a, alpha: ember.alpha })
        }
        for (let index = 0; index < AMBIENT_COUNT.smoke; index += 1) {
          const puff = smokeAt(index, now, W, H)
          flash.circle(PAD + puff.x, PAD + puff.y, puff.r).fill({ color: 0x6b625a, alpha: puff.alpha })
        }
        // WP-61C：陣地帥旗（左上綠三角、右上黑三角）已按驗收要求移除，
        // 免得與敵我精靈圖集及場地背景混淆；如需還原，恢復原 pole/旗面兩段繪製即可。
        for (const [index, cell] of (terrainCellsRef.current ?? []).entries()) {
          if (cell.kind !== "oil" && cell.kind !== "river" && cell.kind !== "forest") continue
          const fxState = terrainFx(cell.kind, now, index)
          const cx = PAD + cell.x * CELL + CELL / 2
          const cy = PAD + cell.y * CELL + CELL / 2
          if (cell.kind === "oil") {
            for (let tongue = 0; tongue < 3; tongue += 1) {
              const height = fxState.b * (0.6 + tongue * 0.25)
              flash
                .moveTo(cx + (tongue - 1) * 9, cy + CELL * 0.2)
                .lineTo(cx + (tongue - 1) * 9 + Math.sin(now / 130 + tongue) * 3, cy + CELL * 0.2 - height)
                .stroke({ width: 2.4, color: 0xd4581f, alpha: 0.55 * fxState.a })
            }
          } else if (cell.kind === "river") {
            flash.ellipse(cx, cy, CELL * 0.42 * fxState.b, CELL * 0.12 * fxState.b).stroke({ width: 1.4, color: 0xc8e0e8, alpha: fxState.a })
          } else {
            const fall = fxState.b
            flash.circle(cx - CELL * 0.3 + fall * CELL * 0.6, cy - CELL * 0.35 + fall * CELL * 0.5, 2.6).fill({ color: 0x6e8b4f, alpha: 0.6 * (1 - fall) })
          }
        }
        const living = (squadsRef.current ?? []).filter((squad) => isAlive(squad))
        if (living.length > 0) {
          const ratio = living.reduce((sum, squad) => sum + squad.hp / Math.max(1, squad.maxHp), 0) / living.length
          const alpha = warFrameAlpha(ratio, false)
          if (alpha > 0.05) flash.rect(PAD, PAD, W, H).stroke({ width: 12, color: 0xa5342a, alpha })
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

      // WP-41A ②：七兵種專屬彈道／貝茲水墨刀光／衝擊波／八卦金陣／3×3 震波。
      if (flash && vfxOn("battleProjectileVfx")) {
        for (const event of events) {
          if (!event.byType || !event.fromCell) continue
          const style = PROJECTILE_BY_TYPE[event.byType]
          const age = now - event.bornMs
          if (age < 0 || age > style.ms + 160) continue
          const k = Math.min(1, age / style.ms)
          const fx0 = PAD + event.fromCell.x * CELL + CELL / 2
          const fy0 = PAD + (event.fromCell.y + 1) * CELL - CELL * 0.5
          const tx = PAD + event.cell.x * CELL + CELL / 2
          const ty = PAD + (event.cell.y + 1) * CELL - CELL * 0.5
          const fade = 1 - Math.max(0, (age - style.ms) / 160)
          if (style.kind === "arrowRain") {
            // 拋物線火箭雨：尾焰弧線＋插箭殘影。
            for (let step = 0; step <= 10; step += 1) {
              const t0 = (step / 10) * k
              const t1 = Math.min(k, ((step + 1) / 10) * k + 0.001)
              const a = arcPoint({ x: fx0, y: fy0 }, { x: tx, y: ty }, t0, style.arc * CELL)
              const b = arcPoint({ x: fx0, y: fy0 }, { x: tx, y: ty }, t1, style.arc * CELL)
              flash.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 2.4, color: style.accent, alpha: 0.7 * fade })
            }
            const head = arcPoint({ x: fx0, y: fy0 }, { x: tx, y: ty }, k, style.arc * CELL)
            flash.circle(head.x, head.y, 3.2).fill({ color: style.color, alpha: fade })
            if (k >= 1) {
              flash.moveTo(tx - 6, ty + 8).lineTo(tx, ty - 6).stroke({ width: 2, color: style.color, alpha: 0.7 * fade })
            }
          } else if (style.kind === "slash") {
            // 刀／戟：金／赤貝茲刀光絲帶＋墨滴飛濺。
            const curve = slashCurve({ x: fx0, y: fy0 }, { x: tx, y: ty })
            const heads = Math.max(2, Math.round(k * 14))
            let prev = cubicPoint(curve, 0)
            for (let step = 1; step <= heads; step += 1) {
              const point = cubicPoint(curve, (step / 14) * 1)
              flash.moveTo(prev.x, prev.y).lineTo(point.x, point.y).stroke({ width: 5, color: style.color, alpha: 0.85 * fade })
              flash.moveTo(prev.x, prev.y + 3).lineTo(point.x, point.y + 3).stroke({ width: 2, color: style.accent, alpha: 0.45 * fade })
              prev = point
            }
            for (const drop of inkDrops(event.id, 4)) {
              flash
                .circle(tx + drop.dx * CELL, ty + drop.dy * CELL, drop.r)
                .fill({ color: style.accent, alpha: 0.7 * fade })
            }
          } else if (style.kind === "shockwave") {
            const radius = shockRadius(k, 1.1) * CELL
            flash.circle(tx, ty + CELL * 0.28, radius).stroke({ width: 3, color: style.color, alpha: 0.75 * fade })
            flash.ellipse(tx, ty + CELL * 0.28, radius * 1.2, radius * 0.4).stroke({ width: 2, color: style.accent, alpha: 0.4 * fade })
          } else if (style.kind === "array") {
            const pose = arrayPose(k)
            flash.circle(tx, ty + CELL * 0.2, pose.radius * CELL * 0.6).stroke({ width: 2.4, color: style.color, alpha: 0.8 * fade })
            for (let spoke = 0; spoke < 8; spoke += 1) {
              const angle = pose.rotation + (spoke / 8) * Math.PI * 2
              const radius = pose.radius * CELL * 0.6
              flash
                .moveTo(tx + Math.cos(angle) * radius * 0.4, ty + CELL * 0.2 + Math.sin(angle) * radius * 0.4)
                .lineTo(tx + Math.cos(angle) * radius, ty + CELL * 0.2 + Math.sin(angle) * radius)
                .stroke({ width: 1.6, color: style.accent, alpha: 0.7 * fade })
            }
          } else if (style.kind === "quake") {
            for (const ring of quakeRings(k)) {
              if (ring.alpha <= 0) continue
              flash.circle(tx, ty + CELL * 0.3, ring.radius * CELL).stroke({ width: 3, color: style.color, alpha: ring.alpha * fade })
            }
          } else {
            flash.circle(tx, ty + CELL * 0.2, (6 + k * 14) * 1.2).stroke({ width: 3, color: style.color, alpha: 0.7 * fade })
          }
        }
      }

      // WP-41A ②：全滅折旗——旗桿倒下 620ms，接 760ms 化煙。
      if (flash && vfxOn("battleMotionVfx")) {
        for (const [id, death] of deathsRef.current) {
          const elapsed = now - death.bornMs
          if (!flagAlive(elapsed)) {
            deathsRef.current.delete(id)
            continue
          }
          const pose = flagPose(elapsed, death.side === "defender" ? 1 : -1)
          const px = PAD + death.cell.x * CELL + CELL / 2
          const feet = PAD + (death.cell.y + 1) * CELL
          const top = { x: px + Math.sin((pose.angleDeg * Math.PI) / 180) * 34, y: feet - Math.cos((pose.angleDeg * Math.PI) / 180) * 34 }
          flash.moveTo(px, feet).lineTo(top.x, top.y).stroke({ width: 2, color: 0x9c8f78, alpha: pose.alpha })
          flash
            .moveTo(top.x, top.y)
            .lineTo(top.x + 14, top.y + 6)
            .lineTo(top.x, top.y + 13)
            .fill({ color: death.side === "defender" ? 0x1b1712 : 0xa5342a, alpha: pose.alpha })
          if (pose.smokeAlpha > 0) {
            for (let puff = 0; puff < 4; puff += 1) {
              flash
                .circle(px + (puff - 1.5) * 6, feet - 10 - puff * 6, pose.smokeRadius * CELL * (0.5 + puff * 0.1))
                .fill({ color: 0x6b625a, alpha: pose.smokeAlpha * 0.35 })
            }
          }
        }
      }

      // 4) 飄字：建立一次、逐幀更新位置／縮放／透明度，結束即 destroy。
      const live = new Set<number>()
      for (const event of events) {
        if (!isVfxAlive(event, now)) continue
        live.add(event.id)
        let node = fxNodesRef.current.get(event.id)
        if (!node) {
          // WP-41A：普通白字／克制金字／會心一擊巨型紅金／治療翠綠。
          const tier = event.tier ?? (event.kind === "crit" ? "crit" : "normal")
          const tierStyle = TIER_STYLE[tier]
          node = new Text({
            text: event.text,
            style: {
              fill: tierStyle.fill,
              fontSize: tierStyle.fontSize,
              fontWeight: tier === "crit" ? "700" : "500",
              fontFamily: "WenQuanYi Micro Hei, sans-serif",
              stroke: { color: tierStyle.stroke, width: 3 },
            },
          })
          node.anchor.set(0.5, 1)
          fx.addChild(node)
          fxNodesRef.current.set(event.id, node)
        }
        const jitter = TIER_STYLE[event.tier ?? "normal"].jitter
        const px = PAD + event.cell.x * CELL + CELL / 2 + (jitter > 0 ? Math.sin(now / 42) * jitter : 0)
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
  // WP-41A：記錄每支部隊「幾時開始出手」，三段攻擊姿態由起始時間推算。
  useEffect(() => {
    const now = performance.now()
    const current = acting ?? new Set<string>()
    for (const id of current) if (!actingStartRef.current.has(id)) actingStartRef.current.set(id, now)
    for (const id of [...actingStartRef.current.keys()]) if (!current.has(id)) actingStartRef.current.delete(id)
  }, [acting])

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
        Array.from({ length: GRID_COLS }, (_, x) => {
          const here = (terrain ?? []).find((cell) => cell.x === x && cell.y === y)
          const terrainInfo = here ? TERRAIN[here.kind] : null
          const warned = telegraph?.cells.some((cell) => cell.x === x && cell.y === y) ?? false
          const inArrowZone = typeof arrowZoneMaxX === "number" && x <= arrowZoneMaxX
          const inWallBreach = typeof wallBreachMaxX === "number" && x <= wallBreachMaxX
          const titleParts = [
            warned ? telegraph?.label : null,
            terrainInfo ? `${terrainInfo.label}：${terrainInfo.note}` : null,
            inArrowZone ? "箭塔射界（回合結束時城牆箭塔自動齊射）" : null,
            inWallBreach ? "城門警戒列（敵軍貼近此列將扣減城防耐久）" : null,
          ].filter(
            (part): part is string => Boolean(part),
          )
          const showPreview = damagePreview?.x === x && damagePreview.y === y
          return (
            <button
              key={`${x},${y}`}
              type="button"
              data-ui-id={`battle_cell_${x}_${y}`}
              data-telegraph={warned ? "1" : undefined}
              data-arrow-zone={inArrowZone ? "1" : undefined}
              data-wall-breach={inWallBreach ? "1" : undefined}
              aria-label={`第 ${y + 1} 行第 ${x + 1} 列`}
              title={titleParts.length > 0 ? titleParts.join("　") : undefined}
              onPointerDown={() => onCellClick({ x, y })}
              onPointerEnter={() => onCellHover?.({ x, y })}
              onPointerLeave={() => onCellHover?.(null)}
              className={
                attackHint && attackCells?.has(cellKey(x, y))
                  ? "battle-cell-attack border-[#A5342A] bg-[#A5342A]/30"
                  : "hover:border-[#C8A96B] hover:bg-[#C8A96B]/25"
              }
              style={{
                position: "relative",
                padding: 0,
                border: warned ? "1px solid #7A1E18" : "1px solid transparent",
                background:
                  attackHint && attackCells?.has(cellKey(x, y))
                    ? "rgba(165,52,42,0.30)"
                    : warned
                      ? "rgba(90,16,12,0.42)"
                      : "transparent",
                cursor: "crosshair",
                borderRadius: 0,
              }}
            >
              {showPreview ? (
                <span
                  data-ui-id="battle_damage_preview"
                  style={{
                    position: "absolute",
                    left: "50%",
                    bottom: "calc(100% + 4px)",
                    transform: "translateX(-50%)",
                    zIndex: 5,
                    pointerEvents: "none",
                    whiteSpace: "nowrap",
                    padding: "3px 8px",
                    background: "#1A120C",
                    boxShadow: "inset 0 0 0 1px #A5342A",
                    color: "#F2E3B4",
                    fontFamily: "serif",
                    fontSize: 12,
                    lineHeight: 1.4,
                  }}
                >
                  {damagePreview.text}
                </span>
              ) : null}
            </button>
          )
        }),
      )}
      {previewPath && previewPath.length > 1
        ? (() => {
            const style = PATH_WAVE_STYLE[previewType ?? "blade"]
            const d = straightPathD(previewPath)
            const ends = pathEnds(previewPath)
            if (!d || !ends) return null
            return (
              <svg
                data-ui-id="battle_path_preview"
                viewBox={`0 0 ${GRID_COLS} ${GRID_ROWS}`}
                preserveAspectRatio="none"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
              >
                <path
                  className="battle-path-glow"
                  d={d}
                  fill="none"
                  stroke={style.color}
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeOpacity={0.42}
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={d}
                  fill="none"
                  stroke="#120E09"
                  strokeWidth={7.4}
                  strokeLinecap="round"
                  strokeOpacity={0.86}
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={style.color}
                  strokeWidth={4.2}
                  strokeLinecap="round"
                  strokeDasharray={`${style.dash[0]} ${style.dash[1]}`}
                  vectorEffect="non-scaling-stroke"
                />
                <circle cx={ends.tail.x} cy={ends.tail.y} r={0.12} fill={style.color} />
                <circle
                  className="battle-path-pulse"
                  cx={ends.head.x}
                  cy={ends.head.y}
                  r={0.34}
                  fill="none"
                  stroke={style.color}
                  strokeWidth={3}
                  vectorEffect="non-scaling-stroke"
                />
                <circle cx={ends.head.x} cy={ends.head.y} r={0.2} fill={style.color} />
                <circle
                  cx={ends.head.x}
                  cy={ends.head.y}
                  r={0.3}
                  fill="none"
                  stroke="#E8DCC0"
                  strokeWidth={1.6}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            )
          })()
        : null}
    </div>
  ) : null

  return (
    <div
      className={
        authenticSkin
          ? "relative w-full overflow-hidden border border-[#C79F56] bg-[#16100A]"
          : "relative w-full overflow-hidden border border-[#3A2A1C] bg-transparent"
      }
      data-art-slot={artManifest.board.ground.key}
      data-board-skin={authenticSkin ? "authentic-2009" : "classic"}
      data-authentic-backdrop={authenticSkin ? authenticStageBackdropSrc(field) : undefined}
      data-ui-id={failed ? "battle_canvas_failed" : undefined}
    >
      {failed ? (
        <div
          data-ui-id="battle_canvas_fail_note"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            padding: "14px 16px",
            background: "#1A120C",
            boxShadow: "inset 0 0 0 1px #A5342A",
            color: "#F2E3B4",
            fontFamily: "serif",
            fontSize: 13,
            lineHeight: 1.6,
          }}
        >
          <span style={{ flex: "1 1 320px" }}>
            戰場畫布未能啟動，兵馬未入陣。
            {failReason ? `原因：${failReason}。` : ""}
            若是瀏覽器關了硬體加速，開啟後重新入場即可；亦可先按下方重試。
          </span>
          <button
            type="button"
            data-ui-id="battle_canvas_retry"
            onClick={() => {
              setFailed(false)
              setFailReason("")
              setAttempt((n) => n + 1)
            }}
            style={{
              flex: "0 0 auto",
              minHeight: 30,
              padding: "2px 14px",
              background: "#3A2A1C",
              color: "#C8A96B",
              border: 0,
              boxShadow: "inset 0 0 0 1px #C8A96B",
              fontFamily: "serif",
              fontSize: 13,
              letterSpacing: 2,
              cursor: "pointer",
            }}
          >
            重 試 整 備
          </button>
        </div>
      ) : null}
      <div ref={hostRef} className={failed ? "hidden" : "w-full"} aria-label="戰場棋盤" />
      {overlay}
    </div>
  )
}

interface RigDeadSquad {
  id: string
  cell: { x: number; y: number }
  type: Squad["type"]
  side: Squad["side"]
  diedMs: number
}

interface RigPaintContext {
  enabled: boolean
  registry: Map<string, MogongSquadSprite>
  deadSprites: Map<string, MogongSquadSprite>
  dead: readonly RigDeadSquad[]
  nowMs: number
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
  decalList?: readonly Decal[],
  turnNo = 1,
  ghostsOut?: Map<string, Sprite[]>,
  shadowsOut?: Map<string, Graphics>,
  arrowZoneMaxX?: number,
  wallBreachMaxX?: number,
  rig?: RigPaintContext,
  authenticSkin = false,
): Map<string, Container> {
  const stage = app.stage
  const layers = new Map<string, Container>()
  // 先將持續複用的序列幀容器自舊場景樹卸下，避免隨舊節點被 destroy；貼圖資源保留給快取。
  if (rig) {
    for (const sprite of rig.registry.values()) {
      if (sprite.container.parent) sprite.container.parent.removeChild(sprite.container)
    }
    for (const sprite of rig.deadSprites.values()) {
      if (sprite.container.parent) sprite.container.parent.removeChild(sprite.container)
    }
  }
  for (const child of stage.removeChildren()) {
    try {
      child.destroy({ children: true, texture: false, textureSource: false })
    } catch {
      /* 忽略已銷毀節點 */
    }
  }
  const world = new Container()
  stage.addChild(world)
  if (!rig?.enabled) {
    // 關閉時徹底回收新渲染物件，舊路徑完全不受影響。
    if (rig) {
      for (const sprite of rig.registry.values()) sprite.destroy()
      rig.registry.clear()
      for (const sprite of rig.deadSprites.values()) sprite.destroy()
      rig.deadSprites.clear()
    }
  }

  const boardW = CELL * GRID_COLS
  const boardH = CELL * GRID_ROWS
  const fieldSlot = fieldSprites[field]
  const authenticTexture = authenticSkin ? textures.get(authenticFieldTextureKey(field)) : undefined
  const fieldTexture = authenticTexture ?? textures.get(fieldSlot.key)

  if (authenticSkin) {
    drawBronzeBezelAndCoords(world, boardW, boardH)
  }

  if (fieldTexture) {
    const terrain = new Sprite(fieldTexture)
    if (authenticSkin) {
      const texW = fieldTexture.width || boardW
      const texH = fieldTexture.height || boardH
      const coverScale = Math.max(boardW / texW, boardH / texH)
      const drawW = texW * coverScale
      const drawH = texH * coverScale
      const mask = new Graphics().rect(PAD, PAD, boardW, boardH).fill({ color: 0xffffff })
      terrain.x = PAD + (boardW - drawW) / 2
      terrain.y = PAD + (boardH - drawH) / 2
      terrain.width = drawW
      terrain.height = drawH
      world.addChild(mask)
      terrain.mask = mask
      world.addChild(terrain)
      // 溫和四角暗角，讓峽谷／城闕實景呼吸並維持前景部隊與鎏金細線清晰度。
      const edgeTint = new Graphics()
      edgeTint.rect(PAD, PAD, boardW, boardH).stroke({ width: 18, color: 0x0e0a06, alpha: 0.28 })
      edgeTint.rect(PAD, PAD, boardW, boardH).stroke({ width: 6, color: 0x0e0a06, alpha: 0.36 })
      world.addChild(edgeTint)
    } else {
      terrain.x = PAD
      terrain.y = PAD
      terrain.width = boardW
      terrain.height = boardH
      world.addChild(terrain)
    }
  }

  const tileTexture = textures.get(boardTile.key)
  if (tileTexture && !authenticSkin) {
    const tiling = new TilingSprite({ texture: tileTexture, width: boardW, height: boardH })
    tiling.x = PAD
    tiling.y = PAD
    world.addChild(tiling)
  }

  const ground = artManifest.board.ground
  // WP-61C：有正式場地背景（fieldTexture）時不再疊佔位地面、亦不再畫「缺槽」提示，
  // 否則會在棋盤左上角留下紅框與「缺槽 board.ground」除錯殘留。
  if (!fieldTexture) {
    const groundTexture = textures.get(ground.key)
    if (groundTexture) {
      const field = new Sprite(groundTexture)
      field.x = PAD
      field.y = PAD
      field.width = boardW
      field.height = boardH
      world.addChild(field)
    } else {
      const missing = new Graphics()
      missing.rect(PAD, PAD, boardW, boardH).stroke({ width: 2, color: 0x7c312c })
      world.addChild(missing)
    }
  }

  const grid = new Graphics()
  if (authenticSkin) {
    for (let x = 0; x <= GRID_COLS; x += 1) {
      const px = PAD + x * CELL
      grid.moveTo(px, PAD).lineTo(px, PAD + boardH).stroke({ width: 2, color: AUTHENTIC_BOARD_COLORS.gridShadow, alpha: 0.18 })
      grid.moveTo(px, PAD).lineTo(px, PAD + boardH).stroke({ width: 1, color: AUTHENTIC_BOARD_COLORS.gridGold, alpha: 0.34 })
    }
    for (let y = 0; y <= GRID_ROWS; y += 1) {
      const py = PAD + y * CELL
      grid.moveTo(PAD, py).lineTo(PAD + boardW, py).stroke({ width: 2, color: AUTHENTIC_BOARD_COLORS.gridShadow, alpha: 0.18 })
      grid.moveTo(PAD, py).lineTo(PAD + boardW, py).stroke({ width: 1, color: AUTHENTIC_BOARD_COLORS.gridGold, alpha: 0.34 })
    }
    // 交點微型菱形古銅鉚釘，呼應戰國兵棋盤工藝感。
    for (let y = 1; y < GRID_ROWS; y += 1) {
      const py = PAD + y * CELL
      for (let x = 1; x < GRID_COLS; x += 1) {
        const px = PAD + x * CELL
        grid
          .moveTo(px, py - 2.6)
          .lineTo(px + 2.6, py)
          .lineTo(px, py + 2.6)
          .lineTo(px - 2.6, py)
          .closePath()
          .fill({ color: AUTHENTIC_BOARD_COLORS.gridRivet, alpha: 0.52 })
      }
    }
  } else {
    const gridAlpha = tileTexture ? 0.12 : 0.28
    for (let x = 0; x <= GRID_COLS; x += 1) {
      const px = PAD + x * CELL
      grid.moveTo(px, PAD).lineTo(px, PAD + boardH).stroke({ width: 1, color: 0x1b1712, alpha: gridAlpha })
    }
    for (let y = 0; y <= GRID_ROWS; y += 1) {
      const py = PAD + y * CELL
      grid.moveTo(PAD, py).lineTo(PAD + boardW, py).stroke({ width: 1, color: 0x1b1712, alpha: gridAlpha })
    }
  }
  world.addChild(grid)

  // 北門烽火：箭塔射界金帶＋城牆邊條（畫在格線之上、地形／部隊之下，不遮棋子）。
  if (typeof arrowZoneMaxX === "number" && arrowZoneMaxX >= 0) {
    const zoneWidth = (arrowZoneMaxX + 1) * CELL
    const zone = new Graphics()
    zone.rect(PAD, PAD, zoneWidth, CELL * GRID_ROWS).fill({ color: 0xe8c868, alpha: 0.16 })
    world.addChild(zone)
    const walls = new Graphics()
    // 射界右界：醒目金線界定箭塔威懾範圍。
    walls
      .moveTo(PAD + zoneWidth, PAD)
      .lineTo(PAD + zoneWidth, PAD + CELL * GRID_ROWS)
      .stroke({ width: 2.5, color: 0xc9a227, alpha: 0.85 })
    // 城門左側：厚實城牆邊條。
    walls
      .moveTo(PAD, PAD)
      .lineTo(PAD, PAD + CELL * GRID_ROWS)
      .stroke({ width: 6, color: 0xc8a96b, alpha: 0.9 })
    world.addChild(walls)
    const zoneLabel = new Text({
      text: "北門城牆 · 箭塔射界",
      style: {
        fill: 0xc9a227,
        fontSize: 12,
        fontFamily: "WenQuanYi Micro Hei, sans-serif",
        stroke: { color: 0x1b1712, width: 3 },
      },
    })
    zoneLabel.position.set(PAD + 10, PAD + 6)
    world.addChild(zoneLabel)
    // 貼門列：極淡硃砂警示邊框，提示敵軍貼近即扣城防耐久。
    if (typeof wallBreachMaxX === "number" && wallBreachMaxX >= 0) {
      const breachWidth = (wallBreachMaxX + 1) * CELL
      const breach = new Graphics()
      breach.rect(PAD, PAD, breachWidth, CELL * GRID_ROWS).stroke({ width: 2, color: 0xa5342a, alpha: 0.35 })
      world.addChild(breach)
    }
  }

  // Phase 1：地形改畫 2× RGBA 物件（與部隊依腳底 y 交錯），不再鋪色塊或單字貼紙。
  const terrainQueue = [...(terrainCells ?? [])].sort((a, b) => a.y - b.y || a.x - b.x)
  let terrainDrawIndex = 0
  const drawTerrainCell = (cell: TerrainCell) => {
    const slot = terrainSprites[cell.kind]
    const texture = textures.get(slot.key)
    if (!texture) return
    const prop = new Sprite(texture)
    prop.anchor.set(0.5, 1)
    // 2× 資產對 1× 格距：顯示尺寸 = 原生像素 / 2。腳底對齊格下緣再 +4px，與部隊相同。
    prop.width = slot.width / 2
    prop.height = slot.height / 2
    prop.position.set(PAD + cell.x * CELL + CELL / 2, PAD + (cell.y + 1) * CELL + 4)
    world.addChild(prop)
  }
  const flushTerrainThrough = (y: number, x: number) => {
    while (terrainDrawIndex < terrainQueue.length) {
      const cell = terrainQueue[terrainDrawIndex]
      if (!cell) break
      if (cell.y < y || (cell.y === y && cell.x <= x)) {
        drawTerrainCell(cell)
        terrainDrawIndex += 1
        continue
      }
      break
    }
  }

  // WP-41A：地面痕跡——火攻焦黑、重擊裂紋、箭雨插箭，3 回合逐回合淡出。
  if (decalList && decalList.length > 0) {
    const marks = new Graphics()
    for (const decal of decalList) {
      const alpha = decalAlpha(decal, turnNo)
      if (alpha <= 0) continue
      const x0 = PAD + decal.cell.x * CELL
      const y0 = PAD + decal.cell.y * CELL
      if (decal.kind === "scorch") {
        marks.ellipse(x0 + CELL / 2, y0 + CELL * 0.66, CELL * 0.3, CELL * 0.16).fill({ color: 0x1b1712, alpha })
        marks.ellipse(x0 + CELL * 0.42, y0 + CELL * 0.6, CELL * 0.1, CELL * 0.06).fill({ color: 0x6b625a, alpha: alpha * 0.8 })
      } else if (decal.kind === "crack") {
        marks
          .moveTo(x0 + CELL * 0.25, y0 + CELL * 0.55)
          .lineTo(x0 + CELL * 0.45, y0 + CELL * 0.7)
          .lineTo(x0 + CELL * 0.52, y0 + CELL * 0.62)
          .lineTo(x0 + CELL * 0.74, y0 + CELL * 0.78)
          .stroke({ width: 2, color: 0x1b1712, alpha })
      } else {
        marks
          .moveTo(x0 + CELL * 0.36, y0 + CELL * 0.72)
          .lineTo(x0 + CELL * 0.58, y0 + CELL * 0.5)
          .stroke({ width: 2, color: 0x6b625a, alpha })
        marks
          .moveTo(x0 + CELL * 0.58, y0 + CELL * 0.5)
          .lineTo(x0 + CELL * 0.52, y0 + CELL * 0.44)
          .moveTo(x0 + CELL * 0.58, y0 + CELL * 0.5)
          .lineTo(x0 + CELL * 0.64, y0 + CELL * 0.44)
          .stroke({ width: 1.6, color: 0x6b625a, alpha })
      }
    }
    world.addChild(marks)
  }

  // HOTFIX-RANGE-CLEAR：可走範圍原本只鋪一張 0.92 的原地貌 overlay 貼圖，
  // 在深綠地貌上幾乎睇唔出（玩家體感＝「唔知兵可以行去邊」）。
  // 改為貼圖只留 0.40 作底紋，另用實色青綠底＋2.5px 金邊＋格心亮點，逐格畫死。
  // WP-62A：每格再鋪一層無縫正弦波紋，換到該兵種時由部隊所在格向外浮起一波，之後轉極慢緩流。
  if (moveCells || attackCells) {
    const layer = new Container()
    layer.label = RANGE_LAYER_LABEL
    const nowMs = performance.now()
    if (rangeWaveState.unitId !== highlightId) {
      rangeWaveState.unitId = highlightId
      rangeWaveState.startMs = nowMs
    }
    rangeLayerMetaOf.set(layer, { startMs: rangeWaveState.startMs })

    const actor = highlightId ? squads.find((squad) => squad.id === highlightId) : undefined
    const origin = actor ? { x: actor.x, y: actor.y } : null
    const kindOf = new Map<string, "move" | "attack">()
    for (const key of moveCells ?? []) kindOf.set(key, "move")
    for (const key of attackCells ?? []) kindOf.set(key, "attack")

    const moveTexture = textures.get(overlaySprites.rangeMove.key)
    const attackTexture = textures.get(overlaySprites.rangeAttack.key)
    for (const cell of rangeWaveCells(kindOf.keys(), origin)) {
      const [cx, cy] = cell.key.split(",").map(Number)
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue
      const isMove = kindOf.get(cell.key) === "move"
      const wrap = new Container()
      wrap.pivot.set(CELL / 2, CELL / 2)
      wrap.position.set(PAD + cx * CELL + CELL / 2, PAD + cy * CELL + CELL / 2)
      wrap.alpha = 0
      const meta: RangeCellMeta = {
        kind: "range-cell",
        distance: cell.distance,
        phase: cell.phase,
        attack: !isMove,
        baseY: PAD + cy * CELL + CELL / 2,
      }
      rangeCellMetaOf.set(wrap, meta)

      const overlay = isMove ? moveTexture : attackTexture
      if (overlay) {
        const node = new Sprite(overlay)
        node.width = CELL
        node.height = CELL
        node.alpha = 0.4
        wrap.addChild(node)
      }
      // WP-59B：可行格＝青藍／翡翠，可打格＝朱紅／赤金；方案原版 A 改為半透明鎏金／青玉／朱紅角標。
      const base = new Graphics()
      if (authenticSkin) {
        const cellTerrain = terrainCells?.find((item) => item.x === cx && item.y === cy)?.kind
        const isBoost = cellTerrain === "highground" || cellTerrain === "tower"
        if (isMove) {
          if (isBoost) {
            base.fill({ color: AUTHENTIC_BOARD_COLORS.boostFill, alpha: 0.26 }).rect(2, 2, CELL - 4, CELL - 4)
            base.rect(2, 2, CELL - 4, CELL - 4).stroke({ width: 1.8, color: AUTHENTIC_BOARD_COLORS.boostBorder, alpha: 0.9 })
            drawCornerBracketsPixi(base, 4, 4, CELL - 8, CELL - 8, 8, AUTHENTIC_BOARD_COLORS.selectInner, 1.5, 0.9)
          } else {
            base.fill({ color: AUTHENTIC_BOARD_COLORS.moveFill, alpha: 0.24 }).rect(2, 2, CELL - 4, CELL - 4)
            base.rect(2, 2, CELL - 4, CELL - 4).stroke({ width: 1.4, color: AUTHENTIC_BOARD_COLORS.moveBorder, alpha: 0.72 })
            drawCornerBracketsPixi(base, 4, 4, CELL - 8, CELL - 8, 6, AUTHENTIC_BOARD_COLORS.moveCore, 1.4, 0.85)
          }
          base
            .moveTo(CELL / 2, CELL / 2 - 3.2)
            .lineTo(CELL / 2 + 3.2, CELL / 2)
            .lineTo(CELL / 2, CELL / 2 + 3.2)
            .lineTo(CELL / 2 - 3.2, CELL / 2)
            .closePath()
            .fill({ color: isBoost ? AUTHENTIC_BOARD_COLORS.selectInner : AUTHENTIC_BOARD_COLORS.moveCore, alpha: 0.82 })
        } else {
          base.fill({ color: AUTHENTIC_BOARD_COLORS.attackFill, alpha: 0.34 }).rect(2, 2, CELL - 4, CELL - 4)
          base.rect(2, 2, CELL - 4, CELL - 4).stroke({ width: 2, color: AUTHENTIC_BOARD_COLORS.attackBorder, alpha: 0.95 })
          drawCornerBracketsPixi(base, 5, 5, CELL - 10, CELL - 10, 10, AUTHENTIC_BOARD_COLORS.attackBracket, 1.6, 0.9)
        }
      } else if (isMove) {
        base.fill({ color: 0x2C7C86, alpha: 0.42 }).rect(2, 2, CELL - 4, CELL - 4)
        base.rect(2, 2, CELL - 4, CELL - 4).stroke({ width: 2.5, color: 0x62C6B4 })
        base.circle(CELL / 2, CELL / 2, 3.2).fill({ color: 0xCFF3E8, alpha: 0.85 })
      } else {
        base.fill({ color: 0xB0362A, alpha: 0.44 }).rect(2, 2, CELL - 4, CELL - 4)
        base.rect(2, 2, CELL - 4, CELL - 4).stroke({ width: 2.5, color: 0xD9A441 })
      }
      wrap.addChild(base)

      // 波紋鋪滿格內，用圓角留邊的遮罩裁掉，不壓住 2.5px 描邊。
      const waveTexture = rangeWaveTexture(app, isMove ? RANGE_WAVE_COLOR.move : RANGE_WAVE_COLOR.attack)
      if (waveTexture) {
        const wave = new TilingSprite({ texture: waveTexture, width: CELL, height: CELL })
        wave.alpha = RANGE_WAVE.driftAlpha
        const clip = new Graphics().rect(4, 4, CELL - 8, CELL - 8).fill({ color: 0xffffff })
        wrap.addChild(wave)
        wrap.addChild(clip)
        wave.mask = clip
        meta.wave = wave
      }

      // WP-74d：每格自帶一個出場環，建構時畫一次，之後只改 scale／alpha（零每幀建立）。
      const ring = new Graphics()
      ring
        .circle(0, 0, CELL / 2 - 7)
        .stroke({ width: 3, color: isMove ? 0xD8FFF2 : 0xFFE7BE })
      ring.alpha = 0
      ring.scale.set(0.55)
      wrap.addChild(ring)
      meta.ring = ring

      layer.addChild(wrap)
    }
    // WP-74d：由部隊腳下向外掃出的大環，一口氣講清「範圍由呢度長出嚟」。
    if (origin) {
      let maxDistance = 0
      for (const cell of rangeWaveCells(kindOf.keys(), origin)) maxDistance = Math.max(maxDistance, cell.distance)
      const coreRing = new Graphics()
      coreRing
        .circle(0, 0, (maxDistance + 1) * CELL)
        .stroke({ width: 3.5, color: 0xFFF3D2 })
      coreRing.position.set(PAD + origin.x * CELL + CELL / 2, PAD + origin.y * CELL + CELL / 2)
      coreRing.alpha = 0
      coreRing.scale.set(0.2)
      coreRing.label = "range_core_ring"
      layer.addChild(coreRing)
      rangeLayerMetaOf.set(layer, { startMs: rangeWaveState.startMs, coreRing })
    }
    world.addChild(layer)
  }

  for (const squad of [...squads].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (!isAlive(squad)) continue
    flushTerrainThrough(squad.y, squad.x)
    const cx = PAD + squad.x * CELL + CELL / 2
    const cy = PAD + squad.y * CELL + CELL / 2
    if (squad.id === highlightId) {
      if (authenticSkin) {
        const halo = new Graphics()
        const sx = PAD + squad.x * CELL
        const sy = PAD + squad.y * CELL
        halo.rect(sx + 2, sy + 2, CELL - 4, CELL - 4).fill({ color: AUTHENTIC_BOARD_COLORS.selectGold, alpha: 0.16 })
        halo.rect(sx + 2, sy + 2, CELL - 4, CELL - 4).stroke({ width: 2.2, color: AUTHENTIC_BOARD_COLORS.selectGold, alpha: 0.96 })
        drawCornerBracketsPixi(halo, sx + 5, sy + 5, CELL - 10, CELL - 10, 10, AUTHENTIC_BOARD_COLORS.selectInner, 1.8, 0.95)
        world.addChild(halo)
      } else {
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
    // WP-61A：該兵種圖集已載入即以序列幀取代單張精靈；否則原路徑完全保留。
    const rigSet = rig?.enabled ? getUnitSpriteSet(unitCodeForType(squad.type, squad.side)) : null
    if (rig && rigSet) {
      const rigHeight = CELL * 1.62
      let rigSprite = rig.registry.get(squad.id)
      if (!rigSprite) {
        rigSprite = new MogongSquadSprite({ set: rigSet, side: squad.side, displayHeight: rigHeight })
        rig.registry.set(squad.id, rigSprite)
      }
      if (rigSprite.container.parent) rigSprite.container.parent.removeChild(rigSprite.container)
      rigSprite.container.position.set(cx, feetY)
      rigSprite.setDepth(feetY)
      const shadow = new Graphics()
      if (authenticSkin) {
        shadow.ellipse(cx, feetY - 2, CELL * 0.34, CELL * 0.11).fill({ color: AUTHENTIC_BOARD_COLORS.shadow, alpha: 0.5 })
      } else {
        shadow.ellipse(cx, feetY - 3, CELL * 0.27, CELL * 0.085).fill({ color: 0x1b1712, alpha: 0.45 })
      }
      body.addChild(shadow)
      shadowsOut?.set(squad.id, shadow)
      body.addChild(rigSprite.container)
    } else if (spriteTexture) {
      const figHeight = CELL * 1.62
      // 槽 1024×768 → 顯示寬 = figHeight × 1024/768 ≈ 138.24px ≈ 2.16 格。相鄰列重疊是已接受殘留。
      const figWidth = figHeight * (FORMATION_SLOT.width / FORMATION_SLOT.height)
      // WP-41A：腳底橢圓影（跳起變細變淡、落地變實），先於人物加入。
      const shadow = new Graphics()
      if (authenticSkin) {
        shadow.ellipse(cx, feetY - 2, CELL * 0.34, CELL * 0.11).fill({ color: AUTHENTIC_BOARD_COLORS.shadow, alpha: 0.5 })
      } else {
        shadow.ellipse(cx, feetY - 3, CELL * 0.27, CELL * 0.085).fill({ color: 0x1b1712, alpha: 0.45 })
      }
      body.addChild(shadow)
      shadowsOut?.set(squad.id, shadow)

      const fig = new Sprite(spriteTexture)
      fig.anchor.set(0.5, 1)
      fig.height = figHeight
      fig.width = figWidth
      fig.position.set(cx, feetY)
      // 敵方精靈原圖朝右，秦軍在右側要朝左，水平翻轉。
      if (squad.side === "defender") fig.scale.x *= -1
      body.addChild(fig)
      // WP-41A：三段攻擊的動態殘影（預設隱藏，由 ticker 按姿態開關）。
      const ghosts: Sprite[] = []
      for (let index = 0; index < ATTACK_TIMING.ghosts; index += 1) {
        const ghost = new Sprite(spriteTexture)
        ghost.anchor.set(0.5, 1)
        ghost.height = figHeight
        ghost.width = figWidth
        ghost.position.set(cx, feetY)
        if (squad.side === "defender") ghost.scale.x *= -1
        ghost.visible = false
        body.addChild(ghost)
        ghosts.push(ghost)
      }
      ghostsOut?.set(squad.id, ghosts)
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
    const barW = authenticSkin ? 46 : 40
    const ratio = squad.maxHp > 0 ? Math.max(0, Math.min(1, squad.hp / squad.maxHp)) : 0
    if (authenticSkin) {
      const plate = new Graphics()
      const borderColor = squad.side === "attacker" ? AUTHENTIC_BOARD_COLORS.plateAllyBorder : AUTHENTIC_BOARD_COLORS.plateFoeBorder
      plate.roundRect(cx - barW / 2 - 2, barY - 1, barW + 4, 21, 2).fill({ color: AUTHENTIC_BOARD_COLORS.plateBg, alpha: 0.86 })
      plate.roundRect(cx - barW / 2 - 2, barY - 1, barW + 4, 21, 2).stroke({ width: 1, color: borderColor, alpha: 0.92 })
      plate.rect(cx - barW / 2, barY + 1, barW, 4).fill({ color: 0x0b0805, alpha: 0.9 })
      body.addChild(plate)
      const fill = new Graphics()
      const fillColor = squad.side === "attacker" ? 0x4cc4a4 : 0xdf5844
      fill.rect(cx - barW / 2, barY + 1, barW * ratio, 4).fill({ color: fillColor, alpha: 0.96 })
      body.addChild(fill)
      const count = new Text({
        text: formatDamage(squad.count),
        style: {
          fill: AUTHENTIC_BOARD_COLORS.plateText,
          fontSize: 11,
          fontWeight: "bold",
          fontFamily: "serif",
          stroke: { color: 0x120c08, width: 2.5 },
        },
      })
      count.anchor.set(0.5, 0)
      count.position.set(cx, barY + 5)
      body.addChild(count)
    } else {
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
        text: formatDamage(squad.count),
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
  }
  while (terrainDrawIndex < terrainQueue.length) {
    const cell = terrainQueue[terrainDrawIndex]
    if (!cell) break
    drawTerrainCell(cell)
    terrainDrawIndex += 1
  }

  // WP-61A：陣亡殘留——播完 die 才消失；位置與兵種取自陣亡瞬間快照。
  if (rig?.enabled) {
    const aliveRigIds = new Set(squads.filter((squad) => isAlive(squad)).map((squad) => squad.id))
    for (const [id, sprite] of [...rig.registry]) {
      if (aliveRigIds.has(id)) continue
      sprite.destroy()
      rig.registry.delete(id)
    }
    const keep = new Set<string>()
    for (const entry of rig.dead) {
      const set = getUnitSpriteSet(unitCodeForType(entry.type, entry.side))
      if (!set) continue
      let sprite = rig.deadSprites.get(entry.id)
      const isNew = !sprite
      if (!sprite) {
        sprite = new MogongSquadSprite({ set, side: entry.side, displayHeight: CELL * 1.62 })
        sprite.play("die")
        rig.deadSprites.set(entry.id, sprite)
      }
      if (sprite.container.parent) sprite.container.parent.removeChild(sprite.container)
      const cx = PAD + entry.cell.x * CELL + CELL / 2
      const feetY = PAD + (entry.cell.y + 1) * CELL + 4
      sprite.container.position.set(cx, feetY)
      sprite.setDepth(feetY)
      // 只在新建立時對齊已流逝時間，之後時間推進交給 ticker，避免重複加速。
      if (isNew) sprite.update(Math.max(0, rig.nowMs - entry.diedMs))
      world.addChild(sprite.container)
      keep.add(entry.id)
    }
    for (const [id, sprite] of [...rig.deadSprites]) {
      if (keep.has(id)) continue
      sprite.destroy()
      rig.deadSprites.delete(id)
    }
  }

  return layers
}

function drawCornerBracketsPixi(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: number,
  width: number,
  alpha: number,
): void {
  g.moveTo(x, y + len).lineTo(x, y).lineTo(x + len, y)
  g.moveTo(x + w - len, y).lineTo(x + w, y).lineTo(x + w, y + len)
  g.moveTo(x, y + h - len).lineTo(x, y + h).lineTo(x + len, y + h)
  g.moveTo(x + w - len, y + h).lineTo(x + w, y + h).lineTo(x + w, y + h - len)
  g.stroke({ width, color, alpha })
}

/** 方案原版 A：於既定 PAD=36 邊框內繪製雕銅戰盤外框、四角雲雷紋角飾與一..十二／甲..辛經緯座標。 */
function drawBronzeBezelAndCoords(world: Container, boardW: number, boardH: number): void {
  const bezel = new Graphics()
  bezel.rect(0, 0, WIDTH, HEIGHT).fill({ color: AUTHENTIC_BOARD_COLORS.bezelDark })
  bezel.rect(4, 4, WIDTH - 8, HEIGHT - 8).fill({ color: AUTHENTIC_BOARD_COLORS.bezelMid })
  bezel.rect(4, 4, WIDTH - 8, HEIGHT - 8).stroke({ width: 2, color: AUTHENTIC_BOARD_COLORS.bezelOuterBorder })
  bezel.rect(PAD - 3, PAD - 3, boardW + 6, boardH + 6).stroke({ width: 1.5, color: AUTHENTIC_BOARD_COLORS.bezelInnerLip })
  const corners: readonly [number, number][] = [
    [2, 2],
    [WIDTH - 22, 2],
    [2, HEIGHT - 22],
    [WIDTH - 22, HEIGHT - 22],
  ]
  for (const [cx, cy] of corners) {
    bezel.rect(cx, cy, 20, 20).fill({ color: AUTHENTIC_BOARD_COLORS.cornerFill })
    bezel.rect(cx + 1, cy + 1, 18, 18).stroke({ width: 1.6, color: AUTHENTIC_BOARD_COLORS.cornerGold })
    bezel.rect(cx + 5, cy + 5, 10, 10).stroke({ width: 1, color: AUTHENTIC_BOARD_COLORS.bezelOuterBorder })
    bezel.circle(cx + 10, cy + 10, 1.8).fill({ color: AUTHENTIC_BOARD_COLORS.cornerGold })
  }
  world.addChild(bezel)

  const style = {
    fill: AUTHENTIC_BOARD_COLORS.coordText,
    fontSize: 11,
    fontWeight: "bold" as const,
    fontFamily: "serif",
    stroke: { color: AUTHENTIC_BOARD_COLORS.coordStroke, width: 2 },
  }
  for (let x = 0; x < GRID_COLS; x += 1) {
    const label = BOARD_COL_LABELS[x] ?? String(x + 1)
    const top = new Text({ text: label, style })
    top.anchor.set(0.5, 0.5)
    top.position.set(PAD + x * CELL + CELL / 2, PAD / 2 + 1)
    world.addChild(top)
    const bottom = new Text({ text: label, style })
    bottom.anchor.set(0.5, 0.5)
    bottom.position.set(PAD + x * CELL + CELL / 2, PAD + boardH + PAD / 2 - 1)
    world.addChild(bottom)
  }
  for (let y = 0; y < GRID_ROWS; y += 1) {
    const label = BOARD_ROW_LABELS[y] ?? String(y + 1)
    const left = new Text({ text: label, style })
    left.anchor.set(0.5, 0.5)
    left.position.set(PAD / 2 + 1, PAD + y * CELL + CELL / 2)
    world.addChild(left)
    const right = new Text({ text: label, style })
    right.anchor.set(0.5, 0.5)
    right.position.set(PAD + boardW + PAD / 2 - 1, PAD + y * CELL + CELL / 2)
    world.addChild(right)
  }
}

function labelAt(x: number, y: number, text: string) {
  const node = new Text({
    text,
    style: { fill: 0x7c312c, fontSize: 11, fontFamily: "WenQuanYi Micro Hei, sans-serif" },
  })
  node.position.set(x, y)
  return node
}
