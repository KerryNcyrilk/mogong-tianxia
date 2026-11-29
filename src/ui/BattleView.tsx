import { Component, type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button.tsx"
import { chromeSprites, type FieldId } from "../art/manifest.ts"
import { createBattle, isAlive, sideHp, step, type BattleState } from "../combat/battle.ts"
import {
  activeUnitId,
  applyCommand,
  autoCommands,
  createBoard,
  reachable,
  retreat,
  settleSides,
  type BoardState,
  type BoardUnit,
} from "../combat/board.ts"
import { cellKey } from "../combat/grid.ts"
import { UNIT_LABEL } from "../combat/initiative.ts"
import { formatDamage, formatEvent, formatWinner, squadName } from "../sandbox/format.ts"
import { createScenario } from "../sandbox/scenario.ts"
import type { Squad } from "../combat/types.ts"
import { GENERAL_CONFIG } from "../general/config.ts"
import { makeGeneral, statsOf } from "../general/engine.ts"
import { BattleCanvas } from "./BattleCanvas.tsx"
import { sfxClash, sfxDrum } from "./city/sfx.ts"
import { adjustBoardHit, stepAutoBoard } from "../dev/boardTune.ts"
import { PRESET_EVENT, loadPreset, presetToCss, type Board3DPreset } from "../dev/board3dPreset.ts"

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
  return {
    id: unit.id,
    side: unit.side,
    type: unit.type,
    atk: unit.atk,
    def: unit.def,
    count: Math.max(1, Math.round(unit.hp / Math.max(1, unit.maxHp / 10))),
    hp: unit.hp,
    maxHp: unit.maxHp,
    hpPer: unit.maxHp / 10,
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
}

const COACH_KEY = "mogong.battle.coach.v1"

/** 三步打法卡：首次入戰場自動展開，之後由「打法」鈕喚回。 */
function BattleCoach({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null
  return (
    <div
      data-ui-id="battle_coach"
      className="rounded-md border border-[#7c312c] bg-[#f3eadb] p-4 text-sm leading-6 text-[#3d3832]"
    >
      <div className="mb-2 flex items-center justify-between">
        <p className="font-serif text-base">點樣打（三步）</p>
        <button type="button" onClick={onClose} className="h-7 rounded-sm border border-[#7c312c] px-2 text-xs">
          知喇，開始
        </button>
      </div>
      <ol className="space-y-1.5">
        <li>
          <strong>一、揀自己人</strong>：點棋盤上你嘅部隊（會有青藍光圈），左邊「編制」會亮起。金框虛線格就係佢<span className="text-[#7c312c]">一步之內可走</span>嘅位（四方向、一次一格）。
        </li>
        <li>
          <strong>二、行埋去或放箭</strong>：點金框格移動；行到敵人隔籬（近戰距離 1，弓兵距離 3）就點敵軍，立即開打。先按技能鈕再點敵軍＝放技能。
        </li>
        <li>
          <strong>三、交回合</strong>：每支部隊一回合只動一次（做過會標「已動」）。你嘅部隊行完，秦軍會<span className="text-[#7c312c]">自動還手</span>，之後就到你下一回合。唔想再動可按「結束回合」即刻交棒。
        </li>
      </ol>
      <p className="mt-2 text-xs text-[#5c5348]">
        小提示：撳「託管」會交由電腦打埋你嗰邊；「重開」重新列陣；打唔到嘅原因會顯示在按鈕右邊紅字。
      </p>
    </div>
  )
}

/** B2 手動棋盤：一格一步移動／攻擊／待機，另有託管切換。B7 出征時由外部傳入 Squad[] 與結算回呼。 */
function ManualBoard({ squads, onFinish, field = "yecun" }: { squads?: readonly Squad[]; onFinish?: (board: BoardState) => void; field?: FieldId } = {}) {
  const [board, setBoard] = useState<BoardState>(() => (squads ? createBoard(squads) : boardWithGeneral()))
  const [selected, setSelected] = useState<string | null>(null)
  const [notice, setNotice] = useState("")
  const [coach, setCoach] = useState(false)
  useEffect(() => {
    try {
      if (!window.localStorage.getItem(COACH_KEY)) setCoach(true)
    } catch {
      // 私隱模式禁用 localStorage 時，照樣可手動開「打法」。
    }
  }, [])
  const closeCoach = () => {
    setCoach(false)
    try {
      window.localStorage.setItem(COACH_KEY, "1")
    } catch {
      // 同上。
    }
  }
  // WP-22D：讓「剛出手」的部隊換攻擊姿態（300ms 後回待機）。
  const [acting, setActing] = useState<ReadonlySet<string>>(new Set())
  const actingTimer = useRef<number | null>(null)
  const flashActing = (id: string) => {
    setActing(new Set([id]))
    if (actingTimer.current) window.clearTimeout(actingTimer.current)
    actingTimer.current = window.setTimeout(() => setActing(new Set()), 300)
  }
  const [skillMode, setSkillMode] = useState<string | null>(null)

  useEffect(() => {
    if (!board.auto || board.over) return
    const timer = window.setInterval(() => {
      setBoard((current) => {
        if (current.over) return current
        const next = stepAutoBoard(current)
        const fresh = next.log.slice(current.log.length).filter((entry) => entry.kind === "attack" || entry.kind === "skill")
        const last = fresh[fresh.length - 1]
        if (last) window.setTimeout(() => flashActing(last.unitId), 0)
        return next
      })
    }, 600)
    return () => window.clearInterval(timer)
  }, [board.auto, board.over])

  /**
   * HOTFIX-MANUAL-FOE：手動模式下，墨方全部動完 → settleSides 已把回合交去秦方，
   * 但舊版冇任何東西替秦方出手，於是 side 卡在 defender、玩家點咩都回
   * 「未到這支部隊行動」——體感就係「手動戰鬥唔識郁」。此處逐手代打（480ms 一手）。
   */
  const foeTurn = board.side === "defender" && !board.auto && !board.over
  useEffect(() => {
    if (!foeTurn) return
    const tick = () => {
      setBoard((current) => {
        if (current.over || current.auto || current.side !== "defender") return current
        const command = autoCommands(current)[0]
        if (!command) return settleSides(current)
        const result = applyCommand(current, command)
        if (!result.ok) return settleSides(current)
        const fresh = result.state.log.slice(current.log.length)
        const hit = fresh.find((entry) => entry.kind === "attack" || entry.kind === "skill")
        if (hit) {
          sfxClash()
          window.setTimeout(() => flashActing(hit.unitId), 0)
        }
        if (result.state.over) sfxDrum()
        return adjustBoardHit(current, result)
      })
    }
    const timer = window.setInterval(tick, 480)
    return () => window.clearInterval(timer)
  }, [foeTurn])

  useEffect(() => {
    if (board.side === "defender") setSelected(null)
  }, [board.side])

  const squadList = useMemo(() => board.units.map(toSquad), [board])
  const activeAllyId = board.side === "attacker" && !board.auto && !board.over ? activeUnitId(board) : null
  const picked = selected ? board.units.find((unit) => unit.id === selected && unit.hp > 0) : undefined
  // 未選人時自動掛住「本回合應行動」的墨方部隊，一入場就見金框可行格，不用盲點。
  const mine = picked ?? board.units.find((unit) => unit.id === activeAllyId && unit.hp > 0)
  const actor = mine ?? board.units.find((unit) => unit.id === activeAllyId && unit.hp > 0)
  const moveCells = useMemo(() => {
    if (!mine || board.auto) return new Set<string>()
    const set = new Set<string>()
    for (const key of reachable(board, mine.id).keys()) {
      if (key === cellKey(mine.x, mine.y)) continue
      set.add(key)
    }
    return set
  }, [board, mine])
  const attackCells = useMemo(() => {
    if (!mine || board.auto) return new Set<string>()
    const set = new Set<string>()
    for (const unit of board.units) {
      if (unit.hp <= 0 || unit.side === mine.side) continue
      const dist = Math.abs(unit.x - mine.x) + Math.abs(unit.y - mine.y)
      const skill = mine.skills.find((item) => item.id === skillMode && (item.kind ?? "active") === "active")
      if (dist <= (skill?.range ?? mine.range)) set.add(cellKey(unit.x, unit.y))
    }
    return set
  }, [board, mine, skillMode])

  const run = (command: Parameters<typeof applyCommand>[1]) => {
    const result = applyCommand(board, command)
    if (!result.ok) {
      setNotice(REASON_TEXT[result.reason ?? ""] ?? "這一步不成立。")
      return
    }
    setBoard(adjustBoardHit(board, result))
    if (command.type === "attack" || command.type === "skill") {
      sfxClash()
      flashActing(command.unitId)
    }
    if (result.state.over) sfxDrum()
    setNotice("")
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
      if (board.acted.includes(ally.id)) {
        setNotice("呢支部隊本回合已行動，換第二支。")
        return
      }
      setSelected((prev) => (prev === ally.id ? null : ally.id))
      setSkillMode(null)
      setNotice("")
      return
    }
    // 未揀人時，直接用「本回合應行動」的墨方部隊，少一步盲點。
    const moverId = selected ?? (mine && mine.side === "attacker" ? mine.id : null)
    if (!moverId) {
      setNotice("未揀到可動部隊：先點一支墨方部隊（青藍光圈）。")
      return
    }
    if (foe) {
      if (skillMode) {
        run({ type: "skill", unitId: moverId, skillId: skillMode, targetId: foe.id })
        setSkillMode(null)
        return
      }
      run({ type: "attack", unitId: moverId, targetId: foe.id })
      return
    }
    run({ type: "move", unitId: moverId, to: cell })
  }

  /** 結束回合：把我方未動的部隊逐一「待機」，即刻交棒秦軍（不用逐支點）。 */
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
    setNotice("")
  }

  const shown = mine ?? actor
  const general = shown?.general ?? null
  const spirit = general?.spirit ?? 0
  const spiritMax = general?.spiritMax ?? 1
  const spiritPct = Math.max(0, Math.min(100, Math.round((spirit / Math.max(1, spiritMax)) * 100)))

  const pendingAlly = board.units.filter(
    (unit) => unit.side === "attacker" && unit.hp > 0 && !board.acted.includes(unit.id),
  ).length
  const status = board.over
    ? `戰畢：${board.retreated ? "已撤退" : board.over === "attacker" ? "墨方勝" : "秦方勝"}`
    : board.side === "defender" && !board.auto
      ? `第 ${board.turn} 回合　秦軍行動中（自動還手）…`
      : `第 ${board.turn} 回合　墨方行動　${board.auto ? "託管中" : `手動 · 待動 ${pendingAlly} 支`}`

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.7fr)]">
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.28em] text-[#5c5348]">戰場</p>
            <h2 className="font-serif text-2xl">十二乘八 · 手動</h2>
          </div>
          <p className="text-sm text-[#3d3832]">{status}</p>
        </div>
        {general ? (
          <div
            data-ui-id="battle_general"
            style={{
              display: "flex",
              gap: 10,
              alignItems: "center",
              border: `1px solid ${general.tierColor ?? "#C8A96B"}`,
              background: "#F3EADB",
              padding: "6px 10px",
            }}
          >
            <span
              style={{
                width: 40,
                height: 40,
                display: "grid",
                placeItems: "center",
                border: `2px solid ${general.tierColor ?? "#C8A96B"}`,
                color: "#3D3832",
                fontFamily: "serif",
                fontSize: 16,
              }}
              title={`${general.name}（${general.tierLabel ?? ""}）`}
            >
              {general.name.slice(0, 1)}
            </span>
            <div style={{ minWidth: 150 }}>
              <p style={{ margin: 0, fontSize: 13 }}>
                {general.name}　<span style={{ color: general.tierColor ?? "#7C312C" }}>{general.tierLabel ?? ""}階</span>　
                {general.sys === "strategist" ? "智將" : "猛將"}　Lv.{general.level ?? 1}
              </p>
              <p style={{ margin: "2px 0 3px", fontSize: 11, color: "#5C5348" }}>
                攻{general.atk} 防{general.def} 智{general.int} 精{general.spi} 速{general.spd} 統{general.cmd}
              </p>
              <div data-ui-id="general_spirit" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 11, color: "#5C5348" }}>精神力 {spirit}/{spiritMax}</span>
                <span style={{ display: "inline-block", width: 90, height: 6, background: "#D8CFBC" }}>
                  <span style={{ display: "block", width: `${spiritPct}%`, height: 6, background: "#7C312C" }} />
                </span>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginLeft: "auto" }}>
              {(general.skills ?? [])
                .filter((skill) => (skill.kind ?? "active") === "passive")
                .map((skill) => (
                  <span key={skill.id} style={{ fontSize: 11, color: "#5C5348", border: "1px solid #C8A96B", padding: "1px 4px" }}>
                    被動 {skill.name}
                  </span>
                ))}
            </div>
          </div>
        ) : null}
        <BattleCoach open={coach} onClose={closeCoach} />
        <Board3D>
        <CanvasBoundary>
          <BattleCanvas
            squads={squadList}
            highlightId={mine?.id ?? null}
            onCellClick={onCellClick}
            moveCells={moveCells}
            attackCells={attackCells}
            field={field}
            acting={acting}
          />
        </CanvasBoundary>
        </Board3D>
        {board.side === "defender" && !board.auto && !board.over ? (
          <p data-ui-id="foe_turn_banner" className="rounded-sm border border-[#7c312c]/60 bg-[#1b1712] px-3 py-2 text-sm text-[#f6efe2]">
            秦軍行動中，自動逐支出手（約半秒一手）… 打埋就交返你。
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button
            type="button"
            onClick={() => {
              setBoard((current) => ({ ...current, auto: !current.auto }))
              setSelected(null)
            }}
            className="h-8 min-w-[80px] rounded-sm border border-[#7c312c] bg-[#1b1712] px-3 text-[#f6efe2]"
            aria-label={board.auto ? "切回手動" : "切到託管"}
          >
            {board.auto ? "手動接回" : "託管"}
          </button>
          <button
            type="button"
            data-ui-id="battle_end_turn"
            onClick={endMyTurn}
            disabled={board.auto || Boolean(board.over) || board.side !== "attacker"}
            className="h-8 rounded-sm border border-[#7c312c] bg-[#f3eadb] px-3 text-[#7c312c]"
            title="我方未動的部隊全部當作待機，即刻交棒秦軍"
          >
            結束回合
          </button>
          <button
            type="button"
            data-ui-id="battle_coach_open"
            onClick={() => setCoach(true)}
            className="h-8 rounded-sm border border-border px-3"
          >
            打法
          </button>
          {actor?.skills
            .filter((skill) => (skill.kind ?? "active") === "active")
            .map((skill) => {
              const cooling = (actor.cd[skill.id] ?? 0) > 0
              const noMp = (skill.mp ?? 0) > (actor.general?.spirit ?? 0)
              const selfCast = skill.effect === "tiebi"
              return (
                <button
                  key={skill.id}
                  type="button"
                  data-ui-id={`skill_${skill.id}`}
                  onClick={() => {
                    if (actor) setSelected(actor.id)
                    if (selfCast) {
                      setBoard((current) =>
                        adjustBoardHit(current, applyCommand(current, { type: "skill", unitId: actor.id, skillId: skill.id, targetId: actor.id })),
                      )
                      setSkillMode(null)
                      return
                    }
                    setSkillMode(skill.id)
                    setNotice(`${skill.name}（精神 ${skill.mp ?? 0}）：點射程 ${skill.range} 內的敵軍`)
                  }}
                  className="h-8 rounded-sm border border-border px-3"
                  disabled={board.auto || cooling || noMp || Boolean(board.over)}
                  title={skill.desc ?? skill.name}
                >
                  {skill.name}
                  {cooling ? `（冷卻 ${actor.cd[skill.id]}）` : noMp ? `（精神不足 ${skill.mp}）` : ` · ${skill.mp ?? 0}MP`}
                </button>
              )
            })}
          <button
            type="button"
            onClick={() => run({ type: "wait", unitId: selected ?? "" })}
            className="h-8 rounded-sm border border-border px-3"
            disabled={!selected || board.auto || Boolean(board.over)}
          >
            待機
          </button>
          {onFinish ? (
            <button
              type="button"
              data-ui-id="board-retreat"
              onClick={() => {
                setBoard((current) => retreat(current))
                setSelected(null)
                setSkillMode(null)
              }}
              className="h-8 rounded-sm border border-[#7c312c] px-3 text-[#7c312c]"
              disabled={board.auto || Boolean(board.over)}
            >
              撤退
            </button>
          ) : null}
          {onFinish && board.over ? (
            <button
              type="button"
              data-ui-id="board-settle"
              onClick={() => onFinish(board)}
              className="h-8 rounded-sm border border-[#7c312c] bg-[#1b1712] px-3 text-[#f6efe2]"
            >
              結束戰鬥・回城結算
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setBoard(squads ? createBoard(squads) : boardWithGeneral())
              setSelected(null)
              setNotice("")
            }}
            className="h-8 rounded-sm border border-border px-3"
          >
            重開
          </button>
          <span className="text-[#7c312c]">{notice}</span>
        </div>
        <p className="text-sm leading-6 text-[#4a433b]">
          點自己一支部隊（青藍光圈）→ 金框虛線格＝一次可走到的位（四方向、一格一步、可繞行）→ 走到敵軍隔籬或射程內，點敵軍即開打。朱紅斜網＝該部隊射程內可攻擊的敵軍；射程以曼哈頓距離計，不擋視線。
        </p>
      </section>
      <aside className="space-y-4">
        <div className="rounded-md border border-border bg-[#f3eadb]/80 p-4">
          <p className="text-xs tracking-[0.22em] text-[#5c5348]">編制</p>
          <ul className="mt-3 space-y-2 text-sm">
            {board.units.map((unit) => (
              <li key={unit.id} className={unit.hp > 0 ? "" : "opacity-40"}>
                <span className="font-medium">
                  {unit.id}　{UNIT_LABEL[unit.type]}
                </span>
                <span className="block text-[#5c5348]">
                  兵 {formatDamage(unit.hp)}／{formatDamage(unit.maxHp)}　移 {unit.move}　射 {unit.range}
                  {board.acted.includes(unit.id) ? "　已動" : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-md border border-border bg-[#f3eadb]/80 p-4">
          <p className="text-xs tracking-[0.22em] text-[#5c5348]">戰報</p>
          {board.log.length === 0 ? (
            <p className="mt-3 text-sm text-[#5c5348]">點一支自家部隊（金框），再點金框格移動或朱紅框敵軍攻擊。</p>
          ) : (
            <ol className="mt-3 max-h-80 space-y-2 overflow-y-auto text-sm leading-6">
              {board.log.slice(-12).map((entry, index) => (
                <li key={`${entry.kind}-${entry.turn}-${index}`}>
                  第{entry.turn}回合 {entry.unitId}
                  {entry.kind === "skill"
                    ? ` 施 ${entry.skillId ?? "技能"} 於 ${entry.targetId}（${formatDamage(entry.damage ?? 0)}）`
                    : entry.kind === "attack"
                    ? ` 攻擊 ${entry.targetId}（${formatDamage(entry.damage ?? 0)}${entry.crit ? " · 暴擊" : ""}）`
                    : entry.kind === "move"
                      ? ` 移動至 ${entry.to ? `${entry.to.x},${entry.to.y}` : "?"}`
                      : entry.kind === "wait"
                        ? " 待機"
                        : entry.kind === "retreat"
                          ? " 撤退"
                          : " 切換託管"}
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  )
}

/** B7：出征用棋盤，戰畢回呼把棋盤交給結算。 */
export function ExpeditionBoard({ squads, onFinish, field }: { squads: readonly Squad[]; onFinish: (board: BoardState) => void; field?: FieldId }) {
  return <ManualBoard squads={squads} onFinish={onFinish} field={field} />
}

export function BattleView() {
  const [mode, setMode] = useState<"manual" | "auto">("manual")
  if (mode === "manual") {
    return (
      <div className="space-y-4">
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
            <h2 className="font-serif text-2xl">十二乘八 · 舊版</h2>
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
