import { useCallback, useEffect, useRef, useState } from "react"
import {
  getAudioSettings,
  playBattleStrike,
  playBgm,
  playSfx,
  playSiegeSfx,
  setAudioMuted,
  subscribeAudio,
} from "../../audio/audioManager.ts"
import { STYLE } from "../city/tokens.ts"
import { MOSHOU_FORGE_HINT } from "../../config/moshouForge.ts"
import { NORTH_GATE_TROOP_UNITS, NORTH_GATE_UNIT_LABELS, type NorthGateTroopUnit } from "../../config/northGateDefense.ts"
import { SEASON_META, type Season } from "../../config/seasons.ts"
import { isClassicSkinSearch } from "../../config/uiSkinFlags.ts"
import type {
  Siege25dSettlementView,
  Siege25dSfxEvent,
  Siege25dState,
  Siege25dTrapId,
  Siege25dUnitKind,
} from "../../config/siege25dTypes.ts"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import type { InternalConfig, InternalState } from "../../internal/types.ts"
import {
  REINFORCE_BATCH_SIZE,
  SIEGE_MECHANISMS,
  createRealtimeSiegeState,
  dispatchReinforcement,
  realtimeAliveCount,
  retreatRealtimeSiege,
  settleRealtimeSiege,
  stepRealtimeSiege,
  triggerSiegeMechanism,
  type RealtimeSiegeSettlement,
  type RealtimeSiegeState,
  type SiegeMechanismId,
} from "../../combat/realtimeSiege.ts"
import {
  SIEGE_25D_WAVES,
  computeSiege25dCasualties,
  createSiege25dState,
  deploySiege25dReinforcement,
  orderSiege25dFocus,
  orderSiege25dMacro,
  orderSiege25dMove,
  pauseSiege25d,
  retreatSiege25d,
  selectSiege25dSquad,
  settleSiege25d,
  startSiege25d,
  stepSiege25dInPlace,
  toggleSiege25dSpeed,
  triggerSiege25dTrap,
} from "../../combat/siege25dEngine.ts"
import { NorthGateSiege25dModal } from "../city/NorthGateSiege25dModal.tsx"
import { loadSiege25dImages, type LoadedSiege25dImages } from "../city/skins/siege25d/siege25dAssets.ts"
import {
  computeSiege25dViewport,
  createSiege25dRenderCache,
  hitTestSiege25dUnit,
  renderSiege25dFrame,
  screenToIsoGrid,
  type Siege25dRenderCache,
} from "./siege25dRenderer.ts"
import { preloadSiege25dKinds } from "./siege25dUnitSheets.ts"

export interface RealtimeSiegeViewProps {
  waveNumber: number
  gateLevel: number
  season: Season | null
  eventDefenseBonus: number
  roster: RosterState
  internal: InternalState
  generalConfig: GeneralConfig
  internalConfig: InternalConfig
  onApply: (result: { roster: RosterState; internal: InternalState }) => void
  getLatestRoster?: () => RosterState
  getLatestInternal?: () => InternalState
  onClose: () => void
  onGoMoshouForge?: () => void
  onLog?: (text: string) => void
}

function shouldUseLegacySiege(): boolean {
  if (typeof window === "undefined") return false
  const search = window.location.search
  if (isClassicSkinSearch(search)) return true
  return new URLSearchParams(search).get("siege") === "legacy"
}

/**
 * WP-49B／2.5D「北門告急」即時守城戰入口。
 * 預設啟用 2.5D 等距輕量 RTS 小隊微操；`?siege=legacy` 或 `?skin=classic` 安全回退舊版三路守城。
 */
export function RealtimeSiegeView(props: RealtimeSiegeViewProps) {
  if (shouldUseLegacySiege()) return <LegacyRealtimeSiegeView {...props} />
  return <Siege25dHost {...props} />
}

function siegeUnitKindToAudioRole(kind: Siege25dUnitKind): string {
  switch (kind) {
    case "hero":
    case "blade":
    case "eBlade":
      return "blade"
    case "shield":
    case "eShield":
    case "eLadder":
      return "shield"
    case "halberd":
    case "eHalberd":
    case "eBoss":
      return "halberd"
    case "bow":
    case "eBow":
      return "bow"
    case "cavalry":
    case "eCav":
      return "cavalry"
    case "scholar":
      return "scholar"
    case "beast":
      return "beast"
    case "eRam":
      return "shield"
  }
}

interface SfxThrottleState {
  lastByKey: Record<string, number>
  recentCombatTs: number[]
}

const SFX_COOLDOWN_MS: Readonly<Record<string, number>> = {
  select: 60,
  move: 90,
  focus: 90,
  macro: 140,
  attack: 115,
  hit: 95,
  wall_hit: 240,
  unit_down: 180,
  log_hit: 130,
  oil_impact: 180,
  wave_warn: 600,
}

const MAX_COMBAT_SFX_WINDOW = 4
const COMBAT_SFX_WINDOW_MS = 220

function consumeSiegeSfxQueue(queue: Siege25dSfxEvent[], nowMs: number, throttle: SfxThrottleState): void {
  if (queue.length === 0) return
  // 清理過期同音視窗
  while (throttle.recentCombatTs.length > 0 && nowMs - throttle.recentCombatTs[0]! > COMBAT_SFX_WINDOW_MS) {
    throttle.recentCombatTs.shift()
  }

  for (let i = 0; i < queue.length; i += 1) {
    const ev = queue[i]!
    const cooldown = SFX_COOLDOWN_MS[ev.kind] ?? 0
    const prev = throttle.lastByKey[ev.kind] ?? -1e9
    if (cooldown > 0 && nowMs - prev < cooldown) continue

    const isCombatNoise = ev.kind === "attack" || ev.kind === "hit" || ev.kind === "unit_down"
    if (isCombatNoise && throttle.recentCombatTs.length >= MAX_COMBAT_SFX_WINDOW) continue

    throttle.lastByKey[ev.kind] = nowMs
    if (isCombatNoise) throttle.recentCombatTs.push(nowMs)

    switch (ev.kind) {
      case "battle_start":
        playSfx("battle_start")
        break
      case "wave_warn":
        playSiegeSfx("wave_warn")
        break
      case "select":
        playSfx("battle_select")
        break
      case "move":
        playSfx("unit_move_foot")
        break
      case "focus":
        playSfx("battle_select")
        playSfx("unit_move_foot")
        break
      case "macro":
        playSfx(ev.mode === "attackAll" ? "battle_start" : "unit_move_foot")
        break
      case "trap":
        if (ev.trapId === "oil") playSiegeSfx("oil_cast")
        else if (ev.trapId === "log") playSiegeSfx("log_roll")
        else playSiegeSfx("rally_horn")
        break
      case "oil_impact":
        playSiegeSfx("oil_impact")
        break
      case "log_hit":
        playSiegeSfx("log_hit")
        break
      case "reinforce":
        playSfx("city_recruit")
        playSfx("battle_start")
        break
      case "attack":
        playBattleStrike(siegeUnitKindToAudioRole(ev.unitKind), "atk")
        break
      case "hit":
        if (ev.heavy) playSfx("hit_crit")
        else playBattleStrike(siegeUnitKindToAudioRole(ev.unitKind), "hit")
        break
      case "wall_hit":
        if (ev.isRam) playSiegeSfx("ram_wall_hit")
        else playBattleStrike("shield", "hit")
        break
      case "unit_down":
        playSfx("unit_down")
        break
    }
  }
  queue.length = 0
}

function buildHudView(s: Siege25dState): Siege25dState {
  return {
    ...s,
    cooldowns: { ...s.cooldowns },
    barrackTroops: { ...s.barrackTroops },
    units: s.units.map((u) => ({ ...u })),
    logs: s.logs.slice(),
  }
}

function Siege25dHost({
  waveNumber,
  gateLevel,
  season,
  eventDefenseBonus,
  roster,
  internal,
  generalConfig,
  internalConfig,
  onApply,
  getLatestRoster,
  getLatestInternal,
  onClose,
  onGoMoshouForge,
  onLog,
}: RealtimeSiegeViewProps) {
  const [hudState, setHudState] = useState<Siege25dState>(() =>
    createSiege25dState({ waveNumber, gateLevel, season, eventDefenseBonus, roster, generalConfig }),
  )
  const [settled, setSettled] = useState<Siege25dSettlementView | null>(null)
  const [audioMuted, setAudioMutedState] = useState<boolean>(() => getAudioSettings().muted)
  const entrySnapshotRef = useRef({ roster, internal })
  const simRef = useRef<Siege25dState>(hudState)
  const settledDoneRef = useRef(false)
  const imagesRef = useRef<LoadedSiege25dImages | null>(null)
  const renderCacheRef = useRef<Siege25dRenderCache>(createSiege25dRenderCache())
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 1280, h: 720 })
  const hoverRef = useRef<{ gx: number; gy: number; enemyId: number | null }>({ gx: -1, gy: -1, enemyId: null })
  const sfxThrottleRef = useRef<SfxThrottleState>({ lastByKey: {}, recentCombatTs: [] })

  // 訂閱全域音訊靜音狀態，頂欄靜音鈕即時同步
  useEffect(() => {
    setAudioMutedState(getAudioSettings().muted)
    return subscribeAudio((settings) => {
      setAudioMutedState(settings.muted)
    })
  }, [])

  // 載入豆包 5 圖＋按需預載在場與前兩波單位 22 幀動態 Spritesheet
  useEffect(() => {
    imagesRef.current = loadSiege25dImages()
    const initialKinds = new Set<Siege25dUnitKind>()
    for (const u of simRef.current.units) initialKinds.add(u.kind)
    for (const wave of SIEGE_25D_WAVES) {
      for (const entry of wave.entries) initialKinds.add(entry.kind)
    }
    preloadSiege25dKinds([...initialKinds])
    playBgm("boss_siege")
    return () => {
      playBgm("city")
    }
  }, [])

  // ResizeObserver 取代每幀 getBoundingClientRect()，消除排版抖動
  const resizeObserverRef = useRef<ResizeObserver | null>(null)
  const onBindCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    if (resizeObserverRef.current) {
      resizeObserverRef.current.disconnect()
      resizeObserverRef.current = null
    }
    canvasRef.current = canvas
    if (!canvas) return
    const syncSize = (w: number, h: number) => {
      if (w > 0 && h > 0) {
        canvasSizeRef.current.w = Math.round(w)
        canvasSizeRef.current.h = Math.round(h)
      }
    }
    const rect = canvas.getBoundingClientRect()
    syncSize(rect.width || 1280, rect.height || 720)
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver((entries) => {
        const entry = entries[0]
        if (!entry) return
        syncSize(entry.contentRect.width, entry.contentRect.height)
      })
      ro.observe(canvas)
      resizeObserverRef.current = ro
    }
  }, [])

  const syncHudImmediate = useCallback((next: Siege25dState) => {
    simRef.current = next
    consumeSiegeSfxQueue(next.sfxEvents, performance.now(), sfxThrottleRef.current)
    preloadSiege25dKinds(next.units.map((u) => u.kind))
    setHudState(buildHudView(next))
  }, [])

  // 結算與勝負史詩配樂切換
  const settleIfEnded = useCallback(
    (state: Siege25dState) => {
      const isEnded = state.status === "victory" || state.status === "defeat" || state.status === "retreat"
      if (!isEnded || settledDoneRef.current) return
      settledDoneRef.current = true
      const result = settleSiege25d(
        state,
        getLatestRoster ? getLatestRoster() : entrySnapshotRef.current.roster,
        getLatestInternal ? getLatestInternal() : entrySnapshotRef.current.internal,
        internalConfig,
        Date.now(),
      )
      onApply({ roster: result.roster, internal: result.internal })
      onLog?.(result.summaryText)
      playBgm(result.victory ? "victory" : "defeat")
      playSfx(result.victory ? "quest_complete" : "ui_denied")
      setSettled(result)
      setHudState(buildHudView(state))
    },
    [getLatestRoster, getLatestInternal, internalConfig, onApply, onLog],
  )

  // 單一 60fps 主迴圈：固定步長物理＋插值渲染＋分層 SFX 消費＋4–5Hz 節流 HUD 同步
  useEffect(() => {
    const FIXED_DT = 1 / 60
    const MAX_SUBSTEPS = 5
    const HUD_COMMIT_MS = 220
    let rafId = 0
    let lastTs = performance.now()
    let acc = 0
    let lastHudTs = lastTs

    const loop = (nowTs: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (nowTs - lastTs) / 1000))
      lastTs = nowTs

      const state = simRef.current
      const active = state.status === "fighting" || state.status === "prep"
      let prevWaves = state.wavesSpawned

      if (active) {
        acc += rawDt
        let substeps = 0
        while (acc >= FIXED_DT && substeps < MAX_SUBSTEPS && (state.status === "fighting" || state.status === "prep")) {
          stepSiege25dInPlace(state, FIXED_DT)
          acc -= FIXED_DT
          substeps += 1
        }
        if (acc > FIXED_DT * MAX_SUBSTEPS) acc = 0

        consumeSiegeSfxQueue(state.sfxEvents, nowTs, sfxThrottleRef.current)

        const done = state.status === "victory" || state.status === "defeat" || state.status === "retreat"
        if (done) {
          settleIfEnded(state)
        } else if (state.wavesSpawned !== prevWaves || nowTs - lastHudTs >= HUD_COMMIT_MS) {
          prevWaves = state.wavesSpawned
          lastHudTs = nowTs
          setHudState(buildHudView(state))
        }
      } else {
        acc = 0
        settleIfEnded(state)
      }

      // 60fps 插值繪製（單一迴圈內直繪，零雙 RAF）
      const canvas = canvasRef.current
      const images = imagesRef.current
      if (canvas && images) {
        const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
        const vp = computeSiege25dViewport(canvasSizeRef.current.w, canvasSizeRef.current.h, dpr, images.bg)
        const targetW = Math.round(vp.w * vp.dpr)
        const targetH = Math.round(vp.h * vp.dpr)
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW
          canvas.height = targetH
        }
        const ctx = canvas.getContext("2d")
        if (ctx) {
          const alpha = active ? Math.min(1, acc / FIXED_DT) : 1
          renderSiege25dFrame(
            ctx,
            vp,
            state,
            nowTs,
            hoverRef.current.gx,
            hoverRef.current.gy,
            hoverRef.current.enemyId,
            images,
            alpha,
            renderCacheRef.current,
          )
        }
      }

      rafId = window.requestAnimationFrame(loop)
    }

    rafId = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(rafId)
  }, [settleIfEnded])

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const k = ev.key.toLowerCase()
      const cur = simRef.current
      if (k === " ") {
        ev.preventDefault()
        syncHudImmediate(cur.status === "fighting" ? pauseSiege25d(cur) : startSiege25d(cur))
      } else if (k === "q") {
        const res = triggerSiege25dTrap(cur, "oil")
        if (res.ok) syncHudImmediate(res.state)
      } else if (k === "w") {
        const res = triggerSiege25dTrap(cur, "log")
        if (res.ok) syncHudImmediate(res.state)
      } else if (k === "e") {
        const res = triggerSiege25dTrap(cur, "rally")
        if (res.ok) syncHudImmediate(res.state)
      } else if (k === "a") {
        syncHudImmediate(orderSiege25dMacro(cur, "attackAll"))
      } else if (k === "r") {
        syncHudImmediate(orderSiege25dMacro(cur, "recallAll"))
      } else if (k >= "1" && k <= "6") {
        const ally = cur.units.filter((u) => u.side === "ally" && u.hp > 0)[Number(k) - 1]
        if (ally) syncHudImmediate(selectSiege25dSquad(cur, ally.id))
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [syncHudImmediate])

  const onPointerCanvas = useCallback(
    (sx: number, sy: number, isClick: boolean) => {
      const bg = imagesRef.current?.bg ?? null
      const vp = computeSiege25dViewport(canvasSizeRef.current.w, canvasSizeRef.current.h, 1, bg)
      const cur = simRef.current
      const enemyHit = hitTestSiege25dUnit(vp, cur, sx, sy, "enemy")
      const g = screenToIsoGrid(vp, sx, sy)
      if (isClick) {
        const allyHit = hitTestSiege25dUnit(vp, cur, sx, sy, "ally")
        if (allyHit) {
          syncHudImmediate(selectSiege25dSquad(cur, allyHit.id))
        } else if (enemyHit) {
          syncHudImmediate(orderSiege25dFocus(cur, enemyHit.id))
        } else if (g.gx >= 0.45 && g.gx <= 9.65 && g.gy >= 0.1 && g.gy <= 5.9) {
          syncHudImmediate(orderSiege25dMove(cur, g.gx, g.gy))
        }
      }
      hoverRef.current = { gx: g.gx, gy: g.gy, enemyId: enemyHit?.id ?? null }
    },
    [syncHudImmediate],
  )

  const handleClose = () => {
    playBgm("city")
    onClose()
  }

  const handleGoForge = () => {
    playBgm("city")
    if (onGoMoshouForge) onGoMoshouForge()
    else onClose()
  }

  const handleTrap = (id: Siege25dTrapId) => {
    const res = triggerSiege25dTrap(simRef.current, id)
    if (!res.ok) {
      playSfx("ui_denied")
      return
    }
    syncHudImmediate(res.state)
  }

  const handleReinforce = (unit: NorthGateTroopUnit) => {
    const res = deploySiege25dReinforcement(simRef.current, unit)
    if (!res.ok) {
      playSfx("ui_denied")
      syncHudImmediate(res.state)
      return
    }
    syncHudImmediate(res.state)
  }

  const handleToggleAudioMute = () => {
    const next = setAudioMuted(!getAudioSettings().muted)
    setAudioMutedState(next.muted)
  }

  return (
    <NorthGateSiege25dModal
      sim={hudState}
      casualties={computeSiege25dCasualties(hudState)}
      season={season}
      settled={settled}
      audioMuted={audioMuted}
      onBindCanvas={onBindCanvas}
      onPointerCanvas={onPointerCanvas}
      onStart={() => syncHudImmediate(startSiege25d(simRef.current))}
      onPause={() => syncHudImmediate(pauseSiege25d(simRef.current))}
      onToggleSpeed={() => syncHudImmediate(toggleSiege25dSpeed(simRef.current))}
      onToggleAudioMute={handleToggleAudioMute}
      onRetreat={() => {
        const next = retreatSiege25d(simRef.current)
        syncHudImmediate(next)
        settleIfEnded(next)
      }}
      onSelectSquad={(id) => syncHudImmediate(selectSiege25dSquad(simRef.current, id))}
      onMacro={(mode) => syncHudImmediate(orderSiege25dMacro(simRef.current, mode))}
      onTrap={handleTrap}
      onReinforce={handleReinforce}
      onGoMoshouForge={handleGoForge}
      onClose={handleClose}
    />
  )
}

function LegacyRealtimeSiegeView({
  waveNumber,
  gateLevel,
  season,
  eventDefenseBonus,
  roster,
  internal,
  generalConfig,
  internalConfig,
  onApply,
  getLatestRoster,
  getLatestInternal,
  onClose,
  onGoMoshouForge,
  onLog,
}: RealtimeSiegeViewProps) {
  const [sim, setSim] = useState<RealtimeSiegeState>(() =>
    createRealtimeSiegeState({
      waveNumber,
      gateLevel,
      season,
      eventDefenseBonus,
      roster,
      generalConfig,
    }),
  )
  const [settled, setSettled] = useState<RealtimeSiegeSettlement | null>(null)
  const entrySnapshotRef = useRef({ roster, internal })
  const simRef = useRef(sim)
  const settledDoneRef = useRef(false)

  useEffect(() => {
    playBgm("boss_siege")
    return () => {
      playBgm("city")
    }
  }, [])

  useEffect(() => {
    if (sim.status !== "fighting") {
      if (!settledDoneRef.current) {
        settledDoneRef.current = true
        const result = settleRealtimeSiege(
          sim,
          getLatestRoster ? getLatestRoster() : entrySnapshotRef.current.roster,
          getLatestInternal ? getLatestInternal() : entrySnapshotRef.current.internal,
          internalConfig,
          Date.now(),
        )
        onApply({ roster: result.roster, internal: result.internal })
        onLog?.(result.summaryText)
        playSfx(result.victory ? "quest_complete" : "ui_denied")
        setSettled(result)
      }
      return
    }

    const FIXED_DT = 1 / 60
    const MAX_SUBSTEPS = 5
    const COMMIT_MS = 50
    let rafId = 0
    let lastTs = performance.now()
    let acc = 0
    let lastCommitTs = lastTs
    const loop = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0, (nowTs - lastTs) / 1000))
      lastTs = nowTs
      acc += dt
      let state = simRef.current
      let stepped = false
      let substeps = 0
      while (acc >= FIXED_DT && substeps < MAX_SUBSTEPS && state.status === "fighting") {
        state = stepRealtimeSiege(state, FIXED_DT)
        acc -= FIXED_DT
        substeps += 1
        stepped = true
      }
      if (acc > FIXED_DT * MAX_SUBSTEPS) acc = 0
      if (stepped) {
        simRef.current = state
        if (state.status !== "fighting" || nowTs - lastCommitTs >= COMMIT_MS) {
          lastCommitTs = nowTs
          setSim(state)
        }
      }
      if (state.status === "fighting") {
        rafId = window.requestAnimationFrame(loop)
      }
    }
    rafId = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(rafId)
  }, [sim.status, internalConfig, onApply, onLog])

  const handleDispatch = (unit: string) => {
    const res = dispatchReinforcement(simRef.current, unit)
    if (!res.ok) {
      playSfx("ui_denied")
      return
    }
    playSfx("city_recruit")
    simRef.current = res.state
    setSim(res.state)
  }

  const handleMechanism = (id: SiegeMechanismId) => {
    const res = triggerSiegeMechanism(simRef.current, id)
    if (!res.ok) {
      playSfx("ui_denied")
      return
    }
    playSfx("forge_hit")
    simRef.current = res.state
    setSim(res.state)
  }

  const handleRetreat = () => {
    if (simRef.current.status !== "fighting") return
    const next = retreatRealtimeSiege(simRef.current)
    simRef.current = next
    setSim(next)
  }

  const exitToCity = () => {
    playBgm("city")
    onClose()
  }

  const exitToMoshouForge = () => {
    playBgm("city")
    if (onGoMoshouForge) onGoMoshouForge()
    else onClose()
  }

  const wallPct = sim.wallMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((sim.wallHp / sim.wallMaxHp) * 100))) : 0
  const alliesCount = sim.units.filter((u) => u.side === "ally").reduce((sum, u) => sum + realtimeAliveCount(u), 0)
  const enemiesCount = sim.units.filter((u) => u.side === "enemy").reduce((sum, u) => sum + realtimeAliveCount(u), 0)
  const shakeOffset = sim.vfx.shakeSec > 0 ? Math.sin(sim.vfx.shakeSec * 45) * 3 : 0

  return (
    <div
      data-ui-id="realtime_siege_view"
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: STYLE.border,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        overflow: "hidden",
        transform: shakeOffset !== 0 ? `translate(${shakeOffset}px, ${-shakeOffset * 0.5}px)` : undefined,
      }}
    >
      {/* 頂部戰報與波次進度列 */}
      <header
        data-ui-id="rt_siege_header"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "8px 14px",
          background: STYLE.panel,
          borderBottom: `2px solid ${STYLE.gold}`,
          flexWrap: "wrap",
          flex: "0 0 auto",
        }}
      >
        <span style={{ color: STYLE.cinnabar, fontSize: 16, fontWeight: 700, letterSpacing: 2 }}>
          北門告急 · 即時馳援守城戰
        </span>
        <span
          data-ui-id="rt_wave_badge"
          style={{
            background: STYLE.panelRaise,
            border: `1px solid ${STYLE.gold}`,
            padding: "2px 8px",
            fontFamily: STYLE.fontValue,
            fontSize: 12,
            color: STYLE.gold,
          }}
        >
          波次 {sim.wavesSpawned}/{sim.wavesTotal}
        </span>
        <span style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.text }}>
          戰時 {Math.floor(sim.elapsedSec)} 秒
        </span>
        <span style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.complete }}>
          我軍在場 {alliesCount} · 敵軍殘餘 {enemiesCount}
        </span>
        {season === "winter" ? (
          <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.complete, border: `1px solid ${STYLE.complete}`, padding: "2px 6px" }}>
            {SEASON_META.winter.shortName}城防 +20%
          </span>
        ) : null}
        {sim.eventDefenseBonus > 0 ? (
          <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.building, border: `1px solid ${STYLE.building}`, padding: "2px 6px" }}>
            奇遇城防 +{Math.round(sim.eventDefenseBonus * 100)}%
          </span>
        ) : null}
        <button
          type="button"
          data-ui-id="rt_retreat"
          disabled={sim.status !== "fighting"}
          onClick={handleRetreat}
          style={{
            marginLeft: "auto",
            background: STYLE.panelRaise,
            color: sim.status === "fighting" ? STYLE.cinnabar : STYLE.textMuted,
            border: `1px solid ${STYLE.cinnabar}`,
            padding: "5px 12px",
            fontFamily: STYLE.fontTitle,
            fontSize: 12,
            cursor: sim.status === "fighting" ? "pointer" : "default",
          }}
        >
          鳴金撤退
        </button>
      </header>

      {/* 主戰場區：左側北門城牆 + 中央三線戰場 */}
      <div style={{ flex: 1, minHeight: 0, display: "flex", padding: 10, gap: 10 }}>
        {/* 左側北門城牆狀態卡 */}
        <aside
          data-ui-id="rt_wall_panel"
          style={{
            width: 210,
            flex: "0 0 210px",
            background: STYLE.panel,
            border: `2px solid ${STYLE.gold}`,
            padding: 10,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 14, color: STYLE.gold, borderBottom: `1px solid ${STYLE.border}`, paddingBottom: 4 }}>
            北門城牆 Lv.{sim.gateLevel}
          </div>
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 12 }}>
            耐久 {Math.round(sim.wallHp).toLocaleString()} / {sim.wallMaxHp.toLocaleString()}（{wallPct}%）
          </div>
          <div
            data-ui-id="rt_wall_bar"
            style={{ width: "100%", height: 14, background: STYLE.border, border: `1px solid ${STYLE.gold}` }}
          >
            <div
              style={{
                width: `${wallPct}%`,
                height: "100%",
                background: wallPct > 80 ? STYLE.complete : wallPct > 40 ? STYLE.building : STYLE.cinnabar,
              }}
            />
          </div>
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: wallPct > 80 ? STYLE.complete : STYLE.textMuted }}>
            {wallPct > 80 ? "金湯永固條件達成（>80% 加碼獎勵）" : "維持耐久高於 80% 可獲金湯永固"}
          </div>
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted, lineHeight: 1.5 }}>
            <div>守城減傷：{Math.round(sim.wallReduce * 100)}%</div>
            <div>箭塔齊射：{sim.towerDamage} 傷</div>
            <div>駐防主將：{sim.garrisonGeneralName ?? "無（空門）"}</div>
          </div>
          <div style={{ marginTop: "auto", fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted, maxHeight: 140, overflow: "auto" }}>
            {sim.logs.slice(-5).map((entry, idx) => (
              <div key={idx} style={{ marginBottom: 4 }}>
                · {entry}
              </div>
            ))}
          </div>
        </aside>

        {/* 中央三線即時戰場 */}
        <div
          data-ui-id="rt_battlefield"
          style={{
            flex: 1,
            minWidth: 0,
            position: "relative",
            background: STYLE.panelRaise,
            border: `2px solid ${STYLE.gold}`,
            display: "grid",
            gridTemplateRows: "repeat(3, 1fr)",
            gap: 4,
            padding: 8,
            overflow: "hidden",
          }}
        >
          {([0, 1, 2] as const).map((lane) => {
            const laneUnits = sim.units.filter((u) => u.lane === lane)
            return (
              <div
                key={lane}
                data-ui-id={`rt_lane_${lane}`}
                style={{
                  position: "relative",
                  background: STYLE.panel,
                  border: `1px solid ${STYLE.border}`,
                  display: "flex",
                  alignItems: "center",
                  overflow: "hidden",
                }}
              >
                {/* 城門防線標記 */}
                <div
                  style={{
                    position: "absolute",
                    left: "8%",
                    top: 0,
                    bottom: 0,
                    width: 4,
                    background: STYLE.gold,
                  }}
                />
                <span style={{ position: "absolute", left: 8, top: 4, fontSize: 10, color: STYLE.textMuted }}>
                  第 {lane + 1} 路防線
                </span>

                {/* 部隊單位 */}
                {laneUnits.map((unit) => {
                  const alive = realtimeAliveCount(unit)
                  const hpPct = Math.max(0, Math.min(100, Math.round((unit.hp / Math.max(1, unit.maxHp)) * 100)))
                  const isAlly = unit.side === "ally"
                  return (
                    <div
                      key={unit.id}
                      data-ui-id={`rt_unit_${unit.id}`}
                      style={{
                        position: "absolute",
                        left: `${Math.max(4, Math.min(92, unit.x * 100))}%`,
                        transform: "translateX(-50%)",
                        padding: "3px 6px",
                        background: isAlly ? STYLE.building : STYLE.cinnabar,
                        border: `1px solid ${isAlly ? STYLE.gold : STYLE.border}`,
                        color: STYLE.text,
                        fontSize: 11,
                        whiteSpace: "nowrap",
                        textAlign: "center",
                        zIndex: 2,
                      }}
                    >
                      <div style={{ fontWeight: 700 }}>{unit.label}</div>
                      <div style={{ fontFamily: STYLE.fontValue, fontSize: 10 }}>
                        {alive} 兵 · {hpPct}%
                      </div>
                    </div>
                  )
                })}

                {/* 特效層（僅受 vfxFlags 啟用時產生） */}
                {sim.vfx.events
                  .filter((ev) => ev.lane === lane)
                  .map((ev) => (
                    <span
                      key={ev.id}
                      data-ui-id={`rt_vfx_${ev.kind}`}
                      style={{
                        position: "absolute",
                        left: `${ev.xNorm * 100}%`,
                        transform: "translateX(-50%)",
                        padding: "2px 6px",
                        background: ev.kind === "oil_fire" ? STYLE.cinnabar : STYLE.gold,
                        color: STYLE.border,
                        fontSize: 11,
                        fontWeight: 700,
                        zIndex: 4,
                        pointerEvents: "none",
                      }}
                    >
                      {ev.kind === "oil_fire"
                        ? "烈火焚陣"
                        : ev.kind === "log_rock"
                          ? "滾木震退"
                          : ev.kind === "rally_drum"
                            ? "鼓聲震天"
                            : ev.kind === "arrow_volley"
                              ? "箭雨齊射"
                              : ev.kind === "gate_hit"
                                ? "城門震顫"
                                : "交鋒"}
                    </span>
                  ))}
              </div>
            )
          })}

          {sim.vfx.rallyBannerSec > 0 ? (
            <div
              data-ui-id="rt_rally_banner"
              style={{
                position: "absolute",
                top: 10,
                left: "50%",
                transform: "translateX(-50%)",
                background: STYLE.gold,
                color: STYLE.border,
                padding: "4px 14px",
                fontSize: 13,
                fontWeight: 700,
                zIndex: 6,
                pointerEvents: "none",
              }}
            >
              全軍鼓舞生效中（攻 +35% · 速 +20%）
            </div>
          ) : null}
        </div>
      </div>

      {/* 底部：城防 3 機關技能 + 開閘抽兵 7 兵種即時庫存 */}
      <footer
        data-ui-id="rt_siege_controls"
        style={{
          background: STYLE.panel,
          borderTop: `2px solid ${STYLE.gold}`,
          padding: "8px 14px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          flex: "0 0 auto",
        }}
      >
        {/* 三大城防機關冷卻鈕 */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: STYLE.gold, marginRight: 4 }}>城防機關：</span>
          {SIEGE_MECHANISMS.map((mech) => {
            const cd = sim.cooldowns[mech.id] ?? 0
            const ready = cd <= 0.05 && sim.status === "fighting"
            return (
              <button
                key={mech.id}
                type="button"
                data-ui-id={`rt_skill_${mech.id}`}
                disabled={!ready}
                title={mech.desc}
                onClick={() => handleMechanism(mech.id)}
                style={{
                  minWidth: 150,
                  padding: "7px 12px",
                  background: ready ? STYLE.gold : STYLE.queued,
                  color: ready ? STYLE.border : STYLE.textMuted,
                  border: `1px solid ${STYLE.border}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: ready ? "pointer" : "not-allowed",
                }}
              >
                {mech.name}
                {cd > 0.05 ? `（${Math.ceil(cd)}s）` : `（CD ${mech.cooldownSec}s）`}
              </button>
            )
          })}
        </div>

        {/* 底部常駐徵兵營 7 兵種即時庫存「開閘抽兵」 */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: STYLE.gold, marginRight: 4 }}>開閘抽兵：</span>
          {NORTH_GATE_TROOP_UNITS.map((unit) => {
            const stock = sim.barrackTroops[unit] ?? 0
            const batch = Math.min(stock, REINFORCE_BATCH_SIZE[unit])
            const disabled = stock <= 0 || sim.status !== "fighting"
            return (
              <button
                key={unit}
                type="button"
                data-ui-id={`rt_dispatch_${unit}`}
                disabled={disabled}
                onClick={() => handleDispatch(unit)}
                style={{
                  flex: "1 1 112px",
                  padding: "6px 8px",
                  background: disabled ? STYLE.border : STYLE.panelRaise,
                  color: disabled ? STYLE.textMuted : STYLE.text,
                  border: `1px solid ${disabled ? STYLE.queued : STYLE.gold}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: 12,
                  cursor: disabled ? "not-allowed" : "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 2,
                }}
              >
                <span>
                  {NORTH_GATE_UNIT_LABELS[unit]}
                  {batch > 0 ? ` +${batch}` : ""}
                </span>
                <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: disabled ? STYLE.textMuted : STYLE.complete }}>
                  營存 {stock.toLocaleString()}
                </span>
              </button>
            )
          })}
        </div>
      </footer>

      {/* 戰果結算彈窗 */}
      {settled ? (
        <div
          data-ui-id="rt_siege_settle"
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 40,
            display: "grid",
            placeItems: "center",
            backdropFilter: "brightness(0.55)",
            padding: 16,
          }}
        >
          <div
            style={{
              width: 540,
              maxWidth: "100%",
              background: STYLE.panel,
              border: `2px solid ${STYLE.gold}`,
              boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
              padding: 18,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 20, color: settled.victory ? STYLE.complete : STYLE.cinnabar }}>
                {settled.victory ? "北門守城大捷" : sim.status === "retreat" ? "鳴金退入北門" : "北門城防告破"}
              </h2>
              {settled.bastionBonus ? (
                <span
                  data-ui-id="rt_bastion_badge"
                  style={{
                    background: STYLE.gold,
                    color: STYLE.border,
                    padding: "3px 10px",
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  金湯永固 · 加碼賞賜
                </span>
              ) : null}
            </div>

            <div style={{ fontFamily: STYLE.fontValue, fontSize: 13, lineHeight: 1.7 }}>
              <div>城牆剩餘耐久：{settled.wallHp.toLocaleString()} / {settled.wallMaxHp.toLocaleString()}（{settled.wallPct}%）</div>
              <div>殘存援軍退返徵兵營：{settled.returnedTotal.toLocaleString()} 人</div>
              <div>北門駐軍留存：{settled.garrisonTotal.toLocaleString()} 人</div>
              {settled.victory ? (
                <div style={{ color: STYLE.gold }}>
                  獲得：墨守勳章 +{settled.medalsEarned}、刀幣 +{settled.coinEarned}、生鐵 +{settled.ironEarned}、精鐵碎片 +{settled.shardsEarned}
                </div>
              ) : (
                <div style={{ color: STYLE.cinnabar }}>
                  損失：刀幣 -{settled.coinLost}、糧草 -{settled.foodLost}（其餘兵將資源全數保全）
                </div>
              )}
            </div>

            <div
              data-ui-id="rt_moshou_hint"
              style={{
                background: STYLE.panelRaise,
                border: `1px solid ${STYLE.gold}`,
                padding: "8px 10px",
                fontFamily: STYLE.fontValue,
                fontSize: 12,
                color: STYLE.gold,
              }}
            >
              {MOSHOU_FORGE_HINT}
            </div>

            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <button
                type="button"
                data-ui-id="rt_goto_moshou_forge"
                onClick={exitToMoshouForge}
                style={{
                  flex: 1,
                  padding: "9px 12px",
                  background: STYLE.gold,
                  color: STYLE.border,
                  border: `1px solid ${STYLE.border}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                前往工坊 · 墨守鍛造
              </button>
              <button
                type="button"
                data-ui-id="rt_settle_back"
                onClick={exitToCity}
                style={{
                  flex: 1,
                  padding: "9px 12px",
                  background: STYLE.panelRaise,
                  color: STYLE.text,
                  border: `1px solid ${STYLE.gold}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                返回主城
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
