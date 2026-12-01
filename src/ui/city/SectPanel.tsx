import { useRef, useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { DEFAULT_SECT_POS, SECT_POS_KEY, decodePanelPos, dragPanelPos, encodePanelPos, type PanelPos } from "./panelDrag.ts"
import {
  QUESTS,
  QUEST_COUNT,
  SIEGE_WAVES,
  claimableQuests,
  currentQuest,
  delayCost,
  nextWave,
  siegeCountdown,
  siegeUnlocked,
  type QuestContext,
  type QuestReward,
} from "../../config/questsAndSiege.ts"

const wrap: CSSProperties = {
  position: "absolute",
  left: DEFAULT_SECT_POS.x,
  top: DEFAULT_SECT_POS.y,
  width: 300,
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
  color: STYLE.text,
  fontFamily: STYLE.fontTitle,
  zIndex: 60,
}

const btn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 11,
  padding: "3px 7px",
  cursor: "pointer",
}

function rewardText(reward: QuestReward): string {
  const parts: string[] = []
  if (reward.coin) parts.push(`刀 ${reward.coin}`)
  if (reward.food) parts.push(`糧 ${reward.food}`)
  if (reward.wood) parts.push(`木 ${reward.wood}`)
  if (reward.iron) parts.push(`鐵 ${reward.iron}`)
  if (reward.stone) parts.push(`石 ${reward.stone}`)
  if (reward.shards) parts.push(`碎 ${reward.shards}`)
  if (reward.troops) parts.push(`兵 ${reward.troops}`)
  if (reward.gear) parts.push(`裝 ${reward.gear}`)
  if (reward.prestige) parts.push(`聲望 ${reward.prestige}`)
  return parts.join(" · ")
}

export interface SectPanelProps {
  ctx: QuestContext
  claimed: readonly string[]
  siege: { clearedWaves: number; lastAt: number } | undefined
  now: number
  govLevel: number
  /** 我方守城戰力。 */
  power: number
  onClaim: (id: string) => void
  onGo: (zone: string) => void
  onAutoDefend: () => void
  onDelay: (cost: number) => void
  onDefendInPerson: () => void
  onClose: () => void
}

/** WP-28C 主城左上「墨門卷宗」：可收合 18 步主線＋北門烽火入口。 */
export function SectPanel({ ctx, claimed, siege, now, govLevel, power, onClaim, onGo, onAutoDefend, onDelay, onDefendInPerson, onClose }: SectPanelProps) {
  const [open, setOpen] = useState(true)
  const [pos, setPos] = useState<PanelPos>(() => {
    try {
      return decodePanelPos(localStorage.getItem(SECT_POS_KEY))
    } catch {
      return { ...DEFAULT_SECT_POS }
    }
  })
  const dragRef = useRef<{ startX: number; startY: number; origin: PanelPos } | null>(null)

  const savePos = (next: PanelPos) => {
    setPos(next)
    try {
      localStorage.setItem(SECT_POS_KEY, encodePanelPos(next))
    } catch {
      /* 私隱模式寫不入 localStorage 時只失去跨次記憶，不報錯 */
    }
  }

  const beginDrag = (event: React.PointerEvent) => {
    if (pos.pinned) return
    dragRef.current = { startX: event.clientX, startY: event.clientY, origin: pos }
    const size = { width: 300, height: open ? 360 : 44 }
    const move = (ev: PointerEvent) => {
      const start = dragRef.current
      if (!start) return
      const next = dragPanelPos(
        start.origin,
        { dx: ev.clientX - start.startX, dy: ev.clientY - start.startY },
        size,
        { width: window.innerWidth, height: window.innerHeight },
      )
      setPos(next)
    }
    const up = () => {
      const start = dragRef.current
      dragRef.current = null
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      if (!start) return
      setPos((current) => {
        const clamped = dragPanelPos(current, { dx: 0, dy: 0 }, size, { width: window.innerWidth, height: window.innerHeight })
        try {
          localStorage.setItem(SECT_POS_KEY, encodePanelPos(clamped))
        } catch {
          /* 同上：只失去記憶 */
        }
        return clamped
      })
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  const togglePin = () => savePos({ ...pos, pinned: !pos.pinned })
  const current = currentQuest(ctx)
  const ready = claimableQuests(claimed, ctx)
  const unlocked = siegeUnlocked(ctx.clearedStages)
  const clearedWaves = siege?.clearedWaves ?? 0
  const wave = nextWave(clearedWaves)
  const countdown = siege ? siegeCountdown(siege.lastAt, now) : 0
  const cost = delayCost(govLevel)
  const done = claimed.length

  if (!open) {
    return (
      <button
        type="button"
        data-ui-id="sect_collapsed"
        onClick={() => setOpen(true)}
        style={{
          ...wrap,
          left: pos.x,
          top: pos.y,
          width: 148,
          padding: "5px 8px",
          cursor: "pointer",
          fontSize: 12,
          color: STYLE.gold,
          letterSpacing: 1,
        }}
      >
        墨門卷宗 {done}/{QUEST_COUNT}
      </button>
    )
  }

  return (
    <div
      data-ui-id="sect_panel"
      data-pinned={pos.pinned ? "1" : "0"}
      style={{ ...wrap, left: pos.x, top: pos.y, maxHeight: "62vh", overflow: "auto", padding: 10 }}
    >
      <div
        data-ui-id="sect_drag"
        onPointerDown={beginDrag}
        style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", cursor: pos.pinned ? "default" : "grab", touchAction: "none" }}
      >
        <span style={{ color: STYLE.gold, fontSize: 13, letterSpacing: 2 }}>墨門卷宗</span>
        <span style={{ display: "flex", gap: 6 }}>
          <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>{done}/{QUEST_COUNT}</span>
          <button
            type="button"
            data-ui-id="sect_pin"
            style={{ ...btn, padding: "1px 5px", color: pos.pinned ? STYLE.border : STYLE.gold, background: pos.pinned ? STYLE.gold : STYLE.panelRaise }}
            onClick={togglePin}
            title={pos.pinned ? "解鎖拖曳" : "釘住位置"}
          >
            {pos.pinned ? "解鎖" : "釘住"}
          </button>
          <button
            type="button"
            data-ui-id="sect_reset_pos"
            style={{ ...btn, padding: "1px 5px" }}
            onClick={() => savePos({ ...DEFAULT_SECT_POS })}
            title="回到預設位置（12, 96）並解除釘住"
          >
            復位
          </button>
          <button type="button" data-ui-id="sect_collapse" style={{ ...btn, padding: "1px 5px" }} onClick={() => setOpen(false)}>
            收
          </button>
          <button type="button" data-ui-id="sect_close" style={{ ...btn, padding: "1px 5px" }} onClick={onClose}>
            ×
          </button>
        </span>
      </div>

      {ready.length > 0 ? (
        <div data-ui-id="sect_ready" style={{ margin: "6px 0" }}>
          {ready.slice(0, 3).map((quest) => (
            <div key={quest.id} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
              <span style={{ flex: 1, fontSize: 11 }}>{quest.id} {quest.title} · 已完成</span>
              <button type="button" data-ui-id={`sect_claim_${quest.id}`} style={{ ...btn, color: STYLE.gold }} onClick={() => onClaim(quest.id)}>
                領取
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {current ? (
        <div data-ui-id="sect_current" style={{ background: STYLE.panelRaise, padding: 6, marginTop: 6 }}>
          <div style={{ fontSize: 12, color: STYLE.gold }}>
            {current.id} · {current.title}
          </div>
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted, margin: "3px 0" }}>{current.brief}</div>
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.text }}>獎勵：{rewardText(current.reward)}</div>
          {current.zone ? (
            <button type="button" data-ui-id="sect_go" style={{ ...btn, marginTop: 5, color: STYLE.gold }} onClick={() => onGo(current.zone)}>
              前往 · {current.zone}
            </button>
          ) : null}
        </div>
      ) : (
        <div data-ui-id="sect_all_done" style={{ marginTop: 6, color: STYLE.gold, fontSize: 11 }}>
          十八步已盡，墨門之志始於此。
        </div>
      )}

      <div style={{ borderTop: `1px solid ${STYLE.border}`, margin: "8px 0 6px" }} />

      <div data-ui-id="siege_block">
        <div style={{ fontSize: 12, color: STYLE.gold, marginBottom: 3 }}>
          北門烽火 {clearedWaves}/{SIEGE_WAVES.length}
        </div>
        {!unlocked ? (
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>
            通關兩場後，秦軍將叩北門。
          </div>
        ) : wave ? (
          <>
            <div style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>
              下一波：{wave.name}（強度 {wave.power}）· 我方戰力 {power}
            </div>
            <div style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>
              {countdown > 0 ? `約 ${Math.ceil(countdown / 60_000)} 分鐘後叩城` : "秦軍已至，請即刻迎擊"}
            </div>
            <div style={{ display: "flex", gap: 5, marginTop: 5, flexWrap: "wrap" }}>
              <button type="button" data-ui-id="siege_fight" style={{ ...btn, color: STYLE.cinnabar }} onClick={onDefendInPerson}>
                親自守城
              </button>
              <button type="button" data-ui-id="siege_auto" style={btn} onClick={onAutoDefend}>
                自動迎擊
              </button>
              <button type="button" data-ui-id="siege_delay" style={btn} onClick={() => onDelay(cost)}>
                緩兵 {cost}
              </button>
            </div>
          </>
        ) : (
          <div style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.gold }}>五波盡退，北門暫安。</div>
        )}
      </div>
      {QUESTS.length !== QUEST_COUNT ? null : null}
    </div>
  )
}
