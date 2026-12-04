import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { HUD, PANEL } from "./hudAssets.ts"
import { textureButton, woodFrameStyle } from "./panelChrome.tsx"
import {
  PAVILION_EVENTS,
  POND_POOL,
  TOWER_FLOORS,
  pavilionReady,
  pondFarmBonus,
  towerAura,
  towerFloor,
  type PavilionEvent,
} from "../../config/scenic.ts"

const box: CSSProperties = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
  padding: 12,
}

const btn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  lineHeight: 1.2,
  padding: "5px 8px",
  cursor: "pointer",
}

const btnGold: CSSProperties = { ...btn, borderColor: STYLE.gold, color: STYLE.gold }

export type ScenicKind = "pond" | "pavilion" | "shrine"

/** WP-39B：敵軍編制一律顯示正式繁體中文兵種名，零英文殘留。 */
function unitName(id: string): string {
  return GENERAL_CONFIG.troops.find((row) => row.id === id)?.name ?? ({
    blade: "刀兵",
    halberd: "戟兵",
    bow: "弓兵",
    shield: "盾兵",
    cavalry: "騎兵",
    scholar: "學者",
    beast: "神獸",
  } as Record<string, string>)[id] ?? id
}

const TITLE: Record<ScenicKind, string> = {
  pond: "池塘 · 水韻聚福",
  pavilion: "亭院 · 名士雅集",
  shrine: "寶塔 · 墨家鎮城塔",
}

function clockText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h} 時 ${m} 分` : `${m} 分 ${s} 秒`
}

/** WP-21 三景共用面板：池塘垂釣／亭院奇遇／寶塔爬塔。 */
export function ScenicPanel({
  kind,
  level,
  cap,
  now,
  dev,
  locked,
  fishLeft,
  lastFish,
  pavilionReadyAtMs,
  pendingEvent,
  lastPavilion,
  towerBest,
  lastTower,
  onFish,
  onRollPavilion,
  onForcePavilion,
  onChoosePavilion,
  onFightTower,
  onUpgrade,
  onResetPond,
  onClose,
  scale = 1,
}: {
  kind: ScenicKind
  level: number
  cap: number
  now: number
  dev: boolean
  /** 官府未達解鎖門檻：可查看玩法，但不可啟動。 */
  locked: boolean
  fishLeft: number
  lastFish: string
  pavilionReadyAtMs: number
  pendingEvent: PavilionEvent | null
  lastPavilion: string
  towerBest: number
  lastTower: string
  onFish: () => void
  onRollPavilion: () => void
  onForcePavilion: () => void
  onChoosePavilion: (optionId: string) => void
  onFightTower: (floor: number) => void
  onUpgrade: () => void
  onResetPond: () => void
  onClose: () => void
  scale?: number
}) {
  const [floor, setFloor] = useState(() => Math.min(TOWER_FLOORS, towerBest + 1))
  // WP-37A：亭院 6 名士頁籤預覽（未到訪時可逐頁睇奇遇，只預覽不可領）。
  const [pavilionTab, setPavilionTab] = useState(0)
  const aura = towerAura(level)
  const ready = pavilionReady(pavilionReadyAtMs, now)
  const shown = pendingEvent ?? PAVILION_EVENTS[Math.min(PAVILION_EVENTS.length - 1, pavilionTab)]!
  const actionable = Boolean(pendingEvent) && !locked

  if (kind === "pavilion") {
    const px = (n: number) => Math.round(n * scale)
    const hint = locked ? "官府未解鎖，只可預覽" : ready ? "門外有名士候見" : `距下次名士來訪：${clockText(pavilionReadyAtMs - now)}`
    const lacquer = "linear-gradient(180deg, rgb(136, 106, 74) 0%, rgb(98, 74, 52) 100%)"
    return (
      <div
        data-ui-id="scenic_pavilion"
        style={{
          ...woodFrameStyle(px(16)),
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          fontFamily: STYLE.fontTitle,
          color: STYLE.text,
          fontSize: px(12),
        }}
      >
        {dev ? <button type="button" data-ui-id="pavilion_force" hidden tabIndex={-1} onClick={onForcePavilion} /> : null}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: px(10),
            height: px(54),
            flex: "0 0 auto",
            padding: `0 ${px(10)}px`,
            backgroundImage: `url(${PANEL.silkHeader})`,
            backgroundSize: "100% 100%",
            backgroundRepeat: "no-repeat",
          }}
        >
          <span
            data-ui-id="pavilion_plaque"
            style={{
              ...textureButton(PANEL.btnWood, STYLE.gold),
              cursor: "default",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: px(72),
              height: px(32),
              fontSize: px(16),
              letterSpacing: "0.22em",
            }}
          >
            亭院
          </span>
          <span data-ui-id="pavilion_level" style={{ color: STYLE.border, fontSize: px(14), letterSpacing: "0.08em" }}>
            名士雅集 Lv.{level}
          </span>
          <div style={{ marginLeft: "auto", display: "flex", gap: px(6) }}>
            <button
              type="button"
              data-ui-id="pavilion_upgrade"
              onClick={onUpgrade}
              disabled={level >= cap}
              title={level >= cap ? `已達上限 Lv.${cap}` : "升級"}
              style={{
                ...textureButton(PANEL.btnWood, level >= cap ? STYLE.textMuted : STYLE.gold),
                width: px(64),
                height: px(30),
                fontSize: px(13),
                cursor: level >= cap ? "not-allowed" : "pointer",
              }}
            >
              升級
            </button>
            <button
              type="button"
              data-ui-id="pavilion_close"
              onClick={onClose}
              style={{ ...textureButton(PANEL.btnWood, STYLE.gold), width: px(64), height: px(30), fontSize: px(13) }}
            >
              關閉
            </button>
          </div>
        </div>

        <div
          data-ui-id="pavilion_hint"
          style={{
            flex: "0 0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: px(8),
            minHeight: px(28),
            padding: `0 ${px(12)}px`,
            color: locked ? STYLE.cinnabar : STYLE.textMuted,
            fontSize: px(12),
          }}
        >
          <span style={{ width: px(42), height: 1, background: STYLE.gold, flex: "0 0 auto" }} />
          <span>{hint}</span>
          <span style={{ width: px(42), height: 1, background: STYLE.gold, flex: "0 0 auto" }} />
          {!pendingEvent && !locked ? (
            <button
              type="button"
              data-ui-id="pavilion_roll"
              disabled={!ready}
              onClick={onRollPavilion}
              style={{
                ...textureButton(PANEL.btnWood, ready ? STYLE.gold : STYLE.textMuted),
                width: px(96),
                height: px(26),
                fontSize: px(12),
                cursor: ready ? "pointer" : "not-allowed",
              }}
            >
              迎名士入席
            </button>
          ) : null}
        </div>

        <section
          data-ui-id="pavilion_event"
          style={{
            flex: "1 1 auto",
            minHeight: 0,
            margin: `0 ${px(12)}px`,
            padding: `${px(8)}px ${px(14)}px ${px(10)}px`,
            display: "flex",
            flexDirection: "column",
            backgroundImage: `url(${PANEL.silkHeader})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
            color: STYLE.panel,
          }}
        >
          <p data-ui-id="pavilion_event_title" style={{ margin: 0, textAlign: "center", fontSize: px(18), letterSpacing: "0.2em", color: STYLE.border }}>
            {shown.title}
          </p>
          <p data-ui-id="pavilion_event_desc" style={{ margin: `${px(4)}px 0 ${px(8)}px`, textAlign: "center", fontSize: px(12), lineHeight: 1.7, color: "rgb(74, 56, 40)" }}>
            {shown.desc}
          </p>
          <div style={{ display: "flex", gap: px(12), marginTop: "auto" }}>
            {shown.options.map((option) => (
              <button
                type="button"
                key={option.id}
                data-ui-id={`pavilion_option_${option.id}`}
                disabled={!actionable}
                onClick={() => onChoosePavilion(option.id)}
                title={actionable ? option.note : locked ? "官府未解鎖，只可預覽" : "名士未到，先迎其入席"}
                style={{
                  flex: 1,
                  minHeight: px(52),
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  background: lacquer,
                  border: 0,
                  boxShadow: `inset 0 0 0 1px ${actionable ? STYLE.gold : "rgb(122, 98, 70)"}`,
                  color: STYLE.panel,
                  fontFamily: STYLE.fontTitle,
                  cursor: actionable ? "pointer" : "not-allowed",
                }}
              >
                <span style={{ fontSize: px(14), letterSpacing: "0.14em" }}>{option.label}</span>
                <span style={{ fontSize: px(11), letterSpacing: "0.04em", color: "rgb(74, 56, 40)" }}>{option.note}</span>
              </button>
            ))}
          </div>
        </section>

        <div data-ui-id="pavilion_tabs" style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: px(4), padding: `${px(8)}px ${px(12)}px 0` }}>
          {PAVILION_EVENTS.map((event, index) => {
            const active = !pendingEvent && index === pavilionTab
            return (
              <button
                type="button"
                key={event.id}
                data-ui-id={`pavilion_tab_${event.id}`}
                data-active={active ? "1" : "0"}
                onClick={() => setPavilionTab(index)}
                style={{
                  ...textureButton(PANEL.btnWood, active ? STYLE.gold : STYLE.text),
                  minHeight: px(28),
                  fontSize: px(12),
                  boxShadow: active ? `inset 0 0 0 2px ${STYLE.gold}` : `inset 0 0 0 1px ${STYLE.border}`,
                }}
              >
                {event.title}
              </button>
            )
          })}
        </div>

        {lastPavilion ? (
          <p data-ui-id="pavilion_result" style={{ margin: `${px(4)}px ${px(12)}px 0`, textAlign: "center", color: STYLE.gold, fontSize: px(11) }}>
            {lastPavilion}
          </p>
        ) : null}
        <p data-ui-id="pavilion_foot" style={{ margin: 0, textAlign: "center", color: STYLE.textMuted, fontSize: px(12), letterSpacing: "0.08em", padding: `${px(4)}px ${px(8)}px ${px(8)}px` }}>
          名士每隔六小時來訪，每次二選一。
        </p>
      </div>
    )
  }

  return (
    <div
      data-ui-id={`scenic_${kind}`}
      style={{ width: 720, maxWidth: "100%", maxHeight: "100%", overflow: "auto", ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <p style={{ margin: 0, fontSize: 16, color: STYLE.gold }}>
          {TITLE[kind]}　Lv.{level}
          {locked ? <span style={{ color: STYLE.textMuted, fontSize: 12 }}>（官府未解鎖，只可預覽）</span> : null}
        </p>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" style={btn} onClick={onUpgrade} disabled={level >= cap}>
            {level >= cap ? `已達上限 Lv.${cap}` : "升級"}
          </button>
          <button type="button" onClick={onClose} style={btn}>關閉</button>
        </div>
      </div>

      {kind === "pond" ? (
        <>
          <p data-ui-id="pond_bonus" style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
            被動：農田糧產 +{(pondFarmBonus(level) * 100).toFixed(1)}%（每級 +2.5%）
          </p>
          <button
            type="button"
            data-ui-id="pond_fish"
            style={btnGold}
            disabled={locked || fishLeft <= 0}
            onClick={onFish}
          >
            {fishLeft > 0 ? "垂釣一次（今日 1 次）" : "今日已垂釣"}
          </button>
          {dev ? (
            <button type="button" data-ui-id="pond_reset" style={{ ...btn, marginLeft: 6 }} onClick={onResetPond}>
              重置垂釣（測試）
            </button>
          ) : null}
          {lastFish ? <p data-ui-id="pond_result" style={{ margin: "6px 0", color: STYLE.gold }}>{lastFish}</p> : null}
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6 }}>
            <thead>
              <tr>
                <th style={th}>檔位</th><th style={th}>權重</th><th style={th}>內容（按池塘等級）</th>
              </tr>
            </thead>
            <tbody>
              {POND_POOL.map((item) => (
                <tr key={item.id}>
                  <td style={td}>{item.label}</td>
                  <td style={td}>{item.weight}%</td>
                  <td style={td}>
                    {[
                      item.jade ? `玉 +${item.jade(level)}` : "",
                      item.coin ? `刀幣 +${item.coin(level)}` : "",
                      item.wood ? `木 +${item.wood(level)}` : "",
                      item.food ? `糧 +${item.food(level)}` : "",
                      item.buildBoostSeconds ? `營造 −${item.buildBoostSeconds} 秒` : "",
                      item.spiritFull ? "全員精神力回滿" : "",
                      item.prestige ? `聲望 +${item.prestige}` : "",
                    ].filter(Boolean).join("、")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {kind === "shrine" ? (
        <div data-ui-id="tower_panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div
            data-ui-id="tower_header"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minHeight: 44,
              backgroundImage: `url(${HUD.modalHeader})`,
              backgroundSize: "100% 100%",
              backgroundRepeat: "no-repeat",
              padding: "2px 12px",
            }}
          >
            <span
              data-ui-id="tower_plaque"
              style={{
                background: "rgb(18,13,9)",
                color: STYLE.gold,
                border: "1px solid rgb(122,98,52)",
                boxShadow: "inset 0 0 0 1px #3A2A1C",
                padding: "3px 14px",
                fontSize: 16,
                letterSpacing: "0.22em",
              }}
            >
              寶塔
            </span>
            <span data-ui-id="tower_level" style={{ color: "#3A2A1C", fontSize: 13, letterSpacing: "0.08em" }}>
              墨家鎮城塔 Lv.{level}
            </span>
            <span data-ui-id="tower_best" style={{ marginLeft: "auto", color: "#3A2A1C", fontSize: 12 }}>
              已通 {towerBest}／{TOWER_FLOORS} 層
            </span>
          </div>

          <p data-ui-id="tower_aura" style={{ margin: 0, color: STYLE.textMuted, fontSize: 11 }}>
            全軍光環：暴擊 +{(aura.crit * 100).toFixed(1)}%　防禦 +{(aura.defBonus * 100).toFixed(1)}%（每級 +0.8%／+1.5%）
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "228px minmax(0, 1fr)", gap: 10, alignItems: "start" }}>
            <div
              data-ui-id="tower_floors"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                background: STYLE.panelRaise,
                boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                padding: 6,
              }}
            >
              {Array.from({ length: 5 }, (_, seg) => {
                const from = seg * 3 + 1
                const to = Math.min(TOWER_FLOORS, from + 2)
                return (
                  <div key={seg} data-ui-id={`tower_seg_${seg + 1}`} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    <span style={{ fontSize: 10, color: STYLE.textMuted, letterSpacing: 2 }}>
                      第 {from}–{to} 段
                    </span>
                    <div style={{ display: "grid", gridTemplateColumns: `repeat(${to - from + 1}, minmax(0, 1fr))`, gap: 3 }}>
                      {Array.from({ length: to - from + 1 }, (_, offset) => {
                        const n = from + offset
                        const cleared = n <= towerBest
                        const open = n === towerBest + 1
                        const picked = n === floor
                        return (
                          <button
                            key={n}
                            type="button"
                            data-ui-id={`tower_floor_${n}`}
                            data-state={cleared ? "cleared" : open ? "open" : "locked"}
                            onClick={() => setFloor(n)}
                            title={`第 ${n} 層`}
                            style={{
                              height: 26,
                              border: 0,
                              padding: 0,
                              cursor: "pointer",
                              fontFamily: STYLE.fontValue,
                              fontSize: 11,
                              fontVariantNumeric: "tabular-nums",
                              color: picked ? STYLE.border : cleared ? STYLE.complete : open ? STYLE.gold : STYLE.textMuted,
                              background: picked ? STYLE.gold : cleared ? STYLE.panel : STYLE.panelRaise,
                              boxShadow: picked
                                ? `inset 0 0 0 1px ${STYLE.gold}, inset 0 0 0 2px ${STYLE.complete}`
                                : `inset 0 0 0 1px ${open ? STYLE.gold : STYLE.border}`,
                            }}
                          >
                            {n}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>

            {(() => {
              const row = towerFloor(floor)
              const cleared = floor <= towerBest
              const open = floor === towerBest + 1
              return (
                <div
                  data-ui-id="tower_detail"
                  style={{ background: STYLE.panelRaise, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: 10, display: "flex", flexDirection: "column", gap: 7, minWidth: 0 }}
                >
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                    <span data-ui-id="tower_detail_name" style={{ color: STYLE.gold, fontSize: 15, letterSpacing: "0.1em" }}>{row.name}</span>
                    <span style={{ color: STYLE.textMuted, fontSize: 11 }}>第 {row.floor} 層</span>
                    <span
                      data-ui-id="tower_detail_state"
                      style={{ marginLeft: "auto", fontSize: 11, color: cleared ? STYLE.complete : open ? STYLE.gold : STYLE.textMuted }}
                    >
                      {cleared ? "已通關" : open ? "可挑戰" : "未解鎖"}
                    </span>
                  </div>
                  <div data-ui-id="tower_detail_enemy" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {row.enemy.map((draft, index) => (
                      <span
                        key={`${draft.type}_${index}`}
                        style={{ display: "flex", alignItems: "center", gap: 4, padding: "2px 6px", background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.border}` }}
                      >
                        <span style={{ color: STYLE.text, fontSize: 12 }}>{unitName(draft.type)}</span>
                        <span style={{ color: STYLE.cinnabar, fontSize: 11, fontVariantNumeric: "tabular-nums" }}>×{draft.count}</span>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: 14, fontSize: 11, color: STYLE.text }}>
                    <span>首通聲望 <b style={{ color: STYLE.gold, fontFamily: STYLE.fontValue }}>+{row.prestige}</b></span>
                    <span>玉石 <b style={{ color: STYLE.complete, fontFamily: STYLE.fontValue }}>{row.jade}</b></span>
                    <span>生鐵 <b style={{ color: STYLE.complete, fontFamily: STYLE.fontValue }}>{row.iron}</b></span>
                  </div>
                  <p style={{ margin: 0, fontSize: 11, color: STYLE.textMuted }}>
                    試煉用幻影兵制，敗陣不損真實兵馬；通關才發獎，重複通關只給少量鐵玉（無聲望）。
                  </p>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    {open ? (
                      <button
                        type="button"
                        data-ui-id="tower_fight"
                        style={btnGold}
                        disabled={locked}
                        onClick={() => onFightTower(floor)}
                      >
                        挑戰本層
                      </button>
                    ) : null}
                    {cleared ? (
                      <button
                        type="button"
                        data-ui-id="tower_sweep"
                        style={btnGold}
                        disabled={locked}
                        onClick={() => onFightTower(floor)}
                      >
                        一鍵掃蕩（重複通關）
                      </button>
                    ) : null}
                    {!cleared && !open ? (
                      <span style={{ fontSize: 11, color: STYLE.textMuted }}>先通第 {floor - 1} 層方可挑戰</span>
                    ) : null}
                    {dev ? (
                      <select value={floor} onChange={(event) => setFloor(Number(event.target.value))} style={{ ...btn, fontSize: 11 }}>
                        {Array.from({ length: TOWER_FLOORS }, (_, index) => index + 1).map((value) => (
                          <option key={value} value={value}>第 {value} 層</option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                  {lastTower ? <p data-ui-id="tower_result" style={{ margin: 0, color: STYLE.gold, fontSize: 11 }}>{lastTower}</p> : null}
                </div>
              )
            })()}
          </div>
        </div>
      ) : null}
    </div>
  )
}

const th: CSSProperties = { textAlign: "left", borderBottom: `1px solid ${STYLE.gold}`, padding: "3px 4px", color: STYLE.gold, fontWeight: 400 }
const td: CSSProperties = { borderBottom: `1px solid ${STYLE.border}`, padding: "3px 4px" }

