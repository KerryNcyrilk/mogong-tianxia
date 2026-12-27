import { Component, type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button.tsx"
import { chromeSprites, commandPodium, commandPodium1x, type FieldId } from "../art/manifest.ts"
import { createBattle, isAlive, sideHp, step, type BattleState } from "../combat/battle.ts"
import {
  activeUnitId,
  applyCommand,
  autoCommands,
  aliveTroops,
  createBoard,
  effectiveMove,
  effectiveRange,
  pathTo,
  reachable,
  retreat,
  hasAttackTarget,
  frontlinePendingId,
  isFrontlineUnit,
  needsCharge,
  chargeVerb,
  settleSides,
  type BoardState,
  type BoardUnit,
  type SiegeBoardInit,
} from "../combat/board.ts"
import type { FormationPref } from "../general/formationPref.ts"
import { cellKey } from "../combat/grid.ts"
import { modifierOf, victoryLine } from "../config/stageModifiers.ts"
import { formatStrikePreview, previewStrike, RAGE_MAX } from "../combat/board.ts"
import { bossTelegraph } from "../combat/telegraph.ts"
import { ultimateAimsCell, ultimateCastsOnSelf, ultimateSkill } from "../combat/rage.ts"
import { getSkillUnlockLevel, isUnitSkillUnlocked, skillLockedNotice, sortSkillsByUnlockLevel } from "../config/skillUnlock.ts"
import { autoStepMs, foeStepMs } from "../combat/pacing.ts"
import { UNIT_LABEL } from "../combat/initiative.ts"
import { formatDamage, formatEvent, formatWinner, squadName } from "../sandbox/format.ts"
import { createScenario } from "../sandbox/scenario.ts"
import type { SkillRef, Squad } from "../combat/types.ts"
import { useSanguoBattleBarActive } from "../config/uiSkinFlags.ts"
import {
  COMBAT_TUTORIAL_KEY,
  COMBAT_TUTORIAL_LINES,
  combatTutorialButtonMeta,
  resolveCombatTutorialActionStep,
  resolveCombatTutorialPageStep,
  type CombatTutorialPage,
} from "./combatTutorialState.ts"
import { SanguoBattleBottomHud } from "./battle/SanguoBattleActionBar.tsx"
import { decalFor, pushDecal, type Decal } from "../vfx/decals.ts"
import { cutinFor } from "../vfx/cinema.ts"
import { CAMERA_TOTAL_MS } from "../vfx/camera.ts"
import {
  isCompactUltCutin,
  prefersReducedMotion,
  setCompactUltCutin,
  subscribeCompactUltCutin,
  vfxOn,
} from "../config/vfxFlags.ts"
import {
  buildActiveSkillVfx,
  resolveSkillVfxTrigger,
  skillVfxSpecOf,
  type ActiveSkillVfx,
} from "../vfx/skillVfx.ts"
import { CutinOverlay, DrumSealOverlay } from "./battle/CinemaOverlay.tsx"
import { SkillUltCutinOverlay, SkillVfxCanvasOverlay } from "./battle/SkillVfxOverlay.tsx"
import { GENERAL_CONFIG } from "../general/config.ts"
import { makeGeneral, statsOf } from "../general/engine.ts"
import { BattleCanvas } from "./BattleCanvas.tsx"
import { moveEvent, pruneVfx, queueFromLog, type VfxEvent } from "./battle/vfx.ts"
import { getAudioSettings, playBattleStrike, playSfx, setAudioMuted, stopBgm, subscribeAudio } from "../audio/audioManager.ts"
import { adjustBoardHit, stepAutoBoard } from "../dev/boardTune.ts"
import { PRESET_EVENT, loadPreset, presetToCss, type Board3DPreset } from "../dev/board3dPreset.ts"
import { TUTORIAL_HEROINE } from "../art/tutorialHeroine.ts"
import { STYLE } from "./city/tokens.ts"

class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="rounded-md border border-border bg-[#f3eadb] px-4 py-8 text-sm text-[#7c312c]">
          畫布沒有鋪開。戰報仍可單步，看出手順序與傷害。
        </p>
      )
    }
    return this.props.children
  }
}

/** B6 示範：把武將（禽滑釐 · 火計）接到棋盤上，走 B2 預留的技能接口。 */
function boardWithGeneral(): BoardState {
  const base = createBoard(createScenario())
  const record = makeGeneral("g_qinwuyang", GENERAL_CONFIG, 0)
  if (!record) return base
  const stats = statsOf(record, GENERAL_CONFIG)
  const skills = GENERAL_CONFIG.skills
    .filter((skill) => record.skills.includes(skill.id) && skill.kind === "active")
    .map((skill) => ({ id: skill.id, name: skill.name, range: skill.range ?? 1, power: skill.power ?? 1, cooldown: skill.cooldown ?? 1 }))
  const general = { id: record.id, name: record.name, atk: stats.atk, def: stats.def, skills }
  const caster = base.units.find((unit) => unit.side === "attacker" && unit.range >= 3)
  if (!caster) return base
  caster.skills = general.skills
  caster.generalAtk = general.atk
  caster.generalDef = general.def
  return { ...base, units: base.units.map((unit) => (unit.id === caster.id ? { ...caster } : unit)) }
}

function freshBattle(): BattleState {
  return createBattle(createScenario())
}

function toSquad(unit: BoardUnit): Squad {
  const hpPer = unit.hpPer > 0 ? unit.hpPer : Math.max(1, unit.maxHp / Math.max(1, unit.count))
  return {
    id: unit.id,
    side: unit.side,
    type: unit.type,
    atk: unit.atk,
    def: unit.def,
    count: aliveTroops({ hp: unit.hp, count: unit.count, hpPer }),
    hp: unit.hp,
    maxHp: unit.maxHp,
    hpPer,
    range: unit.range,
    move: unit.move,
    x: unit.x,
    y: unit.y,
    seq: unit.index,
    general: null,
  }
}

const REASON_TEXT: Record<string, string> = {
  "not-your-turn": "未到這支部隊行動。",
  "out-of-range": "目標不在射程內。",
  blocked: "這一步走不過去（超出移動力或被擋）。",
  "no-skill": "這支部隊沒有這個技能。",
  cooling: "技能尚在冷卻。",
  "no-mp": "精神力不足，先等回合回復。",
  "no-rage": "怒氣未滿，還不能施放怒氣技。",
  "skill-locked": "此技能尚未解鎖，需提升主將等級。",
  "frontline-first": "先動前排：刀兵／盾兵仍有部隊未行動，前排動完才到後排。",
  "not-charged": "弓兵要先拉弓、學者要先詠唱，完成準備後下一回合才可攻擊。",
}

/** P1 女俠戰鬥教學三步：移動 → 普攻 → 技能或待機，支援手動翻頁與戰報 log 自動推進；只喺第一關首次出現。 */
function HeroineCombatTutorial({ board, stageId }: { board: BoardState; stageId?: string }) {
  const [dismissed, setDismissed] = useState(() => {
    try { return Boolean(window.localStorage.getItem(COMBAT_TUTORIAL_KEY)) } catch { return false }
  })
  const [manualStep, setManualStep] = useState<CombatTutorialPage>(0)
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.innerWidth <= 480)
  useEffect(() => {
    if (typeof window === "undefined") return
    const onResize = () => setNarrow(window.innerWidth <= 480)
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])
  const actionStep = resolveCombatTutorialActionStep(board.log)
  const active = !dismissed && stageId === "s_yecun" && !board.over
  const persistDismiss = () => {
    setDismissed(true)
    try { window.localStorage.setItem(COMBAT_TUTORIAL_KEY, "1") } catch { /* 私隱模式忽略 */ }
  }
  useEffect(() => {
    if (!active || actionStep < 3) return
    try { window.localStorage.setItem(COMBAT_TUTORIAL_KEY, "1") } catch { /* 私隱模式忽略 */ }
  }, [active, actionStep])
  if (!active || actionStep >= 3) return null
  const pageStep = resolveCombatTutorialPageStep(actionStep, manualStep)
  const buttonMeta = combatTutorialButtonMeta(pageStep)
  return (
    // bottom 抬到底部操作列之上：卡放大後不得壓住技能／攻擊／待機，否則點不到。
    <div
      data-ui-id="heroine_combat_tutorial"
      style={
        narrow
          ? {
              position: "fixed",
              left: 8,
              right: 8,
              bottom: "clamp(58px, 8vh, 88px)",
              zIndex: 140,
              display: "flex",
              alignItems: "flex-end",
              gap: 6,
              pointerEvents: "none",
              maxWidth: "calc(100vw - 16px)",
            }
          : {
              position: "fixed",
              left: 12,
              bottom: "clamp(96px, 12vh, 128px)",
              zIndex: 140,
              display: "flex",
              alignItems: "flex-end",
              gap: 10,
              pointerEvents: "none",
              maxWidth: "92vw",
            }
      }
    >
      {/* WP-72：青禾戰鬥教學放大一檔（立繪與字級跟隨視口），窄屏（≤480px）縮為精簡佈局以免遮擋棋盤。 */}
      <img
        src={TUTORIAL_HEROINE}
        alt="墨氏·青禾"
        style={
          narrow
            ? { width: 64, flex: "0 0 64px", height: "auto", objectFit: "contain" }
            : { width: "clamp(104px, 9vw, 148px)", height: "auto", objectFit: "contain" }
        }
      />
      <div
        style={
          narrow
            ? {
                background: STYLE.panel,
                color: STYLE.text,
                border: `2px solid ${STYLE.gold}`,
                padding: "8px 10px",
                fontFamily: STYLE.fontTitle,
                fontSize: 12,
                lineHeight: 1.45,
                flex: 1,
                minWidth: 0,
                maxWidth: "100%",
                pointerEvents: "auto",
              }
            : {
                background: STYLE.panel,
                color: STYLE.text,
                border: `2px solid ${STYLE.gold}`,
                padding: "13px 16px",
                fontFamily: STYLE.fontTitle,
                fontSize: "clamp(14px, 1.5vw, 17px)",
                lineHeight: 1.75,
                maxWidth: "clamp(360px, 34vw, 470px)",
                pointerEvents: "auto",
              }
        }
      >
        <b style={{ color: STYLE.gold, fontSize: narrow ? 13 : "clamp(15px, 1.6vw, 18px)" }}>墨氏·青禾（戰鬥教學 {pageStep + 1}／3）</b>
        <div style={{ color: STYLE.textMuted, fontSize: narrow ? 11 : "clamp(12px, 1.2vw, 14px)" }}>打贏這一場，我才好把老師的圖卷交給你。</div>
        <div>{COMBAT_TUTORIAL_LINES[pageStep]}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: narrow ? 5 : 8, flexWrap: "wrap" }}>
          <button
            type="button"
            data-ui-id="heroine_combat_tutorial_next"
            onClick={() => {
              if (buttonMeta.dismiss) {
                persistDismiss()
              } else if (buttonMeta.nextManualStep !== null) {
                setManualStep(buttonMeta.nextManualStep)
              }
            }}
            style={{ background: STYLE.panelRaise, color: STYLE.text, border: `1px solid ${STYLE.gold}`, fontFamily: STYLE.fontTitle, cursor: "pointer", padding: "3px 12px" }}
          >
            {buttonMeta.label}
          </button>
          <button
            type="button"
            data-ui-id="heroine_combat_tutorial_close"
            onClick={persistDismiss}
            style={{ background: "transparent", color: STYLE.textMuted, border: `1px solid ${STYLE.border}`, fontFamily: STYLE.fontTitle, fontSize: narrow ? 11 : 12, cursor: "pointer", padding: "3px 9px" }}
          >
            略過教學
          </button>
        </div>
      </div>
    </div>
  )
}

/** B2 手動棋盤：一格一步移動／攻擊／待機，另有託管切換。B7 出征時由外部傳入 Squad[] 與結算回呼。 */
function ManualBoard({
  squads,
  onFinish,
  field = "yecun",
  stageId,
  siege,
  formationPref,
  onBoardReady,
  onBoardProgress,
  onBoardFail,
}: {
  squads?: readonly Squad[]
  onFinish?: (board: BoardState) => void
  field?: FieldId
  stageId?: string
  /** 北門烽火：守城參數（城防耐久／箭塔射界），缺省即標準戰役。 */
  siege?: SiegeBoardInit
  /** 方向一：主戰陣勢偏好（鋒矢陣首回合我軍移動 +1）。 */
  formationPref?: FormationPref
  /** 載入閘門：畫布與全部貼圖就緒才回呼，外層黑幕據此揭幕。 */
  onBoardReady?: () => void
  onBoardProgress?: (ratio: number) => void
  onBoardFail?: (reason: string) => void
} = {}) {
  const [board, setBoard] = useState<BoardState>(() =>
    squads
      ? siege
        ? createBoard(squads, stageId, siege)
        : createBoard(squads, stageId, undefined, formationPref)
      : boardWithGeneral(),
  )
  const sanguoBattleBar = useSanguoBattleBarActive()
  const boardRef = useRef(board)
  boardRef.current = board
  const [selected, setSelected] = useState<string | null>(null)
  const [notice, setNotice] = useState("")
  // WP-22D：讓「剛出手」的部隊換攻擊姿態（300ms 後回待機）。
  const [acting, setActing] = useState<ReadonlySet<string>>(new Set())
  // WP-41B：大招切屏與微運鏡（受 battleCinemaVfx 管控）。
  const [cutin, setCutin] = useState<{ generalId: string; name: string; line: string; system: "brawler" | "strategist"; key: number } | null>(null)
  const cutinKeyRef = useRef(0)
  // 21 招技能即時水墨特效 & 暗金大招真實立繪 Cut-in。
  const [activeSkillVfx, setActiveSkillVfx] = useState<ActiveSkillVfx | null>(null)
  const skillVfxKeyRef = useRef(0)
  const compactUlt = useSyncExternalStore(subscribeCompactUltCutin, isCompactUltCutin, () => false)
  const compactUltRef = useRef(compactUlt)
  compactUltRef.current = compactUlt
  const onSkillVfxDone = useCallback((doneKey: number) => {
    setActiveSkillVfx((prev) => (prev && prev.key === doneKey ? null : prev))
  }, [])
  const [cameraHot, setCameraHot] = useState(false)
  const actingTimer = useRef<number | null>(null)
  const flashActing = (id: string) => {
    setActing(new Set([id]))
    if (actingTimer.current) window.clearTimeout(actingTimer.current)
    actingTimer.current = window.setTimeout(() => setActing(new Set()), 300)
  }
  useEffect(
    () => () => {
      if (actingTimer.current) {
        window.clearTimeout(actingTimer.current)
        actingTimer.current = null
      }
    },
    [],
  )
  // WP-59B：撤退改為二次確認，避免誤按一鍵散陣。
  const [retreatAsk, setRetreatAsk] = useState(false)
  const [skillMode, setSkillMode] = useState<string | null>(null)
  const [ultimateMode, setUltimateMode] = useState(false)
  // WP-26 第 8 項：戰報抽屜，預設收合，避免擠佔棋盤。
  const [logOpen, setLogOpen] = useState(false)
  // WP-26A2：hover 可達格 → 最短路徑預覽；「攻擊」鈕開攻擊模式。
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null)
  const [attackHint, setAttackHint] = useState(false)
  // WP-34：戰場倍速（1×／2×）與即場靜音，倍速同步縮短託管與敵軍回合節奏。
  const [speed, setSpeed] = useState<1 | 2>(() => {
    try {
      return localStorage.getItem("mogong.battle.speed") === "2" ? 2 : 1
    } catch {
      return 1
    }
  })
  const [muted, setMuted] = useState(() => getAudioSettings().muted)
  useEffect(() => subscribeAudio((next) => setMuted(next.muted)), [])
  const toggleSpeed = () => {
    const next: 1 | 2 = speed === 1 ? 2 : 1
    setSpeed(next)
    try {
      localStorage.setItem("mogong.battle.speed", String(next))
    } catch {
      /* 私隱模式寫不得入 localStorage 時只影響記憶，不報錯 */
    }
  }
  const speedRef = useRef<1 | 2>(speed)
  speedRef.current = speed
  // P0：場上無敵人（board.over）即自動觸發結算，唔再卡空盤等玩家按鈕。
  const settledRef = useRef(false)
  const finishRef = useRef(onFinish)
  finishRef.current = onFinish
  // WP-26B：視覺事件佇列（受擊震動／傷害飄字／暴擊閃光），由日誌增量派生。
  const [vfx, setVfx] = useState<VfxEvent[]>([])
  const seenLogRef = useRef<number | null>(null)
  const vfxIdRef = useRef(1)

  useEffect(() => {
    if (!board.auto || board.over) return
    const timer = window.setInterval(() => {
      const current = boardRef.current
      if (current.over || !current.auto) return
      const next = stepAutoBoard(current)
      boardRef.current = next
      setBoard(next)
      for (const entry of next.log.slice(current.log.length)) {
        if (entry.kind !== "move" || !entry.to) continue
        const before = current.units.find((item) => item.id === entry.unitId)
        if (before) boardTrail({ x: before.x, y: before.y }, entry.to)
      }
      const fresh = next.log.slice(current.log.length).filter((entry) => entry.kind === "attack" || entry.kind === "skill")
      const last = fresh[fresh.length - 1]
      if (last) flashActing(last.unitId)
    }, autoStepMs(speed))
    return () => window.clearInterval(timer)
  }, [board.auto, board.over, speed])

  /**
   * HOTFIX-MANUAL-FOE：手動模式下，墨方全部動完 → settleSides 已把回合交去秦方，
   * 但舊版冇任何東西替秦方出手，於是 side 卡在 defender、玩家點咩都回
   * 「未到這支部隊行動」——體感就係「手動戰鬥唔識郁」。此處逐手代打（480ms 一手）。
   */
  const foeTurn = board.side === "defender" && !board.auto && !board.over
  useEffect(() => {
    if (!foeTurn) return
    const tick = () => {
      const current = boardRef.current
      if (current.over || current.auto || current.side !== "defender") return
      const command = autoCommands(current)[0]
      if (!command) {
        const settled = settleSides(current)
        boardRef.current = settled
        setBoard(settled)
        return
      }
      const result = applyCommand(current, command)
      if (!result.ok) {
        const settled = settleSides(current)
        boardRef.current = settled
        setBoard(settled)
        return
      }
      const adjusted = adjustBoardHit(current, result)
      boardRef.current = adjusted
      setBoard(adjusted)
      if (command.type === "move") {
        const before = current.units.find((item) => item.id === command.unitId)
        if (before) boardTrail({ x: before.x, y: before.y }, command.to)
      }
      const fresh = result.state.log.slice(current.log.length)
      const hit = fresh.find((entry) => entry.kind === "attack" || entry.kind === "skill")
      if (hit) {
        // WP-31B：按出手兵種發聲，唔再全兵種共用 atk_blade。
        const actor = current.units.find((unit) => unit.id === hit.unitId)
        playBattleStrike(actor?.type, "atk")
        flashActing(hit.unitId)
      }
      if (result.state.over) playSfx("unit_down")
    }
    const timer = window.setInterval(tick, foeStepMs(speed))
    return () => window.clearInterval(timer)
  }, [foeTurn, speed])

  // WP-82：保險——我方回合卻已無任何可動部隊時，重新結算持方，
  // 避免棋盤停在「可移動」但點任何部隊都無反應的死局。
  useEffect(() => {
    if (board.auto || board.over || board.side !== "attacker") return
    if (activeUnitId(board)) return
    setBoard((current) =>
      current.auto || current.over || current.side !== "attacker" || activeUnitId(current) ? current : settleSides(current),
    )
  }, [board])

  // WP-31：入場戰鬥鼓一次，唔跟回合重播。
  useEffect(() => {
    playSfx("battle_start")
  }, [])

  useEffect(() => {
    if (board.side === "defender") setSelected(null)
  }, [board.side])

  const squadList = useMemo(() => board.units.map(toSquad), [board])
  const activeAllyId = board.side === "attacker" && !board.auto && !board.over ? activeUnitId(board) : null
  const picked = selected ? board.units.find((unit) => unit.id === selected && unit.hp > 0) : undefined
  // 未選人時自動掛住「本回合應行動」的墨方部隊，一入場就見金框可行格，不用盲點。
  const mine = picked ?? board.units.find((unit) => unit.id === activeAllyId && unit.hp > 0)
  const actor = mine ?? board.units.find((unit) => unit.id === activeAllyId && unit.hp > 0)
  // WP-53F：本回合已移動的部隊進入 ACT 相，不再亮可行格，改為亮可打敵軍。
  const pendingOwn = board.pendingMove && board.pendingMove.unitId === mine?.id ? board.pendingMove : null
  const pendingUnit = pendingOwn ? board.units.find((unit) => unit.id === pendingOwn.unitId) : undefined
  const pendingStayed = Boolean(pendingOwn && pendingUnit && pendingUnit.x === pendingOwn.x && pendingUnit.y === pendingOwn.y)
  const moveCells = useMemo(() => {
    // WP-61C：已行動（attacked／skill／wait）的部隊不再亮可行格——否則選中狀態殘留會
    // 讓玩家以為「射完仍然可以再走」，實際提交只會被 acted 守衛擋回。
    if (!mine || board.auto || board.pendingMove || board.acted.includes(mine.id)) return new Set<string>()
    const set = new Set<string>()
    for (const key of reachable(board, mine.id).keys()) {
      if (key === cellKey(mine.x, mine.y)) continue
      set.add(key)
    }
    return set
  }, [board, mine])
  const attackCells = useMemo(() => {
    if (!mine || board.auto || board.acted.includes(mine.id)) return new Set<string>()
    const set = new Set<string>()
    const skill = mine.skills.find((item) => item.id === skillMode && (item.kind ?? "active") === "active")
    const range = skill ? skill.range : effectiveRange(board, mine)
    for (const unit of board.units) {
      if (unit.hp <= 0 || unit.side === mine.side) continue
      const dist = Math.abs(unit.x - mine.x) + Math.abs(unit.y - mine.y)
      if (dist <= range) set.add(cellKey(unit.x, unit.y))
    }
    return set
  }, [board, mine, skillMode])

  const damagePreview = useMemo(() => {
    if (!mine || board.auto || board.over || board.side !== "attacker" || !hoverCell || skillMode || ultimateMode) return null
    if (board.acted.includes(mine.id)) return null
    if (needsCharge(mine.type) && !mine.charged) return null
    const foe = board.units.find((unit) => unit.hp > 0 && unit.side !== "attacker" && unit.x === hoverCell.x && unit.y === hoverCell.y)
    if (!foe) return null
    const preview = previewStrike(board, mine.id, foe.id)
    if (!preview) return null
    return { x: foe.x, y: foe.y, text: formatStrikePreview(preview) }
  }, [board, mine, hoverCell, skillMode, ultimateMode])
  const telegraph = useMemo(() => (board.auto || board.over ? null : bossTelegraph(board)), [board])

  const previewPath = useMemo(() => {
    if (!mine || board.auto || board.over || board.side !== "attacker" || !hoverCell) return null
    if (!moveCells.has(cellKey(hoverCell.x, hoverCell.y))) return null
    return pathTo(board, mine.id, hoverCell)
  }, [board, mine, hoverCell, moveCells])

  const run = (command: Parameters<typeof applyCommand>[1]): boolean => {
    const result = applyCommand(board, command)
    if (!result.ok) {
      if (result.reason === "skill-locked" && command.type === "skill") {
        const actorUnit = board.units.find((unit) => unit.id === command.unitId)
        const targetSkill = actorUnit?.skills.find((item) => item.id === command.skillId)
        setNotice(skillLockedNotice(command.skillId, targetSkill?.name))
        return false
      }
      // WP-82：兩步制下 walking 失敗有兩種成因，逐一分開講清楚，不再只回一句「走不過去」。
      if (command.type === "move") {
        const pend = board.pendingMove
        if (pend && pend.unitId !== command.unitId) {
          const pendUnit = board.units.find((unit) => unit.id === pend.unitId)
          setNotice(
            `${pendUnit ? UNIT_LABEL[pendUnit.type] ?? "上一支部隊" : "上一支部隊"} 已移動、仍待出手：先點它出手，或按「待機」／「復原移動」讓出，才輪到其他部隊。`,
          )
          return false
        }
        const mover = board.units.find((unit) => unit.id === command.unitId)
        const steps = reachable(board, command.unitId).get(cellKey(command.to.x, command.to.y))
        if (steps == null && mover) {
          setNotice(`走不到這一格：這支部隊本回合最多走 ${effectiveMove(board, mover)} 格，路線不可被其他部隊或地形擋住。`)
          return false
        }
      }
      setNotice(REASON_TEXT[result.reason ?? ""] ?? "這一步不成立。")
      return false
    }
    if (command.type === "move") {
      const from = board.units.find((unit) => unit.id === command.unitId)
      if (from) boardTrail({ x: from.x, y: from.y }, command.to)
      // 兩步制：移動後保持選中，直接進入 ACT 相，紅底即時亮起。
      setSelected(command.unitId)
      setSkillMode(null)
      setUltimateMode(false)
      // WP-59B：新位置射程內零敵軍（且無可施放的自輔／友輔技）＝無後續可做，
      // 直接代為待機交棒，免玩家白點一下空棋盤。
      if (!hasAttackTarget(result.state, command.unitId)) {
        const movedUnit = result.state.units.find((unit) => unit.id === command.unitId)
        const canPrepare = movedUnit && needsCharge(movedUnit.type) && !movedUnit.charged
        const skip = applyCommand(result.state, canPrepare ? { type: "charge", unitId: command.unitId } : { type: "wait", unitId: command.unitId })
        if (skip.ok) {
          setSelected(null)
          setBoard(adjustBoardHit(result.state, skip))
          const verb = movedUnit ? chargeVerb(movedUnit.type) : null
          setNotice(
            canPrepare && verb
              ? `${movedUnit?.general?.name ?? "此部隊"}：射程內無敵軍，已${verb}，下一回合可攻擊。`
              : `${movedUnit?.general?.name ?? "此部隊"}：射程內無敵軍，已自動跳過攻擊階段。`,
          )
          setHoverCell(null)
          setAttackHint(false)
          return true
        }
      }
    }
    if (command.type === "undoMove") {
      setSelected(command.unitId)
    }
    setBoard(adjustBoardHit(board, result))
    if (command.type === "attack" || command.type === "skill") {
      // WP-31B：刀／戟／弓／盾／騎／學者／神獸各自音色。
      const actor = board.units.find((unit) => unit.id === command.unitId)
      playBattleStrike(actor?.type, "atk")
      flashActing(command.unitId)
    }
    if (command.type === "charge") {
      const actor = board.units.find((unit) => unit.id === command.unitId)
      const verb = actor ? chargeVerb(actor.type) : null
      setSkillMode(null)
      setUltimateMode(false)
      setAttackHint(false)
      setNotice(verb ? `${verb}完成：下一回合可攻擊。` : "準備完成：下一回合可攻擊。")
    }
    if (result.state.over) playSfx("unit_down")
    // WP-61C：出手／待機後該部隊已入 acted，清掉選中，避免青藍格與紅底殘留成「可以再動」的假象。
    if ((command.type === "attack" || command.type === "skill" || command.type === "wait" || command.type === "charge") && result.state.acted.includes(command.unitId)) {
      setSelected(null)
    }
    setHoverCell(null)
    setAttackHint(false)
    setNotice("")
    return true
  }

  const onCellClick = (cell: { x: number; y: number }) => {
    if (board.over) return
    if (board.auto) {
      setNotice("託管中：按「手動接回」才可以自己落手。")
      return
    }
    if (board.side !== "attacker") {
      setNotice("秦軍行動中，打埋呢輪就到你。")
      return
    }
    const ally = board.units.find((unit) => unit.hp > 0 && unit.side === "attacker" && unit.x === cell.x && unit.y === cell.y)
    const foe = board.units.find((unit) => unit.hp > 0 && unit.side !== "attacker" && unit.x === cell.x && unit.y === cell.y)
    if (ally) {
      // WP-82：上一支部隊已移動、未出手時改點另一支，代表放棄它的出手：直接代為待機交棒。
      // 否則兩步制的單一 pendingMove 會鎖住全軍，玩家點任何格都只回「走不過去」。
      const held = board.pendingMove
      if (held && held.unitId !== ally.id) {
        const released = applyCommand(board, { type: "wait", unitId: held.unitId })
        if (released.ok) {
          const heldUnit = board.units.find((unit) => unit.id === held.unitId)
          setBoard(adjustBoardHit(board, released))
          setSkillMode(null)
          setUltimateMode(false)
          const nextFront = frontlinePendingId(released.state)
          if (nextFront && nextFront !== ally.id && !isFrontlineUnit(ally)) {
            const frontUnit = released.state.units.find((unit) => unit.id === nextFront)
            setSelected(nextFront)
            setNotice(`${heldUnit ? UNIT_LABEL[heldUnit.type] ?? "上一支部隊" : "上一支部隊"}已移動，代為待機；先動前排：${frontUnit ? UNIT_LABEL[frontUnit.type] ?? "刀兵／盾兵" : "刀兵／盾兵"} 尚未行動。`)
            return
          }
          setSelected(ally.id)
          setNotice(`${heldUnit ? UNIT_LABEL[heldUnit.type] ?? "上一支部隊" : "上一支部隊"}已移動，代為待機；現在輪到這支部隊行動。`)
          return
        }
      }
      if (board.acted.includes(ally.id)) {
        setNotice("呢支部隊本回合已行動，換第二支。")
        return
      }
      // WP-61C：前排優先——前線仍有未行動部隊時，後排點選直接提示，不讓玩家白試。
      const front = frontlinePendingId(board)
      if (front && front !== ally.id && !isFrontlineUnit(ally)) {
        const frontUnit = board.units.find((unit) => unit.id === front)
        setNotice(`先動前排：${frontUnit ? UNIT_LABEL[frontUnit.type] ?? "刀兵／盾兵" : "刀兵／盾兵"} 尚未行動，前排動完才到後排。`)
        return
      }
      // WP-53F：同一支部隊再點一次＝原地進入 ACT 相（原地開火），不取消選取。
      if (selected === ally.id && !board.pendingMove) {
        run({ type: "move", unitId: ally.id, to: { x: ally.x, y: ally.y } })
        return
      }
      if (selected === ally.id && board.pendingMove?.unitId === ally.id) {
        setNotice("已移動：紅底＝可打敵軍；按「復原移動」可退回原位。")
        return
      }
      setSelected((prev) => (prev === ally.id ? null : ally.id))
      setSkillMode(null)
      setUltimateMode(false)
      // WP-53F：已移動的部隊只剩出手，講清楚可以打邊個／點復原。
      if (board.pendingMove?.unitId === ally.id) {
        setNotice("已移動：紅底＝可打敵軍，點敵即攻擊；按「復原移動」可退回原位。")
        return
      }
      // HOTFIX-RANGE-CLEAR：一選兵就講清楚金框／紅底各代表乜，唔靠玩家自己猜。
      const steps = reachable(board, ally.id).size - 1
      setNotice(`青藍＝可行 ${Math.max(0, steps)} 格；朱紅＝可打敵軍。點格即動。`)
      return
    }
    // 未揀人時，直接用「本回合應行動」的墨方部隊，少一步盲點。
    const moverId = selected ?? (mine && mine.side === "attacker" ? mine.id : null)
    if (!moverId) {
      setNotice("未揀到可動部隊：先點一支墨方部隊（青藍光圈）。")
      return
    }
    if (ultimateMode) {
      const caster = board.units.find((unit) => unit.id === moverId)
      const skill = caster ? ultimateSkill(caster) : null
      if (!caster || !skill) {
        setUltimateMode(false)
        setNotice("這支部隊沒有可施放的怒氣技。")
        return
      }
      if (ultimateAimsCell(skill)) {
        run({ type: "skill", unitId: moverId, skillId: skill.id, targetId: foe?.id ?? moverId, asUltimate: true, aim: cell })
      } else if (foe) {
        run({ type: "skill", unitId: moverId, skillId: skill.id, targetId: foe.id, asUltimate: true })
      } else {
        setNotice(`${skill.name}：點選射程內的敵軍。`)
        return
      }
      setUltimateMode(false)
      return
    }
    if (foe) {
      if (skillMode) {
        const cast = run({ type: "skill", unitId: moverId, skillId: skillMode, targetId: foe.id })
        if (cast) setSkillMode(null)
        return
      }
      const shooter = board.units.find((unit) => unit.id === moverId)
      if (shooter && needsCharge(shooter.type) && !shooter.charged) {
        run({ type: "charge", unitId: moverId })
        return
      }
      run({ type: "attack", unitId: moverId, targetId: foe.id })
      return
    }
    // 技能已進入選目標狀態時，空格不是移動指令；否則未選目標會誤走一格。
    if (skillMode) {
      const skill = board.units.find((unit) => unit.id === moverId)?.skills.find((item) => item.id === skillMode)
      setNotice(`${skill?.name ?? "技能"}：請點選射程內的敵軍；再按一次技能鍵可取消。`)
      return
    }
    run({ type: "move", unitId: moverId, to: cell })
  }

  const runRef = useRef(run)
  runRef.current = run
  /** WP-53F：右鍵撤銷移動——只在 ACT 相、未出手時生效。 */
  useEffect(() => {
    const target = board.pendingMove
    if (!target || board.auto || board.over || board.side !== "attacker") return
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault()
      runRef.current({ type: "undoMove", unitId: target.unitId })
    }
    window.addEventListener("contextmenu", onContextMenu)
    return () => window.removeEventListener("contextmenu", onContextMenu)
  }, [board.pendingMove, board.auto, board.over, board.side])

  /** 戰畢即結算：只依賴 `over` 布林，timer 存 ref。
   * 舊版依賴 [board, onFinish]——父層每秒 re-render 就換 `onFinish` 引用，
   * cleanup 會清走 timer，而 settledRef 已 true，結果「自動結算中」永遠卡住。 */
  const settleTimerRef = useRef<number | null>(null)
  useEffect(() => {
    // WP-82：重新開局／再打一場時 board 會由「已戰畢」回到進行中，此處要解除結算鎖，
    // 否則第二場戰畢不會再結算，畫面停在空棋盤。
    if (!board.over) {
      settledRef.current = false
      return
    }
    if (settledRef.current) return
    settledRef.current = true
    // 留 460ms 讓最後一擊的震動／飄字播完，再推結算畫面。
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null
      finishRef.current?.(boardRef.current)
    }, 460)
  }, [board.over])
  useEffect(
    () => () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current)
    },
    [],
  )

  /** 撤退：唔等 effect，即刻排 460ms 後結算（避免任何 effect 依賴抖動令玩家卡在空盤）。 */
  const boardTrail = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const now = performance.now()
    const event = moveEvent(from, to, vfxIdRef.current, now)
    vfxIdRef.current += 1
    setVfx((previous) => [...pruneVfx(previous, now), event])
  }

  const endMyTurn = () => {
    setBoard((current) => {
      let working = current
      for (let guard = 0; guard < current.units.length + 2; guard += 1) {
        if (working.side !== "attacker" || working.over) break
        const pending = activeUnitId(working)
        if (!pending) break
        const result = applyCommand(working, { type: "wait", unitId: pending })
        if (!result.ok) break
        working = adjustBoardHit(working, result)
      }
      return working
    })
    setSelected(null)
    setSkillMode(null)
    setUltimateMode(false)
    setNotice("")
  }

  const shown = mine ?? actor
  const general = shown?.general ?? null
  const spirit = general?.spirit ?? 0
  const spiritMax = general?.spiritMax ?? 1
  const spiritPct = Math.max(0, Math.min(100, Math.round((spirit / Math.max(1, spiritMax)) * 100)))

  // WP-26B：只把「日誌新增段」轉成視覺事件；手動與託管共用同一條出路。
  useEffect(() => {
    if (seenLogRef.current === null) {
      seenLogRef.current = board.log.length
      return
    }
    const now = performance.now()
    const newLogs = board.log.slice(Math.max(0, seenLogRef.current))
    const result = queueFromLog(board.log, seenLogRef.current, {
      id: vfxIdRef.current,
      bornMs: now,
      cellOf: (unitId) => {
        const unit = board.units.find((item) => item.id === unitId)
        return unit ? { x: unit.x, y: unit.y } : null
      },
      isAlly: (unitId) => board.units.find((item) => item.id === unitId)?.side === "attacker",
      typeOf: (unitId) => board.units.find((item) => item.id === unitId)?.type ?? null,
    })
    seenLogRef.current = result.seenLength
    vfxIdRef.current = result.nextId

    // 21 招技能 VFX：直接讀增量日誌，補齊必暴 `dg_shashen`/`dg_yuenujian` 與零傷 buff/混亂技。
    const cinemaOn = vfxOn("battleCinemaVfx")
    const skillTrigger = cinemaOn ? resolveSkillVfxTrigger(newLogs, board.units) : null
    if (skillTrigger) {
      skillVfxKeyRef.current += 1
      setActiveSkillVfx(
        buildActiveSkillVfx(skillVfxKeyRef.current, skillTrigger, {
          speed: speedRef.current,
          auto: board.auto,
          compactUlt: compactUltRef.current,
          reducedMotion: prefersReducedMotion(),
          vfxEnabled: cinemaOn,
        }),
      )
      if (skillTrigger.spec.isUltimate) setCameraHot(true)
    }

    if (result.events.length === 0) return
    setVfx((previous) => [...pruneVfx(previous, now), ...result.events])
    if (!cinemaOn) return
    // 舊版 CutinOverlay 僅處理未納入 21 招 VFX 表的技能，避免雙重疊加切屏。
    const skillEvent = result.events.find(
      (event) => event.kind === "skill" && !skillVfxSpecOf(event.skillId) && cutinFor(event.skillId),
    )
    const info = skillEvent ? cutinFor(skillEvent.skillId) : null
    if (info) {
      cutinKeyRef.current += 1
      setCutin({ ...info, key: cutinKeyRef.current })
    }
    // 暴擊或大招命中：棋盤推近 1.05×＋微傾 0.8°，再拉回。
    const punch = result.events.some((event) => event.kind === "crit" || (event.kind === "skill" && event.amount > 0))
    if (punch) setCameraHot(true)
  }, [board])

  // WP-41B：微運鏡回位（CSS transition 驅動，時間與 CAMERA_TOTAL_MS 對齊）。
  useEffect(() => {
    if (!cameraHot) return
    const timer = window.setTimeout(() => setCameraHot(false), CAMERA_TOTAL_MS)
    return () => window.clearTimeout(timer)
  }, [cameraHot])

  // WP-41A：由戰報派生地面痕跡（焦黑／裂紋／插箭），3 回合逐回合淡出。
  const decals = useMemo(() => {
    let list: Decal[] = []
    let nextId = 1
    for (const entry of board.log) {
      if (entry.kind !== "attack" && entry.kind !== "skill") continue
      if (!entry.targetId) continue
      const target = board.units.find((item) => item.id === entry.targetId)
      if (!target) continue
      const kind = decalFor({
        kind: entry.kind,
        skillId: entry.skillId,
        damage: entry.damage,
        byType: board.units.find((item) => item.id === entry.unitId)?.type,
        maxHp: target.maxHp,
      })
      if (!kind) continue
      list = pushDecal(list, { id: nextId, kind, cell: { x: target.x, y: target.y }, bornTurn: entry.turn }, board.turn)
      nextId += 1
    }
    return list
  }, [board])

  // WP-26B-GAME-FEEL 2：棋盤容器 Screen Shake（普攻 ±3px／暴擊 ±6px，260ms 衰減）。
  const boardWrapRef = useRef<HTMLDivElement | null>(null)
  const shakenIdRef = useRef(0)
  useEffect(() => {
    const fresh = vfx.filter((event) => event.id > shakenIdRef.current)
    if (fresh.length === 0) return
    shakenIdRef.current = Math.max(...fresh.map((event) => event.id))
    const hit = fresh.find((event) => event.kind === "hit" || event.kind === "crit" || event.kind === "skill")
    if (!hit) return
    if (hit.kind === "crit") {
      playSfx("hit_crit") // WP-31：原 sfxCrit 改由 playSfx 統一發聲
    } else {
      // WP-31B：受擊方兵種決定 hit 音色（盾厚悶、騎重撞、學者濾波…）。
      const target = board.units.find((unit) => unit.id === hit.unitId)
      playBattleStrike(target?.type, "hit")
    }
    const element = boardWrapRef.current
    if (!element || typeof element.animate !== "function") return
    const amp = hit.kind === "crit" ? 6 : 3
    element.animate(
      [
        { transform: "translate(0px, 0px)" },
        { transform: `translate(${-amp}px, ${amp * 0.4}px)` },
        { transform: `translate(${amp}px, ${-amp * 0.4}px)` },
        { transform: `translate(${-amp * 0.6}px, ${amp * 0.2}px)` },
        { transform: "translate(0px, 0px)" },
      ],
      { duration: 260, easing: "ease-out" },
    )
  }, [vfx, board])

  // 只負責回收，不動畫：畫面由 BattleCanvas 的 ticker 逐幀更新。
  useEffect(() => {
    if (vfx.length === 0) return
    const timer = window.setInterval(() => {
      setVfx((previous) => {
        const next = pruneVfx(previous, performance.now())
        return next.length === previous.length ? previous : next
      })
    }, 200)
    return () => window.clearInterval(timer)
  }, [vfx.length])

  const pendingAlly = board.units.filter(
    (unit) => unit.side === "attacker" && unit.hp > 0 && !board.acted.includes(unit.id),
  ).length
  const aliveAlly = board.units.filter((unit) => unit.side === "attacker" && unit.hp > 0).length
  const aliveFoe = board.units.filter((unit) => unit.side === "defender" && unit.hp > 0).length
  const allyTurn = board.side === "attacker" && !board.auto && !board.over
  const barOpen = Boolean(mine) && allyTurn
  // WP-40 ③：本關勝敗條件與地形，戰場頂部常駐顯示，唔靠玩家記。
  const stageRule = stageId ? modifierOf(stageId) : null
  // 北門烽火：城防耐久百分比（0–100），供耐久度條與結算沿用。
  const wallPct = board.siege
    ? Math.max(0, Math.min(100, Math.round((board.siege.wallHp / Math.max(1, board.siege.wallMaxHp)) * 100)))
    : 0
  // 只播報「剛結束那一回合」的箭塔／破城事件，避免舊戰報長期掛在棋盤上方。
  const towerEvent = board.siege?.lastTowerEvent ?? null
  const breachEvent = board.siege?.lastBreachEvent ?? null
  const freshTowerEvent = towerEvent && towerEvent.turn >= board.turn - 1 ? towerEvent : null
  const freshBreachEvent = breachEvent && breachEvent.turn >= board.turn - 1 ? breachEvent : null

  const handleUltimateClick = (skill: SkillRef) => {
    if (!shown || (shown.rage ?? 0) < RAGE_MAX || board.acted.includes(shown.id)) return
    if (ultimateCastsOnSelf(skill)) {
      run({ type: "skill", unitId: shown.id, skillId: skill.id, targetId: shown.id, asUltimate: true })
      setUltimateMode(false)
      return
    }
    if (ultimateMode) {
      setUltimateMode(false)
      setNotice(`已取消施放${skill.name}。`)
      return
    }
    setSkillMode(null)
    setAttackHint(false)
    setUltimateMode(true)
    setNotice(ultimateAimsCell(skill) ? `${skill.name}：點選射程內的格子。` : `${skill.name}：點選射程內的敵軍。`)
  }

  const handleSkillClick = (skill: SkillRef, locked: boolean, selfCast: boolean) => {
    if (!shown) return
    if (locked) {
      setNotice(skillLockedNotice(skill.id, skill.name))
      return
    }
    if (selfCast) {
      run({ type: "skill", unitId: shown.id, skillId: skill.id, targetId: shown.id })
      setSkillMode(null)
      return
    }
    if (skillMode === skill.id) {
      setSkillMode(null)
      setNotice(`已取消施放${skill.name}。`)
      return
    }
    setSelected(shown.id)
    setUltimateMode(false)
    setAttackHint(false)
    setSkillMode(skill.id)
    setNotice(`${skill.name}（精神 ${skill.mp ?? 0}）：點射程 ${skill.range} 內的敵軍；再按一次取消`)
  }

  const handleAttackClick = () => {
    if (!mine) return
    if (needsCharge(mine.type) && !mine.charged) {
      setSelected(mine.id)
      setAttackHint(false)
      run({ type: "charge", unitId: mine.id })
      return
    }
    setAttackHint((current) => !current)
    setSkillMode(null)
    setUltimateMode(false)
    setSelected(mine.id)
    const verb = chargeVerb(mine.type)
    setNotice(attackHint ? "" : verb ? `已${verb}完成：請點射程內閃紅框的敵軍。` : "已選攻擊：請點射程內閃紅框的敵軍。")
  }

  return (
    <div data-ui-id="battle_fullscreen" style={{ position: "relative", width: "100%", height: "100%", minHeight: 0, overflow: "hidden" }}>
      {/* 精簡底部指揮木框：壓低為 58px 緊湊木條（上限 9vh），不遮擋 2.5D 棋盤與士兵，烘焙樣板字的參考圖不進執行路徑（僅 ?skin=classic 顯示）。 */}
      {!sanguoBattleBar ? (
        <div
          data-ui-id="battle_command_podium"
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 58,
            maxHeight: "9vh",
            zIndex: 15,
            pointerEvents: "none",
            backgroundColor: "#1A120C",
            backgroundImage: `linear-gradient(180deg, rgba(26, 18, 12, 0.86), rgba(26, 18, 12, 0.96)), image-set(url("${commandPodium1x.src}") 1x, url("${commandPodium.src}") 2x)`,
            backgroundRepeat: "no-repeat",
            backgroundPosition: "center bottom",
            backgroundSize: "cover",
            borderTop: "2px solid #C8A96B",
            boxSizing: "border-box",
          }}
        />
      ) : null}
      {/* 棋盤：置中、等比放大至安全視窗，確保上方標題與下方緊湊操作條皆零遮擋 */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          paddingTop: 46,
          paddingBottom: sanguoBattleBar ? 92 : 68,
          boxSizing: "border-box",
        }}
      >
        <div
          ref={boardWrapRef}
          style={{
            position: "relative",
            width: "min(96vw, calc(88vh * 1.4384))",
            maxWidth: "min(94%, calc((100vh - 196px) * 1.4384))",
            transform: cameraHot && vfxOn("battleCinemaVfx") ? "scale(1.05) rotate(0.8deg)" : "scale(1) rotate(0deg)",
            transition: cameraHot ? "transform 160ms ease-out" : "transform 320ms ease-in-out",
            willChange: "transform",
          }}
        >
          <Board3D>
            <div style={{ position: "relative" }}>
              <CanvasBoundary>
                <BattleCanvas
                  squads={squadList}
                  highlightId={mine?.id ?? null}
                  onCellClick={onCellClick}
                  moveCells={moveCells}
                  attackCells={attackCells}
                  previewPath={previewPath}
                  previewType={mine?.type ?? null}
                  onCellHover={(cell) => setHoverCell(cell)}
                  attackHint={attackHint}
                  damagePreview={damagePreview}
                  telegraph={telegraph}
                  field={field}
                  acting={acting}
                  vfx={vfx}
                  terrain={stageRule?.terrain}
                  decals={decals}
                  turn={board.turn}
                  arrowZoneMaxX={board.siege?.arrowZoneMaxX}
                  wallBreachMaxX={board.siege?.breachMaxX}
                  onReady={onBoardReady}
                  onProgress={onBoardProgress}
                  onFail={onBoardFail}
                />
              </CanvasBoundary>
              <SkillVfxCanvasOverlay cast={activeSkillVfx} onDone={onSkillVfxDone} />
            </div>
          </Board3D>
        </div>
        <DrumSealOverlay playKey={1} />
        <CutinOverlay cutin={cutin} onDone={() => setCutin(null)} />
        <SkillUltCutinOverlay cast={activeSkillVfx} />
      </div>

      {board.siege ? (
        <div
          data-ui-id="battle_objective"
          style={{
            position: "absolute",
            left: 10,
            top: 10,
            zIndex: 30,
            maxWidth: 360,
            padding: "6px 10px",
            background: "#1A120C",
            boxShadow: "inset 0 0 0 1px #6E8B4F, inset 0 0 0 2px #1A120C",
            color: "#E8DCC0",
            fontFamily: "serif",
            fontSize: 12,
            lineHeight: 1.6,
          }}
        >
          <div data-ui-id="siege_wall_bar" style={{ margin: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
              <span style={{ color: "#C9A227", letterSpacing: "0.06em" }}>北門城防</span>
              <span style={{ fontFamily: "serif", fontSize: 12 }}>
                {wallPct}%（{board.siege.wallHp} / {board.siege.wallMaxHp}）
              </span>
            </div>
            <div style={{ position: "relative", height: 8, margin: "4px 0 3px", background: "#3A2A1C", boxShadow: "inset 0 0 0 1px #6E8B4F" }}>
              <div
                data-ui-id="siege_wall_fill"
                style={{
                  height: "100%",
                  width: `${wallPct}%`,
                  background: wallPct > 60 ? "#6E8B4F" : wallPct > 30 ? "#C9A227" : "#A5342A",
                  transition: "width 180ms ease-out",
                }}
              />
            </div>
            <p style={{ margin: 0, color: "#9C8F78", fontSize: 11 }}>
              城牆 Lv.{board.siege.wallLevel} · 箭塔齊射 {board.siege.towerDamage} 傷（城前 0–{board.siege.arrowZoneMaxX} 列）
            </p>
          </div>
          <p data-ui-id="battle_objective_victory" style={{ margin: "3px 0 0", color: "#C9A227" }}>
            勝敗條件：守住城防並全殲敵軍（城防歸零或全滅即敗）
          </p>
          <p data-ui-id="battle_objective_affix" style={{ margin: "2px 0 0", color: "#E8DCC0" }}>
            {board.siege.waveName} · {board.siege.tierLabel}
          </p>
        </div>
      ) : stageRule ? (
        <div
          data-ui-id="battle_objective"
          style={{
            position: "absolute",
            left: 10,
            top: 8,
            zIndex: 30,
            maxWidth: 340,
            padding: "4px 10px",
            background: "#1A120C",
            boxShadow: "inset 0 0 0 1px #6E8B4F, inset 0 0 0 2px #1A120C",
            color: "#E8DCC0",
            fontFamily: "serif",
            fontSize: 11,
            lineHeight: 1.45,
          }}
        >
          <p data-ui-id="battle_objective_victory" style={{ margin: 0, color: "#C9A227" }}>
            勝敗條件：{victoryLine(stageRule.victory)}
          </p>
          <p data-ui-id="battle_objective_affix" style={{ margin: "1px 0 0", color: stageRule.affix.effect === "none" ? "#9C8F78" : "#E8DCC0" }}>
            {stageRule.affix.label}——{stageRule.affix.note}
          </p>
        </div>
      ) : null}

      {/* 北門烽火：上一回合剛結算的箭塔齊射／城門受創，置中不擋棋盤操作。 */}
      {board.siege && (freshTowerEvent || freshBreachEvent) ? (
        <div
          data-ui-id="siege_event_banner"
          style={{
            position: "absolute",
            left: "50%",
            top: 10,
            transform: "translateX(-50%)",
            zIndex: 30,
            maxWidth: 420,
            padding: "5px 12px",
            display: "flex",
            flexDirection: "column",
            gap: 2,
            alignItems: "center",
            pointerEvents: "none",
            background: "#1A120C",
            boxShadow: "inset 0 0 0 1px #C9A227",
            color: "#E8DCC0",
            fontFamily: "serif",
            fontSize: 12,
            lineHeight: 1.6,
            textAlign: "center",
          }}
        >
          {freshTowerEvent ? (
            <span style={{ color: "#E8C868" }}>
              城牆箭塔齊射：命中 {UNIT_LABEL[freshTowerEvent.targetType]} 損兵{" "}
              {formatDamage(freshTowerEvent.loss)}（扣血 {formatDamage(freshTowerEvent.damage)}）
              {freshTowerEvent.killed ? "（擊破）" : ""}
            </span>
          ) : null}
          {freshBreachEvent ? (
            <span style={{ color: "#E08A7E" }}>
              警報：{freshBreachEvent.attackers} 支敵軍攻門，城防受創 -{formatDamage(freshBreachEvent.damage)}！
            </span>
          ) : null}
        </div>
      ) : null}

      {/* WP-59B：格色圖例，令「可行」與「可打」唔再靠猜 */}
      <div
        data-ui-id="battle_legend"
        style={{
          position: "absolute",
          right: 10,
          top: 46,
          zIndex: 29,
          display: "flex",
          gap: 8,
          padding: "4px 8px",
          background: "#1A120C",
          boxShadow: "inset 0 0 0 1px #6E8B4F",
          fontFamily: "serif",
          fontSize: 11,
          lineHeight: 1.5,
          pointerEvents: "none",
        }}
      >
        <span data-ui-id="battle_legend_move" style={{ display: "flex", alignItems: "center", gap: 5, color: "#CFF3E8" }}>
          <span style={{ width: 12, height: 12, background: "rgba(44,124,134,0.62)", boxShadow: "inset 0 0 0 1.5px #62C6B4" }} />
          可行格
        </span>
        <span data-ui-id="battle_legend_attack" style={{ display: "flex", alignItems: "center", gap: 5, color: "#F0C977" }}>
          <span style={{ width: 12, height: 12, background: "rgba(176,54,42,0.66)", boxShadow: "inset 0 0 0 1.5px #D9A441" }} />
          可打格
        </span>
      </div>

      {/* WP-59B：撤退二次確認（古風木框） */}
      {retreatAsk ? (
        <div
          data-ui-id="battle_retreat_confirm_panel"
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 60,
            width: 330,
            padding: "14px 16px",
            background: "#1A120C",
            boxShadow: "inset 0 0 0 1px #C9A227, inset 0 0 0 3px #1A120C, inset 0 0 0 4px #6E8B4F",
            color: "#E8DCC0",
            fontFamily: "serif",
            textAlign: "center",
          }}
        >
          <div style={{ color: "#E8C868", fontSize: 15, letterSpacing: "0.12em" }}>收兵回城</div>
          <div style={{ margin: "8px 0 12px", fontSize: 12, lineHeight: 1.8, color: "#C8BFA8" }}>
            撤退只保原本兵員七成，未取戰利品一律作廢。確定收兵？
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button
              type="button"
              data-ui-id="battle_retreat_confirm"
              onClick={() => {
                setRetreatAsk(false)
                stopBgm()
                const withdrawn = retreat(board)
                settledRef.current = true
                setBoard(withdrawn)
                setSelected(null)
                setSkillMode(null)
                if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current)
                settleTimerRef.current = window.setTimeout(() => {
                  settleTimerRef.current = null
                  finishRef.current?.(withdrawn)
                }, 460)
              }}
              style={{
                minWidth: 108,
                minHeight: 32,
                background: "#8A2E22",
                color: "#F3E3C6",
                border: 0,
                boxShadow: "inset 0 0 0 1px #C9A227",
                fontFamily: "serif",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              確定撤退
            </button>
            <button
              type="button"
              data-ui-id="battle_retreat_cancel"
              onClick={() => setRetreatAsk(false)}
              style={{
                minWidth: 108,
                minHeight: 32,
                background: "#2E3A2A",
                color: "#E8DCC0",
                border: 0,
                boxShadow: "inset 0 0 0 1px #6E8B4F",
                fontFamily: "serif",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              繼續作戰
            </button>
          </div>
        </div>
      ) : null}

      {/* 右上工具列：託管／待機／教學／撤退 */}
      <div
        data-ui-id="battle_toolbar"
        style={{
          position: "absolute",
          right: 10,
          top: 10,
          zIndex: 30,
          display: "flex",
          gap: 5,
          padding: 3,
          background: "#1A120C",
          boxShadow: "inset 0 0 0 1px #6E8B4F, inset 0 0 0 2px #1A120C, 0 2px 0 #1A120C",
        }}
      >
        <ToolButton
          id="battle_toggle_auto"
          active={board.auto}
          onClick={() => {
            setBoard((current) => ({ ...current, auto: !current.auto }))
            setSelected(null)
          }}
          label={board.auto ? "手動" : "託管"}
          title={board.auto ? "切回手動" : "交由軍師託管"}
        />
        <ToolButton
          id="battle_end_turn"
          onClick={endMyTurn}
          disabled={board.auto || Boolean(board.over) || board.side !== "attacker"}
          label="待機"
          title="我方未動部隊全部待機，即刻交棒秦軍"
        />
        <ToolButton
          id="battle_speed_toggle"
          active={speed === 2}
          onClick={toggleSpeed}
          label={`${speed}×`}
          title={speed === 1 ? "切換 2 倍速（託管與敵軍回合同步加快）" : "切回 1 倍速"}
        />
        <ToolButton
          id="battle_compact_ult"
          active={compactUlt}
          onClick={() => setCompactUltCutin(!compactUlt)}
          label={compactUlt ? "精簡" : "全效"}
          title={compactUlt ? "目前為精簡大招演出（略過暗金半暗切屏）；點擊恢復完整 0.7s 將領切屏" : "精簡大招演出：略過暗金大招 0.7s 半暗切屏，僅保留戰場特效與短閃"}
        />
        <ToolButton
          id="battle_audio_toggle"
          active={muted}
          onClick={() => setAudioMuted(!muted)}
          label={muted ? "靜音" : "有聲"}
          title={muted ? "取消靜音（與主城音量設定同步）" : "即場靜音"}
        />
        {onFinish ? (
          <ToolButton
            id="board-retreat"
            onClick={() => setRetreatAsk(true)}
            disabled={board.auto || Boolean(board.over)}
            label="撤退"
            danger
            title="收兵回城（會先出二次確認）"
          />
        ) : null}
        {onFinish && board.over ? (
          <span data-ui-id="battle_auto_settle" style={{ fontFamily: "serif", fontSize: 12, color: "#C9A227" }}>
            戰畢，自動結算中…
          </span>
        ) : null}
      </div>

      {/* 底部戰鬥技能欄＋右下角回合戰報卡：預設方案 A「玄檀雕銅戰鼓臺」，`?skin=classic` 完整回退經典木框 */}
      {sanguoBattleBar ? (
        <SanguoBattleBottomHud
          barOpen={barOpen}
          board={board}
          shown={shown ?? null}
          mine={mine ?? null}
          spirit={spirit}
          spiritMax={spiritMax}
          spiritPct={spiritPct}
          pendingOwn={pendingOwn}
          pendingStayed={pendingStayed}
          skillMode={skillMode}
          ultimateMode={ultimateMode}
          attackHint={attackHint}
          notice={notice}
          onUndoMove={() => pendingOwn && run({ type: "undoMove", unitId: pendingOwn.unitId })}
          onUltimateClick={handleUltimateClick}
          onSkillClick={handleSkillClick}
          onAttackClick={handleAttackClick}
          onWaitClick={() => mine && run({ type: "wait", unitId: mine.id })}
          aliveAlly={aliveAlly}
          aliveFoe={aliveFoe}
          pendingAlly={pendingAlly}
          logOpen={logOpen}
          onToggleLog={() => setLogOpen((current) => !current)}
        />
      ) : (
        <>
          {/* 右下角資訊角卡：回合／編制／戰報抽屜（收斂高度貼齊 58px 底部操作列） */}
          <div
            data-ui-id="battle_info_card"
        style={{
          position: "absolute",
          right: 10,
          bottom: 10,
          zIndex: 30,
          minWidth: 168,
          maxWidth: 210,
          padding: "4px 8px",
          background: "#1A120C",
          boxShadow: "inset 0 0 0 1px #6E8B4F, inset 0 0 0 2px #1A120C",
          color: "#E8DCC0",
          fontFamily: "serif",
          fontSize: 11,
          lineHeight: 1.35,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
          <p data-ui-id="battle_info_turn" style={{ margin: 0, color: "#C8A96B", whiteSpace: "nowrap" }}>
            第 {board.turn} 回合 {board.over ? "戰畢" : board.side === "defender" && !board.auto ? "秦軍" : board.auto ? "託管" : "墨方"}
          </p>
          <button
            type="button"
            data-ui-id="battle_log_toggle"
            onClick={() => setLogOpen((current) => !current)}
            style={{
              minHeight: 20,
              padding: "0 6px",
              background: "#241A12",
              color: "#C8A96B",
              border: 0,
              boxShadow: "inset 0 0 0 1px #6E8B4F",
              fontFamily: "serif",
              fontSize: 11,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            戰報 {logOpen ? "▾" : "▸"}
          </button>
        </div>
        <p data-ui-id="battle_info_counts" style={{ margin: "2px 0 0", whiteSpace: "nowrap" }}>
          墨 {aliveAlly} · 秦 {aliveFoe} · 待動 {pendingAlly}
        </p>
        {logOpen ? (
          <ol data-ui-id="battle_log" style={{ margin: "6px 0 0", paddingLeft: 16, maxHeight: 168, overflowY: "auto" }}>
            {board.log.length === 0 ? (
              <li style={{ listStyle: "none", marginLeft: -16, color: "#9C8F78" }}>尚未交手。</li>
            ) : (
              board.log.slice(-14).map((entry, index) => {
                const struck =
                  typeof entry.loss === "number"
                    ? entry.loss > 0
                      ? `-${formatDamage(entry.loss)} 兵`
                      : `-${formatDamage(entry.damage ?? 0)} 血`
                    : `-${formatDamage(entry.damage ?? 0)}`
                const text =
                  entry.kind === "skill" && entry.skillId === "箭塔齊射"
                    ? `${entry.turn}回 城牆箭塔 齊射 ${entry.targetId}（${struck}）`
                    : entry.kind === "skill" && entry.skillId === "城門受創"
                      ? `${entry.turn}回 敵軍攻城 北門城防受創（-${formatDamage(entry.damage ?? 0)}）`
                      : `${entry.turn}回 ${entry.unitId}${
                          entry.kind === "skill"
                            ? ` 施 ${entry.skillId ?? "技"} 於 ${entry.targetId}（${struck}）`
                            : entry.kind === "attack"
                              ? ` 攻 ${entry.targetId}（${struck}${entry.crit ? " · 暴擊" : ""}）`
                              : entry.kind === "charge"
                                ? entry.chargeType === "bow" ? " 拉弓" : " 詠唱"
                              : entry.kind === "move"
                                ? ` 移至 ${entry.to ? `${entry.to.x},${entry.to.y}` : "?"}`
                                : entry.kind === "wait"
                                  ? " 待機"
                                  : entry.kind === "retreat"
                                    ? " 撤退"
                                    : " 切換託管"
                        }`
                return <li key={`${entry.kind}-${entry.turn}-${index}`}>{text}</li>
              })
            )}
          </ol>
        ) : null}
      </div>

      {/* 底部緊湊操作欄：整併單位狀態、怒氣、技能、攻擊與待機於單列木框內，無重複操作條 */}
      {barOpen ? (
        <div
          style={{
            position: "absolute",
            left: 10,
            right: 226,
            bottom: 8,
            zIndex: 30,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
        <div
          data-ui-id="battle_action_bar"
          style={{
            pointerEvents: "auto",
            display: "flex",
            alignItems: "center",
            gap: 5,
            flexWrap: "nowrap",
            maxWidth: "100%",
            overflowX: "auto",
            padding: "4px 8px",
            minHeight: 38,
            background: "#241A12",
            boxShadow: "inset 0 0 0 1px #C8A96B, inset 0 0 0 2px #1A120C",
            color: "#E8DCC0",
            fontFamily: "serif",
          }}
        >
          {shown ? (
            <span data-ui-id="battle_action_owner" style={{ fontSize: 12, color: "#C8A96B", whiteSpace: "nowrap" }}>
              {shown.id}　{UNIT_LABEL[shown.type]} · {formatDamage(aliveTroops(shown))}/{formatDamage(shown.count)} 兵
            </span>
          ) : null}
          <span style={{ width: 64, height: 6, flex: "0 0 auto", background: "#3A2A1C", boxShadow: "inset 0 0 0 1px #6E8F4F", position: "relative" }} title={`精神 ${spirit}／${spiritMax}`}>
            <span style={{ position: "absolute", inset: 0, width: `${spiritPct}%`, background: "#55603F" }} />
          </span>
          <span data-ui-id="battle_spirit_label" style={{ fontSize: 11, color: "#9C8F78", whiteSpace: "nowrap" }}>精神</span>
          <span data-ui-id="battle_spirit_value" style={{ fontSize: 11, color: "#9C8F78", whiteSpace: "nowrap" }}>{spirit}／{spiritMax}</span>
          {pendingOwn ? (
            <>
              <span
                data-ui-id="battle_phase_chip"
                style={{ fontSize: 11, color: "#F0D48A", whiteSpace: "nowrap", padding: "1px 6px", boxShadow: "inset 0 0 0 1px #C8A96B" }}
                title="本回合已移動，仍可攻擊／施技／待機"
              >
                {pendingStayed ? "原地 · 請出手" : "已移動 · 請出手"}
              </span>
              <button
                type="button"
                data-ui-id="battle_undo_move"
                onClick={() => run({ type: "undoMove", unitId: pendingOwn.unitId })}
                style={{
                  minHeight: 26,
                  padding: "0 8px",
                  background: "#1A120C",
                  color: "#E8DCC0",
                  border: 0,
                  boxShadow: "inset 0 0 0 1px #6E8B4F",
                  fontFamily: "serif",
                  fontSize: 12,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                }}
                title="退回移動前的位置，重新選格"
              >
                復原移動
              </button>
            </>
          ) : (
            <span
              data-ui-id="battle_phase_chip"
              style={{ fontSize: 11, color: "#9C8F78", whiteSpace: "nowrap", padding: "1px 6px", boxShadow: "inset 0 0 0 1px #55603F" }}
              title="兩步制：先移動，再攻擊／施技／待機"
            >
              可移動
            </span>
          )}
          {!pendingOwn && board.pendingMove ? (
            <span
              data-ui-id="battle_pending_hint"
              style={{ fontSize: 11, color: "#C8A96B", whiteSpace: "nowrap", padding: "1px 6px", boxShadow: "inset 0 0 0 1px #6E8B4F" }}
              title="上一支部隊已移動，仍等出手：點它出手，或按「待機」讓出"
            >
              上一支待出手
            </span>
          ) : null}
          {shown && ultimateSkill(shown) ? (
            <button
              type="button"
              data-ui-id="battle_rage_ultimate"
              disabled={(shown.rage ?? 0) < RAGE_MAX || board.acted.includes(shown.id)}
              title={(shown.rage ?? 0) < RAGE_MAX ? "怒氣未滿" : `${ultimateSkill(shown)?.name ?? "怒氣技"}：使用既有技能的傷害與範圍`}
              onClick={() => {
                const skill = ultimateSkill(shown)
                if (!skill || (shown.rage ?? 0) < RAGE_MAX) return
                if (ultimateCastsOnSelf(skill)) {
                  run({ type: "skill", unitId: shown.id, skillId: skill.id, targetId: shown.id, asUltimate: true })
                  setUltimateMode(false)
                  return
                }
                setSkillMode(null)
                setUltimateMode(true)
                setNotice(ultimateAimsCell(skill) ? `${skill.name}：點選射程內的格子。` : `${skill.name}：點選射程內的敵軍。`)
              }}
              style={{
                minHeight: 28,
                padding: "0 8px",
                background: ultimateMode ? "#3A2A1C" : "#1A120C",
                color: (shown.rage ?? 0) < RAGE_MAX ? "#6B625A" : "#E8DCC0",
                border: 0,
                boxShadow: `inset 0 0 0 1px ${(shown.rage ?? 0) >= RAGE_MAX ? "#A5342A" : "#55603F"}`,
                fontFamily: "serif",
                fontSize: 12,
                whiteSpace: "nowrap",
                cursor: (shown.rage ?? 0) < RAGE_MAX ? "not-allowed" : "pointer",
              }}
            >
              怒氣 {shown.rage ?? 0}／{RAGE_MAX}　{ultimateSkill(shown)?.name}
            </button>
          ) : null}
          {sortSkillsByUnlockLevel(
            (shown?.general?.skills ?? []).filter((skill) => (skill.kind ?? "active") === "active"),
          ).map((skill) => {
              const unlockLv = skill.unlockLevel ?? getSkillUnlockLevel(skill.id)
              const locked = !isUnitSkillUnlocked(shown?.general?.level, skill.id)
              const cooling = !locked && ((shown?.cd ?? {})[skill.id] ?? 0) > 0
              const noMp = !locked && (skill.mp ?? 0) > (shown?.general?.spirit ?? 0)
              const selfCast = skill.effect === "tiebi" || skill.effect === "jianai"
              return (
                <button
                  key={skill.id}
                  type="button"
                  data-ui-id={`skill_${skill.id}`}
                  data-skill-locked={locked ? "true" : "false"}
                  data-unlock-level={unlockLv}
                  onClick={() => {
                    if (!shown) return
                    if (locked) {
                      setNotice(skillLockedNotice(skill.id, skill.name))
                      return
                    }
                    if (selfCast) {
                      // 統一經 run() 施放：任何拒絕理由都顯示在 battle_notice。
                      run({ type: "skill", unitId: shown.id, skillId: skill.id, targetId: shown.id })
                      setSkillMode(null)
                      return
                    }
                    if (skillMode === skill.id) {
                      setSkillMode(null)
                      setNotice(`已取消施放${skill.name}。`)
                      return
                    }
                    setSelected(shown.id)
                    setUltimateMode(false)
                    setAttackHint(false)
                    setSkillMode(skill.id)
                    setNotice(`${skill.name}（精神 ${skill.mp ?? 0}）：點射程 ${skill.range} 內的敵軍；再按一次取消`)
                  }}
                  disabled={locked || cooling || noMp}
                  title={
                    locked
                      ? `需主將 Lv.${unlockLv} 解鎖（當前 Lv.${shown?.general?.level ?? 1}）｜${skill.desc ?? skill.name}`
                      : skill.desc ?? skill.name
                  }
                  style={{
                    minHeight: 28,
                    padding: "0 6px",
                    background: locked ? "#140E09" : "#1A120C",
                    color: locked || noMp ? "#6B625A" : "#E8DCC0",
                    border: 0,
                    boxShadow: `inset 0 0 0 1px ${locked || cooling ? "#55603F" : "#C8A96B"}`,
                    fontFamily: "serif",
                    fontSize: 11,
                    whiteSpace: "nowrap",
                    cursor: locked || cooling || noMp ? "not-allowed" : "pointer",
                  }}
                >
                  {locked ? (
                    `🔒 ${skill.name}（Lv.${unlockLv} 解鎖）`
                  ) : (
                    <>
                      Lv.{unlockLv} {skill.name}
                      {cooling ? `（冷卻 ${shown?.cd[skill.id]}）` : noMp ? "（精神不足）" : ` · ${skill.mp ?? 0}精`}
                    </>
                  )}
                </button>
              )
            })}
          <ToolButton
            id="battle_btn_attack"
            active={attackHint}
            onClick={handleAttackClick}
            disabled={!mine || Boolean(board.over)}
            label={
              mine && needsCharge(mine.type) && !mine.charged
                ? chargeVerb(mine.type) ?? "攻擊"
                : mine && needsCharge(mine.type) && mine.charged
                  ? mine.type === "bow" ? "射擊" : "施法"
                  : "攻擊"
            }
            title={
              mine && needsCharge(mine.type) && !mine.charged
                ? `${chargeVerb(mine.type)}：先完成準備，下一回合才可攻擊`
                : "開攻擊模式：射程內敵格閃紅框，點敵軍即攻"
            }
          />
          <ToolButton
            id="battle_wait"
            onClick={() => mine && run({ type: "wait", unitId: mine.id })}
            disabled={!mine}
            label="待機"
            title="該部隊本回合不動"
          />
          <span
            data-ui-id="battle_notice"
            style={{
              display: notice ? "inline" : "none",
              color: "#C9A227",
              fontSize: 11,
              whiteSpace: "nowrap",
              maxWidth: 200,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {notice}
          </span>
        </div>
        </div>
      ) : null}
        </>
      )}

      {/* 秦軍回合橫幅 */}
      {board.side === "defender" && !board.auto && !board.over ? (
        <p
          data-ui-id="foe_turn_banner"
          style={{
            position: "absolute",
            left: "50%",
            top: 62,
            transform: "translateX(-50%)",
            zIndex: 30,
            margin: 0,
            padding: "6px 14px",
            background: "#1A120C",
            boxShadow: "inset 0 0 0 1px #A5342A",
            color: "#E8DCC0",
            fontFamily: "serif",
            fontSize: 13,
          }}
        >
          秦軍行動中：自動逐支出手，完畢即交還。
        </p>
      ) : null}

      <HeroineCombatTutorial board={board} stageId={stageId} />
    </div>
  )
}

/** 右上／底部共用古風按鈕。 */
function ToolButton({
  id,
  label,
  onClick,
  title,
  disabled,
  active,
  danger,
  highlight,
}: {
  id: string
  label: string
  onClick: () => void
  title?: string
  disabled?: boolean
  active?: boolean
  danger?: boolean
  highlight?: boolean
}) {
  const edge = danger ? "#A5342A" : highlight ? "#C9A227" : active ? "#C8A96B" : "#6E8B4F"
  return (
    <button
      type="button"
      data-ui-id={id}
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        minWidth: 48,
        minHeight: 28,
        padding: "0 8px",
        background: active ? "#3A2A1C" : "#241A12",
        color: disabled ? "#6B625A" : active ? "#C9A227" : "#E8DCC0",
        border: 0,
        boxShadow: `inset 0 0 0 1px ${disabled ? "#55603F" : edge}`,
        fontFamily: "serif",
        fontSize: 12,
        letterSpacing: "0.06em",
        whiteSpace: "nowrap",
        cursor: disabled ? "not-allowed" : "pointer",
      }}
    >
      {label}
    </button>
  )
}

/** B7：出征用棋盤，戰畢回呼把棋盤交給結算。 */
export function ExpeditionBoard({
  squads,
  onFinish,
  field,
  stageId,
  siege,
  formationPref,
  onBoardReady,
  onBoardProgress,
  onBoardFail,
}: {
  squads: readonly Squad[]
  onFinish: (board: BoardState) => void
  field?: FieldId
  /** WP-40：帶關卡 id 即套用該關地形／詞綴／勝利條件。 */
  stageId?: string
  /** 北門烽火：守城參數（城防耐久／箭塔射界），缺省即標準戰役。 */
  siege?: SiegeBoardInit
  /** 方向一：主戰陣勢偏好（鋒矢陣首回合我軍移動 +1）。 */
  formationPref?: FormationPref
  onBoardReady?: () => void
  onBoardProgress?: (ratio: number) => void
  onBoardFail?: (reason: string) => void
}) {
  return (
    <ManualBoard
      squads={squads}
      onFinish={onFinish}
      field={field}
      stageId={stageId}
      siege={siege}
      formationPref={formationPref}
      onBoardReady={onBoardReady}
      onBoardProgress={onBoardProgress}
      onBoardFail={onBoardFail}
    />
  )
}

export function BattleView() {
  const [mode, setMode] = useState<"manual" | "auto">("manual")
  if (mode === "manual") {
    return (
      <div className="space-y-4" style={{ position: "relative", minHeight: "76vh" }}>
        <div className="flex gap-2">
          <button type="button" className="h-8 rounded-sm border border-[#7c312c] bg-[#1b1712] px-3 text-[#f6efe2]" aria-pressed>
            手動棋盤
          </button>
          <button type="button" className="h-8 rounded-sm border border-border px-3" onClick={() => setMode("auto")}>
            舊版自動戰鬥
          </button>
        </div>
        <ManualBoard />
      </div>
    )
  }
  return (
    <div>
      <AutoBattle onManual={() => setMode("manual")} />
    </div>
  )
}

function AutoBattle({ onManual }: { onManual: () => void }) {
  const [battle, setBattle] = useState<BattleState>(freshBattle)
  const [playing, setPlaying] = useState(false)
  const running = playing && battle.phase === "ongoing"

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      setBattle((current) => (current.phase === "done" ? current : step(current)))
    }, 700)
    return () => window.clearInterval(timer)
  }, [running])

  const highlightId = useMemo(() => {
    for (let index = battle.log.length - 1; index >= 0; index -= 1) {
      const event = battle.log[index]
      if (event && event.kind !== "turn-limit") return event.actorId
    }
    return battle.order[battle.cursor] ?? null
  }, [battle])

  const attackerHp = sideHp(battle.squads, "attacker")
  const defenderHp = sideHp(battle.squads, "defender")

  const slotFrame = (src: string): CSSProperties => ({
    backgroundImage: `linear-gradient(rgba(243, 234, 219, 0.9), rgba(243, 234, 219, 0.9)), url(${src})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  })

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.7fr)]">
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.28em] text-[#5c5348]">戰場</p>
            <h2 className="font-serif text-2xl">演武 · 舊版</h2>
          </div>
          <p className="text-sm text-[#3d3832]">
            第 {battle.turn} 回合　墨方 {formatDamage(attackerHp)}　秦方 {formatDamage(defenderHp)}
          </p>
        </div>
        <Board3D>
          <CanvasBoundary>
            <BattleCanvas squads={battle.squads} highlightId={highlightId} />
          </CanvasBoundary>
        </Board3D>
        <p className="text-xs tracking-wide text-[#7c312c]">佔位美術，正式圖由行術替換 src/art/manifest.ts 的 src。</p>
        <ol
          className="flex flex-wrap gap-2 rounded-md border border-dashed border-[#7c312c]/60 p-2 text-sm"
          data-art-slot={chromeSprites.initiative.key}
          style={slotFrame(chromeSprites.initiative.src)}
        >
          {battle.order.map((id, index) => {
            const squad = battle.squads.find((item) => item.id === id)
            if (!squad) return null
            const current = battle.phase === "ongoing" && index === battle.cursor && isAlive(squad)
            return (
              <li
                key={`${battle.turn}-${id}`}
                className={
                  current
                    ? "rounded-full bg-[#1b1712] px-3 py-1 text-[#f6efe2]"
                    : "rounded-full border border-border px-3 py-1 text-[#3d3832]"
                }
              >
                {squadName(squad)}
              </li>
            )
          })}
        </ol>
        <p className="text-sm leading-6 text-[#4a433b]">
          墨方在西，秦方在東。金環是武將光環，不是多佔的一格。出手順序依速度，同速則騎先於刀、刀先於神獸、弓先於學者、學者先於戟。
        </p>
      </section>
      <aside className="space-y-4">
        <div className="rounded-md border border-border bg-[#f3eadb]/80 p-4">
          <p className="text-xs tracking-[0.22em] text-[#5c5348]">戰況</p>
          <p className="mt-2 text-lg">{formatWinner(battle.winner, battle.reason)}</p>
          <div
            className="mt-4 flex flex-wrap gap-2 rounded-md border border-dashed border-[#7c312c]/60 p-2"
            data-art-slot={chromeSprites.buttons.key}
            style={slotFrame(chromeSprites.buttons.src)}
          >
            <Button
              onClick={() => {
                setPlaying(false)
                setBattle((current) => (current.phase === "done" ? current : step(current)))
              }}
              disabled={battle.phase === "done"}
            >
              單步
            </Button>
            <Button variant="secondary" onClick={() => setPlaying((value) => !value)} disabled={battle.phase === "done"}>
              {running ? "暫停" : "自動"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setPlaying(false)
                setBattle(freshBattle())
              }}
            >
              重開
            </Button>
            <Button variant="ghost" onClick={onManual}>
              回手動棋盤
            </Button>
          </div>
        </div>
        <div className="rounded-md border border-border bg-[#f3eadb]/80 p-4">
          <p className="text-xs tracking-[0.22em] text-[#5c5348]">編制</p>
          <ul className="mt-3 space-y-2 text-sm">
            {battle.squads.map((squad) => (
              <li key={squad.id} className={isAlive(squad) ? "" : "opacity-40"}>
                <span className="font-medium">{squadName(squad)}</span>
                {squad.general ? <span className="text-[#6d5428]">　{squad.general.name}光環</span> : null}
                <span className="block text-[#5c5348]">
                  {UNIT_LABEL[squad.type]}　兵力 {formatDamage(squad.hp)}／{formatDamage(squad.maxHp)}　{squad.count} 人
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div
          className="rounded-md border border-dashed border-[#7c312c]/60 bg-[#f3eadb]/80 p-4"
          data-art-slot={chromeSprites.log.key}
          style={slotFrame(chromeSprites.log.src)}
        >
          <p className="text-xs tracking-[0.22em] text-[#5c5348]">戰報</p>
          {battle.log.length === 0 ? (
            <p className="mt-3 text-sm text-[#5c5348]">陣已列好。按下單步，看部隊依速度出手。</p>
          ) : (
            <ol className="mt-3 max-h-80 space-y-2 overflow-y-auto text-sm leading-6" aria-live="polite">
              {battle.log.map((event, index) => (
                <li key={`${event.kind}-${index}`}>{formatEvent(event, battle.squads)}</li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  )
}

/** 2.5D 斜角棋盤：以 CSS perspective 把整塊棋盤按 34° 斜放，近大遠細。 */
function Board3D({ children }: { children: ReactNode }) {
  const [preset, setPreset] = useState<Board3DPreset>(() => loadPreset())
  useEffect(() => {
    const handler = () => setPreset(loadPreset())
    window.addEventListener(PRESET_EVENT, handler)
    return () => window.removeEventListener(PRESET_EVENT, handler)
  }, [])
  const css = presetToCss(preset)
  return (
    <div style={{ ...(css.wrapper as CSSProperties), overflow: "visible" }} data-ui-id="board_3d">
      <div
        style={{
          ...(css.board as CSSProperties),
          border: "1px solid #C8A96B",
          boxShadow: "0 22px 32px #1A120C",
        }}
      >
        {children}
      </div>
    </div>
  )
}
