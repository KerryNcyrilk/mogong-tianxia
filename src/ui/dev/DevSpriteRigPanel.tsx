/**
 * WP-61A：DevConsole「Sprite」分頁。
 * 只做兩件事：一鍵切換序列幀渲染、以及 5×6 網格狀態預覽（含 onImpact、鏡像、深度排序）。
 * 預覽不依賴圖集是否存在——缺圖仍可用合成格驗證狀態機，方便美術未交稿前先驗邏輯。
 */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react"
import {
  ALLY_UNIT_CODES,
  SQUAD_ANIM,
  SQUAD_ANIM_ROWS,
  SquadAnimator,
  ensureUnitSpriteSet,
  getSpriteRigEnabled,
  getUnitSpriteStatus,
  resetUnitSpriteCacheForTest,
  setSpriteRigEnabled,
  subscribeSpriteRig,
  type SquadAnimState,
} from "../../combat/spriteRig/index.ts"

const INK = "#4A3B2C"
const PAPER = "#DDCEBA"
const PAPER_DARK = "#D2C1A9"
const BRONZE = "#3F3B2E"
const GOLD = "#D8C27A"
const GREEN = "#3E5641"
const RED = "#A63A2E"

const STATE_ORDER: readonly SquadAnimState[] = ["idle", "move", "attack", "hit", "die"]

export function DevSpriteRigPanel() {
  const enabled = useSyncExternalStore(subscribeSpriteRig, getSpriteRigEnabled)
  const animRef = useRef<SquadAnimator>(new SquadAnimator("idle"))
  const [state, setState] = useState<SquadAnimState>("idle")
  const [frame, setFrame] = useState(0)
  const [impact, setImpact] = useState(0)
  const [flip, setFlip] = useState(false)
  const [note, setNote] = useState("")
  const [statusEpoch, setStatusEpoch] = useState(0)

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - last))
      last = now
      const step = animRef.current.update(dt)
      if (step.impact) setImpact((value) => value + 1)
      setFrame((value) => (value === step.frame ? value : step.frame))
      setState((value) => (value === step.state ? value : step.state))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    let cancelled = false
    void Promise.all(ALLY_UNIT_CODES.map((code) => ensureUnitSpriteSet(code))).then(() => {
      if (!cancelled) setStatusEpoch((value) => value + 1)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function play(next: SquadAnimState) {
    animRef.current.play(next, { restart: true })
    setState(animRef.current.currentState)
    setFrame(animRef.current.currentFrame)
    setNote(next === "die" ? "死亡態已鎖定：停於末幀，不會自動回 idle" : `已切換：${next}`)
  }

  void statusEpoch

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, color: PAPER, fontSize: 12 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          type="checkbox"
          data-ui-id="sprite_rig_toggle"
          checked={enabled}
          onChange={(event) => {
            const next = setSpriteRigEnabled(event.target.checked)
            setNote(next ? "序列幀：開啟（缺圖兵種自動降級）" : "序列幀：關閉，已即時回到舊渲染")
          }}
        />
        <span>Sprite Rig 序列幀渲染</span>
      </label>
      <p style={{ margin: 0, color: "#9C9080" }}>
        關閉即秒退回既有精靈渲染；`?spriteRig=0` 可作單次驗收對比。
      </p>

      <div style={{ borderTop: `1px solid ${BRONZE}`, paddingTop: 8 }}>
        <div style={{ color: GOLD, letterSpacing: 2, marginBottom: 6 }}>圖集狀態</div>
        {ALLY_UNIT_CODES.map((code) => {
          const status = getUnitSpriteStatus(code)
          const color = status === "ready" ? GREEN : status === "missing" ? RED : "#9C9080"
          return (
            <div key={code} style={{ display: "flex", justifyContent: "space-between", lineHeight: "18px" }}>
              <span>{code}</span>
              <span style={{ color }}>{status === "ready" ? "已載入" : status === "missing" ? "缺檔（降級）" : "待探測"}</span>
            </div>
          )
        })}
        <button
          type="button"
          style={{ ...chipStyle, marginTop: 6 }}
          onClick={() => {
            resetUnitSpriteCacheForTest()
            setStatusEpoch((value) => value + 1)
            setNote("已清空圖集快取，重新探測")
          }}
        >
          重新探測圖集
        </button>
      </div>

      <div style={{ borderTop: `1px solid ${BRONZE}`, paddingTop: 8 }}>
        <div style={{ color: GOLD, letterSpacing: 2, marginBottom: 6 }}>狀態機預覽（6 幀 × 5 動作）</div>
        <div style={{ display: "grid", gridTemplateColumns: "56px repeat(6, 26px)", gap: 2, alignItems: "center" }}>
          {STATE_ORDER.map((row) => (
            <RowCells key={row} row={row} active={state === row} frame={frame} flip={flip} />
          ))}
          <div style={{ color: "#6F6656" }}>R5</div>
          {[0, 1, 2, 3, 4, 5].map((col) => (
            <div key={`r5c${col}`} style={cellStyle(false, false)}>
              —
            </div>
          ))}
        </div>
        <div style={{ marginTop: 6, color: "#9C9080" }}>
          狀態 {state} · 幀 {frame} · onImpact 次數 {impact}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
          {STATE_ORDER.map((item) => (
            <button key={item} type="button" style={chipStyle} onClick={() => play(item)}>
              {item}
            </button>
          ))}
          <button
            type="button"
            style={chipStyle}
            onClick={() => {
              animRef.current.reset("idle")
              setState("idle")
              setFrame(0)
              setImpact(0)
              setNote("已重設")
            }}
          >
            重設
          </button>
          <button type="button" style={chipStyle} onClick={() => setFlip((value) => !value)}>
            鏡像 {flip ? "開" : "關"}
          </button>
        </div>
      </div>

      <div style={{ borderTop: `1px solid ${BRONZE}`, paddingTop: 8 }}>
        <div style={{ color: GOLD, letterSpacing: 2, marginBottom: 6 }}>Y-Sorting 示意</div>
        <SortDemo />
        <p style={{ margin: "6px 0 0", color: "#9C9080" }}>
          腳底 y 越大越前；`setDepth(feetY)` 寫入 zIndex，配合 `applyDepthSort` 才生效。
        </p>
      </div>

      {note ? <div style={{ color: PAPER_DARK }}>{note}</div> : null}
    </div>
  )
}

function RowCells({ row, active, frame, flip }: { row: SquadAnimState; active: boolean; frame: number; flip: boolean }) {
  const spec = SQUAD_ANIM[row]
  return (
    <>
      <div style={{ color: active ? GOLD : "#9C9080" }}>
        {row} <span style={{ color: "#6F6656" }}>R{SQUAD_ANIM_ROWS[row]}</span>
      </div>
      {[0, 1, 2, 3, 4, 5].map((col) => {
        const used = col < spec.frames
        const hit = active && col === frame
        const impactCell = row === "attack" && spec.impactFrame === col
        return (
          <div
            key={`${row}-${col}`}
            style={{
              ...cellStyle(used, hit),
              borderColor: impactCell ? GOLD : hit ? GOLD : "#5B4A38",
              transform: flip ? "scaleX(-1)" : undefined,
            }}
            title={impactCell ? "onImpact 幀" : undefined}
          >
            {used ? (impactCell ? "⚡" : col) : ""}
          </div>
        )
      })}
    </>
  )
}

function SortDemo() {
  const [sortOn, setSortOn] = useState(false)
  const units = [
    { id: "A", y: 40 },
    { id: "B", y: 10 },
    { id: "C", y: 70 },
  ]
  const order = sortOn ? [...units].sort((a, b) => b.y - a.y) : units
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <button type="button" style={chipStyle} onClick={() => setSortOn((value) => !value)}>
        {sortOn ? "Y-Sort 開" : "Y-Sort 關"}
      </button>
      <div style={{ display: "flex", gap: 4 }}>
        {order.map((unit) => (
          <div
            key={unit.id}
            style={{
              width: 28,
              height: 36,
              background: PAPER,
              color: INK,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              border: `1px solid ${BRONZE}`,
            }}
          >
            {unit.id}
          </div>
        ))}
      </div>
      <span style={{ color: "#9C9080" }}>繪製序：{order.map((unit) => unit.id).join(" → ")}</span>
    </div>
  )
}

function cellStyle(used: boolean, hit: boolean): CSSProperties {
  return {
    height: 26,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 10,
    color: hit ? GOLD : INK,
    background: hit ? "#5B4A38" : used ? PAPER_DARK : "#2E2820",
    border: `1px solid ${hit ? GOLD : "#5B4A38"}`,
    filter: used ? undefined : "brightness(0.72)",
  }
}

const chipStyle: CSSProperties = {
  background: "#2E2820",
  color: PAPER,
  border: `1px solid ${BRONZE}`,
  borderRadius: 3,
  padding: "3px 8px",
  fontSize: 11,
  cursor: "pointer",
}
