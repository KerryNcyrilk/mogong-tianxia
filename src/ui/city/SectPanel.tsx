import { useEffect, useRef, useState, type CSSProperties } from "react"
import { SKIN, STYLE } from "./tokens.ts"
import { DEFAULT_SECT_POS, SECT_POS_KEY, decodePanelPos, dragPanelPos, encodePanelPos, type PanelPos } from "./panelDrag.ts"
import {
  QUESTS,
  QUEST_COUNT,
  claimableQuests,
  currentQuest,
  questProgressText,
  zoneLabel,
  type QuestContext,
  type QuestReward,
} from "../../config/questsAndSiege.ts"

/** 卷序用中數：卷一、卷二……最多到貳拾。 */
const CN_NUM = ["零", "壹", "貳", "叁", "肆", "伍", "陸", "柒", "捌", "玖", "拾"]
function cnNum(n: number): string {
  if (n <= 10) return CN_NUM[Math.max(0, n)] ?? String(n)
  if (n < 20) return `拾${CN_NUM[n - 10]}`
  if (n === 20) return "貳拾"
  return `貳${CN_NUM[n - 20]}`
}

const PANEL_W = 396
const COLLAPSED_W = 168

const wrap: CSSProperties = {
  position: "absolute",
  left: DEFAULT_SECT_POS.x,
  top: DEFAULT_SECT_POS.y,
  width: PANEL_W,
  maxWidth: "calc(100vw - 16px)",
  boxSizing: "border-box",
  background: SKIN.wood,
  boxShadow: `inset 0 0 0 1px ${SKIN.woodHighlight}, 0 6px 0 ${STYLE.border}`,
  color: STYLE.text,
  fontFamily: STYLE.fontTitle,
  zIndex: 45,
}

/** 木軸小鍵：釘住／復位／收／關。 */
const axisBtn: CSSProperties = {
  background: SKIN.buttonOff,
  color: SKIN.badgeOff,
  border: `1px solid ${SKIN.woodHighlight}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  lineHeight: 1,
  padding: "5px 6px",
  cursor: "pointer",
}

/** 卷內主鍵（領取／前往）：木底金字，高一格。 */
const paperBtn: CSSProperties = {
  background: SKIN.buttonOn,
  color: SKIN.badgeOn,
  border: `1px solid ${SKIN.skinGold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  letterSpacing: 1,
  padding: "6px 12px",
  cursor: "pointer",
}

function rewardChips(reward: QuestReward): { label: string; value: string }[] {
  const chips: { label: string; value: string }[] = []
  if (reward.coin) chips.push({ label: "刀幣", value: reward.coin.toLocaleString() })
  if (reward.food) chips.push({ label: "糧食", value: reward.food.toLocaleString() })
  if (reward.wood) chips.push({ label: "木材", value: reward.wood.toLocaleString() })
  if (reward.iron) chips.push({ label: "生鐵", value: reward.iron.toLocaleString() })
  if (reward.stone) chips.push({ label: "石頭", value: reward.stone.toLocaleString() })
  if (reward.shards) chips.push({ label: "碎片", value: reward.shards.toLocaleString() })
  if (reward.troops) chips.push({ label: "兵力", value: reward.troops.toLocaleString() })
  if (reward.gear) chips.push({ label: "裝備", value: reward.gear })
  if (reward.prestige) chips.push({ label: "聲望", value: reward.prestige.toLocaleString() })
  return chips
}

export interface SectPanelProps {
  ctx: QuestContext
  claimed: readonly string[]
  onClaim: (id: string) => void
  onGo: (zone: string) => void
  onClose: () => void
}

/** 主城左上「墨門卷宗」：20 步主線長卷，可拖曳／釘住／復位／收合／關閉。 */
export function SectPanel({ ctx, claimed, onClaim, onGo, onClose }: SectPanelProps) {
  const [open, setOpen] = useState(true)
  const [pos, setPos] = useState<PanelPos>(() => {
    try {
      return decodePanelPos(localStorage.getItem(SECT_POS_KEY))
    } catch {
      return { ...DEFAULT_SECT_POS }
    }
  })
  const dragRef = useRef<{ startX: number; startY: number; origin: PanelPos } | null>(null)
  const cleanupDragRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.()
      cleanupDragRef.current = null
    }
  }, [])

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
    cleanupDragRef.current?.()
    dragRef.current = { startX: event.clientX, startY: event.clientY, origin: pos }
    const size = { width: Math.min(PANEL_W, Math.max(0, window.innerWidth - 16)), height: open ? 520 : 46 }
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
    const detach = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
      cleanupDragRef.current = null
    }
    const up = () => {
      const start = dragRef.current
      dragRef.current = null
      detach()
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
    cleanupDragRef.current = detach
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
  }

  const togglePin = () => savePos({ ...pos, pinned: !pos.pinned })
  const current = currentQuest(ctx)
  const ready = claimableQuests(claimed, ctx)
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
          width: COLLAPSED_W,
          padding: "7px 10px",
          cursor: "pointer",
          fontSize: 13,
          color: SKIN.skinGold,
          letterSpacing: 2,
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span style={{ color: SKIN.badgeOff, fontSize: 12 }}>卷</span>
        墨門卷宗
        <span style={{ marginLeft: "auto", fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.badgeOff, letterSpacing: 0 }}>
          {done}/{QUEST_COUNT}
        </span>
      </button>
    )
  }

  return (
    <div
      data-ui-id="sect_panel"
      data-pinned={pos.pinned ? "1" : "0"}
      style={{ ...wrap, left: pos.x, top: pos.y, maxHeight: "70vh", display: "flex", flexDirection: "column" }}
    >
      {/* 木軸橫頭：卷名、卷序、四鍵 */}
      <div
        data-ui-id="sect_drag"
        onPointerDown={beginDrag}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 8px 6px 10px",
          background: STYLE.border,
          borderBottom: `2px solid ${SKIN.skinGold}`,
          cursor: pos.pinned ? "default" : "grab",
          touchAction: "none",
          flex: "0 0 auto",
        }}
      >
        <span style={{ color: SKIN.badgeOn, fontSize: 15, letterSpacing: 3 }}>墨門卷宗</span>
        <span style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.cardMuted, letterSpacing: 1 }}>
          {done}/{QUEST_COUNT} 卷
        </span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
          <button
            type="button"
            data-ui-id="sect_pin"
            style={{ ...axisBtn, background: pos.pinned ? SKIN.skinGold : SKIN.buttonOff, color: pos.pinned ? SKIN.ink : SKIN.badgeOff }}
            onClick={togglePin}
            title={pos.pinned ? "解鎖拖曳" : "釘住位置"}
          >
            {pos.pinned ? "解鎖" : "釘住"}
          </button>
          <button
            type="button"
            data-ui-id="sect_reset_pos"
            style={axisBtn}
            onClick={() => savePos({ ...DEFAULT_SECT_POS })}
            title="回到預設位置並解除釘住"
          >
            復位
          </button>
          <button type="button" data-ui-id="sect_collapse" style={axisBtn} onClick={() => setOpen(false)}>
            收
          </button>
          <button type="button" data-ui-id="sect_close" style={axisBtn} onClick={onClose} title="關閉卷宗（重開局前不再自動展開）">
            ×
          </button>
        </span>
      </div>

      {/* 卷面：羊皮紙 */}
      <div
        style={{
          background: SKIN.paper,
          color: SKIN.ink,
          margin: "0 5px 5px",
          padding: "10px 12px 12px",
          overflow: "auto",
          flex: "1 1 auto",
          boxShadow: `inset 0 0 0 3px ${SKIN.paperShade}, inset 0 0 0 4px ${SKIN.woodHighlight}`,
        }}
      >
        {/* 進度帶：20 格，金=已入卷、朱=可領賞、褐=未達 */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 4, fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.timer }}>
          <span><span style={{ color: SKIN.skinGold }}>■</span> 已入卷</span>
          <span><span style={{ color: SKIN.warn }}>■</span> 待領賞</span>
          <span><span style={{ color: SKIN.paperShade }}>■</span> 未達</span>
        </div>
        <div style={{ display: "flex", gap: 2, marginBottom: 8 }} aria-label="卷宗進度">
          {QUESTS.map((quest) => {
            const isClaimed = claimed.includes(quest.id)
            const isReady = !isClaimed && ready.some((item) => item.id === quest.id)
            const isCurrent = !isClaimed && !isReady && current?.id === quest.id
            const cellStateLabel = isClaimed
              ? "「已入卷」"
              : isReady
                ? "「可領賞」"
                : isCurrent
                  ? "「當下卷」"
                  : "（完成前置卷宗後開啟）"
            return (
              <span
                key={quest.id}
                data-quest-step={quest.step}
                data-quest-state={isClaimed ? "claimed" : isReady ? "ready" : isCurrent ? "current" : "locked"}
                title={`第 ${quest.step} 卷 · ${quest.title}${cellStateLabel}`}
                style={{
                  flex: 1,
                  height: isCurrent ? 9 : 6,
                  marginTop: isCurrent ? 0 : 1,
                  background: isClaimed ? SKIN.skinGold : isReady ? SKIN.warn : isCurrent ? SKIN.bronzeEdge : SKIN.paperShade,
                  boxShadow: `inset 0 0 0 1px ${isCurrent ? SKIN.ink : SKIN.woodHighlight}`,
                }}
              />
            )
          })}
        </div>

        {/* 可領賞：朱紅左線的行，最多三件 */}
        {ready.length > 0 ? (
          <div data-ui-id="sect_ready" style={{ marginBottom: 9, borderLeft: `3px solid ${SKIN.warn}`, paddingLeft: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}>
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.warn, letterSpacing: 2 }}>待領 · {ready.length} 項</span>
              <button
                type="button"
                data-ui-id="sect_claim_all"
                style={{ ...paperBtn, marginLeft: "auto", padding: "3px 8px", fontSize: 12 }}
                onClick={() => ready.forEach((quest) => onClaim(quest.id))}
                title="一次領盡所有已成之卷"
              >
                一併領賞
              </button>
            </div>
            {ready.slice(0, 3).map((quest) => (
              <div key={quest.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span style={{ flex: 1, fontSize: 13, color: SKIN.ink }}>
                  <span style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.timer, marginRight: 5 }}>卷{cnNum(quest.step)}</span>
                  {quest.title}
                  <span style={{ color: SKIN.valueInk, marginLeft: 6, fontSize: 12 }}>已成</span>
                </span>
                <button
                  type="button"
                  data-ui-id={`sect_claim_${quest.id}`}
                  style={{ ...paperBtn, padding: "4px 10px", fontSize: 12 }}
                  onClick={() => onClaim(quest.id)}
                >
                  領賞
                </button>
              </div>
            ))}
            {ready.length > 3 ? (
              <div style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.timer }}>另有 {ready.length - 3} 項待領，逐卷領取後再現。</div>
            ) : null}
          </div>
        ) : null}

        {/* 當下卷：朱印序號 + 標題 + 簡述 + 進度 + 賞格 + 前往 */}
        {current ? (
          <div
            data-ui-id="sect_current"
            style={{
              background: SKIN.paperShade,
              boxShadow: `inset 0 0 0 1px ${SKIN.woodHighlight}, inset 0 0 0 2px ${SKIN.paper}`,
              padding: "10px 10px 9px",
            }}
          >
            <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
              <span
                style={{
                  flex: "0 0 auto",
                  width: 36,
                  height: 36,
                  display: "grid",
                  placeItems: "center",
                  background: SKIN.warn,
                  color: SKIN.paper,
                  fontSize: 16,
                  boxShadow: `inset 0 0 0 2px ${SKIN.paperShade}, inset 0 0 0 3px ${SKIN.warn}`,
                }}
                aria-label={`第${cnNum(current.step)}卷`}
              >
                {cnNum(current.step)}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                  <span style={{ fontSize: 16, color: SKIN.ink, letterSpacing: 1 }}>{current.title}</span>
                  <span style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.timer }}>第 {current.step} 卷</span>
                </div>
                <div style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.timer, lineHeight: 1.65, marginTop: 2 }}>{current.brief}</div>
              </div>
            </div>

            <div
              data-ui-id="sect_progress"
              style={{ display: "flex", gap: 6, marginTop: 6, fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.valueInk }}
            >
              <span style={{ flex: "0 0 auto", color: SKIN.timer }}>進度</span>
              <span>{questProgressText(current, ctx)}</span>
            </div>

            <div style={{ marginTop: 8 }}>
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: SKIN.warn, letterSpacing: 2 }}>賞格</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                {rewardChips(current.reward).map((chip) => (
                  <span
                    key={chip.label}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      background: SKIN.statCell,
                      boxShadow: `inset 0 0 0 1px ${SKIN.woodHighlight}`,
                      padding: "2px 6px",
                      fontFamily: STYLE.fontValue,
                      fontSize: 12,
                      color: SKIN.ink,
                    }}
                  >
                    <span style={{ color: SKIN.timer, fontSize: 12 }}>{chip.label}</span>
                    <b style={{ color: SKIN.valueInk, fontWeight: 600 }}>{chip.value}</b>
                  </span>
                ))}
              </div>
            </div>

            {current.zone ? (
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 9 }}>
                <button type="button" data-ui-id="sect_go" style={paperBtn} onClick={() => onGo(current.zone)}>
                  前往 · {zoneLabel(current.zone)}
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div
            data-ui-id="sect_all_done"
            style={{ marginTop: 8, color: SKIN.warn, fontSize: 13, letterSpacing: 1, textAlign: "center", padding: "10px 0" }}
          >
            貳拾卷已盡，墨門之志始於此。
          </div>
        )}

        <div
          style={{
            marginTop: 9,
            paddingTop: 6,
            borderTop: `1px dashed ${SKIN.woodHighlight}`,
            fontFamily: STYLE.fontValue,
            fontSize: 12,
            color: SKIN.timer,
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>墨門之法，始於立基</span>
          <span>
            已入卷 {done} / {QUEST_COUNT}
          </span>
        </div>
      </div>
    </div>
  )
}
