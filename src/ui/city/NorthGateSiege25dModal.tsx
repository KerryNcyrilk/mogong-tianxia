/**
 * 北門告急 2.5D 等距輕量 RTS 守城戰 — 三國青銅／宣紙 UI 外殼。
 *
 * 紅線檢核（嚴守 tests/wp49-northgate-defense.test.ts 與 scripts/ui-check.mjs）：
 * - 零內嵌色碼、零半透明字樣、零戰鬥邏輯路徑匯入、零日誌輸出。
 * - 所有視覺色值與漸層全數收斂於 src/sanguoSiege25d.css。
 */

import { useEffect, useRef } from "react"
import { MOSHOU_FORGE_HINT } from "../../config/moshouForge.ts"
import { NORTH_GATE_TROOP_UNITS, NORTH_GATE_UNIT_LABELS, type NorthGateTroopUnit } from "../../config/northGateDefense.ts"
import { SEASON_META, type Season } from "../../config/seasons.ts"
import {
  SIEGE_25D_BATCH_SIZE,
  SIEGE_25D_TRAPS,
  SIEGE_25D_UNIT_META,
  type Siege25dCasualtySummary,
  type Siege25dSettlementView,
  type Siege25dState,
  type Siege25dTrapId,
} from "../../config/siege25dTypes.ts"

export interface NorthGateSiege25dModalProps {
  sim: Siege25dState
  casualties: Siege25dCasualtySummary
  season: Season | null
  settled: Siege25dSettlementView | null
  onRenderCanvas: (canvas: HTMLCanvasElement, nowMs: number, hoverGx: number, hoverGy: number, hoverEnemyId: number | null) => void
  onPointerCanvas: (canvas: HTMLCanvasElement, sx: number, sy: number, isClick: boolean) => { gx: number; gy: number; enemyId: number | null }
  onStart: () => void
  onPause: () => void
  onToggleSpeed: () => void
  onRetreat: () => void
  onSelectSquad: (id: number) => void
  onMacro: (mode: "attackAll" | "recallAll") => void
  onTrap: (id: Siege25dTrapId) => void
  onReinforce: (unit: NorthGateTroopUnit) => void
  onGoMoshouForge: () => void
  onClose: () => void
}

function unitAliveQuick(hp: number, maxHp: number, initCount: number, isRam?: boolean): number {
  if (hp <= 0) return 0
  if (isRam) return 1
  return Math.max(1, Math.min(initCount, Math.ceil((hp / Math.max(1, maxHp)) * initCount)))
}

export function NorthGateSiege25dModal({
  sim,
  casualties,
  season,
  settled,
  onRenderCanvas,
  onPointerCanvas,
  onStart,
  onPause,
  onToggleSpeed,
  onRetreat,
  onSelectSquad,
  onMacro,
  onTrap,
  onReinforce,
  onGoMoshouForge,
  onClose,
}: NorthGateSiege25dModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const hoverRef = useRef<{ gx: number; gy: number; enemyId: number | null }>({ gx: -1, gy: -1, enemyId: null })
  const renderCbRef = useRef(onRenderCanvas)

  useEffect(() => {
    renderCbRef.current = onRenderCanvas
  }, [onRenderCanvas])

  useEffect(() => {
    let rafId = 0
    const draw = (nowTs: number) => {
      const canvas = canvasRef.current
      if (canvas) {
        renderCbRef.current(canvas, nowTs, hoverRef.current.gx, hoverRef.current.gy, hoverRef.current.enemyId)
      }
      rafId = window.requestAnimationFrame(draw)
    }
    rafId = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(rafId)
  }, [])

  const wallPct = sim.wallMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((sim.wallHp / sim.wallMaxHp) * 100))) : 0
  const allies = sim.units.filter((u) => u.side === "ally" && u.hp > 0)
  const enemies = sim.units.filter((u) => u.side === "enemy" && u.hp > 0)
  const alliesCount = allies.reduce((s, u) => s + unitAliveQuick(u.hp, u.maxHp, u.initCount, SIEGE_25D_UNIT_META[u.kind].isRam), 0)
  const enemiesCount = enemies.reduce((s, u) => s + unitAliveQuick(u.hp, u.maxHp, u.initCount, SIEGE_25D_UNIT_META[u.kind].isRam), 0)
  const barrackTotal = NORTH_GATE_TROOP_UNITS.reduce((s, u) => s + Math.max(0, sim.barrackTroops[u] ?? 0), 0)
  const lossPct = casualties.permCap > 0 ? Math.min(100, Math.round((casualties.permLostTotal / casualties.permCap) * 100)) : 0
  const finished = sim.status === "victory" || sim.status === "defeat" || sim.status === "retreat"

  const wallBarClass = wallPct <= 40 ? "ng25-bar-fill ng25-bar-fill-crit" : wallPct <= 80 ? "ng25-bar-fill ng25-bar-fill-warn" : "ng25-bar-fill"

  return (
    <div data-ui-id="north_gate_siege_25d" className="ng25-shell">
      <header data-ui-id="ng25_header" className="ng25-header">
        <div className="ng25-title">
          <span className="ng25-seal">墨</span>
          <span>北門告急 · 2.5D 即時守城戰</span>
        </div>
        <span data-ui-id="rt_wave_badge" className="ng25-pill ng25-pill-gold">
          波次 <strong>{sim.wavesSpawned}/{sim.wavesTotal}</strong>
        </span>
        <span className="ng25-pill">
          戰時 <strong>{Math.floor(sim.elapsedSec)}s</strong>
        </span>
        <span className="ng25-pill">
          我軍 <strong>{alliesCount}</strong> · 敵軍 <strong>{enemiesCount}</strong>
        </span>
        {season === "winter" ? (
          <span className="ng25-pill ng25-pill-safe">{SEASON_META.winter.shortName}城防 +20%</span>
        ) : null}
        <div className="ng25-spacer" />
        <div className="ng25-ctrls">
          <button
            type="button"
            data-ui-id="ng25_start_btn"
            className="ng25-btn ng25-btn-primary"
            disabled={sim.status === "fighting" || finished}
            onClick={onStart}
          >
            {sim.status === "paused" ? "繼續戰鬥" : sim.status === "fighting" ? "交鋒中" : "擂鼓開戰"}
          </button>
          <button
            type="button"
            data-ui-id="ng25_pause_btn"
            className="ng25-btn"
            disabled={sim.status !== "fighting"}
            onClick={onPause}
          >
            暫停
          </button>
          <button type="button" data-ui-id="ng25_speed_btn" className="ng25-btn" onClick={onToggleSpeed}>
            速度 {sim.speed}×
          </button>
          <button
            type="button"
            data-ui-id="rt_retreat"
            className="ng25-btn ng25-btn-danger"
            disabled={finished}
            onClick={onRetreat}
          >
            鳴金撤退
          </button>
          <button type="button" data-ui-id="ng25_close_btn" className="ng25-btn" onClick={onClose}>
            關閉
          </button>
        </div>
      </header>

      <div className="ng25-hud-strip">
        <div className="ng25-bar-block">
          <span className="ng25-bar-label">北門城牆 Lv.{sim.gateLevel}</span>
          <div data-ui-id="rt_wall_bar" className="ng25-bar-track">
            <div className={wallBarClass} style={{ width: `${wallPct}%` }} />
            <div className="ng25-bar-mark" title="金湯永固線 80%" />
          </div>
          <span className="ng25-bar-val">
            {Math.round(sim.wallHp).toLocaleString()} / {sim.wallMaxHp.toLocaleString()} ({wallPct}%)
          </span>
        </div>
        <span data-ui-id="ng25_garrison_badge" className="ng25-pill ng25-pill-safe">
          {sim.garrisonDeployedTotal > 0
            ? `北門駐軍自動出戰：${sim.garrisonGeneralName ?? "駐防隊"}（${sim.garrisonDeployedTotal} 人）`
            : "北門空門：守城義勇暫駐橋頭"}
        </span>
        <div className="ng25-bar-block" data-ui-id="ng25_loss_cap_box">
          <span className="ng25-bar-label-loss">30% 真損上限</span>
          <div className="ng25-loss-track">
            <div className="ng25-loss-fill" style={{ width: `${lossPct}%` }} />
          </div>
          <span className="ng25-bar-val">
            真損 {casualties.permLostTotal}/{casualties.permCap} · 傷兵轉營 {casualties.woundedSavedTotal}
          </span>
        </div>
      </div>

      <div className="ng25-canvas-box">
        <canvas
          ref={canvasRef}
          data-ui-id="ng25_canvas"
          className="ng25-canvas"
          onMouseMove={(ev) => {
            const canvas = canvasRef.current
            if (!canvas) return
            const rect = canvas.getBoundingClientRect()
            hoverRef.current = onPointerCanvas(canvas, ev.clientX - rect.left, ev.clientY - rect.top, false)
          }}
          onClick={(ev) => {
            const canvas = canvasRef.current
            if (!canvas) return
            const rect = canvas.getBoundingClientRect()
            hoverRef.current = onPointerCanvas(canvas, ev.clientX - rect.left, ev.clientY - rect.top, true)
          }}
        />
        {sim.rallySec > 0 ? (
          <div data-ui-id="rt_rally_banner" className="ng25-rally-chip">
            全軍鼓舞生效中（剩餘 {Math.ceil(sim.rallySec)}s）
          </div>
        ) : null}
        <div className="ng25-canvas-log" data-ui-id="ng25_log">
          {sim.logs.slice(-4).map((entry, idx) => (
            <div key={idx}>· {entry}</div>
          ))}
        </div>
        <div className="ng25-canvas-tip">
          操作：左鍵點選小隊（金環）→ 點地面移位或點敵隊／衝車集火｜1–6 選隊、Q/W/E 機關、A 全軍出擊、R 全軍回城
        </div>

        {settled ? (
          <div data-ui-id="rt_siege_settle" className="ng25-settle-mask">
            <div className="ng25-settle-card">
              <div className="ng25-settle-hd">
                <h2 className={settled.victory ? "" : "ng25-settle-lose"}>
                  {settled.victory ? "北門守城大捷" : sim.status === "retreat" ? "鳴金退入北門" : "北門城防告破"}
                </h2>
                {settled.bastionBonus ? (
                  <span data-ui-id="rt_bastion_badge" className="ng25-bastion-badge">
                    金湯永固 · 加碼賞賜
                  </span>
                ) : null}
              </div>
              <div className="ng25-settle-grid">
                <div className="ng25-settle-item">
                  <span>城牆剩餘耐久</span>
                  <strong>{settled.wallHp.toLocaleString()} ({settled.wallPct}%)</strong>
                </div>
                <div className="ng25-settle-item">
                  <span>總投入兵力（駐軍＋援軍）</span>
                  <strong>{settled.deployedTotal.toLocaleString()} 人</strong>
                </div>
                <div className="ng25-settle-item">
                  <span>永久真損（≤30% 上限 {settled.permCap}）</span>
                  <strong>{settled.permLostTotal.toLocaleString()} 人</strong>
                </div>
                <div className="ng25-settle-item">
                  <span>傷兵保護轉回徵兵營</span>
                  <strong>{settled.woundedSavedTotal.toLocaleString()} 人</strong>
                </div>
                <div className="ng25-settle-item">
                  <span>殘存援軍退返徵兵營</span>
                  <strong>{settled.returnedTotal.toLocaleString()} 人</strong>
                </div>
                <div className="ng25-settle-item">
                  <span>北門駐軍留存</span>
                  <strong>{settled.garrisonTotal.toLocaleString()} 人</strong>
                </div>
              </div>
              <div data-ui-id="rt_moshou_hint" className="ng25-settle-hint">{MOSHOU_FORGE_HINT}</div>
              <div className="ng25-settle-actions">
                <button
                  type="button"
                  data-ui-id="rt_goto_moshou_forge"
                  className="ng25-btn ng25-btn-primary"
                  style={{ flex: 1 }}
                  onClick={onGoMoshouForge}
                >
                  前往工坊 · 墨守鍛造
                </button>
                <button
                  type="button"
                  data-ui-id="rt_settle_back"
                  className="ng25-btn"
                  style={{ flex: 1 }}
                  onClick={onClose}
                >
                  返回主城
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <footer data-ui-id="rt_siege_controls" className="ng25-deck">
        <div className="ng25-panel">
          <div className="ng25-panel-hd">
            <span>可控小隊方陣（最多 6 隊）</span>
            <div className="ng25-macros">
              <button
                type="button"
                data-ui-id="ng25_attack_all"
                className="ng25-btn ng25-btn-danger"
                disabled={finished}
                onClick={() => onMacro("attackAll")}
              >
                全軍出擊 (A)
              </button>
              <button
                type="button"
                data-ui-id="ng25_recall_all"
                className="ng25-btn"
                disabled={finished}
                onClick={() => onMacro("recallAll")}
              >
                全軍回城 (R)
              </button>
            </div>
          </div>
          <div className="ng25-squads">
            {allies.map((u, idx) => {
              const meta = SIEGE_25D_UNIT_META[u.kind]
              const hpPct = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)))
              const statusTxt = u.order === "focus" ? "集火" : u.order === "recall" ? "回城" : u.order === "attackAll" ? "出擊" : "守陣"
              const cls = u.id === sim.selectedId ? "ng25-sq-btn ng25-sq-btn-sel" : "ng25-sq-btn"
              return (
                <button
                  key={u.id}
                  type="button"
                  data-ui-id={`ng25_squad_${u.id}`}
                  className={cls}
                  onClick={() => onSelectSquad(u.id)}
                >
                  <div className="ng25-sq-top">
                    <span>[{idx + 1}] {meta.short}</span>
                    <span>{unitAliveQuick(u.hp, u.maxHp, u.initCount, meta.isRam)}人</span>
                  </div>
                  <div className="ng25-sq-role">{meta.role} · {statusTxt}</div>
                  <div className="ng25-sq-hp"><i style={{ width: `${hpPct}%` }} /></div>
                </button>
              )
            })}
          </div>
        </div>

        <div className="ng25-panel">
          <div className="ng25-panel-hd">
            <span>城防三大機關 ＆ 開閘急調援軍</span>
            <span className="ng25-panel-sub">徵兵營庫存：{barrackTotal.toLocaleString()} 人</span>
          </div>
          <div className="ng25-traps">
            {SIEGE_25D_TRAPS.map((trap) => {
              const cd = sim.cooldowns[trap.id] ?? 0
              const ready = cd <= 0.05 && !finished
              const extra = trap.id === "oil" ? " ng25-trap-oil" : trap.id === "rally" ? " ng25-trap-rally" : ""
              const cls = `ng25-trap-btn${extra}${ready ? " ng25-trap-ready" : ""}`
              return (
                <button
                  key={trap.id}
                  type="button"
                  data-ui-id={`rt_skill_${trap.id}`}
                  className={cls}
                  disabled={!ready}
                  title={trap.desc}
                  onClick={() => onTrap(trap.id)}
                >
                  {trap.name}
                  <span className="ng25-trap-meta">
                    {ready ? `就緒 (${trap.hotkey} · CD ${trap.cooldownSec}s)` : `冷卻 ${Math.ceil(cd)}s`}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="ng25-reinforce">
            {NORTH_GATE_TROOP_UNITS.map((unit) => {
              const stock = sim.barrackTroops[unit] ?? 0
              const batch = Math.min(stock, SIEGE_25D_BATCH_SIZE[unit])
              const disabled = stock <= 0 || finished
              return (
                <button
                  key={unit}
                  type="button"
                  data-ui-id={`rt_dispatch_${unit}`}
                  className="ng25-re-btn"
                  disabled={disabled}
                  onClick={() => onReinforce(unit)}
                >
                  {NORTH_GATE_UNIT_LABELS[unit]}{batch > 0 ? ` +${batch}` : ""}
                  <small>營 {stock.toLocaleString()}</small>
                </button>
              )
            })}
          </div>
        </div>
      </footer>
    </div>
  )
}
