import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import {
  PAVILION_EVENTS,
  POND_POOL,
  TOWER_FLOORS,
  pavilionExpBonus,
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
  onOpenTech,
  onClose,
}: {
  kind: ScenicKind
  level: number
  cap: number
  now: number
  dev: boolean
  /** 官府未達解鎖門檻：睇得到玩法，但唔准啟動。 */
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
  /** WP-28A：寶塔面板加「墨家書院」入口（僅 shrine 顯示）。 */
  onOpenTech?: () => void
  onClose: () => void
}) {
  const [floor, setFloor] = useState(() => Math.min(TOWER_FLOORS, towerBest + 1))
  const aura = towerAura(level)
  const ready = pavilionReady(pavilionReadyAtMs, now)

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
          {kind === "shrine" && onOpenTech ? (
            <button type="button" data-ui-id="shrine_tech_entry" style={btnGold} onClick={onOpenTech}>
              墨家書院
            </button>
          ) : null}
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

      {kind === "pavilion" ? (
        <>
          <p data-ui-id="pavilion_bonus" style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
            被動：點兵校場修煉經驗 ×{pavilionExpBonus(level).toFixed(2)}（每級 +4%）　六篇奇遇共 {PAVILION_EVENTS.length} 則
          </p>
          {pendingEvent ? (
            <section data-ui-id="pavilion_event" style={{ border: `1px solid ${STYLE.gold}`, padding: 10, marginBottom: 8 }}>
              <p style={{ margin: "0 0 4px", color: STYLE.gold, fontSize: 14 }}>{pendingEvent.title}</p>
              <p style={{ margin: "0 0 8px", color: STYLE.textMuted }}>{pendingEvent.desc}</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {pendingEvent.options.map((option) => (
                  <button
                    type="button"
                    key={option.id}
                    data-ui-id={`pavilion_option_${option.id}`}
                    style={btnGold}
                    disabled={locked}
                    onClick={() => onChoosePavilion(option.id)}
                  >
                    {option.label}
                    <span style={{ color: STYLE.textMuted, fontSize: 11 }}>　{option.note}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <>
              <p style={{ margin: "0 0 6px", color: ready ? STYLE.gold : STYLE.textMuted }}>
                {ready ? "門外有名士候見" : `下次來訪：${clockText(pavilionReadyAtMs - now)}`}
              </p>
              <button type="button" data-ui-id="pavilion_roll" style={btnGold} disabled={locked || !ready} onClick={onRollPavilion}>
                迎名士入席
              </button>
            </>
          )}
          {dev ? (
            <button type="button" data-ui-id="pavilion_force" style={{ ...btn, marginLeft: 6 }} onClick={onForcePavilion}>
              觸發奇遇（測試）
            </button>
          ) : null}
          {lastPavilion ? <p data-ui-id="pavilion_result" style={{ margin: "6px 0", color: STYLE.gold }}>{lastPavilion}</p> : null}
          <p style={{ margin: "6px 0 0", color: STYLE.textMuted }}>
            六篇：{PAVILION_EVENTS.map((event) => event.title).join("／")}；每篇二選一，每次間隔 6 小時。
          </p>
        </>
      ) : null}

      {kind === "shrine" ? (
        <>
          <p data-ui-id="tower_aura" style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
            全軍光環：暴擊 +{(aura.crit * 100).toFixed(1)}%　防禦 +{(aura.defBonus * 100).toFixed(1)}%（每級 +0.8%／+1.5%）
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span>已通最高：第 {towerBest} 層</span>
            <button
              type="button"
              data-ui-id="tower_fight"
              style={btnGold}
              disabled={locked || floor > Math.min(TOWER_FLOORS, towerBest + 1)}
              onClick={() => onFightTower(floor)}
            >
              挑戰第 {Math.min(TOWER_FLOORS, towerBest + 1)} 層
            </button>
            {dev ? (
              <select value={floor} onChange={(event) => setFloor(Number(event.target.value))} style={btn}>
                {Array.from({ length: TOWER_FLOORS }, (_, index) => index + 1).map((value) => (
                  <option key={value} value={value}>第 {value} 層</option>
                ))}
              </select>
            ) : null}
          </div>
          {lastTower ? <p data-ui-id="tower_result" style={{ margin: "0 0 6px", color: STYLE.gold }}>{lastTower}</p> : null}
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={th}>層</th><th style={th}>敵軍</th><th style={th}>首通聲望</th><th style={th}>玉／鐵</th><th style={th}>狀態</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: TOWER_FLOORS }, (_, index) => towerFloor(index + 1)).map((row) => (
                <tr key={row.floor}>
                  <td style={td}>{row.floor}</td>
                  <td style={td}>{row.enemy.map((draft) => `${draft.count} ${draft.type}`).join("＋")}</td>
                  <td style={td}>+{row.prestige}</td>
                  <td style={td}>{row.jade}／{row.iron}</td>
                  <td style={td}>{row.floor <= towerBest ? "已通" : row.floor === towerBest + 1 ? "可挑戰" : "未解鎖"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ margin: "6px 0 0", color: STYLE.textMuted }}>
            試煉用幻影兵制，敗陣唔損真實兵馬；通關才發獎，重複通關只給少量鐵玉（無聲望）。
          </p>
        </>
      ) : null}
    </div>
  )
}

const th: CSSProperties = { textAlign: "left", borderBottom: `1px solid ${STYLE.gold}`, padding: "3px 4px", color: STYLE.gold, fontWeight: 400 }
const td: CSSProperties = { borderBottom: `1px solid ${STYLE.border}`, padding: "3px 4px" }

