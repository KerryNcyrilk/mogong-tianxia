import { useState } from "react"
import { STYLE } from "./tokens.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { PANEL } from "./hudAssets.ts"
import { textureButton, woodFrameStyle } from "./panelChrome.tsx"
import {
  PAVILION_EVENTS,
  POND_POOL,
  TOWER_FLOORS,
  pavilionReady,
  pondFarmBonus,
  pondRewardAmounts,
  towerAura,
  towerFloor,
  type PavilionEvent,
  type PondReward,
} from "../../config/scenic.ts"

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

function pct1(ratio: number): string {
  const text = (ratio * 100).toFixed(1)
  return text.endsWith(".0") ? text.slice(0, -2) : text
}

function pondGain(item: PondReward, pondLevel: number): string {
  const amt = pondRewardAmounts(item, pondLevel)
  const parts: string[] = []
  if (amt.jade) parts.push(`玉 +${amt.jade}`)
  if (amt.coin) parts.push(`刀幣 +${amt.coin.toLocaleString("en-US")}`)
  if (amt.wood) parts.push(`木 +${amt.wood.toLocaleString("en-US")}`)
  if (amt.food) parts.push(`糧 +${amt.food.toLocaleString("en-US")}`)
  if (amt.buildBoostSeconds) {
    const minutes = amt.buildBoostSeconds / 60
    parts.push(Number.isInteger(minutes) ? `營造加速 ${minutes} 分鐘` : `營造加速 ${amt.buildBoostSeconds} 秒`)
  }
  if (item.spiritFull) parts.push("全員精神力回滿")
  if (amt.prestige) parts.push(`聲望 +${amt.prestige}`)
  return parts.join("、")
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

  if (kind === "pond") {
    const px = (n: number) => Math.round(n * scale)
    const farm = pct1(pondFarmBonus(level))
    const canFish = !locked && fishLeft > 0
    return (
      <div
        data-ui-id="scenic_pond"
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
            data-ui-id="pond_plaque"
            style={{
              ...textureButton(PANEL.btnWood, STYLE.gold),
              cursor: "default",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: px(72),
              height: px(32),
              fontSize: px(16),
              letterSpacing: "0.2em",
            }}
          >
            池塘
          </span>
          <span style={{ color: STYLE.border, fontSize: px(14), letterSpacing: "0.06em" }}>水韻聚福　Lv.{level}</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: px(6) }}>
            <button
              type="button"
              data-ui-id="pond_upgrade"
              onClick={onUpgrade}
              disabled={level >= cap}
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
            <button type="button" data-ui-id="pond_close" onClick={onClose} style={{ ...textureButton(PANEL.btnWood, STYLE.gold), width: px(64), height: px(30), fontSize: px(13) }}>
              關閉
            </button>
          </div>
        </div>
        <div style={{ flex: "0 0 auto", display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: `${px(8)}px ${px(14)}px ${px(4)}px` }}>
          <span style={{ color: STYLE.gold, letterSpacing: "0.08em" }}>今日或可釣得</span>
          <span data-ui-id="pond_bonus" style={{ color: STYLE.text, fontFamily: STYLE.fontValue }}>農田糧產 +{farm}%</span>
        </div>
        <div data-ui-id="pond_ledger" style={{ flex: "1 1 auto", minHeight: 0, display: "flex", flexDirection: "column", margin: `0 ${px(12)}px`, borderTop: `1px solid ${STYLE.panelRaise}` }}>
          {POND_POOL.map((item, index) => (
            <div
              key={item.id}
              data-ui-id={`pond_row_${item.id}`}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: px(8),
                padding: `0 ${px(8)}px`,
                background: index % 2 === 0 ? "rgb(36, 22, 16)" : "rgb(28, 17, 12)",
                borderBottom: `1px solid rgb(90, 64, 40)`,
                color: STYLE.gold,
              }}
            >
              <span>{item.label}</span>
              <span style={{ color: STYLE.text, fontFamily: STYLE.fontValue }}>{pondGain(item, level)}</span>
            </div>
          ))}
        </div>
        {lastFish ? (
          <p data-ui-id="pond_result" style={{ margin: `${px(4)}px ${px(14)}px 0`, textAlign: "center", color: STYLE.gold, fontSize: px(12) }}>{lastFish}</p>
        ) : null}
        <div style={{ flex: "0 0 auto", padding: `${px(8)}px ${px(12)}px ${px(10)}px` }}>
          <button
            type="button"
            data-ui-id="pond_fish"
            disabled={!canFish}
            onClick={onFish}
            style={{
              ...textureButton(canFish ? PANEL.btnGoldPlaque : PANEL.btnGoldPlaqueDisabled, canFish ? STYLE.border : STYLE.textMuted),
              width: "100%",
              minHeight: px(52),
              fontSize: px(16),
              letterSpacing: "0.12em",
              cursor: canFish ? "pointer" : "not-allowed",
            }}
          >
            {fishLeft > 0 ? `垂釣一次（今日 ${fishLeft} 次）` : "今日已垂釣"}
          </button>
        </div>
      </div>
    )
  }

  if (kind === "shrine") {
    const px = (n: number) => Math.round(n * scale)
    const row = towerFloor(floor)
    const clearedFloor = floor <= towerBest
    const openFloor = floor === towerBest + 1
    const canFight = openFloor && !locked
    return (
      <div
        data-ui-id="scenic_shrine"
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
        <div
          data-ui-id="tower_header"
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
            data-ui-id="tower_plaque"
            style={{
              ...textureButton(PANEL.btnWood, STYLE.gold),
              cursor: "default",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: px(72),
              height: px(32),
              fontSize: px(16),
              letterSpacing: "0.2em",
            }}
          >
            寶塔
          </span>
          <span data-ui-id="tower_level" style={{ color: STYLE.border, fontSize: px(14), letterSpacing: "0.06em" }}>墨家鎮城塔　Lv.{level}</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: px(6) }}>
            <button
              type="button"
              onClick={onUpgrade}
              disabled={level >= cap}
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
            <button type="button" onClick={onClose} style={{ ...textureButton(PANEL.btnWood, STYLE.gold), width: px(64), height: px(30), fontSize: px(13) }}>
              關閉
            </button>
          </div>
        </div>
        <div style={{ flex: "0 0 auto", display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: `${px(6)}px ${px(14)}px 0` }}>
          <span data-ui-id="tower_best" style={{ color: STYLE.text }}>已通 {towerBest}／{TOWER_FLOORS} 層</span>
          <span data-ui-id="tower_aura" style={{ color: STYLE.text, fontFamily: STYLE.fontValue }}>
            {`全軍光環：暴擊 +${pct1(aura.crit)}%\u3000防禦 +${pct1(aura.defBonus)}%`}
          </span>
        </div>
        <div style={{ flex: "1 1 auto", minHeight: 0, display: "grid", gridTemplateColumns: `${px(228)}px minmax(0, 1fr)`, gap: px(10), padding: `${px(8)}px ${px(12)}px ${px(10)}px` }}>
          <div data-ui-id="tower_floors" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 0 }}>
            {Array.from({ length: 5 }, (_, seg) => {
              const from = seg * 3 + 1
              const to = Math.min(TOWER_FLOORS, from + 2)
              return (
                <div key={seg} data-ui-id={`tower_seg_${seg + 1}`} style={{ display: "flex", flexDirection: "column", gap: px(3) }}>
                  <span style={{ fontSize: px(11), color: STYLE.textMuted, letterSpacing: 1 }}>第 {from}–{to} 段</span>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${to - from + 1}, minmax(0, 1fr))`, gap: px(4) }}>
                    {Array.from({ length: to - from + 1 }, (_, offset) => {
                      const n = from + offset
                      const cleared = n <= towerBest
                      const open = n === towerBest + 1
                      const picked = n === floor
                      const foil = picked && open
                      return (
                        <button
                          key={n}
                          type="button"
                          data-ui-id={`tower_floor_${n}`}
                          data-state={cleared ? "cleared" : open ? "open" : "locked"}
                          data-selected={picked ? "1" : "0"}
                          onClick={() => setFloor(n)}
                          title={`第 ${n} 層`}
                          style={{
                            height: px(28),
                            border: 0,
                            padding: 0,
                            cursor: "pointer",
                            fontFamily: STYLE.fontValue,
                            fontSize: px(13),
                            fontVariantNumeric: "tabular-nums",
                            color: foil ? STYLE.border : cleared ? STYLE.gold : "rgb(92, 80, 66)",
                            background: foil ? "rgb(176, 136, 62)" : cleared ? "rgb(72, 40, 22)" : "rgb(10, 7, 5)",
                            backgroundImage: foil ? `url(${PANEL.btnGoldChip})` : undefined,
                            backgroundSize: "100% 100%",
                            boxShadow: foil
                              ? `inset 0 0 0 1px ${STYLE.gold}`
                              : cleared
                                ? "inset 0 0 0 1px rgb(168, 132, 78)"
                                : "inset 0 0 0 1px rgb(28, 20, 16)",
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
          <div
            data-ui-id="tower_detail"
            style={{
              minWidth: 0,
              minHeight: 0,
              height: "100%",
              display: "flex",
              flexDirection: "column",
              padding: `${px(4)}px ${px(8)}px 0`,
            }}
          >
            <div style={{ flex: "1 1 auto", minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: px(8) }}>
                <span data-ui-id="tower_detail_name" style={{ color: STYLE.gold, fontSize: px(16), letterSpacing: "0.08em" }}>{row.name}</span>
                <span
                  data-ui-id="tower_detail_state"
                  style={{ marginLeft: "auto", fontSize: px(12), color: clearedFloor ? STYLE.complete : openFloor ? STYLE.gold : STYLE.textMuted }}
                >
                  {clearedFloor ? "已通關" : openFloor ? "可挑戰" : "未解鎖"}
                </span>
              </div>
              <div data-ui-id="tower_detail_enemy" style={{ display: "flex", flexWrap: "wrap", gap: px(8), alignItems: "center" }}>
                {row.enemy.map((draft, index) => (
                  <span
                    key={`${draft.type}_${index}`}
                    style={{ display: "inline-flex", alignItems: "center", gap: px(8), padding: `${px(4)}px ${px(8)}px`, background: "rgb(18, 12, 8)", boxShadow: `inset 0 0 0 1px ${STYLE.gold}` }}
                  >
                    <span style={{ color: STYLE.text, fontSize: px(13) }}>{unitName(draft.type)} ×{draft.count}</span>
                  </span>
                ))}
                <span style={{ color: STYLE.textMuted, fontSize: px(12) }}>敵軍</span>
              </div>
              <div style={{ display: "flex", gap: px(16), fontSize: px(13), color: STYLE.text }}>
                <span>首通聲望 <b style={{ color: STYLE.gold, fontFamily: STYLE.fontValue, fontWeight: 400 }}>+{row.prestige}</b></span>
                <span>玉石 <b style={{ color: STYLE.complete, fontFamily: STYLE.fontValue, fontWeight: 400 }}>{row.jade}</b></span>
                <span>生鐵 <b style={{ color: STYLE.complete, fontFamily: STYLE.fontValue, fontWeight: 400 }}>{row.iron}</b></span>
              </div>
              <p style={{ margin: 0, fontSize: px(12), color: STYLE.textMuted, lineHeight: 1.7 }}>
                試煉用幻影兵制，敗陣不損真實兵馬；通關才發獎，重複通關只給少量鐵玉（無聲望）。
              </p>
            </div>
            {lastTower ? <p data-ui-id="tower_result" style={{ margin: `${px(6)}px 0 0`, color: STYLE.gold, fontSize: px(12) }}>{lastTower}</p> : null}
            {!openFloor ? (
              <p style={{ margin: `${px(6)}px 0 0`, fontSize: px(12), color: STYLE.textMuted }}>
                {clearedFloor ? "本層已通" : `先通第 ${floor - 1} 層方可挑戰`}
              </p>
            ) : null}
            <button
              type="button"
              data-ui-id="tower_fight"
              disabled={!canFight}
              onClick={() => onFightTower(floor)}
              style={{
                ...textureButton(canFight ? PANEL.btnGoldPlaque : PANEL.btnGoldPlaqueDisabled, canFight ? STYLE.border : STYLE.textMuted),
                width: "100%",
                minHeight: px(52),
                marginTop: px(12),
                fontSize: px(16),
                letterSpacing: "0.16em",
                cursor: canFight ? "pointer" : "not-allowed",
              }}
            >
              挑戰本層
            </button>
          </div>
        </div>
      </div>
    )
  }

  return null
}
